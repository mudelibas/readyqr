'use strict';
const { Menu } = require('electron');
const { openLink } = require('./links');

const isMac = process.platform === 'darwin';

// t: the "native" part of a locale file
function buildMenu(onCommand, t) {
  const link = (name) => () => { openLink(name).catch(() => {}); };
  const sep = { type: 'separator' };
  const about = { label: t.about, click: () => onCommand('about') };

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{
      label: 'ReadyQR',
      submenu: [
        about, sep,
        { role: 'services', label: t.services }, sep,
        { role: 'hide', label: t.hide }, { role: 'hideOthers', label: t.hideOthers }, { role: 'unhide', label: t.unhide }, sep,
        { role: 'quit', label: t.quit },
      ],
    }] : []),
    {
      label: t.file,
      submenu: [
        { label: t.generate, accelerator: 'CmdOrCtrl+Return', click: () => onCommand('generate') },
        { label: t.save, accelerator: 'CmdOrCtrl+S', click: () => onCommand('save') },
        sep,
        isMac ? { role: 'close', label: t.close } : { role: 'quit', label: t.quit },
      ],
    },
    {
      label: t.edit,
      submenu: [
        { role: 'undo', label: t.undo }, { role: 'redo', label: t.redo }, sep,
        { role: 'cut', label: t.cut }, { role: 'copy', label: t.copy }, { role: 'paste', label: t.paste }, { role: 'selectAll', label: t.selectAll },
      ],
    },
    {
      label: t.view,
      submenu: [
        { role: 'resetZoom', label: t.actualSize }, { role: 'zoomIn', label: t.zoomIn }, { role: 'zoomOut', label: t.zoomOut }, sep,
        { role: 'togglefullscreen', label: t.fullScreen },
      ],
    },
    {
      role: 'window',
      label: t.window,
      submenu: [
        { role: 'minimize', label: isMac ? t.minimize : t.minimizeWin },
        ...(isMac ? [{ role: 'zoom', label: t.zoom }, sep, { role: 'front', label: t.front }] : [{ role: 'close', label: t.close }]),
      ],
    },
    {
      role: 'help',
      label: t.help,
      submenu: [
        { label: t.website, click: link('product') },
        { label: t.support, click: link('contact') },
        { label: t.latest, click: link('latest') },
        sep,
        { label: t.terms, click: link('terms') },
        { label: t.privacy, click: link('privacy') },
        { label: t.license, click: link('license') },
        { label: t.licenses, click: link('notices') },
        { label: t.source, click: link('source') },
        ...(isMac ? [] : [sep, about]),
      ],
    },
  ]));
}

module.exports = { buildMenu };
