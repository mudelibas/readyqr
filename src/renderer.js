'use strict';

/* global JsBarcode */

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

let mode = 'qr';
let qrType = 'url';
let bcFmt = 'CODE128';
let fileFmt = 'png';

// What is on screen right now, captured when it was generated, so every
// download matches the preview even if the form changes afterwards.
let exportable = null; // { svg: string } | null

// Form templates per QR type
const qrForms = {
  url: `<input type="url" id="f_url" placeholder="https://example.com">`,
  text: `<textarea id="f_text" placeholder="Enter your text…"></textarea>`,
  phone: `<input type="tel" id="f_phone" placeholder="Phone number">`,
  email: `
    <input type="email" id="f_email" placeholder="Email address">
    <input type="text" id="f_subject" placeholder="Subject (optional)">
    <textarea id="f_body" placeholder="Message (optional)"></textarea>`,
  sms: `
    <input type="tel" id="f_sms_phone" placeholder="Phone number">
    <textarea id="f_sms_msg" placeholder="Message (optional)"></textarea>`,
  vcard: `
    <div class="field-row">
      <input type="text" id="f_firstname" placeholder="First name">
      <input type="text" id="f_lastname" placeholder="Last name">
    </div>
    <input type="text" id="f_org" placeholder="Company (optional)">
    <input type="tel" id="f_tel" placeholder="Phone number">
    <input type="email" id="f_vemail" placeholder="Email">
    <input type="url" id="f_vurl" placeholder="Website (optional)">`,
};

const fieldValue = (id) => {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
};

function required(id, message) {
  const value = fieldValue(id);
  if (!value) throw new Error(message);
  return value;
}

// vCard 3.0 text values must escape backslash, comma, semicolon and newlines.
const vcardEscape = (s) => s
  .replace(/\\/g, '\\\\')
  .replace(/([,;])/g, '\\$1')
  .replace(/\r?\n/g, '\\n');

function buildQRString() {
  switch (qrType) {
    case 'url':   return required('f_url', 'Enter a URL.');
    case 'text':  return required('f_text', 'Enter text.');
    case 'phone': return `tel:${required('f_phone', 'Enter a phone number.')}`;
    case 'email': {
      const email = required('f_email', 'Enter an email address.');
      const params = [];
      const sub = fieldValue('f_subject');
      const body = fieldValue('f_body');
      if (sub) params.push(`subject=${encodeURIComponent(sub)}`);
      if (body) params.push(`body=${encodeURIComponent(body)}`);
      return `mailto:${email}` + (params.length ? '?' + params.join('&') : '');
    }
    case 'sms': {
      const phone = required('f_sms_phone', 'Enter a phone number.');
      const msg = fieldValue('f_sms_msg');
      return msg ? `smsto:${phone}:${msg}` : `smsto:${phone}`;
    }
    case 'vcard': {
      const first = fieldValue('f_firstname');
      const last = fieldValue('f_lastname');
      const fn = `${first} ${last}`.trim();
      if (!fn) throw new Error('Enter a name.');
      const line = (key, id) => (fieldValue(id) ? `${key}:${vcardEscape(fieldValue(id))}` : '');
      return [
        'BEGIN:VCARD', 'VERSION:3.0',
        `N:${vcardEscape(last)};${vcardEscape(first)};;;`,
        `FN:${vcardEscape(fn)}`,
        line('ORG', 'f_org'),
        line('TEL', 'f_tel'),
        line('EMAIL', 'f_vemail'),
        line('URL', 'f_vurl'),
        'END:VCARD',
      ].filter(Boolean).join('\r\n');
    }
    default:
      throw new Error('Unknown QR type.');
  }
}

