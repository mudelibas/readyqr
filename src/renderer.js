'use strict';

/* global JsBarcode, Content */

const canvas = document.getElementById('output');
const emptyState = document.getElementById('emptyState');
const statusEl = document.getElementById('status');
const summaryEl = document.getElementById('summary');
const saveBtn = document.getElementById('save');
const fgInput = document.getElementById('fg');
const bgInput = document.getElementById('bg');
const bcFmtWrap = document.getElementById('bcFmtWrap');
const qrTypeWrap = document.getElementById('qrTypeWrap');
const formFields = document.getElementById('formFields');

// Texts of the chosen language, from locales/*.json
let texts = {};
const t = (key, vars = {}) => (texts[key] || key).replace(/\{(\w+)\}/g, (all, name) => (name in vars ? vars[name] : all));

let mode = 'qr';
let qrType = 'url';
let bcFmt = 'CODE128';
let fileFmt = 'png';

// What is on screen right now, captured when it was generated, so every
// download matches the preview even if the form changes afterwards.
let exportable = null; // { svg: string, name: string } | null

// Form templates per QR type
const qrForms = {
  url: `<input type="url" id="f_url" placeholder="https://example.com">`,
  text: `<textarea id="f_text" data-i18n-placeholder="phText"></textarea>`,
  phone: `<input type="tel" id="f_phone" data-i18n-placeholder="phPhone">`,
  email: `
    <input type="email" id="f_email" data-i18n-placeholder="phEmail">
    <input type="text" id="f_subject" data-i18n-placeholder="phSubject">
    <textarea id="f_body" data-i18n-placeholder="phMessage"></textarea>`,
  sms: `
    <input type="tel" id="f_sms_phone" data-i18n-placeholder="phPhone">
    <textarea id="f_sms_msg" data-i18n-placeholder="phMessage"></textarea>`,
  vcard: `
    <div class="field-row">
      <input type="text" id="f_firstname" data-i18n-placeholder="phFirst">
      <input type="text" id="f_lastname" data-i18n-placeholder="phLast">
    </div>
    <input type="text" id="f_org" data-i18n-placeholder="phCompany">
    <div class="field-row">
      <input type="tel" id="f_tel" data-i18n-placeholder="phPhone">
      <input type="email" id="f_vemail" data-i18n-placeholder="phEmail">
    </div>
    <input type="url" id="f_vurl" data-i18n-placeholder="phWebsite">`,
};

const fieldValue = (id) => {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
};

function buildQRString() {
  switch (qrType) {
    case 'url':   return Content.url(fieldValue('f_url'));
    case 'text':  return Content.required(fieldValue('f_text'), 'errText');
    case 'phone': return `tel:${Content.phoneNumber(fieldValue('f_phone'))}`;
    case 'email': return Content.email({ address: fieldValue('f_email'), subject: fieldValue('f_subject'), body: fieldValue('f_body') });
    case 'sms':   return Content.sms({ phone: fieldValue('f_sms_phone'), message: fieldValue('f_sms_msg') });
    case 'vcard': return Content.vcard({
      first: fieldValue('f_firstname'),
      last: fieldValue('f_lastname'),
      org: fieldValue('f_org'),
      tel: fieldValue('f_tel'),
      mail: fieldValue('f_vemail'),
      web: fieldValue('f_vurl'),
    });
    default: throw new Error('Unknown QR type.');
  }
}

function renderForm() {
  formFields.innerHTML = mode === 'qr'
    ? qrForms[qrType]
    : `<input type="text" id="f_barcode" data-i18n-placeholder="phBarcode">`;
  translate(formFields);
}

// Segmented controls: one checked radio per group, onChange gets the button.
function radioGroup(id, onChange) {
  const group = document.getElementById(id);
  const buttons = [...group.querySelectorAll('[role="radio"]')];
  const select = (btn) => {
    buttons.forEach((b) => {
      const on = b === btn;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    onChange(btn);
  };
  buttons.forEach((btn, i) => {
    btn.tabIndex = btn.getAttribute('aria-checked') === 'true' ? 0 : -1;
    btn.addEventListener('click', () => select(btn));
    btn.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = buttons[(i + step + buttons.length) % buttons.length];
      next.focus();
      select(next);
    });
  });
}

const qrTypeKeys = { url: 'typeUrl', text: 'typeText', phone: 'typePhone', email: 'typeEmail', sms: 'typeSms', vcard: 'typeVcard' };
const bcFmtNames = { CODE128: 'Code 128', EAN13: 'EAN-13', EAN8: 'EAN-8', UPC: 'UPC-A', CODE39: 'Code 39', ITF14: 'ITF-14' };

