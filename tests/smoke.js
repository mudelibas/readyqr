'use strict';
// Drives the real app: every QR type, every barcode, all three file formats,
// the About window, the menus and the security limits. Run with: npm run smoke
// OUT=<folder> keeps the saved codes and screenshots; THEME=dark|light picks the theme.
const { app, BrowserWindow, dialog, shell, Menu, nativeTheme } = require('electron');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const out = process.env.OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'readyqr-smoke-'));
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'readyqr-profile-'));
fs.writeFileSync(path.join(profile, 'settings.json'), '{"language":"en"}'); // the checks below read English
app.setPath('userData', profile);
const theme = process.env.THEME || 'light';
nativeTheme.themeSource = theme;

const opened = [];
shell.openExternal = async (url) => { opened.push(url); };
shell.openPath = async (p) => { opened.push(p); return fs.existsSync(p) ? '' : 'missing'; };
let nextFile = null;
dialog.showSaveDialog = async (_win, opts) => (nextFile
  ? { canceled: false, filePath: path.join(out, nextFile === true ? path.basename(opts.defaultPath) : nextFile) }
  : { canceled: true, filePath: '' });

const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.once('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (e) => { if (e.level !== 'info') problems.push(e.message); });
  win.webContents.once('did-finish-load', () => run(win).then(
    () => { console.log('smoke: ok', out); app.exit(0); },
    (err) => { console.error('smoke: FAILED', err); app.exit(1); },
  ));
});
setTimeout(() => { console.error('smoke: timed out'); app.exit(1); }, 90000).unref();
require('../main.js');

