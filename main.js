'use strict';
const { app, BrowserWindow, dialog, ipcMain, nativeTheme, session } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const { pathToFileURL } = require('url');
const QRCode = require('qrcode');
const { openLink } = require('./lib/links');
const i18n = require('./lib/i18n');
const { buildMenu } = require('./lib/menu');
const { checkSaveRequest } = require('./lib/save');

const PAGE = path.join(__dirname, 'src', 'index.html');
const PAGE_URL = pathToFileURL(PAGE).href;
const MAX_QR_BYTES = 2331; // byte-mode capacity of a version 40 QR at level M
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

let mainWindow = null;
let language = 'auto'; // or one of the known codes

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function useLanguage(choice) {
  language = choice;
  const locale = i18n.pick(choice, app.getPreferredSystemLanguages()[0] || app.getLocale());
  const { ui, native } = i18n.load(locale);
  buildMenu(sendCommand, native);
  return { version: app.getVersion(), locale, texts: ui };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 780,
    height: 544,
    useContentSize: true, // the same room inside on macOS and Windows
    minWidth: 660,
    minHeight: 520,
    title: 'ReadyQR',
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f172a' : '#f5f7fa',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      devTools: !app.isPackaged,
      spellcheck: false, // Chromium would download dictionaries from the internet
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow && mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadFile(PAGE);
}

function focusWindow() {
  if (!mainWindow) return createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

function sendCommand(command) {
  if (mainWindow) mainWindow.webContents.send('menu:command', command);
  else if (command === 'about') {
    createWindow();
    mainWindow.webContents.once('did-finish-load', () => sendCommand('about'));
  }
}

// ReadyQR works offline: refuse every request that is not part of the app itself.
function lockSession(ses) {
  ses.webRequest.onBeforeRequest(({ url }, callback) => {
    callback({ cancel: !/^(file|blob|data|devtools):/i.test(url) });
  });
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (event) => event.preventDefault());
}

// Only the app's own page may call into the main process.
function handle(channel, fn) {
  ipcMain.handle(channel, (event, ...args) => {
    const frame = event.senderFrame;
    if (!frame || frame.parent || frame.url.split(/[?#]/)[0] !== PAGE_URL) throw new Error('Not allowed.');
    return fn(...args);
  });
}

function registerHandlers() {
  handle('qr:svg', (text, opts) => {
    if (typeof text !== 'string' || text.length === 0) throw new Error('Nothing to encode.');
    if (Buffer.byteLength(text, 'utf8') > MAX_QR_BYTES) throw new Error('errQrLong');
    const dark = opts && HEX_COLOR.test(opts.dark) ? opts.dark : '#000000';
    const light = opts && HEX_COLOR.test(opts.light) ? opts.light : '#ffffff';
    // ISO/IEC 18004 asks for a quiet zone of 4 modules.
    return QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', width: 300, margin: 4, color: { dark, light } });
  });

  handle('file:save', async (request) => {
    const { bytes, fileName, filter } = checkSaveRequest(request);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.join(app.getPath('downloads'), fileName),
      filters: [filter],
    });
    if (canceled || !filePath) return null;
    try {
      await fs.writeFile(filePath, bytes);
    } catch (err) {
      throw new Error(`errWrite:${err.code || '?'}`);
    }
    return path.basename(filePath);
  });

  handle('app:info', () => useLanguage(language));
  handle('app:language', (choice) => {
    if (!i18n.isChoice(choice)) throw new Error('Unknown language.');
    try {
      i18n.writeChoice(settingsFile(), choice);
    } catch { /* it still applies until the app closes */ }
    return useLanguage(choice);
  });
  handle('link:open', (name) => (typeof name === 'string' ? openLink(name) : false));
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event) => event.preventDefault());
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', focusWindow);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.whenReady().then(() => {
    lockSession(session.defaultSession);
    registerHandlers();
    useLanguage(i18n.readChoice(settingsFile()));
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}