function updateSummary() {
  summaryEl.textContent = mode === 'qr'
    ? `QR · ${t(qrTypeKeys[qrType])}`
    : `${t('modeBarcode')} · ${bcFmtNames[bcFmt]}`;
}

radioGroup('mode', (btn) => {
  if (mode === btn.dataset.mode) return;
  mode = btn.dataset.mode;
  qrTypeWrap.classList.toggle('hidden', mode !== 'qr');
  bcFmtWrap.classList.toggle('hidden', mode !== 'barcode');
  document.getElementById('preview').classList.toggle('barcode', mode === 'barcode');
  setStatus('');
  renderForm();
  if (mode === 'barcode') {
    renderBarcodePreview();
  } else {
    resetPreview();
  }
  updateSummary();
});

radioGroup('qrTypes', (btn) => {
  if (qrType === btn.dataset.qrtype) return;
  qrType = btn.dataset.qrtype;
  renderForm();
  resetPreview();
  updateSummary();
});

radioGroup('fileFmt', (btn) => {
  fileFmt = btn.dataset.file;
});

// Barcode format sample values
const bcSamples = {
  CODE128: '012345678',
  EAN13:   '5901234123457',
  EAN8:    '96385074',
  UPC:     '012345678905',
  CODE39:  'READYQR',
  ITF14:   '12345678901231',
};

function bcOpts(fg, bg, fmt) {
  return {
    format: fmt,
    lineColor: fg,
    background: bg,
    displayValue: true,
    // Three times the usual size, so PNG and JPG stay sharp in print. The quiet
    // zone at the sides is 11 bars wide, the most any of these formats asks for.
    width: 6,
    height: 240,
    fontSize: 60,
    textMargin: 6,
    margin: 36,
    marginLeft: 66,
    marginRight: 66,
  };
}

// Shows a sample of the chosen format; it is a preview only, not downloadable.
function renderBarcodePreview() {
  try {
    JsBarcode(canvas, bcSamples[bcFmt], bcOpts(fgInput.value, bgInput.value, bcFmt));
    showCanvas();
    setExport(null);
    setStatus('sample', { format: bcFmtNames[bcFmt] });
  } catch (e) {
    // Samples are valid for their formats; nothing to show if one is not.
  }
}

radioGroup('bcFormats', (btn) => {
  bcFmt = btn.dataset.fmt;
  updateSummary();
  if (mode === 'barcode') {
    setStatus('');
    renderBarcodePreview();
  }
});

// Color pickers
function setupColor(inputId, swatchId, valId, fieldId) {
  const inp = document.getElementById(inputId);
  const swatch = document.getElementById(swatchId);
  const val = document.getElementById(valId);
  const field = document.getElementById(fieldId);
  field.addEventListener('click', () => inp.click());
  inp.addEventListener('input', () => {
    swatch.style.background = inp.value;
    val.textContent = inp.value;
  });
  // Keep the preview in the chosen colors.
  inp.addEventListener('change', () => {
    if (exportable) generate();
    else if (mode === 'barcode') renderBarcodePreview();
  });
}
setupColor('fg', 'fgSwatch', 'fgVal', 'fgField');
setupColor('bg', 'bgSwatch', 'bgVal', 'bgField');

// The key is kept, so the line can be shown again in another language.
let shown = ['', {}, false];

function setStatus(key, vars = {}, isError = false) {
  shown = [key, vars, isError];
  statusEl.textContent = key ? t(key, vars) : '';
  statusEl.classList.toggle('error', Boolean(key) && isError);
}

// Errors carry a text key, sometimes with a code: "errWrite:ENOENT". Those from
// the main process arrive wrapped by Electron's IPC layer.
function showError(err) {
  const [key, code] = String(err && err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '').split(':');
  setStatus(Object.hasOwn(texts, key) ? key : 'errUnexpected', { code }, true);
}

function setExport(snapshot) {
  exportable = snapshot;
  saveBtn.disabled = !snapshot;
}

// Back to the empty state, so a stale code is never shown or saved.
function resetPreview() {
  generation++;
  setExport(null);
  setStatus('');
  canvas.classList.add('hidden');
  emptyState.classList.remove('hidden');
}

function showCanvas() {
  emptyState.classList.add('hidden');
  canvas.classList.remove('hidden');
}

