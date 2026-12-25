'use strict';
// Signing and notarization turn on when the credentials are in the environment
// (see README → Releasing). An ad-hoc signed app must not use the hardened
// runtime: it can refuse to load its own Electron framework.
const signed = Boolean(process.env.CSC_LINK || process.env.CSC_NAME);
const notarize = Boolean(process.env.APPLE_TEAM_ID && process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD);

module.exports = {
  appId: 'studio.graymars.readyqr',
  productName: 'ReadyQR',
  copyright: 'Copyright © 2026 Gray Mars LLC',
  directories: { output: 'dist', buildResources: 'build' },
  files: ['main.js', 'preload.js', 'lib/**/*', 'locales/*.json', 'src/**/*', 'package.json', '!**/*.map'],
  extraResources: [
    { from: 'LICENSE', to: 'licenses/LICENSE.txt' },
    { from: 'build/licenses/THIRD-PARTY-NOTICES.txt', to: 'licenses/THIRD-PARTY-NOTICES.txt' },
    { from: 'node_modules/electron/dist/LICENSES.chromium.html', to: 'licenses/LICENSES.chromium.html' },
  ],
  // Switches off ways to make the app run foreign code.
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    resetAdHocDarwinSignature: true,
  },
  icon: 'build/icon.png',
  mac: {
    category: 'public.app-category.productivity',
    // One package for Apple Silicon and Intel.
    target: [{ target: 'dmg', arch: ['universal'] }],
    extendInfo: { NSAppTransportSecurity: { NSAllowsArbitraryLoads: false } },
    // No version in file names: releases/latest/download/<name> always serves the newest build.
    artifactName: '${productName}.${ext}',
    hardenedRuntime: signed,
    gatekeeperAssess: false,
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist',
    notarize: signed && notarize,
  },
  dmg: { title: '${productName}' },
  win: { target: [{ target: 'nsis', arch: ['x64'] }] },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    license: 'LICENSE',
    artifactName: '${productName}-Setup.${ext}',
  },
  publish: null,
};
