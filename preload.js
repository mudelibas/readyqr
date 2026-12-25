const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('readyqr', {
  qrSvg: (text, opts) => ipcRenderer.invoke('qr:svg', String(text), {
    dark: opts && opts.dark,
    light: opts && opts.light,
  }),
  save: ({ format, name, data }) => ipcRenderer.invoke('file:save', { format, name, data }),
  info: () => ipcRenderer.invoke('app:info'),
  setLanguage: (choice) => ipcRenderer.invoke('app:language', String(choice)),
  openLink: (name) => ipcRenderer.invoke('link:open', String(name)),
  onCommand: (fn) => { ipcRenderer.on('menu:command', (_event, command) => fn(command)); },
});
