const { app, BrowserWindow, ipcMain, shell, nativeTheme } = require('electron');
const path = require('path');
const QRCode = require('qrcode');

const MAX_QR_TEXT = 2953; // byte-mode capacity of a version 40 QR at level L
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function createWindow() {
  const win = new BrowserWindow({
    width: 780,
    height: 660,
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
    },
  });

  // Never navigate away from the app or open new windows inside it.
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

ipcMain.handle('qr:svg', async (_event, text, opts) => {
  if (typeof text !== 'string' || text.length === 0) throw new Error('Nothing to encode.');
  if (Buffer.byteLength(text, 'utf8') > MAX_QR_TEXT) throw new Error('Content is too long for a QR code.');
  const dark = opts && HEX_COLOR.test(opts.dark) ? opts.dark : '#000000';
  const light = opts && HEX_COLOR.test(opts.light) ? opts.light : '#ffffff';
  return QRCode.toString(text, { type: 'svg', width: 300, margin: 2, color: { dark, light } });
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
