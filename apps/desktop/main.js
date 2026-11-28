const { app, BrowserWindow, dialog, ipcMain, Menu, shell, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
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
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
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
      additionalArguments: [`--eventora-version=${app.getVersion()}`], // read by preload.js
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
      { label: 'Check for updates…', click: () => triggerUpdateCheck(true) },
      { label: 'About Eventora', click: () => mainWindow.webContents.send('navigate', '/about') },
    ] },
  ]));
  if (state.maximized) mainWindow.maximize();
  mainWindow.once('ready-to-show', () => mainWindow.show());
  ['resize', 'move', 'close'].forEach((e) => mainWindow.on(e, () => saveState(mainWindow)));

  // External links open in the default browser, except Google OAuth sign-in popups.
  const appOrigin = DEV_URL ? new URL(DEV_URL).origin : 'http://127.0.0.1';
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url.startsWith('https://accounts.google.com/')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 640,
          autoHideMenuBar: true,
          titleBarStyle: 'default',
        },
      };
    }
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

// ---- native print preview + exact 80mm / A4 PDF export ----------------------
ipcMain.handle('print-html', async (_event, { html, format }) => {
  const isCounter = format === 'counter';
  const isLandscape = format === 'a4-landscape';
  const toolbar = `
    <div class="ev-toolbar">
      <span style="font-weight:800;font-size:13px;color:#fff;">Eventora · ${isCounter ? '80mm Counter Ticket' : isLandscape ? 'A4 Certificate' : 'A4 E-Ticket'}</span>
      <div style="display:flex;gap:8px;">
        <button onclick="window.eventoraDesktop.nativePrint()" style="background:#e11d48;color:#fff;border:none;border-radius:7px;padding:6px 14px;font-weight:700;font-size:12px;cursor:pointer;">Print</button>
        <button id="savePdfBtn" onclick="savePdf()" style="background:#27272a;color:#fff;border:1px solid #3f3f46;border-radius:7px;padding:6px 12px;font-weight:700;font-size:12px;cursor:pointer;">Save ${isCounter ? '80mm' : 'A4'} PDF</button>
      </div>
    </div>
    <style>
      .ev-toolbar { position:sticky; top:0; z-index:99; display:flex; align-items:center; justify-content:space-between; background:#0f0f12; padding:10px 14px; border-bottom:1px solid #27272a; font-family:Inter,system-ui,sans-serif; }
      .ev-stage { padding: 16px; background: #f4f4f6; min-height: calc(100vh - 50px); }
      @media print { .ev-toolbar { display:none !important; } .ev-stage { padding:0 !important; background:#fff !important; min-height:auto !important; } }
    </style>
    <script>
      async function savePdf() {
        const b = document.getElementById('savePdfBtn');
        b.textContent = 'Saving…';
        try { await window.eventoraDesktop.savePrintPdf('${isCounter ? 'counter' : isLandscape ? 'a4-landscape' : 'a4'}'); } finally { b.textContent = 'Save ${isCounter ? '80mm' : 'A4'} PDF'; }
      }
    </script>
  `;
  const wrapped = html.replace('<body>', `<body>${toolbar}<div class="ev-stage">`).replace('</body>', '</div></body>');
  const tmpFile = path.join(os.tmpdir(), `eventora-ticket-${Date.now()}.html`);
  fs.writeFileSync(tmpFile, wrapped, 'utf8');

  const printWin = new BrowserWindow({
    parent: mainWindow || undefined,
    width: isCounter ? 390 : isLandscape ? 1240 : 880,
    height: isCounter ? 720 : isLandscape ? 860 : 940,
    title: isCounter ? 'Eventora — Print Counter Ticket (80mm)' : isLandscape ? 'Eventora — Print Certificate' : 'Eventora — Print A4 Ticket',
    backgroundColor: '#f4f4f6',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  printWin.on('closed', () => { try { fs.unlinkSync(tmpFile); } catch {} });
  await printWin.loadFile(tmpFile);
  return { ok: true };
});

ipcMain.handle('native-print', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return { ok: false };
  return new Promise((resolve) => {
    win.webContents.print({ silent: false, printBackground: true }, (ok, err) => resolve({ ok, error: err || null }));
  });
});

ipcMain.handle('save-print-pdf', async (event, format) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return { ok: false };
  const isCounter = format === 'counter';
  const isLandscape = format === 'a4-landscape';
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Save Eventora PDF',
    defaultPath: path.join(app.getPath('downloads'), isCounter ? 'eventora-counter-ticket.pdf' : isLandscape ? 'eventora-certificate.pdf' : 'eventora-ticket-a4.pdf'),
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return { ok: false };
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    pageSize: isCounter ? { width: 3.15, height: 6.3 } : 'A4',
    landscape: isLandscape,
  });
  fs.writeFileSync(filePath, pdf);
  shell.openPath(filePath);
  return { ok: true, filePath };
});

