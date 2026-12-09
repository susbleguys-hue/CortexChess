"""
Chess Helper native-messaging bridge  (v2)

Build:  python -m PyInstaller --onefile --noconsole --name bridge --clean bridge.py

Main differences from v1:
  * Positions are validated / repaired BEFORE they reach Stockfish.  Stockfish segfaults
    (0xC0000005) on illegal positions, e.g. when the side that is NOT to move is in check,
    or when more than 32 pieces are on the board.  That was the "engine stdout EOF" crash loop.
  * No `ucinewgame` before every search (it wiped the hash and is not needed).
  * The engine is NOT restarted in a sleeping loop any more.  If it dies it is restarted lazily
    by the next request, so the bridge never stops answering messages.
  * A position that killed the engine is remembered and not sent again.
  * On every unexpected engine exit the log contains: exit code, the engine's last output,
    the last commands we sent and the position.
  * The engine is started once, after the extension has sent its settings (no double start).
  * Ponder works (ponderhit finishes with an explicit `stop`).
"""
import sys, json, struct, subprocess, threading, time, os, logging, re, tempfile
from collections import deque
from logging.handlers import RotatingFileHandler

if getattr(sys, 'frozen', False):
    BASE_DIR = os.path.dirname(sys.executable)
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

PID = os.getpid()
log = logging.getLogger('bridge')
log.setLevel(logging.INFO)
try:
    _h = RotatingFileHandler(os.path.join(BASE_DIR, 'bridge.log'), maxBytes=10 * 1024 * 1024, backupCount=3, encoding='utf-8')
except Exception:
    try:
        _h = RotatingFileHandler(os.path.join(tempfile.gettempdir(), 'bridge.log'), maxBytes=10 * 1024 * 1024, backupCount=3, encoding='utf-8')
    except Exception:
        _h = logging.NullHandler()
_h.setFormatter(logging.Formatter('%(asctime)s [pid=%(process)d] [%(threadName)s] %(levelname)s: %(message)s'))
log.addHandler(_h)

ENGINE_PATH = os.environ.get('CHESS_BRIDGE_ENGINE') or os.path.join(BASE_DIR, 'stockfish.exe')

THREADS = 1
HASH_MB = 64

FEN_RE = re.compile(r'^[rnbqkpRNBQKP1-8]+(?:/[rnbqkpRNBQKP1-8]+){7} [wb] (?:-|[KQkq]{1,4}) (?:-|[a-h][36]) \d+ \d+$')
MOVE_RE = re.compile(r'^[a-h][1-8][a-h][1-8][qrbn]?$')
MATE = 10000
_RE_MPV = re.compile(r' multipv (\d+) ')
_RE_SCORE = re.compile(r' score (cp|mate) (-?\d+)')

lock = threading.RLock()          # protects all search/engine state below
out_lock = threading.Lock()       # protects stdout framing
stdin_lock = threading.Lock()     # protects writes to the engine
config_evt = threading.Event()    # set once the extension has sent its settings

engine = None
engine_ready = False
is_running = True

searching = False
pondering = False
current_id = None
current_fen = None
discard = 0                       # number of outstanding `go`s whose bestmove must be dropped
multipv_lines = {}
current_multipv = 1
search_timer = None
stop_timer = None
crash_counts = {}                 # position -> how many times it killed the engine
sent_tail = deque(maxlen=40)      # last UCI commands sent (for crash reports)


# ----------------------------------------------------------------------------- native messaging io
def js_log(text):
    write_stdout({"type": "log", "text": text})


def _reopen(stream, fd, mode):
    if stream is not None:
        b = getattr(stream, 'buffer', None)
        return b if b is not None else stream
    try:
        return os.fdopen(fd, mode, buffering=1024 * 1024)
    except Exception:
        return None


STDIN = _reopen(sys.stdin, 0, 'rb')
STDOUT = _reopen(sys.stdout, 1, 'wb')

EOF = object()


