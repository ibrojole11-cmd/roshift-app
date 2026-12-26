// Pictures and 3D files, without anything to install
const zlib = require('zlib');
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const kindOf = b => b.subarray(0, 8).equals(PNG) ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b.toString('latin1', 0, 4) === 'GIF8' ? 'gif' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null;

function chunks(b) {
  const out = [];
  for (let i = 8; i + 12 <= b.length;) { const n = b.readUInt32BE(i); if (i + 12 + n > b.length) break; out.push([b.toString('latin1', i + 4, i + 8), b.subarray(i + 8, i + 8 + n)]); i += 12 + n; }
  return out;
}
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 8; k--;) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out;
}

// Joins PNG frames into one moving PNG, which every browser can play. frames: [{ at: seconds, png: Buffer }]
function movie(frames) {
  const parts = frames.map(f => chunks(f.png)), head = parts[0].find(c => c[0] === 'IHDR')[1];
  const good = frames.map((f, i) => ({ at: f.at, c: parts[i] })).filter(f => f.c.find(c => c[0] === 'IHDR')?.[1].equals(head));
  const count = Buffer.alloc(8); count.writeUInt32BE(good.length, 0);
  const out = [PNG, chunk('IHDR', head), chunk('acTL', count), ...parts[0].filter(c => c[0] === 'PLTE' || c[0] === 'tRNS').map(c => chunk(...c))]; let n = 0;
  good.forEach((f, i) => {
    const next = good[i + 1]?.at ?? f.at + (i ? (f.at - good[0].at) / i : .2), fc = Buffer.alloc(26);
    fc.writeUInt32BE(n++, 0); head.copy(fc, 4, 0, 8); fc.writeUInt16BE(Math.min(65535, Math.max(1, Math.round((next - f.at) * 1000))), 20); fc.writeUInt16BE(1000, 22);
    out.push(chunk('fcTL', fc));
    for (const [type, data] of f.c) if (type === 'IDAT') {
      if (!i) { out.push(chunk('IDAT', data)); continue; }
      const seq = Buffer.alloc(4); seq.writeUInt32BE(n++, 0); out.push(chunk('fdAT', Buffer.concat([seq, data])));
    }
  });
  out.push(chunk('IEND', Buffer.alloc(0))); return { png: Buffer.concat(out), frames: good.length };
}

function decode(b) { // PNG file -> { width, height, data: RGBA }
  if (kindOf(b) !== 'png') throw Error('Only PNG images can be uploaded for now. Save it as a PNG and try again.');
  const all = chunks(b), h = all.find(c => c[0] === 'IHDR')?.[1]; if (!h) throw Error('That PNG is broken.');
  const width = h.readUInt32BE(0), height = h.readUInt32BE(4), depth = h[8], type = h[9], n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!width || !height || width * height > 4e7) throw Error('That image is too big.');
  if (!n || h[12] || (depth !== 8 && depth !== 16)) throw Error('That kind of PNG isn’t supported. Save it again as a normal 8-bit PNG.');
  const step = n * depth / 8, row = width * step, colors = all.find(c => c[0] === 'PLTE')?.[1], clear = all.find(c => c[0] === 'tRNS')?.[1];
  const raw = zlib.inflateSync(Buffer.concat(all.filter(c => c[0] === 'IDAT').map(c => c[1])), { maxOutputLength: (row + 1) * height + 64 });
  if (raw.length < (row + 1) * height) throw Error('That PNG is broken.');
  let last = Buffer.alloc(row); const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)], line = raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1));
    for (let i = 0; i < row; i++) {
      const a = i >= step ? line[i - step] : 0, up = last[i], c = i >= step ? last[i - step] : 0; let add = 0;
      if (filter === 1) add = a; else if (filter === 2) add = up; else if (filter === 3) add = a + up >> 1;
      else if (filter === 4) { const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      line[i] = line[i] + add;
    }
    for (let x = 0; x < width; x++) {
      const i = x * step, o = (y * width + x) * 4, k = depth / 8; let r, g, bl, al = 255;
      if (type === 3) { const p = line[i]; r = colors[p * 3]; g = colors[p * 3 + 1]; bl = colors[p * 3 + 2]; al = clear?.[p] ?? 255; }
      else if (n < 3) { r = g = bl = line[i]; if (n === 2) al = line[i + k]; }
      else { r = line[i]; g = line[i + k]; bl = line[i + 2 * k]; if (n === 4) al = line[i + 3 * k]; }
      data[o] = r; data[o + 1] = g; data[o + 2] = bl; data[o + 3] = al;
    }
    last = line;
  }
  return { width, height, data };
}
function fit(img, most = 1024) { // makes it small enough for Roblox, averaging the pixels it joins
  const s = Math.min(1, most / Math.max(img.width, img.height)); if (s === 1) return img;
  const width = Math.max(1, Math.round(img.width * s)), height = Math.max(1, Math.round(img.height * s)), data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const x0 = Math.floor(x * img.width / width), x1 = Math.max(x0 + 1, Math.floor((x + 1) * img.width / width)), y0 = Math.floor(y * img.height / height), y1 = Math.max(y0 + 1, Math.floor((y + 1) * img.height / height));
    let r = 0, g = 0, b = 0, a = 0;
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const i = (v * img.width + u) * 4, k = img.data[i + 3]; r += img.data[i] * k; g += img.data[i + 1] * k; b += img.data[i + 2] * k; a += k; }
    const o = (y * width + x) * 4; if (a) { data[o] = r / a; data[o + 1] = g / a; data[o + 2] = b / a; } data[o + 3] = a / ((x1 - x0) * (y1 - y0));
  }
  return { width, height, data };
}

function readObj(text, scale = 1) { // a 3D model saved as OBJ, the plain text format Blender can export
  const v = [], f = [];
  for (const line of text.split('\n')) {
    const [kind, ...rest] = line.trim().split(/\s+/);
    if (kind === 'v') v.push(rest.slice(0, 3).map(n => Number(n) * scale));
    else if (kind === 'f') { const p = rest.map(x => { const n = parseInt(x); return n < 0 ? v.length + n + 1 : n; }); for (let i = 1; i < p.length - 1; i++) f.push([p[0], p[i], p[i + 1]]); }
  }
  if (!f.length || v.some(p => p.length < 3 || !p.every(Number.isFinite)) || f.some(t => t.some(n => !(n >= 1 && n <= v.length)))) throw Error('That OBJ file has no usable model in it.');
  if (f.length > 20000 || v.length > 60000) throw Error(`That model has ${f.length} triangles. Roblox takes up to 20,000, so simplify it in Blender first (Decimate).`);
  const low = [0, 1, 2].map(i => Math.min(...chunked(v, i))), high = [0, 1, 2].map(i => Math.max(...chunked(v, i))), mid = low.map((x, i) => (x + high[i]) / 2);
  return { v: v.map(p => p.map((x, i) => +(x - mid[i]).toFixed(4))), f }; // centered, so its position is its middle
}
function chunked(v, i) { let lo = Infinity, hi = -Infinity; for (const p of v) { if (p[i] < lo) lo = p[i]; if (p[i] > hi) hi = p[i]; } return [lo, hi]; }
module.exports = { kindOf, movie, decode, fit, readObj, chunk, PNG };
