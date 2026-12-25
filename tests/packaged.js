'use strict';
// Checks a finished package: node tests/packaged.js <program inside the package> [x86_64]
// x86_64 runs the Intel half of the universal Mac app under Rosetta, whose first start is slow.
const { spawn, spawnSync } = require('child_process');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const program = path.resolve(process.argv[2]);
const { version } = require('../package.json');
const port = 9300 + Math.floor(Math.random() * 600);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'readyqr-packaged-'));
fs.writeFileSync(path.join(profile, 'settings.json'), '{"language":"en"}'); // the checks below read English
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The licence texts must ship with the app.
const resources = process.platform === 'darwin' ? path.join(program, '../../Resources') : path.join(program, '../resources');
for (const f of ['LICENSE.txt', 'THIRD-PARTY-NOTICES.txt', 'LICENSES.chromium.html']) assert.ok(fs.statSync(path.join(resources, 'licenses', f)).size > 500, f);

// The program must not double as a Node runtime.
const asNode = spawnSync(program, ['-e', 'console.log("NODE-RAN")', `--user-data-dir=${profile}-node`], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, timeout: 4000, encoding: 'utf8' });
assert.ok(!String(asNode.stdout).includes('NODE-RAN'), 'ELECTRON_RUN_AS_NODE works');

const intel = process.argv[3] === 'x86_64';
const child = spawn(intel ? 'arch' : program, [...(intel ? ['-x86_64', program] : []), `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`], { stdio: 'ignore' });

async function connect() {
  for (let i = 0; i < (intel ? 480 : 60); i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page' && t.url.includes('index.html'));
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error('The app did not start.');
}

(async () => {
  const ws = new WebSocket(await connect());
  await new Promise((r) => { ws.onopen = r; });
  const waiting = new Map();
  let id = 0;
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (waiting.has(m.id)) waiting.get(m.id)(m.result); };
  const js = async (expression) => {
    const result = await new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true } })); });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
    return result.result.value;
  };
  // A slow start can still show the blank first document, so wait for the app's own form.
  const ready = "document.readyState === 'complete' && Boolean(document.getElementById('f_url')) && !document.querySelector('.loading')";
  for (let i = 0; i < 80 && !(await js(ready)); i++) await sleep(250);

  assert.equal(await js('readyqr.info().then((i) => i.version)'), version);
  await js("f_url.value = 'graymars.studio'; generate()");
  assert.match(await js('statusEl.textContent'), /^Ready · 1\d{3} × 1\d{3} px$/);
  await js(`document.querySelector('[data-mode="barcode"]').click(); f_barcode.value = 'READY-1'; generate()`);
  assert.match(await js('statusEl.textContent'), /^Ready/);
  assert.equal(await js("fetch('https://example.com').then(() => 'open', () => 'blocked')"), 'blocked');
  ws.close();
  console.log(`packaged: ok ${version} ${process.platform}`);
})().then(() => 0, (err) => { console.error('packaged: FAILED', err); return 1; })
  .then((code) => { child.kill(); process.exit(code); });
