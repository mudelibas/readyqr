const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('readyqr', {
  qrSvg: (text, opts) => ipcRenderer.invoke('qr:svg', String(text), {
    dark: opts && opts.dark,
    light: opts && opts.light,
  }),
});
