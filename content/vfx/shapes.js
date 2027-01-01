// The 3D shapes the AI can model for an effect. Like the brushes these are tools, not finished things: the AI gives the outline, path or roughness.
// shape({ make, ... }) gives { v, f, n, fn, uv, fuv, size } centred on 0, with numbers counted from 1, like Studio wants them
const { chance, clamp, mix, noise, cracks, lightning } = require('./lines.js');
const TAU = Math.PI * 2, sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const MOST = 6000;
function smoothPath(pts, n) { const at = (i) => pts[clamp(i, 0, pts.length - 1)], out = []; for (let i = 0; i <= n; i++) { const x = i / n * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(x)), t = x - k, [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)]; out.push(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } return out; }
function grid(rows, { both = true, wrap = false } = {}) { // rows of points with a picture place each, joined into a surface
  const v = [], uv = [], f = [], w = rows[0].length; for (const row of rows) for (const p of row) { v.push(p.slice(0, 3)); uv.push([p[3], p[4]]); }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j + 1, b = a + 1, c = a + w, d = c + 1; f.push([a, c, b], [b, c, d]); }
  return { v, uv, f, fuv: f.map(t => [...t]), both, smooth: true };
}
const MAKE = {
  // spins an outline around the up axis: rings, domes, cones, tubes, bowls, pillars, shockwave walls. outline: [[how far out, how high], ...]
  spin({ outline, sides = 40, around = 360, smooth: soft = true, wave = 0, seed = 1, repeat = 1 }) {
    const pts = soft && outline.length > 2 ? smoothPath(outline, Math.min(24, outline.length * 4)) : outline, m = clamp(Math.round(sides), 3, 96), rows = []; let run = 0; const long = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0) || 1;
    for (let i = 0; i < pts.length; i++) { if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); rows.push(Array.from({ length: m + 1 }, (_, j) => { const q = j / m, a = q * around * TAU / 360, k = 1 + wave * noise(q * 9, i * .35, seed % 50, around === 360 ? 9 : 0) * 1.4, [r, y] = pts[i]; return [Math.cos(a) * r * k, y * (1 + wave * noise(q * 13, 3, seed % 50, around === 360 ? 13 : 0)), Math.sin(a) * r * k, q * repeat, 1 - run / long]; })); }
    return grid(rows);
  },
  // a flat band along a path: sword cuts, spirals, ribbons, swooshes. path: [[x, y, z], ...]. width can be one number or [[along, width], ...]. face: which way its flat side looks
  ribbon({ path, width = .3, face = [0, 1, 0], turns, radius = 1, height = 2, arc, repeat = 1, curve = 0 }) {
    let pts = path; if (turns) pts = Array.from({ length: Math.ceil(turns * 20) + 1 }, (_, i, ) => { const t = i / Math.ceil(turns * 20), a = t * turns * TAU, r = Array.isArray(radius) ? mix(radius[0], radius[1], t) : radius; return [Math.cos(a) * r, t * height, Math.sin(a) * r]; }); else if (arc) { const r = Array.isArray(radius) ? radius[0] : radius; pts = Array.from({ length: 33 }, (_, i) => { const a = (i / 32 - .5) * arc * TAU / 360; return [Math.sin(a) * r, 0, -Math.cos(a) * r]; }); }
    if (!pts || pts.length < 2) throw Error('A ribbon needs path, turns or arc.'); const P = path && pts.length > 2 ? smoothPath(pts, Math.min(60, pts.length * 8)) : pts, n = P.length - 1, W = t => { if (!Array.isArray(width)) return width; let i = 1; while (i < width.length - 1 && width[i][0] < t) i++; const a = width[i - 1], b = width[i]; return mix(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0] || 1))); };
    return grid([0, .5, 1].map(h => P.map((p, i) => { const along = unit(sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)])), flat = turns ? [0, 1, 0] : unit(cross(along, face)), w = W(i / n), lift = curve * w * (1 - Math.pow(h * 2 - 1, 2)); const up = turns ? unit([p[0], 0, p[2]]) : face; return [0, 1, 2].map(k => p[k] + flat[k] * (turns ? h - .5 : arc ? h - 1 : h - .5) * w + up[k] * lift).concat([i / n * repeat, arc ? 1 - h : h]); })));
  },
  // a broken stone or chunk. flat makes a slab out of it
  rock({ seed = 1, rough = .35, flat = 1, detail = 2, cuts = 7 }) {
    const g = (1 + Math.sqrt(5)) / 2; let v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit), f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let s = 0; s < clamp(Math.round(detail), 0, 3); s++) { const mid = new Map(), m = (a, b) => { const k = a < b ? a * 1e5 + b : b * 1e5 + a; if (!mid.has(k)) { mid.set(k, v.length); v.push(unit(v[a].map((x, i) => x + v[b][i]))); } return mid.get(k); }; f = f.flatMap(([a, b, c]) => { const x = m(a, b), y = m(b, c), z = m(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
    const r = chance(seed), planes = Array.from({ length: Math.round(cuts) }, () => ({ n: unit([r.in(-1, 1), r.in(-1, 1), r.in(-1, 1)]), d: r.in(.45, .85) })); v = v.map(p => { let q = p; for (const { n, d } of planes) { const k = q[0] * n[0] + q[1] * n[1] + q[2] * n[2]; if (k > d) q = q.map((x, i) => x - n[i] * (k - d)); } const k = 1 + rough * noise(p[0] * 2.3 + seed, p[1] * 2.3, p[2] * 2.3); return [q[0] * k, q[1] * k * flat, q[2] * k]; }); return { v, f: f.map(t => t.map(i => i + 1)), uv: v.map(p => [p[0] * .5 + .5, p[2] * .5 + .5]), sharp: true };
  },
  // a spike or crystal: pointed, can lean and have flat sides
  spike({ seed = 1, sides = 5, lean = .2, rough = .25, blunt = .35, steps = 3 }) {
    const r = chance(seed), m = clamp(Math.round(sides), 3, 12), dir = r() * TAU, v = [], uv = [], f = [], rad = Array.from({ length: m }, () => r.in(1 - rough, 1 + rough)), n = clamp(Math.round(steps), 1, 6); for (let i = 0; i <= n; i++) { const h = i / (n + 1), w = .5 * Math.pow(1 - h, blunt) * (i === n ? .8 : 1); for (let j = 0; j < m; j++) { const a = j / m * TAU; v.push([Math.cos(a) * w * rad[j] + Math.cos(dir) * lean * h * h, h * 2, Math.sin(a) * w * rad[j] + Math.sin(dir) * lean * h * h]); uv.push([j / m, 1 - h]); } } v.push([Math.cos(dir) * lean, 2, Math.sin(dir) * lean], [0, 0, 0]); uv.push([.5, 0], [.5, 1]); const tip = v.length - 1, low = v.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j + 1, b = i * m + (j + 1) % m + 1; f.push([a, a + m, b], [b, a + m, b + m]); } for (let j = 0; j < m; j++) { f.push([n * m + j + 1, tip, n * m + (j + 1) % m + 1], [j + 1, (j + 1) % m + 1, low]); } return { v, f, uv, sharp: true };
  },
  // glowing cracks that lie on the ground. With the same seed, count and detail they fit exactly on a picture made with the cracks brush
  cracks({ seed = 1, detail = 1, count = 9, thick = 1, size = 1, lift = .004 }) {
    const v = [], uv = [], f = []; for (const P of cracks(seed, { detail, arms: count })) { const at = v.length; P.forEach(([x, y, w], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * w * .5 * thick, ny = (b[0] - a[0]) / l * w * .5 * thick; for (const k of [-1, 1]) { v.push([(x + nx * k) * size, 0, -(y + ny * k) * size]); uv.push([k / 2 + .5, i / P.length]); } v.push([x * size, lift + w * .25, -y * size]); uv.push([.5, i / P.length]); if (i) { const q = at + i * 3 + 1, p = q - 3; f.push([p, p + 2, q], [q, p + 2, q + 2], [p + 2, p + 1, q + 2], [q + 2, p + 1, q + 1]); } }); } return { v, f, uv, smooth: true, both: true };
  },
  // a solid lightning bolt with forks, from the top to the bottom
  bolt({ seed = 1, detail = 1, forks = 4, thick = .03, rough = .14, height = 2, sides = 4 }) {
    const v = [], uv = [], f = [], r = chance(seed), m = clamp(Math.round(sides), 3, 6); for (const l of lightning(chance(seed), [0, height / 2], [0, -height / 2], { detail: detail * .6, forks, branches: forks, rough, reach: .38 })) { const bend = r.in(-.5, .5), step = Math.max(1, Math.floor(l.pts.length / 34)), P = l.pts.filter((_, i) => i % step === 0 || i === l.pts.length - 1), at = v.length; P.forEach(([x, y], i) => { const t = i / (P.length - 1), w = thick * l.w * (l.tip ? 1 - t * .92 : 1), z = bend * (x - P[0][0]) + noise(y * 3, at % 17, 2) * rough * .6 * height * (l.w === 1 ? 1 : .5); for (let j = 0; j < m; j++) { const a = j / m * TAU; v.push([x + Math.cos(a) * w, y, z + Math.sin(a) * w]); uv.push([j / m, t]); } if (i) for (let j = 0; j < m; j++) { const q = at + i * m + j + 1, b = at + i * m + (j + 1) % m + 1; f.push([q - m, b - m, q], [q, b - m, b]); } }); } return { v, f, uv, smooth: true };
  },
  // one flat sheet that lies on the ground, for big pictures like magic circles and portals. Its picture is seen from above
  sheet({ round = true }) { const m = round ? 32 : 4, v = [[0, 0, 0]], uv = [[.5, .5]], f = []; for (let i = 0; i < m; i++) { const a = (i + (round ? 0 : .5)) / m * TAU, k = round ? 1 : Math.SQRT2; v.push([Math.cos(a) * k, 0, Math.sin(a) * k]); uv.push([.5 + Math.cos(a) * k / 2, .5 + Math.sin(a) * k / 2]); } for (let i = 1; i <= m; i++) f.push([1, i % m + 1 + 1, i + 1]); return { v, f, uv, both: true, smooth: true }; },
  // any shape from the AI's own points and triangles
  custom({ points, triangles, spots, soft = false }) { return { v: points, f: triangles, uv: spots || points.map(p => [p[0] * .5 + .5, p[2] * .5 + .5]), sharp: !soft, smooth: soft }; },
};
function shape(s) {
  const make = MAKE[s.make]; if (!make) throw Error(`There is no shape tool called ${s.make}. They are: ${Object.keys(MAKE).join(', ')}.`); let { v, f, uv, both, sharp } = make(s); f = f.filter(t => new Set(t).size === 3);
  if (!f.length || v.some(p => p.length < 3 || !p.every(Number.isFinite)) || f.some(t => t.some(i => !(Number.isInteger(i) && i >= 1 && i <= v.length)))) throw Error('The shape has broken points.');
  const face = f.map(([a, b, c]) => cross(sub(v[b - 1], v[a - 1]), sub(v[c - 1], v[a - 1]))), keep = f.map((_, i) => Math.hypot(...face[i]) > 1e-10); let fn, n;
  if (sharp) { n = face.map(unit); fn = f.map((_, i) => [i + 1, i + 1, i + 1]); } else { const sum = v.map(() => [0, 0, 0]), key = new Map(), same = v.map(p => { const k = p.map(x => x.toFixed(4)).join(); if (!key.has(k)) key.set(k, key.size); return key.get(k); }), join = Array.from({ length: key.size }, () => [0, 0, 0]); f.forEach((t, i) => t.forEach(j => { for (let c = 0; c < 3; c++) join[same[j - 1]][c] += face[i][c]; })); sum.forEach((_, i) => { sum[i] = unit(join[same[i]]); }); n = sum; fn = f.map(t => [...t]); }
  let F = f.filter((_, i) => keep[i]), FN = fn.filter((_, i) => keep[i]), FUV = F.map(t => [...t]); if (!F.length) throw Error('The shape is completely flat in one line, so nothing would show.');
  if (both) { const k = n.length, flip = t => [t[0], t[2], t[1]]; n = [...n, ...n.map(p => p.map(x => -x))]; FN = [...FN, ...FN.map(t => flip(t).map(i => i + k))]; FUV = [...FUV, ...FUV.map(flip)]; F = [...F, ...F.map(flip)]; } // seen from both sides
  if (F.length > MOST) throw Error(`That shape has ${F.length} triangles. Keep effects under ${MOST}: fewer sides, less detail.`);
  const low = [0, 1, 2].map(i => Math.min(...v.map(p => p[i]))), high = [0, 1, 2].map(i => Math.max(...v.map(p => p[i]))), mid = low.map((x, i) => (x + high[i]) / 2), r = x => +x.toFixed(4);
  return { v: v.map(p => p.map((x, i) => r(x - mid[i]))), f: F, n: n.map(p => p.map(r)), fn: FN, uv: uv.map(p => p.map(r)), fuv: FUV, size: low.map((x, i) => r(Math.max(.002, high[i] - x))), middle: mid.map(r) };
}
module.exports = { shape, MAKES: Object.keys(MAKE) };
