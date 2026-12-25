'use strict';
// Turns form values into the text a code carries. No DOM here, so it can be tested in Node.
// Errors and warnings are keys of the texts in locales/*.json.
(function (root) {
  function required(value, message) {
    const v = (value || '').trim();
    if (!v) throw new Error(message);
    return v;
  }

  // Phones open a link only when it has a scheme; "example.com" alone is read as plain text.
  function url(value) {
    const v = required(value, 'errUrl');
    return /^[a-z][a-z0-9+.-]*:(?!\d+(\/|$))/i.test(v) ? v : `https://${v}`;
  }

  function phoneNumber(value) {
    const v = required(value, 'errPhone').replace(/[\s().-]/g, '');
    if (!/^\+?[0-9*#,;]+$/.test(v)) throw new Error('errPhoneInvalid');
    return v;
  }

  // vCard 3.0 text values must escape backslash, comma, semicolon and newlines.
  const vcardEscape = (s) => s
    .replace(/\\/g, '\\\\')
    .replace(/([,;])/g, '\\$1')
    .replace(/\r?\n/g, '\\n');

  function email({ address, subject, body }) {
    const to = required(address, 'errEmail');
    if (!/^[^\s@?&]+@[^\s@?&]+$/.test(to)) throw new Error('errEmailInvalid');
    const params = [];
    if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
    if (body) params.push(`body=${encodeURIComponent(body)}`);
    return `mailto:${to}` + (params.length ? '?' + params.join('&') : '');
  }

  function sms({ phone, message }) {
    const to = phoneNumber(phone);
    return message ? `smsto:${to}:${message}` : `smsto:${to}`;
  }

  function vcard({ first = '', last = '', org, tel, mail, web }) {
    const fn = required(`${first} ${last}`, 'errName');
    const line = (key, value) => (value ? `${key}:${value}` : '');
    return [
      'BEGIN:VCARD', 'VERSION:3.0',
      `N:${vcardEscape(last)};${vcardEscape(first)};;;`,
      `FN:${vcardEscape(fn)}`,
      line('ORG', org && vcardEscape(org)),
      line('TEL', tel && phoneNumber(tel)),
      line('EMAIL', mail && vcardEscape(mail)),
      line('URL', web && url(web)),
      'END:VCARD',
    ].filter(Boolean).join('\r\n');
  }

  function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Scanners expect a dark code on a light background.
  function colorWarning(fg, bg) {
    const f = luminance(fg);
    const b = luminance(bg);
    if (f > b) return 'warnInverted';
    if ((b + 0.05) / (f + 0.05) < 4) return 'warnClose';
    return '';
  }

  const api = { url, phoneNumber, email, sms, vcard, colorWarning, required };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Content = api;
})(typeof self !== 'undefined' ? self : this);
