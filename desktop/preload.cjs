const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('LongclawDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  version: '1.3.0',
  minimize: () => ipcRenderer.send('longclaw:minimize'),
  toggleMaximize: () => ipcRenderer.send('longclaw:toggle-maximize'),
  openAction: (action) => ipcRenderer.send('longclaw:open-action', String(action || 'new')),
});