async function run(win) {
  const js = (code) => win.webContents.executeJavaScript(code);
  const status = () => js('statusEl.textContent');
  const pick = (attr, value) => js(`document.querySelector('[data-${attr}="${value}"]').click()`);
  const fill = (values) => js(`for (const [k, v] of Object.entries(${JSON.stringify(values)})) document.getElementById(k).value = v`);
  const shot = async (name) => {
    await sleep(1100); // let the last change reach the screen
    fs.writeFileSync(path.join(out, `${theme}-${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const menuItem = (label) => {
    for (const top of Menu.getApplicationMenu().items) {
      const hit = top.submenu && top.submenu.items.find((i) => i.label === label);
      if (hit) return hit;
    }
    throw new Error(`No menu item: ${label}`);
  };
  const saveAll = async (base) => {
    for (const f of ['png', 'jpg', 'svg']) {
      await pick('file', f);
      nextFile = `${base}.${f}`;
      await js('save()');
      assert.equal(await status(), `Saved: ${base}.${f}`);
    }
  };
  await sleep(300);

  // Security limits
  assert.equal(await js('typeof require + typeof process'), 'undefinedundefined');
  assert.equal(await js("fetch('https://example.com').then(() => 'open', () => 'blocked')"), 'blocked');
  assert.equal(await js("new Promise((r) => { const i = new Image(); i.onload = () => r('open'); i.onerror = () => r('blocked'); i.src = 'https://example.com/a.png'; })"), 'blocked');
  assert.equal(await js("window.open('https://example.com') === null"), true);
  assert.equal(await js("readyqr.openLink('https://example.com')"), false);
  assert.equal(await js("readyqr.openLink('constructor')"), false);
  assert.match(await js("readyqr.save({ format: 'exe', name: 'x', data: new Uint8Array(4) }).catch((e) => e.message)"), /Unknown file format/);
  problems.length = 0; // the blocked requests above are logged on purpose

  // QR codes
  const forms = {
    url: { f_url: 'graymars.studio/ğüşİ' },
    text: { f_text: 'Merhaba dünya\nsecond line' },
    phone: { f_phone: '+90 532 123 45 67' },
    email: { f_email: 'a@example.com', f_subject: 'Selam & hi', f_body: 'x' },
    sms: { f_sms_phone: '+90 532 123 45 67', f_sms_msg: 'Selam' },
    vcard: { f_firstname: 'Ada', f_lastname: 'Yılmaz', f_org: 'Gray, Mars; LLC', f_tel: '+90 532 123 45 67', f_vemail: 'a@example.com', f_vurl: 'example.com' },
  };
  await shot('empty');
  for (const [type, values] of Object.entries(forms)) {
    if (type !== 'url') await pick('qrtype', type);
    assert.equal(await js('saveBtn.disabled'), true);
    assert.equal(await js("(() => { const p = document.querySelector('.panel'); return p.scrollHeight <= p.clientHeight; })()"), true, `${type} fits without scrolling`);
    await fill(values);
    await js('generate()');
    assert.match(await status(), /^Ready · 1\d{3} × 1\d{3} px$/, type);
    if (['url', 'email', 'vcard'].includes(type)) await shot(type);
    await saveAll(`qr-${type}`);
  }

  // Cancelled dialog, suggested name, errors
  nextFile = null;
  await js("setStatus('before'); save()");
  assert.equal(await status(), 'before');
  nextFile = true;
  await js('save()');
  assert.equal(await status(), 'Saved: qr-vcard.svg');
  nextFile = 'no-such-folder/x.svg';
  await js('save()');
  assert.match(await status(), /Could not save the file \(ENOENT\)/);
  await pick('qrtype', 'text');
  await js('generate()');
  assert.equal(await status(), 'Enter text.');
  await fill({ f_text: 'x'.repeat(2331) });
  await js('generate()');
  assert.match(await status(), /^Ready/);
  await fill({ f_text: 'x'.repeat(2332) });
  await js('generate()');
  assert.equal(await status(), 'Content is too long for a QR code.');
  assert.equal(await js('saveBtn.disabled && canvas.classList.contains("hidden")'), true);
  await fill({ f_text: 'x' });
  await js("fgInput.value = '#dddddd'; generate()");
  assert.match(await status(), /too close/);
  await js("fgInput.value = '#000000'");

  // Barcodes
  await pick('mode', 'barcode');
  const barcodes = { CODE128: 'ReadyQR-128', EAN13: '590123412345', EAN8: '9638507', UPC: '01234567890', CODE39: 'READYQR', ITF14: '1234567890123' };
  for (const [fmt, value] of Object.entries(barcodes)) {
    await pick('fmt', fmt);
    assert.equal(await js('saveBtn.disabled'), true);
    await fill({ f_barcode: value });
    await js('generate()');
    assert.match(await status(), /^Ready/, fmt);
    await saveAll(`bc-${fmt}`);
    if (fmt === 'EAN13') await shot('ean13');
    if (/^(EAN|UPC|ITF)/.test(fmt)) {
      await fill({ f_barcode: '12' });
      await js('generate()');
      assert.match(await status(), /needs \d+ digits/);
    }
  }
  await pick('fmt', 'CODE128');
  await fill({ f_barcode: 'A'.repeat(400) });
  await js('generate()');
  assert.equal(await status(), 'This value is too long for a barcode.');

  // Enter in a field generates
  await fill({ f_barcode: 'ENTER-1' });
  await js("document.getElementById('f_barcode').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))");
  assert.match(await status(), /^Ready/);

  // The smallest window still shows every button
  const size = win.getSize();
  win.setSize(...win.getMinimumSize());
  for (const [m, type] of [['qr', 'vcard'], ['barcode', null]]) {
    await pick('mode', m);
    if (type) await pick('qrtype', type);
    await sleep(200);
    for (const id of ['generate', 'fileFmt', 'save']) {
      assert.equal(await js(`(() => { const b = document.getElementById('${id}').getBoundingClientRect(); return b.height > 20 && b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; })()`), true, `${id} visible, ${m}`);
    }
    await shot(`small-${m}`);
  }
  win.setSize(...size);
  await fill({ f_barcode: 'A'.repeat(400) });
  await js('generate()');

  // Every language: nothing missing, cut off or spilling out, and nothing typed gets lost
  await fill({ f_barcode: 'KEEP-1' });
  await js('generate()');
  const { LOCALES, load } = require('../lib/i18n');
  assert.deepEqual(await js("[...document.getElementById('language').options].map((o) => o.value).sort()"), [...LOCALES].sort());
  const spills = `[...document.querySelectorAll('.top *, .panel *, .preview *')].filter((e) => {
    const b = e.getBoundingClientRect();
    return b.width && !e.closest('svg, select, input, textarea') && (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.matches('.top-right') || b.right > innerWidth);
  }).map((e) => e.outerHTML.slice(0, 90))`;
  const choose = async (code) => {
    await js(`languageEl.value = '${code}'; languageEl.dispatchEvent(new Event('change'))`);
    await sleep(250);
  };
  for (const code of LOCALES.toReversed()) { // ends in English
    await choose(code);
    const { ui, native } = load(code);
    assert.equal(await js('document.documentElement.lang'), code);
    assert.equal(await js("fieldValue('f_barcode') + saveBtn.disabled"), 'KEEP-1false', code);
    assert.ok((await status()).startsWith(ui.ready.split(' ')[0]), code);
    assert.ok(menuItem(native.about) && menuItem(native.generate));
    assert.deepEqual(await js("[...document.querySelectorAll('[data-i18n]')].filter((e) => !e.textContent || e.textContent === e.dataset.i18n).length"), 0);
    for (const small of [false, true]) {
      if (small) win.setSize(...win.getMinimumSize());
      await sleep(150);
      assert.deepEqual(await js(spills), [], `${code}${small ? ', small window' : ''}`);
      if (process.env.OUT && !small) await shot(`lang-${code}`);
    }
    win.setSize(...size);
  }
  assert.equal(JSON.parse(fs.readFileSync(path.join(profile, 'settings.json'), 'utf8')).language, 'en');
  assert.match(await js("readyqr.setLanguage('../x').catch((e) => e.message)"), /Unknown language/);
  await fill({ f_barcode: 'A'.repeat(400) });
  await js('generate()');

  // Menus, About and links
  assert.equal(Menu.getApplicationMenu().items.some((t) => t.submenu.items.some((i) => /devtools|reload/i.test(i.role || ''))), false);
  menuItem('About ReadyQR').click();
  await sleep(200);
  assert.equal(await js('about.open'), true);
  assert.equal(await js("document.getElementById('about-version').textContent"), `Version ${app.getVersion()}`);
  await shot('about');
  await js("document.querySelector('.about-body').scrollTop = 9999");
  await sleep(100);
  await shot('about-end');
  opened.length = 0;
  const links = await js("[...document.querySelectorAll('[data-link]')].map((b) => { b.click(); return b.dataset.link; })");
  await sleep(300);
  assert.equal(opened.length, links.length);
  for (const target of opened) assert.ok(target.startsWith('https://') || fs.existsSync(target), target);
  await js("document.getElementById('about-close').click()");
  menuItem('Generate').click();
  await sleep(200);
  assert.equal(await status(), 'This value is too long for a barcode.');
  assert.deepEqual(problems, []);

  // On a Mac the app stays open without a window; About must bring one back.
  if (process.platform === 'darwin') {
    win.destroy();
    menuItem('About ReadyQR').click();
    await sleep(1500);
    const [again] = BrowserWindow.getAllWindows();
    assert.equal(await again.webContents.executeJavaScript('about.open'), true);
  }
}