// Every module gets a whole number of pixels, so edges stay sharp.
function drawSvgToCanvas(svg) {
  const modules = Number(/viewBox="0 0 (\d+) /.exec(svg)[1]);
  const size = modules * Math.ceil(1000 / modules);
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not render the QR code.'));
    };
    img.src = url;
  });
}

function barcodeSvg(value, fg, bg) {
  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(svgEl, value, bcOpts(fg, bg, bcFmt));
  svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return new XMLSerializer().serializeToString(svgEl);
}

let generation = 0;
const MAX_CANVAS = 16384; // Chromium draws nothing on a wider canvas

async function generate() {
  const run = ++generation;
  setStatus('');
  setExport(null);
  const fg = fgInput.value;
  const bg = bgInput.value;

  try {
    let svg;
    if (mode === 'qr') {
      svg = await window.readyqr.qrSvg(buildQRString(), { dark: fg, light: bg });
      if (run !== generation) return; // a newer request superseded this one
      await drawSvgToCanvas(svg);
    } else {
      const value = fieldValue('f_barcode');
      if (!value) throw new Error('errValue');
      try {
        JsBarcode(canvas, value, bcOpts(fg, bg, bcFmt));
      } catch (e) {
        throw new Error(`hint${bcFmt}`);
      }
      if (canvas.width > MAX_CANVAS) throw new Error('errBarcodeLong');
      svg = barcodeSvg(value, fg, bg);
    }
    if (run !== generation) return;
    showCanvas();
    setExport({ svg, name: mode === 'qr' ? `qr-${qrType}` : bcFmtNames[bcFmt] });
    const warning = Content.colorWarning(fg, bg);
    if (warning) setStatus(warning, {}, true);
    else setStatus('ready', { w: canvas.width, h: canvas.height });
  } catch (err) {
    if (run !== generation) return;
    resetPreview();
    showError(err);
  }
}

async function imageBytes(format) {
  if (format === 'svg') return new TextEncoder().encode(exportable.svg);
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.95));
  if (!blob) throw new Error('Could not create the image.');
  return new Uint8Array(await blob.arrayBuffer());
}

let saving = false;

async function save() {
  if (!exportable || saving) return;
  saving = true;
  try {
    const { name } = exportable;
    const saved = await window.readyqr.save({ format: fileFmt, name, data: await imageBytes(fileFmt) });
    if (saved) setStatus('saved', { name: saved });
  } catch (err) {
    showError(err);
  } finally {
    saving = false;
  }
}

// About
const about = document.getElementById('about');

function openAbout() {
  if (!about.open) about.showModal();
  about.querySelector('.about-body').scrollTop = 0;
}

document.getElementById('about-open').addEventListener('click', openAbout);
document.getElementById('about-close').addEventListener('click', () => about.close());
about.addEventListener('click', (e) => { if (e.target === about) about.close(); });
about.querySelectorAll('[data-link]').forEach((btn) => {
  btn.addEventListener('click', () => window.readyqr.openLink(btn.dataset.link).catch(() => {}));
});

// Language
const languageEl = document.getElementById('language');
const shortcut = navigator.platform.startsWith('Mac') ? '⌘↵' : 'Ctrl+Enter';

function translate(root) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of root.querySelectorAll('[data-i18n-label]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    if (el.matches('button, select')) el.title = t(el.dataset.i18nLabel);
  }
}

// Changes the words only: what was typed and the code on screen stay.
function applyLanguage(info) {
  texts = info.texts;
  document.documentElement.lang = info.locale;
  languageEl.value = info.locale;
  translate(document);
  const [before, after] = t('emptyHint').split('{shortcut}');
  const kbd = document.createElement('kbd');
  kbd.textContent = shortcut;
  document.getElementById('emptyHint').replaceChildren(before, kbd, after);
  document.getElementById('about-version').textContent = t('version', { version: info.version });
  updateSummary();
  setStatus(...shown);
  document.documentElement.classList.remove('loading');
}

languageEl.addEventListener('change', async () => {
  try {
    applyLanguage(await window.readyqr.setLanguage(languageEl.value));
  } catch (err) {
    showError(err);
  }
});

// Init
renderForm();
window.readyqr.info().then(applyLanguage);

document.getElementById('generate').addEventListener('click', generate);
saveBtn.addEventListener('click', save);
// Enter in a one-line field works like the button.
formFields.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.isComposing || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  generate();
});

// Menu items and their shortcuts (⌘↵, ⌘S) arrive here.
window.readyqr.onCommand((command) => {
  if (command === 'about') openAbout();
  else if (about.open) return;
  else if (command === 'generate') generate();
  else if (command === 'save') save();
});
