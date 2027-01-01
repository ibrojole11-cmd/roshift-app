// The maths every part of an effect shares: repeatable chance, smooth noise, lightning and crack lines, colours
function chance(seed) { let a = (Number(seed) || 1) * 2654435761 >>> 0; const r = () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; r(); r(); r.in = (a, b) => a + (b - a) * r(); r.pick = l => l[Math.floor(r() * l.length)]; r.sign = () => r() < .5 ? -1 : 1; return r; }
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Smooth noise, about -1 to 1. px, py, pz: after how many steps it repeats, so pictures can tile and loop
const P = new Uint8Array(512); { const r = chance(77), l = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } for (let i = 0; i < 512; i++) P[i] = l[i & 255]; }
const turn = (i, n) => n ? (i % n + n) % n : i & 255, fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const slope = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
function noise(x, y, z = 0, px = 0, py = 0, pz = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), x0 = turn(X, px), x1 = turn(X + 1, px), y0 = turn(Y, py), y1 = turn(Y + 1, py), z0 = turn(Z, pz), z1 = turn(Z + 1, pz);
  x -= X; y -= Y; z -= Z; const u = fade(x), v = fade(y), w = fade(z), h = (a, b, c) => P[P[P[a & 255] + b & 255] + c & 255];
  const a = mix(mix(slope(h(x0, y0, z0), x, y, z), slope(h(x1, y0, z0), x - 1, y, z), u), mix(slope(h(x0, y1, z0), x, y - 1, z), slope(h(x1, y1, z0), x - 1, y - 1, z), u), v);
  const b = mix(mix(slope(h(x0, y0, z1), x, y, z - 1), slope(h(x1, y0, z1), x - 1, y, z - 1), u), mix(slope(h(x0, y1, z1), x, y - 1, z - 1), slope(h(x1, y1, z1), x - 1, y - 1, z - 1), u), v);
  return mix(a, b, w);
}
function fbm(x, y, z = 0, n = 4, px = 0, py = 0, pz = 0) { let s = 0, a = .5, k = 1; for (let i = 0; i < n; i++) { s += a * noise(x * k + i * 17, y * k + i * 31, z * k, px * k, py * k, pz * k); a *= .5; k *= 2; } return s; }
const ridge = (x, y, z, n, px, py, pz) => { let s = 0, a = .55, k = 1; for (let i = 0; i < n; i++) { const v = 1 - Math.abs(noise(x * k + i * 13, y * k + i * 7, z * k, px * k, py * k, pz * k)) * 1.9; s += a * v * v; a *= .5; k *= 2; } return s; };

// One jagged line between two points: halved again and again, each new middle pushed sideways
function jag(r, a, b, rough, depth) {
  let l = [a, b], push = Math.hypot(b[0] - a[0], b[1] - a[1]) * rough;
  for (let i = 0; i < depth; i++) { const next = [l[0]]; for (let j = 1; j < l.length; j++) { const p = l[j - 1], q = l[j], dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, k = r.in(-1, 1) * push, s = r.in(.38, .62); next.push([p[0] + dx * s - dy / n * k, p[1] + dy * s + dx / n * k], q); } l = next; push *= .56; }
  return l;
}
// Lightning: a main line with branches that fork again. Gives [{ pts, w, power }], w is how thick, from 1 down
function lightning(r, a, b, { detail = 1, rough = .16, branches = 7, spread = .8, reach = .42 } = {}) {
  const out = [], deep = clamp(Math.round(5.6 + Math.log2(detail)), 4, 7);
  const grow = (a, b, w, power, left, depth) => {
    const pts = jag(r, a, b, rough, depth); out.push({ pts, w, power, tip: left < 2 || w < 1 }); if (!left) return;
    const n = Math.round((w === 1 ? branches * detail : 2.4 * detail) * r.in(.8, 1.2)), long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i < n; i++) { const at = r.in(.08, .88), p = pts[Math.floor(at * (pts.length - 1))], dir = Math.atan2(b[1] - a[1], b[0] - a[0]) + r.sign() * r.in(.28, spread), len = long * (1 - at * .55) * r.in(.35, 1) * reach; grow(p, [p[0] + Math.cos(dir) * len, p[1] + Math.sin(dir) * len], w * r.in(.34, .58), power * r.in(.45, .75), left - 1, Math.max(2, depth - 1)); }
  };
  grow(a, b, 1, 1, detail < .7 ? 1 : 2, deep); return out;
}
// Cracks in the ground: thick at the middle, splitting on the way out. The picture and the glowing 3D shape both use this, so they fit on each other
function cracks(seed, { detail = 1, arms = 9 } = {}) {
  const r = chance(seed), out = [], n = Math.max(4, Math.round(arms * (.75 + .25 * detail))), first = r() * 6.28;
  const grow = (p, dir, len, w, left) => {
    const steps = Math.max(3, Math.round(len * 16)), pts = [[p[0], p[1], w]]; let d = dir, x = p[0], y = p[1];
    for (let i = 1; i <= steps; i++) { d += r.in(-.55, .55); d = mix(d, dir, .35); x += Math.cos(d) * len / steps; y += Math.sin(d) * len / steps; const k = i / steps; pts.push([x, y, w * Math.pow(1 - k, .7) * r.in(.75, 1.15)]); if (left && i > 1 && i < steps - 1 && r() < .2 * detail) grow([x, y], d + r.sign() * r.in(.5, 1.15), len * (1 - k) * r.in(.35, .75), w * (1 - k) * .62, left - 1); }
    out.push(pts);
  };
  for (let i = 0; i < n; i++) grow([0, 0], first + (i + r.in(-.3, .3)) / n * 6.283, r.in(.55, .94), .034 * r.in(.7, 1.25), detail > 1.4 ? 3 : 2);
  return out;
}

/* ---- colours ---- */
const rgb = hex => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim()); if (!m) throw Error(`“${hex}” isn’t a colour. Write colours like #3aa0ff.`); const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const hex = c => '#' + c.map(x => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
function hsv([r, g, b]) { r /= 255; g /= 255; b /= 255; const m = Math.max(r, g, b), d = m - Math.min(r, g, b); let h = 0; if (d) h = m === r ? (g - b) / d % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, m ? d / m : 0, m]; }
function fromHsv(h, s, v) { h = (h % 360 + 360) % 360 / 60; const f = n => { const k = (n + h) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; return [f(5), f(3), f(1)]; }
// A few shades that belong together, from one colour: white-hot middle, light, main, deep (turned a little colder), dark
function shades(main, more = {}) {
  const [h, s, v] = hsv(rgb(main)), warm = h < 65 || h > 330, gray = s < .08, to = warm ? -14 : h < 160 ? 16 : h < 250 ? 14 : -12;
  return { core: hex(fromHsv(warm ? h + 18 : h, gray ? 0 : .06, 1)), light: hex(fromHsv(warm ? h + 14 : h - to * .6, gray ? s : clamp(s * .48, .12, .55), 1)), main: hex(rgb(main)), deep: hex(fromHsv(h + to, gray ? s : clamp(s * 1.08, .3, 1), clamp(v * .72, .3, .8))), dark: hex(fromHsv(h + to * 1.4, gray ? s : clamp(s, .3, .85), .2)), ...Object.fromEntries(Object.entries(more).filter(([, x]) => x).map(([k, x]) => [k, hex(rgb(x))])) };
}
module.exports = { chance, clamp, mix, smooth, noise, fbm, ridge, jag, lightning, cracks, rgb, hex, hsv, fromHsv, shades };
