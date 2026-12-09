# CortexChess

A lightning-fast, self-healing Native Messaging bridge that connects Lichess and Chess.com directly to your local Stockfish engine. 

This browser extension bypasses web limitations to run a full local Stockfish binary, providing instant best moves, Polyglot opening book support, and deep tactical analysis.

## ✨ Features
- **Native Speed:** Runs `stockfish.exe` directly on your OS via a Python bridge.
- **Self-Healing Engine:** If Windows or Antivirus kills the engine, the bridge instantly detects it and restarts it in milliseconds.
- **Smart Safe Mode:** If the engine crashes repeatedly, it automatically lowers Threads and Hash to stabilize itself.
- **Ponder Support:** Calculates the opponent's best reply while you wait, hitting `ponderhit` instantly when they move.
- **Polyglot Opening Book:** Reads `.bin` books instantly without using CPU.
- **Custom Log Window:** A built-in UI to see exactly what the engine and bridge are doing in real-time.

---

## 📂 Project Structure (File Tree)

Everything lives in a single folder. This makes it incredibly easy to zip, move, or back up. 

Create a folder (e.g., `C:\CortexChess\`) and ensure your files are organized exactly like this:

```text
📁 C:\CortexChess\
├── 📁 engine\
│   └── 📄 gm2001.bin              <-- (Your Polyglot opening book)
├── 📄 background.js
├── 📄 bridge.exe                  <-- (Compiled from bridge.py)
├── 📄 bridge.py                   <-- (The Python source code)
├── 📄 com.chess.helper.bridge.json
├── 📄 content.js
├── 📄 logger.html
├── 📄 logger.js
├── 📄 manifest.json
├── 📄 nn-1a298aa575a0.nnue        <-- (The NNUE neural network)
├── 📄 popup.html
├── 📄 popup.js
└── 📄 stockfish.exe               <-- (The engine)
```
🛠️ Prerequisites
Windows OS (Tested on Windows 11)

Python 3.10+ installed

Brave Browser or Google Chrome

🚀 Installation Guide
Step 1: Setup the Folder & Download Files
Create a single folder at C:\CortexChess\ and place all the source files from this repository inside it.

Download the required engine files and place them in the same folder:

Stockfish: Download the latest version from stockfishchess.org/download.in the folder you download will be a file named something like stockfish-windows-x86-64-universal.exe rename it to stockfish.exe and place it in the main folder C:\CortexChess\

NNUE Network: Download nn-1a298aa575a0.nnue from https://github.com/official-stockfish/networks/blob/master/nn-1a298aa575a0.nnue and place into the main folder too(into C:\CortexChess\)

Polyglot opening Book: Download gm2001.bin from [gmcheems-org GitHub](https://github.com/gmcheems-org/free-opening-books/blob/main/books/bin/gm2001.bin) and place it in the engine folder.

Create a folder named engine inside C:\CortexChess\ and place your opening book there:

Polyglot Book: Download gm2001.bin from gmcheems-org GitHub and place it in the engine folder.

Step 2: Configure the Native Host JSON
Open com.chess.helper.bridge.json (in your main folder) and verify the paths. You must replace YOUR_EXTENSION_ID_HERE with your actual Extension ID after you load the extension in Step 5.
```text
json
{
  "name": "com.chess.helper.bridge",
  "description": "Native Stockfish Bridge",
  "path": "C:\\CortexChess\\bridge.exe",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://YOUR_EXTENSION_ID_HERE/"
  ]
}
```
Step 3: Register the Native Host (Windows Registry)
Chrome and Brave block native messaging hosts by default unless explicitly allowed.

Open Notepad.

Paste the following code into it:

```text
Windows Registry Editor Version 5.00

[HKEY_CURRENT_USER\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\com.chess.helper.bridge]
@="C:\\CortexChess\\com.chess.helper.bridge.json"

[HKEY_CURRENT_USER\Software\Google\Chrome\NativeMessagingHosts\com.chess.helper.bridge]
@="C:\\CortexChess\\com.chess.helper.bridge.json"
```
Save the file as fix.reg inside C:\CortexChess\.

Double-click fix.reg and click Yes to add it to your registry.

Step 4: Build the Python Bridge
Open Command Prompt (cmd) and install PyInstaller:
```text
pip install pyinstaller
```
Navigate to your C:\CortexChess\ folder and compile the Python script:
```text
python -m PyInstaller --onefile --noconsole --name bridge --clean bridge.py
```
Copy the newly generated bridge.exe from the dist folder and move it into your main C:\CortexChess\ folder (next to bridge.py and stockfish.exe).

Step 5: Load the Extension
Open Brave (brave://extensions) or Chrome (chrome://extensions).

Enable Developer Mode in the top right corner.

Click Load unpacked and select your main C:\CortexChess\ folder.

Copy the Extension ID that appears on the screen.

Go back to C:\CortexChess\com.chess.helper.bridge.json, paste your Extension ID into the allowed_origins section, and save the file.

Restart your browser so it picks up the new JSON configuration.

🔧 Troubleshooting & Logs
If the engine isn't connecting or calculating moves, check the following logs:

bridge.log: Shows native host connection, Python errors, and engine restarts.

stockfish.err.log: Shows Stockfish engine crashes or UCI communication errors.

Extension Console: Right-click the extension popup and select Open Log Console. This shows real-time browser-to-engine communication (Book loads, Ponder hits, etc.).