def read_stdin():
    """Returns a dict, {} for an unreadable message, or EOF when Chrome closed the pipe."""
    if STDIN is None:
        return EOF
    try:
        raw = STDIN.read(4)
        if not raw or len(raw) < 4:
            return EOF
        n = struct.unpack('@I', raw)[0]
        if n <= 0 or n > 64 * 1024 * 1024:
            return EOF
        data = STDIN.read(n)
        if not data or len(data) < n:
            return EOF
    except Exception as e:
        log.error(f'read_stdin: {e}')
        return EOF
    try:
        m = json.loads(data.decode('utf-8'))
        return m if isinstance(m, dict) else {}
    except Exception as e:
        log.error(f'bad json from extension: {e}')
        return {}


def write_stdout(m):
    if STDOUT is None:
        return
    try:
        enc = json.dumps(m).encode('utf-8')
        with out_lock:
            STDOUT.write(struct.pack('@I', len(enc)))
            STDOUT.write(enc)
            STDOUT.flush()
    except Exception as e:
        log.error(f'write_stdout: {e}')


def emit(rid, **p):
    if rid is None:
        return
    write_stdout({'type': 'result', 'id': rid, **p})


# ----------------------------------------------------------------------------- position validation
_KN = ((1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2))
_KG = ((1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1))
_DIAG = ((1, 1), (1, -1), (-1, 1), (-1, -1))
_ORTH = ((1, 0), (-1, 0), (0, 1), (0, -1))


def _parse_board(board):
    grid = []
    for row in board.split('/'):
        cells = []
        for ch in row:
            if ch.isdigit():
                cells.extend(['.'] * int(ch))
            else:
                cells.append(ch)
        if len(cells) != 8:
            return None
        grid.append(cells)
    return grid if len(grid) == 8 else None


def _attacked(grid, r, c, by_white):
    """Is square (row r, col c) attacked by the given side?  Row 0 = rank 8."""
    up = (lambda s: s.upper()) if by_white else (lambda s: s)
    P, N, B, R, Q, K = (up(x) for x in 'pnbrqk')
    pr = r + 1 if by_white else r - 1          # a white pawn attacks towards row 0
    for dc in (-1, 1):
        if 0 <= pr < 8 and 0 <= c + dc < 8 and grid[pr][c + dc] == P:
            return True
    for dr, dc in _KN:
        rr, cc = r + dr, c + dc
        if 0 <= rr < 8 and 0 <= cc < 8 and grid[rr][cc] == N:
            return True
    for dr, dc in _KG:
        rr, cc = r + dr, c + dc
        if 0 <= rr < 8 and 0 <= cc < 8 and grid[rr][cc] == K:
            return True
    for dirs, pieces in ((_DIAG, (B, Q)), (_ORTH, (R, Q))):
        for dr, dc in dirs:
            rr, cc = r + dr, c + dc
            while 0 <= rr < 8 and 0 <= cc < 8:
                p = grid[rr][cc]
                if p != '.':
                    if p in pieces:
                        return True
                    break
                rr += dr
                cc += dc
    return False


