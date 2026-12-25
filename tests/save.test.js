'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkSaveRequest } = require('../lib/save.js');

const svg = new TextEncoder().encode('<svg xmlns="x"></svg>');
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);

test('accepts an image of the named format', () => {
  assert.equal(checkSaveRequest({ format: 'svg', name: 'qr-url', data: svg }).fileName, 'qr-url.svg');
  assert.equal(checkSaveRequest({ format: 'png', name: 'Code 128', data: png }).fileName, 'code-128.png');
});

test('names cannot carry a path', () => {
  assert.equal(checkSaveRequest({ format: 'svg', name: '../../etc/x', data: svg }).fileName, 'etc-x.svg');
  assert.equal(checkSaveRequest({ format: 'svg', name: '..', data: svg }).fileName, 'code.svg');
});

test('refuses other formats, mismatched content and bad input', () => {
  assert.throws(() => checkSaveRequest({ format: 'exe', name: 'a', data: svg }), /format/);
  assert.throws(() => checkSaveRequest({ format: 'constructor', name: 'a', data: svg }), /format/);
  assert.throws(() => checkSaveRequest({ format: 'png', name: 'a', data: svg }), /not valid/);
  assert.throws(() => checkSaveRequest({ format: 'svg', name: 'a', data: 'text' }), /Nothing/);
  assert.throws(() => checkSaveRequest({ format: 'svg', name: 'a', data: new Uint8Array(33 * 1024 * 1024) }), /Nothing/);
  assert.throws(() => checkSaveRequest(), /format/);
});
