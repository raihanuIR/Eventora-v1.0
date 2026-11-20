// Builds the Windows installer from a standalone staging folder.
//
// Running electron-builder inside an npm workspace makes it run "npm install --production"
// against the whole monorepo, which prunes the shared node_modules (it even deletes
// electron). Packaging from a separate folder avoids that.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'apps', 'desktop');
const stage = path.join(root, '.desktop-stage');

if (!fs.existsSync(path.join(src, 'web-dist', 'index.html'))) {
  console.error('apps/desktop/web-dist is missing. Run "npm run build:web" first.');
  process.exit(1);
}

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
for (const f of ['main.js', 'preload.js', 'offline.html', 'run.js', 'package.json']) {
  fs.copyFileSync(path.join(src, f), path.join(stage, f));
}
fs.cpSync(path.join(src, 'web-dist'), path.join(stage, 'web-dist'), { recursive: true });
fs.cpSync(path.join(src, 'build'), path.join(stage, 'build'), { recursive: true });

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const run = (cmd) => {
  const r = spawnSync(cmd, { cwd: stage, stdio: 'inherit', shell: true, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const publishMode = process.env.EVENTORA_PUBLISH || 'never';
run('npm install --no-audit --no-fund');
run(`npx electron-builder --win nsis --publish ${publishMode}`);

fs.rmSync(path.join(src, 'release'), { recursive: true, force: true });
fs.cpSync(path.join(stage, 'release'), path.join(src, 'release'), { recursive: true });
fs.rmSync(stage, { recursive: true, force: true });
console.log('\nInstaller written to apps/desktop/release/');
