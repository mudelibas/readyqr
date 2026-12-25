'use strict';
const fs = require('fs');
const path = require('path');

// The first one is used when the computer's language is not in the list.
const LOCALES = ['en', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'ru'];
const DIR = path.join(__dirname, '..', 'locales');

const isChoice = (value) => value === 'auto' || LOCALES.includes(value);

function pick(choice, system) {
  if (choice !== 'auto' && LOCALES.includes(choice)) return choice;
  const lang = String(system || '').split(/[-_]/)[0].toLowerCase();
  return LOCALES.includes(lang) ? lang : LOCALES[0];
}

// { ui: texts of the window, native: texts of the menus }
const load = (locale) => JSON.parse(fs.readFileSync(path.join(DIR, `${locale}.json`), 'utf8'));

// The choice is the only thing ReadyQR remembers.
function readChoice(file) {
  try {
    const { language } = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isChoice(language) ? language : 'auto';
  } catch {
    return 'auto';
  }
}

function writeChoice(file, language) {
  fs.writeFileSync(file, JSON.stringify({ language }));
}

module.exports = { LOCALES, isChoice, pick, load, readChoice, writeChoice };
