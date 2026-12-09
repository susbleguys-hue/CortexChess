document.addEventListener('DOMContentLoaded', () => {
  const ids = ['auto', 'ponder', 'brilliantMode', 'arrowSpeed', 'movetime', 'threads', 'hash'];
  chrome.storage.local.get({ auto: false, ponder: false, brilliantMode: false, arrowSpeed: 2, movetime: 800, threads: 1, hash: 64 }, (v) => {
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!v[id];
      else el.value = v[id];
    });
  });
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    // number boxes save on 'change' (Enter / blur) and are clamped: saving on every keystroke made the
    // bridge restart Stockfish for each digit typed (4 -> 40 -> 409 -> 4096)
    el.addEventListener(el.type === 'number' ? 'change' : 'input', () => {
      let val = el.type === 'checkbox' ? el.checked : parseInt(el.value, 10) || 0;
      if (el.type === 'number') {
        const lo = el.min !== '' ? Number(el.min) : -Infinity, hi = el.max !== '' ? Number(el.max) : Infinity;
        val = Math.max(lo, Math.min(hi, val));
        el.value = val;
      }
      chrome.storage.local.set({ [id]: val });
      if (id === 'movetime' || id === 'threads') {
         chrome.storage.local.get(['movetime', 'threads'], (current) => {
             if (current.movetime <= 100 && current.threads > 1) {
                 console.warn("⚠️ LOW MOVETIME: Using more than 1 thread for <100ms searches adds delay.");
             }
         });
      }
    });
  });
  const dot = document.getElementById('statusDot');
  function checkStatus() {
    chrome.runtime.sendMessage({ type: 'bg:status' }, (r) => {
      if (chrome.runtime.lastError || !r) { dot.className = 'dot err'; return; }
      if (r.ready) dot.className = 'dot ok';
      else dot.className = 'dot warn';
    });
  }
  checkStatus();
  setInterval(checkStatus, 1000);
  document.getElementById('suggest').addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        const btn = document.getElementById('suggest');
        btn.innerText = "Thinking...";
        const done = (res) => {
          void chrome.runtime.lastError;
          if (res && res.error) {            // show the reason instead of silently closing
            btn.innerText = res.error;
            setTimeout(() => { btn.innerText = 'Suggest Now (Alt+S)'; }, 3000);
          } else { window.close(); }
        };
        chrome.tabs.sendMessage(tabs[0].id, { type: 'suggest-now' }, (res) => {
          if (chrome.runtime.lastError || !res) {
            chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, files: ['content.js'] }, () => {
              void chrome.runtime.lastError;
              chrome.tabs.sendMessage(tabs[0].id, { type: 'suggest-now' }, done);
            });
          } else { done(res); }
        });
      }
    });
  });
  document.getElementById('openLogs').addEventListener('click', () => {
    chrome.windows.create({ url: 'logger.html', type: 'popup', width: 600, height: 500 });
  });
});