def prepare_fen(fen):
    """
    Returns (clean_fen, note) or (None, reason).
    Rejects positions Stockfish cannot handle, repairs the ones that are only mislabelled
    (wrong side to move, impossible castling rights, impossible en-passant square).
    """
    if not isinstance(fen, str):
        return None, 'fen is not a string'
    fen = fen.strip()
    if '\n' in fen or '\r' in fen or not FEN_RE.match(fen):
        return None, 'malformed fen'
    board, turn, castling, ep, half, full = fen.split(' ')
    grid = _parse_board(board)
    if grid is None:
        return None, 'bad board layout'
    flat = [ch for row in grid for ch in row]
    if flat.count('K') != 1 or flat.count('k') != 1:
        return None, 'need exactly one king per side'
    white = sum(1 for ch in flat if ch.isupper())
    black = sum(1 for ch in flat if ch.islower())
    if white > 16 or black > 16 or flat.count('P') > 8 or flat.count('p') > 8:
        return None, f'too many pieces (white={white} black={black})'
    if any(ch in 'Pp' for ch in grid[0]) or any(ch in 'Pp' for ch in grid[7]):
        return None, 'pawn on first/last rank'
    wk = next((r, c) for r in range(8) for c in range(8) if grid[r][c] == 'K')
    bk = next((r, c) for r in range(8) for c in range(8) if grid[r][c] == 'k')
    if abs(wk[0] - bk[0]) <= 1 and abs(wk[1] - bk[1]) <= 1:
        return None, 'kings are adjacent'
    w_check = _attacked(grid, wk[0], wk[1], by_white=False)
    b_check = _attacked(grid, bk[0], bk[1], by_white=True)
    note = ''
    if turn == 'w' and b_check:        # side NOT to move is in check -> engine would crash
        if w_check:
            return None, 'both kings in check'
        turn = 'b'
        note = 'side to move flipped to black (black was in check)'
    elif turn == 'b' and w_check:
        if b_check:
            return None, 'both kings in check'
        turn = 'w'
        note = 'side to move flipped to white (white was in check)'
    keep = ''
    if castling != '-':
        for ch in 'KQkq':
            if ch not in castling:
                continue
            if ch == 'K' and grid[7][4] == 'K' and grid[7][7] == 'R': keep += ch
            elif ch == 'Q' and grid[7][4] == 'K' and grid[7][0] == 'R': keep += ch
            elif ch == 'k' and grid[0][4] == 'k' and grid[0][7] == 'r': keep += ch
            elif ch == 'q' and grid[0][4] == 'k' and grid[0][0] == 'r': keep += ch
    castling = keep or '-'
    if ep != '-':
        f = ord(ep[0]) - 97
        ok = False
        if ep[1] == '3' and turn == 'b':
            ok = grid[4][f] == 'P' and grid[5][f] == '.' and grid[6][f] == '.' and \
                 any(0 <= f + d < 8 and grid[4][f + d] == 'p' for d in (-1, 1))
        elif ep[1] == '6' and turn == 'w':
            ok = grid[3][f] == 'p' and grid[2][f] == '.' and grid[1][f] == '.' and \
                 any(0 <= f + d < 8 and grid[3][f + d] == 'P' for d in (-1, 1))
        if not ok:
            ep = '-'
    return f'{board} {turn} {castling} {ep} {half} {full}', note


def ponder_move_plausible(fen, move):
    """Cheap sanity check: there is a piece of the side to move on `from`, `to` is not its own piece."""
    grid = _parse_board(fen.split(' ')[0])
    turn = fen.split(' ')[1]
    if grid is None:
        return False
    fr, ff = 8 - int(move[1]), ord(move[0]) - 97
    tr, tf = 8 - int(move[3]), ord(move[2]) - 97
    p, q = grid[fr][ff], grid[tr][tf]
    if p == '.' or (p.isupper() != (turn == 'w')):
        return False
    if q != '.' and q.isupper() == p.isupper():
        return False
    return True


def validate_move(m):
    if m is None or not isinstance(m, str):
        return None
    m = m.strip()
    return m if MOVE_RE.match(m) else None


def clamp_movetime(m):
    try:
        v = int(m)
    except Exception:
        return 800
    return max(50, min(v, 10000))


# ----------------------------------------------------------------------------- engine process
def send_uci(cmd):
    e = engine
    if e is None or e.stdin is None or e.poll() is not None:
        return False
    try:
        with stdin_lock:
            e.stdin.write(cmd + '\n')
            e.stdin.flush()
        sent_tail.append(cmd[:200])
        return True
    except Exception as ex:
        log.error(f'send_uci({cmd[:40]!r}): {ex}')
        return False


def _shutdown_proc(e, reason=''):
    if e is None:
        return
    e._stopping = True
    log.info(f'shutdown engine pid={e.pid} reason={reason!r}')
    try:
        with stdin_lock:
            e.stdin.write('quit\n')
            e.stdin.flush()
    except Exception:
        pass
    try:
        e.stdin.close()
    except Exception:
        pass
    try:
        e.wait(timeout=0.5)
    except Exception:
        try: e.terminate()
        except Exception: pass
        try: e.wait(timeout=2.0)
        except Exception:
            try: e.kill()
            except Exception: pass
            try: e.wait(timeout=2.0)
            except Exception: pass


