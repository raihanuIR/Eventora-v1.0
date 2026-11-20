// Drives the built web app like a user: login -> click seats -> checkout -> pay -> confirmation.
//   node scripts/e2e-ui.js <outDir> <eventId>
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
const API = 'http://localhost:4000';
const out = path.resolve(process.argv[2]);
const eventId = process.argv[3] || '3';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.map': 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = () => new Promise((resolve) => {
  const s = http.createServer((req, res) => {
    let f = path.join(WEB, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  s.listen(0, '127.0.0.1', () => resolve(s.address().port));
});

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  const port = await server();
  const base = `http://127.0.0.1:${port}`;
  const win = new BrowserWindow({ width: 1360, height: 1000, show: false });
  const js = (code) => win.webContents.executeJavaScript(code);
  const shot = async (name) => { fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG()); console.log('saved', name); };
  const url = () => new URL(win.webContents.getURL()).pathname;
  const click = async (x, y) => {
    win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
    win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
  };
  const clickText = (text) => js(`(() => { const el = [...document.querySelectorAll('[role="button"],div,a')].filter(e => e.innerText && e.innerText.trim() === ${JSON.stringify(text)}).pop(); if (!el) return false; el.click(); return true; })()`);

  await win.loadURL(base + '/');
  const r = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'customer@eventora.test', password: 'password123' }) });
  const { token, user } = await r.json();
  await js(`localStorage.setItem('token', ${JSON.stringify(token)}); localStorage.setItem('user', ${JSON.stringify(JSON.stringify(user))});`);

  await win.loadURL(`${base}/events/${eventId}/seats`);
  await sleep(2500);

  // two seat rects from the first row of the map
  const rects = await js(`[...document.querySelectorAll('svg rect')].map(r => r.getBoundingClientRect()).filter(b => b.width > 20 && b.width < 60 && b.top > 0 && b.top < 900).map(b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))`);
  console.log('seat rects found:', rects.length);
  await click(Math.round(rects[0].x), Math.round(rects[0].y));
  await sleep(300);
  await click(Math.round(rects[1].x), Math.round(rects[1].y));
  await sleep(800);
  await shot('e2e-1-selected');

  console.log('click Continue:', await clickText('Continue to checkout'));
  await sleep(3000);
  console.log('url after continue:', url());
  await shot('e2e-2-checkout');

  const total = await js(`document.body.innerText.match(/Pay ৳[\\d,]+/)?.[0]`);
  console.log('pay button:', total);
  console.log('click Pay:', await clickText(total));
  await sleep(3500);
  console.log('url after pay:', url());
  await shot('e2e-3-confirmation');
  app.quit();
});
