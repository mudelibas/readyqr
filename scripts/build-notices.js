'use strict';
// Collects the licence text of everything that ships inside the app.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const electronDir = path.join(root, 'node_modules', 'electron');
if (!fs.existsSync(path.join(electronDir, 'dist', 'LICENSES.chromium.html'))) {
  execFileSync(process.execPath, [path.join(electronDir, 'install.js')], { stdio: 'inherit' });
}

const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const dirs = Object.entries(lock.packages).filter(([p, info]) => p && !info.dev && !info.optional).map(([p]) => p);

const licenceFile = (dir) => fs.readdirSync(dir).find((f) => /licen[cs]e|copying/i.test(f) && fs.statSync(path.join(dir, f)).isFile());
const missing = [];
const entries = dirs.map((rel) => {
  const dir = path.join(root, rel);
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const file = licenceFile(dir);
  if (!file && !pkg.license) missing.push(pkg.name);
  const author = typeof pkg.author === 'object' ? pkg.author.name : pkg.author;
  return {
    title: `${pkg.name} ${pkg.version} (${pkg.license || 'see text'})`,
    text: file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : `Licensed under ${pkg.license}. Copyright ${author || pkg.name}.`,
    file: Boolean(file),
  };
});
if (missing.length) throw new Error(`No licence found for: ${missing.join(', ')}`);

const electron = JSON.parse(fs.readFileSync(path.join(electronDir, 'package.json'), 'utf8'));
entries.unshift({ title: `Electron ${electron.version} (MIT)`, text: fs.readFileSync(path.join(electronDir, 'LICENSE'), 'utf8').trim(), file: true });

const rule = '='.repeat(72);
const out = [
  'ReadyQR includes the third-party software below.',
  'Chromium and the libraries inside it are covered by LICENSES.chromium.html, in the same folder.',
  ...entries.map((e) => `${rule}\n${e.title}\n${rule}\n\n${e.text}`),
].join('\n\n').replace(/\r\n/g, '\n') + '\n';

const target = path.join(root, 'build', 'licenses');
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, 'THIRD-PARTY-NOTICES.txt'), out);
console.log(`${entries.length} notices written; without a licence file: ${entries.filter((e) => !e.file).map((e) => e.title).join(', ') || 'none'}`);
