// Minimal zip: write (stored, no compression, so no dependencies) and read (stored or deflate, via the
// browser's DecompressionStream). Paths are checked on read: no absolute paths, no "..", size caps.
'use strict';
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BKZip = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: false });
  const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const ITEMS = '.bengkel-items.json';
  const MiB = 1024 * 1024;
  // Binary sources are encoded once inside the project’s item collection.
  const LIMITS = { files: 3000, file: 2 * MiB, project: 8 * MiB, source: 10 * MiB, items: 24 * MiB, total: 40 * MiB };
  function fileLimit(path) {
    const name = path.split('/').at(-1);
    if (name === ITEMS) return LIMITS.items;
    return name === '.bengkel-bench.json' ? LIMITS.project : LIMITS.file;
  }

  // entries: [{ path, text }] → Uint8Array
  function makeZip(entries, date = new Date()) {
    const dosTime = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1);
    const dosDate = (Math.max(0, date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
    const chunks = [], central = []; let offset = 0;
    const push = (u) => { chunks.push(u); offset += u.length; };
    for (const e of entries) {
      const name = enc.encode(e.path), data = enc.encode(e.text), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      const at = offset;
      push(new Uint8Array(lh.buffer)); push(name); push(data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, at, true);
      central.push(new Uint8Array(ch.buffer), name);
    }
    const start = offset; let size = 0;
    for (const c of central) { push(c); size += c.length; }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, size, true); end.setUint32(16, start, true);
    push(new Uint8Array(end.buffer));
    if (offset > LIMITS.total || entries.length > LIMITS.files) throw new Error('This export is too large. Export individual projects instead.');
    const out = new Uint8Array(offset); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  async function inflate(raw, limit) {
    const ds = new DecompressionStream('deflate-raw');
    const w = ds.writable.getWriter(); w.write(raw); w.close();
    const parts = []; let n = 0; const r = ds.readable.getReader();
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > limit) throw new Error('a file in the zip is too large'); parts.push(value); }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  const okPath = (p) => { const s = p.split('/'); return p && !p.startsWith('/') && !p.includes('\\') && !/^[A-Za-z]:/.test(p) && !s.some((x, i) => x === '..' || x === '.' || (x === '' && i < s.length - 1)); };

  // → [{ path, text }] for the text files (.md and .json) in the zip; other files are skipped.
  async function readZip(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let e = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('that is not a zip file');
    const count = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
    if (count > LIMITS.files) throw new Error('the zip has too many files');
    const out = []; let total = 0;
    for (let i = 0; i < count; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('the zip is damaged');
      const checksum = v.getUint32(p + 16, true), flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
      const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (name.endsWith('/') || name.startsWith('__MACOSX/')) continue;
      if (!okPath(name)) throw new Error(`the zip has an unsafe path: ${name.slice(0, 80)}`);
      if (!/\.(md|json)$/i.test(name)) continue;
      if (flags & 1) throw new Error('encrypted zips are not supported');
      if (usize > fileLimit(name) || csize > LIMITS.total) throw new Error(`${name} is too large`);
      if ((total += usize) > LIMITS.total) throw new Error('the zip is too large');
      if (v.getUint32(lo, true) !== 0x04034b50) throw new Error('the zip is damaged');
      const start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      const raw = bytes.subarray(start, start + csize);
      let data;
      if (method === 0) data = raw; else if (method === 8) data = await inflate(raw, usize); else throw new Error(`${name}: unsupported zip method ${method}`);
      if (data.length !== usize || crc32(data) !== checksum) throw new Error('the zip is damaged');
      out.push({ path: name, text: dec.decode(data) });
    }
    return out;
  }
  return { makeZip, readZip, crc32, LIMITS, fileLimit, ITEMS };
});
