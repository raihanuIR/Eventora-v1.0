// Takes screenshots of the built web app with Electron's Chromium.
//   node scripts/screenshot.js <outDir> <name:path:width:height[:role]> ...
// Needs apps/desktop/web-dist (npm run build:web) and the API on :4000 for pages with data.
const { spawn } = require('node:child_process');
const path = require('node:path');

if (!process.env.SHOT_CHILD) {
  const electron = require(path.join(__dirname, '..', 'node_modules', 'electron'));
  const env = { ...process.env, SHOT_CHILD: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  spawn(electron, [__filename, ...process.argv.slice(2)], { stdio: 'inherit', env }).on('exit', (c) => process.exit(c ?? 0));
  return;
}

const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const http = require('node:http');

const WEB = path.join(__dirname, '..', 'apps', 'desktop', 'web-dist');
const API = process.env.API_URL || 'http://localhost:4000';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.map': 'application/json' };
const out = path.resolve(process.argv[2]);
const jobs = process.argv.slice(3).map((a) => { const [name, p, w, h, role, scroll] = a.split(':'); return { name, p, w: +w, h: +h, role, scroll: +(scroll || 0) }; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() {
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      let f = path.join(WEB, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB, 'index.html');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    s.listen(0, '127.0.0.1', () => resolve(s.address().port));
  });
}

async function login(role) {
  const r = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${role}@eventora.test`, password: 'password123' }) });
  return r.json();
}

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  const port = await serve();
  for (const j of jobs) {
    const win = new BrowserWindow({ width: j.w, height: j.h, show: false, webPreferences: { offscreen: false, backgroundThrottling: false } });
    await win.loadURL(`http://127.0.0.1:${port}/`);
    if (j.role) {
      const { token, user } = await login(j.role);
      await win.webContents.executeJavaScript(`localStorage.setItem('token', ${JSON.stringify(token)}); localStorage.setItem('user', ${JSON.stringify(JSON.stringify(user))});`);
    } else {
      await win.webContents.executeJavaScript(`localStorage.clear()`);
    }
    await win.loadURL(`http://127.0.0.1:${port}${j.p}`);
    await sleep(3500);
    if (j.scroll) {
      await win.webContents.executeJavaScript(`(() => { const els = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 20 && ['auto','scroll'].includes(getComputedStyle(e).overflowY)); els.sort((a,b) => b.scrollHeight - a.scrollHeight); if (els[0]) els[0].scrollTop = ${j.scroll}; })()`);
      await sleep(1200);
    }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(out, `${j.name}.png`), img.toPNG());
    console.log('saved', j.name);
    win.destroy();
  }
  app.quit();
});
