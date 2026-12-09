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
Step 3: Register the Native Host (Windows Registry)
Open Notepad, paste the following, and save it as fix.reg. Double-click it to add it to your registry:

registry
Windows Registry Editor Version 5.00

[HKEY_CURRENT_USER\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\com.chess.helper.bridge]
@="C:\\StockfishBridge\\com.chess.helper.bridge.json"

[HKEY_CURRENT_USER\Software\Google\Chrome\NativeMessagingHosts\com.chess.helper.bridge]
@="C:\\StockfishBridge\\com.chess.helper.bridge.json"
Step 4: Build the Python Bridge
Install PyInstaller: pip install pyinstaller

In the folder containing bridge.py, run:

bat
python -m PyInstaller --onefile --noconsole --name bridge --clean bridge.py
Copy the generated bridge.exe from the dist folder into C:\StockfishBridge\.

Step 5: Load the Extension
Open Brave or Chrome and go to brave://extensions or chrome://extensions.

Enable Developer Mode (top right).

Click Load unpacked and select the C:\ChessExtension folder.

Copy your new Extension ID and update the JSON file from Step 2 if you haven't already.

🔧 Troubleshooting
If the engine isn't connecting, check the logs:

C:\StockfishBridge\bridge.log (Shows native host connection and Python errors)

C:\StockfishBridge\stockfish.err.log (Shows Stockfish engine crashes)

Open the extension popup and click Open Log Console to see real-time browser-to-engine communication.
