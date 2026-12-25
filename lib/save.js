'use strict';

const MAX_BYTES = 32 * 1024 * 1024;
const FORMATS = {
  png: { name: 'PNG', check: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  jpg: { name: 'JPEG', check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  svg: { name: 'SVG', check: (b) => b.subarray(0, 4).toString('latin1') === '<svg' },
};

// The page may only hand over an image of the format it names, with a plain name.
function checkSaveRequest(request) {
  const { format, name, data } = request || {};
  if (typeof format !== 'string' || !Object.hasOwn(FORMATS, format)) throw new Error('Unknown file format.');
  if (!(data instanceof Uint8Array) || data.byteLength === 0 || data.byteLength > MAX_BYTES) throw new Error('Nothing to save.');
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (!FORMATS[format].check(bytes)) throw new Error('The image is not valid.');
  const safe = String(name || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return { bytes, fileName: `${safe || 'code'}.${format}`, filter: { name: FORMATS[format].name, extensions: [format] } };
}

module.exports = { checkSaveRequest };
