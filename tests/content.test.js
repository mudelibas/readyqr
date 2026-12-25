'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/content.js');

test('url adds a scheme only when it is missing', () => {
  assert.equal(C.url(' example.com/a '), 'https://example.com/a');
  assert.equal(C.url('localhost:3000'), 'https://localhost:3000');
  assert.equal(C.url('example.com:8080/x'), 'https://example.com:8080/x');
  assert.equal(C.url('http://example.com'), 'http://example.com');
  assert.equal(C.url('mailto:a@b.co'), 'mailto:a@b.co');
  assert.throws(() => C.url('  '), /errUrl/);
});

test('phone numbers lose their formatting and reject text', () => {
  assert.equal(C.phoneNumber('+90 (532) 123-45.67'), '+905321234567');
  assert.throws(() => C.phoneNumber('call me'), /errPhoneInvalid/);
});

test('email encodes subject and body and rejects extra parameters', () => {
  assert.equal(C.email({ address: 'a@b.co', subject: 'Merhaba & selam', body: 'x\ny' }), 'mailto:a@b.co?subject=Merhaba%20%26%20selam&body=x%0Ay');
  assert.equal(C.email({ address: 'a@b.co' }), 'mailto:a@b.co');
  assert.throws(() => C.email({ address: 'a@b.co?bcc=c@d.co' }), /errEmailInvalid/);
});

test('sms', () => {
  assert.equal(C.sms({ phone: '555 12 34', message: 'hi: there' }), 'smsto:5551234:hi: there');
  assert.equal(C.sms({ phone: '5551234' }), 'smsto:5551234');
});

test('vcard escapes values so they cannot add fields', () => {
  const card = C.vcard({ first: 'Ada', last: 'Yılmaz; X', org: 'A, B\nTEL:1', tel: '+90 532', mail: 'a@b.co', web: 'b.co' });
  assert.deepEqual(card.split('\r\n'), [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Yılmaz\\; X;Ada;;;', 'FN:Ada Yılmaz\\; X', 'ORG:A\\, B\\nTEL:1',
    'TEL:+90532', 'EMAIL:a@b.co', 'URL:https://b.co', 'END:VCARD',
  ]);
  assert.throws(() => C.vcard({}), /errName/);
});

test('color warning', () => {
  assert.equal(C.colorWarning('#000000', '#ffffff'), '');
  assert.equal(C.colorWarning('#2563eb', '#ffffff'), '');
  assert.match(C.colorWarning('#ffffff', '#000000'), /warnInverted/);
  assert.match(C.colorWarning('#aaaaaa', '#ffffff'), /warnClose/);
});
