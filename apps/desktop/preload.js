const { contextBridge, ipcRenderer } = require('electron');

// Lets the web app know it is running inside the desktop shell, and lets the native menu navigate inside the app (no page reload).
contextBridge.exposeInMainWorld('eventoraDesktop', {
  isDesktop: true,
  platform: process.platform,
  onNavigate: (cb) => {
    const handler = (_e, path) => cb(path);
    ipcRenderer.on('navigate', handler);
    return () => ipcRenderer.removeListener('navigate', handler);
  },
});
