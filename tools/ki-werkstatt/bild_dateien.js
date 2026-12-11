// PNG- und ZIP-Dateien schreiben (Node, ohne externe Pakete) – genutzt von den Beispiel-Erzeugern der KI-Werkstatt.
'use strict';
const zlib = require('zlib');

// ------------------------------------------------------------ PNG schreiben (RGB, 8 Bit, Filter je Zeile der kleinste)
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = buf => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(typ, daten) {
  const t = Buffer.from(typ, 'ascii'), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(daten.length); crc.writeUInt32BE(crc32(Buffer.concat([t, daten])));
  return Buffer.concat([len, t, daten, crc]);
}
function png(w, h, rgb) {
  const zeile = w * 3, roh = Buffer.alloc((zeile + 1) * h);
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < h; y++) {
    let best = null, bestSumme = Infinity;
    for (let f = 0; f < 5; f++) {
      const z = Buffer.alloc(zeile); let summe = 0;
      for (let i = 0; i < zeile; i++) {
        const x = rgb[y * zeile + i], a = i >= 3 ? rgb[y * zeile + i - 3] : 0, b = y ? rgb[(y - 1) * zeile + i] : 0, c = y && i >= 3 ? rgb[(y - 1) * zeile + i - 3] : 0;
        const v = (x - [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]) & 0xff; z[i] = v; summe += v < 128 ? v : 256 - v;
      }
      if (summe < bestSumme) { bestSumme = summe; best = [f, z]; }
    }
    roh[y * (zeile + 1)] = best[0]; best[1].copy(roh, y * (zeile + 1) + 1);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; // 8 Bit, RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(roh, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ------------------------------------------------------------ ZIP schreiben (ohne Kompression – PNG ist schon komprimiert)
function zip(dateien) { // [[name, Buffer]]
  const teile = [], verz = []; let pos = 0;
  for (const [name, daten] of dateien) {
    const n = Buffer.from(name, 'utf8'), c = crc32(daten), k = Buffer.alloc(30);
    k.writeUInt32LE(0x04034b50, 0); k.writeUInt16LE(20, 4); k.writeUInt16LE(0x0800, 6); k.writeUInt16LE(0, 8); k.writeUInt32LE(0x00210000, 10);
    k.writeUInt32LE(c, 14); k.writeUInt32LE(daten.length, 18); k.writeUInt32LE(daten.length, 22); k.writeUInt16LE(n.length, 26); k.writeUInt16LE(0, 28);
    const v = Buffer.alloc(46); v.writeUInt32LE(0x02014b50, 0); v.writeUInt16LE(20, 4); v.writeUInt16LE(20, 6); v.writeUInt16LE(0x0800, 8); v.writeUInt16LE(0, 10);
    v.writeUInt32LE(0x00210000, 12); v.writeUInt32LE(c, 16); v.writeUInt32LE(daten.length, 20); v.writeUInt32LE(daten.length, 24); v.writeUInt16LE(n.length, 28); v.writeUInt32LE(pos, 42);
    teile.push(k, n, daten); verz.push(v, n); pos += 30 + n.length + daten.length;
  }
  const vz = Buffer.concat(verz), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(dateien.length, 8); e.writeUInt16LE(dateien.length, 10); e.writeUInt32LE(vz.length, 12); e.writeUInt32LE(pos, 16);
  return Buffer.concat([...teile, vz, e]);
}

// ------------------------------------------------------------ PNG lesen (nur für den Test: Node hat keinen Bilddekoder)
function lesePng(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), typ = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); if (typ === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } if (typ === 'IDAT') idat.push(d); p += 12 + len; }
  if (ct !== 2) throw new Error('nur RGB-PNG');
  const roh = zlib.inflateSync(Buffer.concat(idat)), z = w * 3, rgb = new Uint8Array(z * h);
  const paeth = (a, b, c) => { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < h; y++) { const f = roh[y * (z + 1)]; for (let i = 0; i < z; i++) { const x = roh[y * (z + 1) + 1 + i], a = i >= 3 ? rgb[y * z + i - 3] : 0, b = y ? rgb[(y - 1) * z + i] : 0, c = y && i >= 3 ? rgb[(y - 1) * z + i - 3] : 0; rgb[y * z + i] = (x + [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]) & 0xff; } }
  const rgba = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { rgba.set(rgb.subarray(i * 3, i * 3 + 3), i * 4); rgba[i * 4 + 3] = 255; }
  return { w, h, rgba };
}

module.exports = { png, zip, crc32, lesePng };