let updaterInstance = null;
let lastCheckManual = false;
function sendUpdate(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', payload);
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('update-available', (info) => sendUpdate({ status: 'available', version: info?.version }));
    autoUpdater.on('download-progress', (p) => sendUpdate({ status: 'progress', percent: p?.percent ?? 0 }));
    autoUpdater.on('update-downloaded', (info) => sendUpdate({ status: 'downloaded', version: info?.version }));
    autoUpdater.on('error', (err) => {
      console.error('autoUpdater error:', err);
      if (lastCheckManual) {
        sendUpdate({ status: 'error', message: 'Could not check for updates right now.' });
      }
    });

    updaterInstance = autoUpdater;
  } catch (e) {
    console.error('autoUpdater init failed', e);
  }
}

async function triggerUpdateCheck(manual = false) {
  lastCheckManual = manual;
  if (!updaterInstance) {
    if (manual && mainWindow) {
      dialog.showMessageBox(mainWindow, { type: 'info', title: 'Updates', message: 'Auto-updates are active in the installed Windows app.' });
    }
    return { ok: false };
  }
  try {
    const res = await updaterInstance.checkForUpdates();
    if (manual && (!res || !res.updateInfo || res.updateInfo.version === app.getVersion()) && mainWindow) {
      dialog.showMessageBox(mainWindow, { type: 'info', title: 'Eventora is up to date', message: `You are running the latest version (v${app.getVersion()}).` });
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

ipcMain.handle('update:check', () => triggerUpdateCheck(false));
ipcMain.handle('update:download', async () => {
  if (!updaterInstance) return { ok: false };
  await updaterInstance.downloadUpdate();
  return { ok: true };
});
ipcMain.handle('update:install', () => {
  if (updaterInstance) updaterInstance.quitAndInstall(false, true);
  return { ok: true };
});

// ---- Desktop Google Sign-In via system browser + one-shot localhost callback ----
ipcMain.handle('auth:google', async (_event, apiBase) => {
  const base = String(apiBase || 'https://eventora-bd.eastasia.cloudapp.azure.com').replace(/\/$/, '');
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { cbServer.close(); } catch {}
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
      resolve(result);
    };

    const cbServer = http.createServer((req, res) => {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      if (u.pathname !== '/__google_cb') {
        res.writeHead(404);
        return res.end();
      }
      const token = u.searchParams.get('access_token');
      const err = u.searchParams.get('error');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        token
          ? '<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:Segoe UI,sans-serif;text-align:center"><div><h2>Signed in to Eventora!</h2><p style="color:#a1a1aa">You can close this browser tab and return to the Eventora app.</p><script>setTimeout(()=>window.close(),1200)</script></div></body></html>'
          : '<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:Segoe UI,sans-serif;text-align:center"><div><h2>Sign-in cancelled</h2><p style="color:#a1a1aa">You can close this tab and try again in Eventora.</p></div></body></html>'
      );
      finish(token ? { access_token: token } : { error: err || 'cancelled' });
    });

    const timer = setTimeout(() => finish({ error: 'Google Sign-In timed out. Please try again.' }), 180000);

    cbServer.listen(0, '127.0.0.1', () => {
      const port = cbServer.address().port;
      shell.openExternal(`${base}/api/auth/google/mobile-start?desktop_port=${port}`);
    });
  });
});

app.whenReady().then(async () => {
  await createWindow();
  setupAutoUpdater();
  if (app.isPackaged) {
    setTimeout(() => triggerUpdateCheck(false), 5000);
  }
});

app.on('window-all-closed', () => app.quit());
