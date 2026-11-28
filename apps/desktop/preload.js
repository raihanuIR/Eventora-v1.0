const { contextBridge, ipcRenderer } = require('electron');

// Lets the web app know it is running inside the desktop shell, and lets the native menu navigate inside the app (no page reload).
contextBridge.exposeInMainWorld('eventoraDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: process.argv.find((a) => a.startsWith('--eventora-version='))?.split('=')[1],
  onNavigate: (cb) => {
    const handler = (_e, path) => cb(path);
    ipcRenderer.on('navigate', handler);
    return () => ipcRenderer.removeListener('navigate', handler);
  },
  printHtml: (html, format) => ipcRenderer.invoke('print-html', { html, format }),
  nativePrint: () => ipcRenderer.invoke('native-print'),
  savePrintPdf: (format) => ipcRenderer.invoke('save-print-pdf', format),
  onUpdateStatus: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on('update-status', handler);
    return () => ipcRenderer.removeListener('update-status', handler);
  },
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  startGoogleSignIn: (apiBase) => ipcRenderer.invoke('auth:google', apiBase),
});
