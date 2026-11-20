const { app, BrowserWindow, Menu, shell, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

const DEV_URL = process.env.EVENTORA_DEV_URL; // e.g. http://localhost:8081
const WEB_DIR = path.join(__dirname, 'web-dist');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.map': 'application/json',
};

// ---- single instance -------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

// ---- remember window size / position ---------------------------------------
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');
function loadState() {
  try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return {}; }
}
function saveState(win) {
  if (win.isMinimized()) return;
  const maximized = win.isMaximized();
  const bounds = maximized ? loadState().bounds : win.getBounds();
  try { fs.writeFileSync(stateFile(), JSON.stringify({ bounds, maximized })); } catch {}
}

// ---- tiny static server for the exported Expo web build ---------------------
// (Expo uses absolute asset paths, which do not work under file://)
function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = path.normalize(path.join(WEB_DIR, urlPath));
      if (!file.startsWith(WEB_DIR)) { res.writeHead(403); return res.end(); }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = path.join(WEB_DIR, 'index.html'); // SPA fallback
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

let mainWindow;

async function createWindow() {
  const state = loadState();
  const display = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: state.bounds?.width ?? Math.min(1280, display.width),
    height: state.bounds?.height ?? Math.min(800, display.height),
    x: state.bounds?.x,
    y: state.bounds?.y,
    minWidth: 1024,
    minHeight: 700,
    title: 'Eventora',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#0f0f12',
    // Software-style window: our own title bar is drawn by the app, Windows adds the min/max/close buttons on top of it.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0f0f12', symbolColor: '#a1a1aa', height: 52 },
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Real application menu (hidden until Alt is pressed) so the usual shortcuts work.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Search…', accelerator: 'CmdOrCtrl+K', click: () => mainWindow.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'K', modifiers: ['control'] }) },
      { type: 'separator' },
      { role: 'quit', label: 'Exit' },
    ] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [
      { role: 'reload' }, { role: 'forceReload' }, { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
      { role: 'togglefullscreen' }, { role: 'toggleDevTools' },
    ] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] },
    { label: 'Help', submenu: [
      { label: 'How it works', click: () => mainWindow.webContents.send('navigate', '/how-it-works') },
      { label: 'FAQ', click: () => mainWindow.webContents.send('navigate', '/faq') },
      { label: 'Contact support', click: () => mainWindow.webContents.send('navigate', '/contact') },
      { type: 'separator' },
      { label: 'About Eventora', click: () => mainWindow.webContents.send('navigate', '/about') },
    ] },
  ]));
  if (state.maximized) mainWindow.maximize();
  mainWindow.once('ready-to-show', () => mainWindow.show());
  ['resize', 'move', 'close'].forEach((e) => mainWindow.on(e, () => saveState(mainWindow)));

  // External links open in the default browser (e.g. payment gateway pages).
  const appOrigin = DEV_URL ? new URL(DEV_URL).origin : 'http://127.0.0.1';
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(appOrigin)) { e.preventDefault(); shell.openExternal(url); }
  });

  // Friendly offline / load-failure screen (system needs internet).
  mainWindow.webContents.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) mainWindow.loadFile(path.join(__dirname, 'offline.html'));
  });

  if (DEV_URL) {
    await mainWindow.loadURL(DEV_URL);
  } else {
    const port = await startStaticServer();
    await mainWindow.loadURL(`http://127.0.0.1:${port}`);
  }
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  await createWindow();

  // Auto-update from GitHub Releases (only in the packaged app).
  if (app.isPackaged) {
    try {
      const { autoUpdater } = require('electron-updater');
      autoUpdater.checkForUpdatesAndNotify();
    } catch (e) { console.error('update check failed', e); }
  }
});

app.on('window-all-closed', () => app.quit());
