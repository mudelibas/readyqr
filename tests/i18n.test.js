'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { LOCALES, isChoice, pick, load, readChoice, writeChoice } = require('../lib/i18n.js');

// Every key with the {placeholders} its text uses.
const shape = (code) => Object.entries(load(code)).flatMap(([part, table]) => Object.entries(table).map(([key, text]) => {
  assert.ok(text.trim(), `${code}: ${key} is empty`);
  return `${part}.${key}(${(text.match(/\{\w+\}/g) || []).sort()})`;
})).sort();

test('all languages have the same texts and placeholders', () => {
  for (const code of LOCALES) assert.deepEqual(shape(code), shape('en'), code);
});

test('every text key in the code exists', () => {
  const { ui } = load('en');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const code = ['src/index.html', 'src/renderer.js', 'src/content.js', 'main.js'].map(read).join('\n');
  const keys = [
    ...code.matchAll(/data-i18n(?:-placeholder|-label)?="(\w+)"/g),
    ...code.matchAll(/['`]((?:err|warn|type)[A-Z]\w+)[:'`]/g),
    ...code.matchAll(/\b(?:t|setStatus)\('(\w+)'/g),
  ].map((m) => m[1]);
  assert.ok(keys.length > 60);
  for (const key of keys) assert.ok(Object.hasOwn(ui, key), key);
});

test('follows the computer unless a language is chosen', () => {
  assert.equal(pick('auto', 'tr-TR'), 'tr');
  assert.equal(pick('auto', 'pt-BR'), 'pt');
  assert.equal(pick('auto', 'ja-JP'), 'en');
  assert.equal(pick('auto', ''), 'en');
  assert.equal(pick('de', 'tr-TR'), 'de');
  assert.ok(isChoice('auto') && isChoice('ru') && !isChoice('../en'));
});

test('remembers the choice and survives a damaged file', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'readyqr-lang-')), 'settings.json');
  assert.equal(readChoice(file), 'auto');
  writeChoice(file, 'tr');
  assert.equal(readChoice(file), 'tr');
  fs.writeFileSync(file, '{"language":"xx"}');
  assert.equal(readChoice(file), 'auto');
  fs.writeFileSync(file, 'broken');
  assert.equal(readChoice(file), 'auto');
});
