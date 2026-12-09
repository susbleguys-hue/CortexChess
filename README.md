# PhantomGambit (or Native Chess Bridge)

A lightning-fast, self-healing Native Messaging bridge that connects Lichess and Chess.com directly to your local Stockfish engine. 

This extension bypasses browser limitations to run a full local Stockfish binary, providing instant best moves, Polyglot opening book support, and deep tactical analysis.

## ✨ Features
- **Native Speed:** Runs `stockfish.exe` directly on your OS via a Python bridge.
- **Self-Healing Engine:** If Windows or Antivirus kills the engine, the bridge instantly detects it and restarts it in milliseconds.
- **Smart Safe Mode:** If the engine crashes repeatedly, it automatically lowers Threads and Hash to stabilize itself.
- **Ponder Support:** Calculates the opponent's best reply while you wait, hitting `ponderhit` instantly when they move.
- **Polyglot Opening Book:** Reads `.bin` books (like `gm2001.bin`) instantly without using CPU.
- **Custom Log Window:** A built-in console UI to see exactly what the engine is thinking.

## 🛠️ Prerequisites
- Windows OS (Tested on Windows 11)
- Python 3.10+ installed
- [Stockfish Engine](https://stockfishchess.org/download/) (`stockfish.exe`)
- Stockfish NNUE file (e.g., `nn-1a298aa575a0.nnue`)
- A Polyglot opening book (e.g., `gm2001.bin`)

## 🚀 Installation Guide

### Step 1: Setup the Engine Folder
Create a folder at `C:\StockfishBridge\` and place the following files inside it:
- `stockfish.exe`
- `nn-1a298aa575a0.nnue` (The neural network)
- `engine/gm2001.bin` (Put the book in an `engine` subfolder)
- `com.chess.helper.bridge.json` (See config below)

### Step 2: Configure the Native Host JSON
Create `com.chess.helper.bridge.json` inside `C:\StockfishBridge\` and edit the extension ID to match yours:
```json
{
  "name": "com.chess.helper.bridge",
  "description": "Native Stockfish Bridge",
  "path": "C:\\StockfishBridge\\bridge.exe",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://YOUR_EXTENSION_ID_HERE/"
  ]
}
