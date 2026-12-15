const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  session,
  shell,
} = require('electron');
const fs = require('fs');
const path = require('path');

function loadConfig() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.appUrl === 'string' && /^https?:\/\//i.test(parsed.appUrl)) {
      return parsed.appUrl.replace(/\/+$/, '');
    }
  } catch {
    // Fallback to default URL
  }
  return (process.env.LONGCLAW_APP_URL || 'https://longclaw.vercel.app').replace(/\/+$/, '');
}

const APP_BASE_URL = loadConfig();
const APP_HOST = (() => {
  try {
    return new URL(APP_BASE_URL).host.toLowerCase();
  } catch {
    return 'longclaw.vercel.app';
  }
})();

let mainWindow = null;
let tray = null;
let isQuitting = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const deepLink = argv.find((arg) => arg.startsWith('longclaw://'));
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      if (deepLink) {
        navigateFromDeepLink(deepLink);
      }
    }
  });
}

function getIconPath() {
  const localIcon = path.join(__dirname, 'icon.png');
  return fs.existsSync(localIcon) ? localIcon : undefined;
}

function buildAppUrl(action) {
  const base = `${APP_BASE_URL}/app?source=pc_desktop`;
  if (action && ['new', 'voice', 'ultracode'].includes(action)) {
    return `${base}&action=${encodeURIComponent(action)}`;
  }
  return base;
}

function navigateFromDeepLink(urlString) {
  if (!mainWindow) return;
  try {
    const parsed = new URL(urlString);
    const action = parsed.searchParams.get('action');
    mainWindow.loadURL(buildAppUrl(action));
  } catch {
    mainWindow.loadURL(buildAppUrl());
  }
}

function isAllowedInAppUrl(targetUrl) {
  try {
    const u = new URL(targetUrl);
    const h = u.host.toLowerCase();
    return (
      h === APP_HOST ||
      h.endsWith('.longclaw.vercel.app') ||
      h.endsWith('.firebaseapp.com') ||
      h.endsWith('.web.app') ||
      h === 'accounts.google.com' ||
      h === 'github.com'
    );
  } catch {
    return false;
  }
}

function createOfflineHtml() {
  const dark = nativeTheme.shouldUseDarkColors;
  const bg = dark ? '#000000' : '#FFFFFF';
  const fg = dark ? '#F5F5F5' : '#0A0A0A';
  const mut = dark ? '#A3A3A3' : '#666666';
  return (
    'data:text/html;charset=utf-8,' +
    encodeURIComponent(`<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:${bg};color:${fg};font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:32px;">
      <div style="max-width:380px;">
        <h2 style="font-size:20px;font-weight:600;margin:0 0 8px;">Longclaw is offline</h2>
        <p style="font-size:14px;color:${mut};line-height:1.6;margin:0 0 22px;">Check your internet connection and reload to continue using Longclaw 1.3.</p>
        <button onclick="window.location.href='${buildAppUrl()}'" style="padding:10px 20px;border-radius:10px;border:1px solid ${mut};background:${fg};color:${bg};font-size:13px;font-weight:500;cursor:pointer;">Try again</button>
      </div>
    </body></html>`)
  );
}

function createWindow(initialAction) {
  const iconPath = getIconPath();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 860,
    minHeight: 600,
    title: 'Longclaw',
    icon: iconPath,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#000000' : '#FFFFFF',
    autoHideMenuBar: process.platform !== 'darwin',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  // Grant microphone/media permissions for Longclaw Voice Companion
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    try {
      const originHost = new URL(webContents.getURL()).host.toLowerCase();
      if (originHost === APP_HOST && ['media', 'audioCapture', 'clipboard-sanitized-write'].includes(permission)) {
        return callback(true);
      }
    } catch {
      // ignore
    }
    callback(false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedInAppUrl(url) && /accounts\.google\.com|firebaseapp\.com|github\.com/i.test(url)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedInAppUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, _url, isMainFrame) => {
    if (isMainFrame && errorCode !== -3) {
      mainWindow.loadURL(createOfflineHtml());
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.loadURL(buildAppUrl(initialAction));
}

function setupMenu() {
  const template = [
    {
      label: 'Longclaw',
      submenu: [
        {
          label: 'New Chat',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindow?.loadURL(buildAppUrl('new')),
        },
        {
          label: 'Voice Companion',
          accelerator: 'CmdOrCtrl+Shift+V',
          click: () => mainWindow?.loadURL(buildAppUrl('voice')),
        },
        {
          label: 'UltraCode 1.1',
          accelerator: 'CmdOrCtrl+Shift+U',
          click: () => mainWindow?.loadURL(buildAppUrl('ultracode')),
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        {
          label: 'Quit Longclaw',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupTray() {
  const iconPath = getIconPath();
  if (!iconPath) return;
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
    tray = new Tray(img);
    tray.setToolTip('Longclaw 1.3 (Ctrl+Shift+L)');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: 'Open Longclaw',
          click: () => {
            mainWindow?.show();
            mainWindow?.focus();
          },
        },
        {
          label: 'New Chat',
          click: () => {
            mainWindow?.show();
            mainWindow?.loadURL(buildAppUrl('new'));
          },
        },
        {
          label: 'Voice Companion',
          click: () => {
            mainWindow?.show();
            mainWindow?.loadURL(buildAppUrl('voice'));
          },
        },
        {
          label: 'UltraCode 1.1',
          click: () => {
            mainWindow?.show();
            mainWindow?.loadURL(buildAppUrl('ultracode'));
          },
        },
        { type: 'separator' },
        {
          label: 'Quit',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ])
    );
    tray.on('click', () => {
      if (!mainWindow) return;
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
      }
    });
  } catch {
    tray = null;
  }
}

function setupWindowsJumpList() {
  if (process.platform !== 'win32') return;
  try {
    app.setUserTasks([
      {
        program: process.execPath,
        arguments: 'longclaw://app?action=new',
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'New Chat',
        description: 'Start a fresh Longclaw 1.3 chat',
      },
      {
        program: process.execPath,
        arguments: 'longclaw://app?action=voice',
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'Voice Companion',
        description: 'Launch Longclaw Voice Companion',
      },
      {
        program: process.execPath,
        arguments: 'longclaw://app?action=ultracode',
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'UltraCode 1.1',
        description: 'Open LongClaw UltraCode 1.1 for coding',
      },
    ]);
  } catch {
    // ignore on restricted environments
  }
}

ipcMain.on('longclaw:minimize', () => mainWindow?.minimize());
ipcMain.on('longclaw:toggle-maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('longclaw:open-action', (_event, action) => {
  mainWindow?.loadURL(buildAppUrl(action));
});

app.whenReady().then(() => {
  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('longclaw', process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient('longclaw');
  }

  setupMenu();
  setupWindowsJumpList();
  createWindow();
  setupTray();

  // Global quick-summon shortcut: Ctrl+Shift+L (Win/Linux) or Cmd+Shift+L (macOS)
  globalShortcut.register('CommandOrControl+Shift+L', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible() && mainWindow.isFocused()) {
      mainWindow.hide();
    } else {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