def _spawn():
    kw = {}
    if os.name == 'nt':
        si = subprocess.STARTUPINFO()
        si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        si.wShowWindow = subprocess.SW_HIDE
        kw['startupinfo'] = si
        kw['creationflags'] = 0x08000000  # CREATE_NO_WINDOW
    try:
        p = subprocess.Popen([ENGINE_PATH], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                             text=True, bufsize=1, encoding='utf-8', errors='replace', cwd=BASE_DIR, **kw)
    except Exception as ex:
        log.error(f'spawn failed: {ex}')
        js_log(f'[Engine] ❌ Could not start {ENGINE_PATH}: {ex}')
        return None
    p._stopping = False
    p._tail = deque(maxlen=30)
    p._uciok = threading.Event()
    p._readyok = threading.Event()
    p._nnue_logged = False
    log.info(f'spawn engine pid={p.pid}')
    return p


def _cancel_timers():
    global search_timer, stop_timer
    for t in (search_timer, stop_timer):
        if t:
            t.cancel()
    search_timer = stop_timer = None


def _reset_search_state():
    global searching, pondering, current_id, current_fen, discard
    _cancel_timers()
    searching = pondering = False
    current_id = None
    current_fen = None
    discard = 0
    multipv_lines.clear()


def _on_engine_eof(proc):
    global engine, engine_ready
    proc._uciok.set()
    proc._readyok.set()
    try:
        code = proc.wait(timeout=2.0)
    except Exception:
        code = proc.poll()
    with lock:
        if engine is not proc:
            return                      # replaced or shut down on purpose
        intentional = proc._stopping or not is_running
        rid, fen, active = current_id, current_fen, (searching or pondering)
        engine = None
        engine_ready = False
        _reset_search_state()
    if intentional:
        return
    hexcode = f'{code & 0xFFFFFFFF:#x}' if isinstance(code, int) else 'unknown'
    log.error(f'ENGINE DIED pid={proc.pid} exit_code={code} ({hexcode}) active_search={active} position={fen!r}')
    log.error('engine last output: ' + ' | '.join(proc._tail))
    log.error('last commands sent: ' + ' | '.join(sent_tail))
    if active and fen:
        crash_counts[fen] = crash_counts.get(fen, 0) + 1
        if len(crash_counts) > 200:
            crash_counts.clear()
    js_log(f'[Engine] ❌ Stockfish exited unexpectedly (code {code} / {hexcode}). Position: {fen}')
    emit(rid, error='engine exited')


def engine_reader(proc):
    try:
        while True:
            try:
                line = proc.stdout.readline()
            except Exception as ex:
                log.error(f'readline: {ex}')
                line = ''
            if not line:
                break
            s = line.strip()
            if not s:
                continue
            proc._tail.append(s[:300])
            if s == 'uciok':
                proc._uciok.set(); continue
            if s == 'readyok':
                proc._readyok.set(); continue
            if s.startswith('info string'):
                if not proc._nnue_logged and 'NNUE evaluation using' in s:
                    proc._nnue_logged = True
                    js_log('[Engine] ' + s[len('info string '):])
                continue
            if s.startswith('info ') and ' multipv ' in s and ' pv ' in s:
                try:
                    n = int(_RE_MPV.search(s).group(1))
                    sm = _RE_SCORE.search(s)
                    score = None
                    if sm:
                        val = int(sm.group(2))
                        if sm.group(1) == 'cp':
                            score = val
                        else:
                            score = (MATE - val) if val > 0 else (-MATE + abs(val))
                    pv = s.split(' pv ', 1)[1].strip()
                    is_bound = ' lowerbound ' in s or ' upperbound ' in s
                    if score is not None and pv:
                        with lock:
                            if engine is proc and discard == 0 and not (is_bound and n in multipv_lines):
                                multipv_lines[n] = {'score': score, 'pv': pv}
                except Exception as ex:
                    log.warning(f'info parse: {ex}')
                continue
            if s.startswith('bestmove'):
                _on_bestmove(proc, s)
    except Exception as ex:
        log.error(f'reader crashed: {ex}')
    _on_engine_eof(proc)


