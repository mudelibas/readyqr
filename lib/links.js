'use strict';
const { app, shell } = require('electron');
const path = require('path');

const SITE = 'https://www.graymars.studio';
const REPO = 'https://github.com/mudelibas/readyqr';

// The only addresses the app ever opens. The page asks by name, never by URL.
const LINKS = {
  website: SITE,
  product: `${SITE}/products/readyqr`,
  contact: `${SITE}/contact`,
  terms: `${SITE}/legal/terms`,
  privacy: `${SITE}/legal/privacy`,
  source: REPO,
  latest: `${REPO}/releases/latest`,
};

// Licence texts that ship next to the app, readable without a connection.
const DOCUMENTS = {
  license: { packaged: 'LICENSE.txt', dev: 'LICENSE' },
  notices: { packaged: 'THIRD-PARTY-NOTICES.txt', dev: 'build/licenses/THIRD-PARTY-NOTICES.txt' },
  chromium: { packaged: 'LICENSES.chromium.html', dev: 'node_modules/electron/dist/LICENSES.chromium.html' },
};

function documentPath(name) {
  const doc = DOCUMENTS[name];
  return app.isPackaged
    ? path.join(process.resourcesPath, 'licenses', doc.packaged)
    : path.join(__dirname, '..', doc.dev);
}

async function openLink(name) {
  if (Object.hasOwn(LINKS, name)) {
    await shell.openExternal(LINKS[name]);
    return true;
  }
  if (Object.hasOwn(DOCUMENTS, name)) return !(await shell.openPath(documentPath(name)));
  return false;
}

module.exports = { LINKS, DOCUMENTS, documentPath, openLink };
