// Design rule from the UI spec: font weight 800 is for big stat numbers only. Run: npm run check:design
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'apps', 'client');
const ALLOWED_KEYS = new Set(['statValue', 'countBig', 'shiftVal', 'totalValue', 'totalVal', 'countNum', 'barTotal']);
const bad = [];

function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p);
    else if (f.name.endsWith('.tsx')) check(p);
  }
}

function check(file) {
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!/fontWeight:\s*'(800|900)'/.test(line)) return;
    const key = (line.match(/^\s*([A-Za-z0-9_]+):\s*\{/) || [])[1];
    if (!ALLOWED_KEYS.has(key)) bad.push(`${path.relative(ROOT, file)}:${i + 1}  ${line.trim().slice(0, 90)}`);
  });
}

['app', 'components', 'views'].forEach((d) => walk(path.join(ROOT, d)));
if (bad.length) {
  console.error('Font weight 800/900 is reserved for big stat numbers. Use 700 (titles), 600 (card titles, buttons), 500 (labels):\n' + bad.join('\n'));
  process.exit(1);
}
console.log('design check ok: weight 800 only on stat numbers');