def _on_bestmove(proc, s):
    global searching, pondering, current_id, discard
    with lock:
        if engine is not proc:
            return
        if discard > 0:                 # result of a search we already abandoned
            discard -= 1
            return
        if not searching and not pondering:
            return
        _cancel_timers()
        searching = pondering = False
        parts = s.split()
        bm = parts[1] if len(parts) > 1 and parts[1] != '(none)' else None
        pd = parts[3] if len(parts) > 3 and parts[2] == 'ponder' else None
        result = {'bestmove': bm, 'ponder': pd}
        if multipv_lines:
            result['lines'] = [{'score': multipv_lines[i]['score'], 'pv': multipv_lines[i]['pv']} for i in sorted(multipv_lines)]
        multipv_lines.clear()
        rid = current_id
        current_id = None
    emit(rid, **result)


def start_engine():
    """(Re)start Stockfish with the current THREADS / HASH_MB.  Called from the main thread only."""
    global engine, engine_ready, current_multipv
    with lock:
        supersede_current()
        old = engine
        engine = None
        engine_ready = False
        _reset_search_state()
    if old is not None:
        _shutdown_proc(old, 'restart')
    e = _spawn()
    if e is None:
        return False
    with lock:
        engine = e
        current_multipv = 1
    threading.Thread(target=engine_reader, args=(e,), daemon=True, name='engine-reader').start()
    ok = send_uci('uci') and e._uciok.wait(timeout=15.0)
    if ok:
        send_uci(f'setoption name Threads value {THREADS}')
        send_uci(f'setoption name Hash value {HASH_MB}')
        send_uci('isready')
        ok = e._readyok.wait(timeout=30.0)
    with lock:
        if engine is not e:
            return False                # died during startup, _on_engine_eof already reported it
        if not ok:
            engine = None
    if not ok:
        log.error('engine startup timeout')
        js_log('[Engine] ❌ Stockfish did not answer uci/isready in time')
        _shutdown_proc(e, 'startup-timeout')
        return False
    with lock:
        engine_ready = True
    log.info(f'engine ready pid={e.pid} threads={THREADS} hash={HASH_MB}')
    return True


def ensure_engine():
    with lock:
        if engine is not None and engine_ready and engine.poll() is None:
            return True
    return start_engine()


# ----------------------------------------------------------------------------- searching
def supersede_current():
    """Abandon whatever is running.  Caller holds `lock`."""
    global searching, pondering, current_id, discard
    _cancel_timers()
    if searching or pondering:
        if send_uci('stop'):
            discard += 1
    searching = pondering = False
    if current_id is not None:
        rid = current_id
        current_id = None
        emit(rid, superseded=True)
    multipv_lines.clear()


def _arm_timeout(rid, seconds):
    global search_timer

    def _t():
        global searching, pondering, current_id, discard, engine_ready
        with lock:
            if current_id != rid:
                return
            _cancel_timers()
            if send_uci('stop'):
                discard += 1
            searching = pondering = False
            current_id = None
            multipv_lines.clear()
            engine_ready = False        # next request restarts the engine to be safe
        log.warning(f'search timeout id={rid}')
        emit(rid, error='engine timeout')

    search_timer = threading.Timer(seconds, _t)
    search_timer.daemon = True
    search_timer.start()


def do_search(fen, movetime, rid, multipv=1):
    global searching, pondering, current_id, current_fen, current_multipv
    with lock:
        supersede_current()
        target = max(1, min(int(multipv), 10))
        if target != current_multipv:
            send_uci(f'setoption name MultiPV value {target}')
            current_multipv = target
        current_id = rid
        current_fen = fen
        searching = True
        pondering = False
        log.info(f'search id={rid} movetime={movetime} multipv={target} fen={fen}')
        if not (send_uci(f'position fen {fen}') and send_uci(f'go movetime {movetime}')):
            _reset_search_state()
            emit(rid, error='engine unavailable')
            return
        _arm_timeout(rid, movetime / 1000.0 + 5.0)


def do_ponder(fen, move):
    global searching, pondering, current_id, current_fen, current_multipv
    with lock:
        supersede_current()
        if current_multipv != 1:
            send_uci('setoption name MultiPV value 1')
            current_multipv = 1
        current_id = None
        current_fen = f'{fen} moves {move}' if move else fen
        searching = False
        pondering = True
        log.info(f'ponder fen={fen} move={move}')
        cmd = f'position fen {fen} moves {move}' if move else f'position fen {fen}'
        if not (send_uci(cmd) and send_uci('go ponder')):
            _reset_search_state()


