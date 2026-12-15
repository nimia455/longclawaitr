# Longclaw Desktop App (Windows · macOS · Linux)

Native **Electron 34** desktop application for **Longclaw 1.3** (`app.longclaw.desktop`).

## Included Desktop Features
- **Global Quick-Summon Shortcut**: Press `Ctrl+Shift+L` (Windows/Linux) or `Cmd+Shift+L` (macOS) from anywhere to show or hide Longclaw instantly.
- **System Tray & Background Keep-Alive**: Stays quietly in your taskbar/menu bar with instant shortcuts to New Chat, Voice Companion, and UltraCode 1.1.
- **Windows Jump List**: Right-click the taskbar icon on Windows for quick-launch tasks.
- **Voice Companion & OAuth Ready**: Automatically handles microphone permissions and opens external links cleanly.
- **Offline Fallback**: Clean monochrome offline screen matching your OS light/dark theme.

## Quick Start (Run on PC)
```bash
npm install
npm start
```

## Build Native PC Installers
- **Windows Setup (`.exe` NSIS + Portable `.exe`)**:
  - Double-click `install-windows.bat`, or run:
  ```bash
  npm install
  npm run build:win
  ```
- **macOS Universal Installer (`.dmg`)**:
  ```bash
  npm install
  npm run build:mac
  ```
- **Linux (`.AppImage` & `.deb`)**:
  ```bash
  npm install
  npm run build:linux
  ```

Outputs are generated inside `dist-installers/`.