function renderForm() {
  formFields.innerHTML = qrForms[qrType] || '';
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

const qrTypeNames = { url: 'URL', text: 'Text', phone: 'Phone', email: 'Email', sms: 'SMS', vcard: 'vCard' };
const bcFmtNames = { CODE128: 'Code 128', EAN13: 'EAN-13', EAN8: 'EAN-8', UPC: 'UPC-A', CODE39: 'Code 39', ITF14: 'ITF-14' };

function updateSummary() {
  summaryEl.textContent = mode === 'qr'
    ? `QR · ${qrTypeNames[qrType]}`
    : `Barcode · ${bcFmtNames[bcFmt]}`;
}

radioGroup('mode', (btn) => {
  if (mode === btn.dataset.mode) return;
  mode = btn.dataset.mode;
  qrTypeWrap.classList.toggle('hidden', mode !== 'qr');
  bcFmtWrap.classList.toggle('hidden', mode !== 'barcode');
  setStatus('');
  if (mode === 'barcode') {
    formFields.innerHTML = `<input type="text" id="f_barcode" placeholder="Enter value to encode…">`;
    renderBarcodePreview();
  } else {
    renderForm();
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

// Shown when a value does not fit the chosen barcode format.
const bcHints = {
  CODE128: 'Code 128 accepts ASCII characters only.',
  EAN13:   'EAN-13 needs 12 or 13 digits (the 13th is the check digit).',
  EAN8:    'EAN-8 needs 7 or 8 digits (the 8th is the check digit).',
  UPC:     'UPC-A needs 11 or 12 digits (the 12th is the check digit).',
  CODE39:  'Code 39 accepts A–Z, 0–9, space and - . $ / + %.',
  ITF14:   'ITF-14 needs 13 or 14 digits (the 14th is the check digit).',
};

function bcOpts(fg, bg, fmt) {
  return {
    format: fmt,
    lineColor: fg,
    background: bg,
    displayValue: true,
    margin: 12,
    height: 80,
    width: 2,
  };
}

// Shows a sample of the chosen format; it is a preview only, not downloadable.
function renderBarcodePreview() {
  try {
    JsBarcode(canvas, bcSamples[bcFmt], bcOpts(fgInput.value, bgInput.value, bcFmt));
    showCanvas();
    setExport(null);
    setStatus(`Sample ${bcFmtNames[bcFmt]} barcode. Enter your value and press Generate.`);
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
}
setupColor('fg', 'fgSwatch', 'fgVal', 'fgField');
setupColor('bg', 'bgSwatch', 'bgVal', 'bgField');

function setStatus(msg, isError = false) {
  statusEl.textContent = msg || '';
  statusEl.classList.toggle('error', Boolean(msg) && isError);
}

// Errors thrown in the main process arrive wrapped by Electron's IPC layer.
function errorText(err) {
  const msg = err && err.message ? err.message : String(err);
  return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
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

function drawSvgToCanvas(svg, size) {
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
      await drawSvgToCanvas(svg, 300);
    } else {
      const value = fieldValue('f_barcode');
      if (!value) throw new Error('Enter a value to encode.');
      try {
        JsBarcode(canvas, value, bcOpts(fg, bg, bcFmt));
      } catch (e) {
        throw new Error(bcHints[bcFmt] || 'This value is not valid for the selected format.');
      }
      svg = barcodeSvg(value, fg, bg);
    }
    if (run !== generation) return;
    showCanvas();
    setExport({ svg });
    setStatus(`Ready · ${canvas.width} × ${canvas.height} px`);
  } catch (err) {
    if (run === generation) setStatus(errorText(err), true);
  }
}

function download(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
}

function dlRaster(type) {
  if (!exportable) return;
  if (type === 'png') {
    download(canvas.toDataURL('image/png'), 'code.png');
  } else {
    download(canvas.toDataURL('image/jpeg', 0.92), 'code.jpg');
  }
}

function dlSVG() {
  if (!exportable) return;
  const url = URL.createObjectURL(new Blob([exportable.svg], { type: 'image/svg+xml;charset=utf-8' }));
  download(url, 'code.svg');
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function save() {
  if (fileFmt === 'svg') dlSVG();
  else dlRaster(fileFmt);
}

// Init
const isMac = navigator.platform.toUpperCase().includes('MAC');
document.getElementById('shortcut').textContent = isMac ? '⌘↵' : 'Ctrl+Enter';
renderForm();
updateSummary();

document.getElementById('generate').addEventListener('click', generate);
saveBtn.addEventListener('click', save);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (isMac ? e.metaKey : e.ctrlKey)) {
    e.preventDefault();
    generate();
  } else if (e.key.toLowerCase() === 's' && (isMac ? e.metaKey : e.ctrlKey)) {
    e.preventDefault();
    save();
  }
});