def do_ponderhit(rid, movetime):
    global searching, pondering, current_id, stop_timer
    with lock:
        if not pondering:
            emit(rid, error='not pondering')
            return
        pondering = False
        searching = True
        current_id = rid
        multipv_lines.clear()
        send_uci('ponderhit')

        # `go ponder` has no time limit, so finish it ourselves; the engine then answers with bestmove.
        def _finish():
            with lock:
                if current_id == rid and searching:
                    send_uci('stop')

        stop_timer = threading.Timer(movetime / 1000.0, _finish)
        stop_timer.daemon = True
        stop_timer.start()
        _arm_timeout(rid, movetime / 1000.0 + 5.0)


# ----------------------------------------------------------------------------- message handling
def handle_message(msg):
    global THREADS, HASH_MB
    t = msg.get('type')
    rid = msg.get('id')
    if t == 'ping':
        emit(rid, pong=True, ready=engine_ready)
        return
    if t == 'stop':
        with lock:
            supersede_current()
        return
    if t == 'config':
        try:
            nt = max(1, min(int(msg.get('threads', 1)), 128))
            nh = max(1, min(int(msg.get('hash', 64)), 16384))
        except Exception:
            nt, nh = THREADS, HASH_MB
        changed = (nt != THREADS or nh != HASH_MB)
        THREADS, HASH_MB = nt, nh
        config_evt.set()
        if changed and engine is not None:
            log.info(f'config changed -> threads={nt} hash={nh}, restarting engine')
            start_engine()
        else:
            ensure_engine()
        emit(rid, ok=True)
        return
    if t not in ('ponder', 'ponderhit', 'analyze', 'analyzeMultiPV'):
        emit(rid, error='unknown message type')
        return
    if not config_evt.is_set():
        config_evt.wait(timeout=1.0)    # let the extension's settings arrive before the first start
    if t == 'ponderhit':
        if not ensure_engine():
            emit(rid, error='engine unavailable'); return
        do_ponderhit(rid, clamp_movetime(msg.get('movetime', 800)))
        return

    fen, note = prepare_fen(msg.get('fen'))
    if fen is None:
        log.warning(f'rejected position ({note}): {msg.get("fen")!r}')
        emit(rid, error=f'illegal position: {note}')
        return
    if note:
        log.info(f'position repaired: {note}: {msg.get("fen")!r} -> {fen!r}')
    if crash_counts.get(fen, 0) >= 2:      # killed the engine twice: stop feeding it this position
        emit(rid, error='this position crashed the engine twice')
        return
    if not ensure_engine():
        emit(rid, error='engine unavailable')
        return
    if t == 'ponder':
        move = validate_move(msg.get('move'))
        if move and not ponder_move_plausible(fen, move):
            log.info(f'ponder skipped, implausible move {move} for {fen}')
            return
        if crash_counts.get(f'{fen} moves {move}', 0) >= 2:
            return
        do_ponder(fen, move)
        return
    movetime = clamp_movetime(msg.get('movetime', 800))
    if t == 'analyze':
        do_search(fen, movetime, rid, multipv=1)
    else:
        try:
            mpv = int(msg.get('multipv', 3))
        except Exception:
            mpv = 3
        do_search(fen, movetime, rid, multipv=mpv)


def main():
    global is_running, engine
    is_running = True
    log.info(f'bridge v2 starting pid={PID} engine={ENGINE_PATH} exists={os.path.exists(ENGINE_PATH)}')
    if STDIN is None or STDOUT is None:
        return
    try:
        while is_running:
            msg = read_stdin()
            if msg is EOF:
                break
            try:
                handle_message(msg)
            except Exception as e:
                log.exception(f'handle_message: {e}')
    finally:
        is_running = False
        with lock:
            e = engine
            engine = None
            _cancel_timers()
        if e is not None:
            _shutdown_proc(e, 'main-exit')


if __name__ == '__main__':
    main()
