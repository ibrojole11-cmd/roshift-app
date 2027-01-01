// The brushes the AI paints with. Nothing here is a finished effect: the AI decides for every picture which brushes, where, how big, how they move and in which colours.
// paint({ size: [w, h], frames, draw: [{ brush, ... }], color, tile, seed }, shades) gives { width, height, data: RGBA, grid }
// Places go from -1 to 1, with 0, 0 in the middle and up as plus. Any number can also be [[time, value], ...] and then it changes over the frames.
// Beams and trails run from the bottom of a picture to its top, so pictures for them stand up and repeat in y
const { chance, clamp, mix, smooth, noise, fbm, ridge, lightning, cracks, rgb } = require('./lines.js');
const TAU = Math.PI * 2, each = (w, h, f) => { for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) f(x, y, i); };
const over = (v, t) => { if (!Array.isArray(v) || !Array.isArray(v[0])) return v; let i = 1; while (i < v.length - 1 && v[i][0] < t) i++; const a = v[i - 1], b = v[i] || a, k = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0])) : 1; return Array.isArray(a[1]) ? a[1].map((x, j) => mix(x, b[1][j], k)) : mix(a[1], b[1], k); };
const pair = (v, d) => v == null ? d : Array.isArray(v) ? v : [v, v];

/* ---- colours: how bright a spot is decides which colour it gets ---- */
function table(color, shades) {
  const out = new Uint8ClampedArray(301 * 3); if (color === 'white') return out.fill(255);
  const list = Array.isArray(color) ? color.map(([t, c]) => [+t, c]) : [[.16, shades.deep], [.42, shades.main], [.74, shades.main], [1.02, shades.light], [1.28, shades.core]], stops = [[-1, list[0][1]], ...list, [9, list.at(-1)[1]]].map(([t, c]) => [t, rgb(c)]);
  for (let i = 0; i <= 300; i++) { const t = i / 200, n = Math.max(1, stops.findIndex(s => s[0] >= t)), a = stops[n - 1], b = stops[n], k = clamp((t - a[0]) / (b[0] - a[0] || 1)); for (let c = 0; c < 3; c++) out[i * 3 + c] = mix(a[1][c], b[1][c], k); }
  return out;
}

/* ---- a glowing line, the base of most brushes. Sizes are in pixels here ---- */
function stroke(c, pts, wide, glow, power, { taper = 0, tile = false } = {}) {
  const n = pts.length - 1, far = glow * 3.2 + wide;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-6, k = taper ? 1 - taper * (i + .5) / n : 1, w = Math.max(.45, wide * k), p = power * (taper ? mix(1, k, .7) : 1);
    const y0 = Math.floor(Math.min(ay, by) - far), y1 = Math.ceil(Math.max(ay, by) + far), x0 = Math.max(0, Math.floor(Math.min(ax, bx) - far)), x1 = Math.min(c.w - 1, Math.ceil(Math.max(ax, bx) + far));
    for (let y = tile ? y0 : Math.max(0, y0); y <= (tile ? y1 : Math.min(c.h - 1, y1)); y++) { const row = (tile ? (y % c.h + c.h) % c.h : y) * c.w; for (let x = x0; x <= x1; x++) {
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / L), d = Math.hypot(x - ax - dx * t, y - ay - dy * t); if (d > far) continue;
      const v = p * (1.3 * (1 - smooth(w * .3, w + 1, d)) + (glow ? .62 * Math.exp(-d / (glow * .42 + .6)) + .24 * Math.exp(-d * d / (glow * glow * 2.2 + 1)) : 0)), o = row + x; if (v > c.d[o]) c.d[o] = v;
    } }
  }
}

/* ---- the brushes. c: an empty canvas, o: the AI's settings at this moment, t: 0 to 1 over the frames, r: chance, k: { px, seed, f, n, tile } ---- */
const polar = (c, o, f) => { const [ax, ay] = pair(o.at, [0, 0]), sx = c.w / 2, sy = c.h / 2, sq = pair(o.squash, [1, 1]); each(c.w, c.h, (x, y, i) => { const u = ((x + .5) / sx - 1 - ax) / sq[0], v = (1 - (y + .5) / sy - ay) * (c.h / c.w) / sq[1]; c.d[i] = f(Math.hypot(u, v), Math.atan2(v, u), u, v); }); };
const spin = o => (o.spin || 0) * Math.PI / 180, period = n => Math.max(1, Math.round(n));
const BRUSH = {
  glow(c, o) { const s = o.size ?? .5, q = o.sharp ?? 1; polar(c, o, d => { const k = d / Math.max(.001, s); return (.75 * Math.exp(-k * k * 2.6 * q) + .3 * Math.exp(-k * 1.9 * q)) * (1 - smooth(1.5, 2.6, k)); }); },
  rays(c, o, t, r) {
    const n = Math.round(o.count ?? 16), len = pair(o.length, [.3, .9]), a0 = spin(o), list = Array.from({ length: n }, (_, i) => ({ a: o.even ? i / n * TAU : r() * TAU, l: mix(len[0], len[1], o.even ? (i % 2 ? 0 : 1) : Math.pow(r(), 1.3)), w: (o.width ?? .02) * r.in(.5, 1.3), p: r.in(.5, 1.1) })), from = o.inner ?? 0;
    polar(c, o, (d, _, u, v) => { let s = 0; for (const q of list) { const a = q.a + a0, l = u * Math.cos(a) + v * Math.sin(a); if (l <= from || l > q.l) continue; const off = Math.abs(u * Math.sin(a) - v * Math.cos(a)), k = (l - from) / (q.l - from || 1); s = o.hard ? Math.max(s, q.p * (1 - smooth(q.w * (.2 + k), q.w * (.2 + k) + .008, off)) * smooth(0, .25, k) * (1 - smooth(.88, 1, k))) : s + q.p * (1 - k) * (1 - k) * Math.exp(-off / (q.w * (.25 + (1 - k) * .75))) * (from ? smooth(0, .15, k) : 1); } return s; });
  },
  ring(c, o, t, r, k) { const R = o.radius ?? .8, w = Math.max(.002, o.width ?? .03), rough = o.rough ?? .3, torn = o.torn ?? 0, m = period(o.count ?? 14), z = k.seed % 83; polar(c, o, (d, a) => { const q = (a / TAU + 1 + (o.spin || 0) / 360) % 1, edge = R + (o.sides ? R * (Math.cos(Math.PI / o.sides) / Math.cos((q * o.sides % 1 - .5) * TAU / o.sides) - 1) : 0) + fbm(q * m, t * 1.5, z, 4, m) * rough * .22, x = edge - d; return x > 0 ? 1.25 * Math.exp(-x / w) + (torn ? torn * Math.exp(-x / (w * 7)) * Math.pow(clamp(ridge(q * m * 2, d * 2.2 - t, z, 3, m * 2) * 1.15 - .1), 2) : 0) : 1.25 * Math.exp(x / (w * .6)); }); },
  lightning(c, o, t, r0, k) { // between two points, or count arms out from the middle
    const beat = Math.floor((o.change ?? 1) >= 1 ? k.f / (o.change ?? 1) : 0), detail = o.detail ?? 1, X = ([x, y]) => [(x + 1) * c.w / 2, (1 - y) * c.h / 2], arms = Math.round(o.count ?? 0), from = pair(o.from, [0, 1]), to = pair(o.to, [0, -1]), run = (a, b, r, p) => { for (const l of lightning(r, a, b, { detail: detail * (c.w >= 512 ? 2 : .8), rough: o.rough ?? .13, branches: o.forks ?? 5, spread: o.spread ?? .95, reach: o.reach ?? .4 })) stroke(c, l.pts, Math.max(.55, l.w * (o.thick ?? .02) * c.w / 2), (o.glow ?? .03) * c.w / 2 * (.4 + l.w * .6), l.power * p, { taper: l.tip || arms ? .8 : 0, tile: k.tile.y }); };
    if (!arms) return run(X(from), X(to), chance(k.seed + beat * 101), 1);
    const len = pair(o.length, [.6, .9]), base = spin(o); for (let i = 0; i < arms; i++) { const q = chance(k.seed + i * 37 + (o.random ? beat * 577 : 0)), a = base + (o.random ? q() * TAU : (i + q.in(-.35, .35)) / arms * TAU), l = mix(len[0], len[1], q()), inn = (o.inner ?? 0), r = chance(k.seed + i * 37 + beat * 991), at = pair(o.at, [0, 0]), p = o.flicker && r() < o.flicker ? .3 : 1; if (l - inn < .03) continue; run(X([at[0] + Math.cos(a) * inn, at[1] + Math.sin(a) * inn]), X([at[0] + Math.cos(a) * l, at[1] + Math.sin(a) * l]), r, p); }
  },
  noise(c, o, t, r, k) { // look: veins (energy), cloud (soft), streaks (long and thin). polar wraps it around the middle, twist makes a spiral
    const z = k.seed % 91, sc = pair(o.scale, [4, 4]), deep = Math.round(3 + (o.detail ?? 1)), flow = pair(o.flow, [0, 0]), bend = o.bend ?? .6, hard = o.contrast ?? 2.2, boil = (o.boil ?? 0) * t, lp = o.loop ? period(o.boil ?? 1) : 0, P = o.polar || o.twist, sx = P || k.tile.x ? period(sc[0]) : sc[0], sy = k.tile.y && !P ? period(sc[1]) : sc[1], px = P || k.tile.x ? sx : 0, py = k.tile.y && !P ? sy : 0, arms = Math.round(o.arms ?? 0), f = o.look === 'cloud' ? (a, b) => .5 + fbm(a, b, z + boil, deep, px, py) * 1.3 : (a, b) => ridge(a, b, z + boil, deep, px, py, 0) * 1.08;
    each(c.w, c.h, (x, y, i) => { let u = x / c.w, v = 1 - y / c.h, arm = 1; if (P) { const X = u * 2 - 1, Y = v * 2 - 1, d = Math.hypot(X, Y); u = (Math.atan2(Y, X) / TAU + 2 + Math.pow(Math.max(0, 1 - d), 1.4) * (o.twist ?? 0)) ; v = d; if (arms) arm = .3 + .7 * (.5 + .5 * Math.cos((u * arms) * TAU)); } const a = u * sx + flow[0] * t, b = v * sy - flow[1] * t, w = fbm(a, b, z + 9, 3, px, py) * bend; c.d[i] = Math.pow(clamp(f(a + w, b + w * .7)), hard) * 1.35 * arm; });
  },
  line(c, o, t, r, k) { // a line through points. copies turns it around the middle, so stars, signs and patterns are easy
    let pts = o.points || [[0, -.5], [0, .5]]; if (o.closed) pts = [...pts, pts[0]]; if (o.smooth && pts.length > 2) { const q = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[i - 1] || (o.closed ? pts.at(-2) : pts[i]), p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || (o.closed ? pts[1] : p2); for (let j = 0; j < 8; j++) { const s = j / 8, f = a => .5 * (2 * p1[a] + (p2[a] - p0[a]) * s + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * s * s + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * s * s * s); q.push([f(0), f(1)]); } } q.push(pts.at(-1)); pts = q; }
    const n = Math.round(o.copies ?? 1), at = pair(o.at, [0, 0]), s = o.size ?? 1; for (let i = 0; i < n; i++) { const a = spin(o) + i / n * TAU, C = Math.cos(a), S = Math.sin(a); stroke(c, pts.map(([x, y]) => [((x * s + at[0]) * C - (y * s + at[1]) * S + 1) * c.w / 2, (1 - (x * s + at[0]) * S - (y * s + at[1]) * C) * c.h / 2]), (o.thick ?? .006) * c.w / 2, (o.glow ?? .015) * c.w / 2, 1, { taper: o.taper ?? 0 }); }
  },
  signs(c, o, t, r) { const n = Math.round(o.count ?? 24), R = o.radius ?? .78, s = o.size ?? .05; for (let i = 0; i < n; i++) { const a = spin(o) + i / n * TAU, spots = [-.5, 0, .5].flatMap(x => [-1, -.33, .33, 1].map(y => [x, y])), put = ([x, y]) => { const l = R + y * s, q = a + x * s / R; return [(1 + Math.cos(q) * l) * c.w / 2, (1 - Math.sin(q) * l) * c.h / 2]; }; let p = r.pick(spots); for (let j = 0; j < 3 + Math.floor(r() * 3); j++) { const q = r.pick(spots.filter(x => x !== p && (x[0] === p[0] || x[1] === p[1]))); stroke(c, [put(p), put(q)], (o.thick ?? .004) * c.w / 2, (o.glow ?? .01) * c.w / 2, .95); p = q; } } },
  streak(c, o) { const L = (o.length ?? 1.8) / 2, W = o.width ?? .08, a = spin(o); polar(c, o, (d, _, u, v) => { const l = (u * -Math.sin(a) + v * Math.cos(a)) / L, off = Math.abs(u * Math.cos(a) + v * Math.sin(a)); if (Math.abs(l) >= 1) return 0; const w = W * Math.pow(1 - l * l, .6) * mix(1, .55 + .45 * l, o.tail ?? .8) + .004; return (1.35 * Math.exp(-Math.pow(off / (w * .55), 2)) + .35 * Math.exp(-off / (w * 1.1))) * (1 - Math.pow(Math.abs(l), 4)) * mix(1, .5 + .5 * l, o.tail ?? .8); }); },
  pieces(c, o, t, r0, k) { const r = chance(k.seed + k.f * 71), n = Math.round(o.count ?? 1), s = pair(o.size, [.35, .8]); for (let q = 0; q < n; q++) { const m = 3 + Math.floor(r() * (o.corners ?? 3)), a0 = r() * TAU, cx = (n > 1 ? r.in(-.6, .6) : 0) + 1, cy = (n > 1 ? r.in(-.6, .6) : 0) + 1, P = Array.from({ length: m }, (_, i) => { const a = a0 + (i + r.in(-.28, .28)) / m * TAU, l = r.in(s[0], s[1]); return [(cx + Math.cos(a) * l) * c.w / 2, (cy + Math.sin(a) * l * .8) * c.h / 2]; }), e = c.w / 40; each(c.w, c.h, (x, y, i) => { let d = 1e9; for (let j = 0; j < m; j++) { const [ax, ay] = P[j], [bx, by] = P[(j + 1) % m], l = Math.hypot(bx - ax, by - ay) || 1; d = Math.min(d, ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l); } if (d > -e * 4) c.d[i] = Math.max(c.d[i], d > 0 ? (o.fill ?? .42) + .75 * Math.exp(-d / e) + .2 * noise(x / e / 4, y / e / 4, m) : .5 * Math.exp(d / e)); }); } },
  flame(c, o, t, r, k) { const z = k.seed % 59, W = o.width ?? .7, sp = o.speed ?? 1, tear = o.tear ?? 1, out = o.out ?? t, lean = o.lean ?? 0, deep = Math.round(3 + (o.detail ?? 1)), tip = o.tip ?? .7; each(c.w, c.h, (x, y, i) => { const h = 1 - y / (c.h - 1), u = x / c.w * 2 - 1 - lean * h * h, w = fbm(u * 1.5, h * 1.6 - t * 2.6 * sp, z, 3) * .55 * (h + .25), v = u + w, wide = W * Math.sqrt(clamp(h * 6 + .1)) * Math.pow(clamp(1.02 - h / (o.tall ?? 1)), tip), n = fbm(v * 3.4, h * 2.7 - t * 4.2 * sp, z + t, deep), cut = smooth(.25, 1, out) * 1.25, body = (1 - Math.abs(v) / (wide + .015)) * 1.25 + n * 1.3 * tear - cut * (.75 + n * 1.2) - h * .22; c.d[i] = clamp(body * .88, 0, 1.25) * smooth(0, .07, h); }); },
  cracks(c, o, t, r, k) { const all = cracks(o.seed ?? k.seed, { detail: o.detail ?? 1, arms: o.count ?? 9 }), s = o.size ?? 1; for (const P of all) for (let i = 1; i < P.length; i++) stroke(c, [P[i - 1], P[i]].map(([x, y]) => [(x * s + 1) * c.w / 2, (1 - y * s) * c.h / 2]), P[i][2] * (o.thick ?? 1) * .62 * c.w / 2, (o.glow ?? .02) * c.w / 2, 1); },
  fade(c, o) { const a = o.from ?? 0, b = o.to ?? 1, side = o.side || 'round'; each(c.w, c.h, (x, y, i) => { const u = (x + .5) / c.w, v = 1 - (y + .5) / c.h, d = side === 'left' ? u : side === 'right' ? 1 - u : side === 'bottom' ? v : side === 'top' ? 1 - v : side === 'sides' ? Math.min(u, 1 - u) * 2 : side === 'ends' ? Math.min(v, 1 - v) * 2 : 1 - Math.hypot(u * 2 - 1, v * 2 - 1); c.d[i] = smooth(a, b === a ? a + .001 : b, d); }); },
};
/* ---- smoke, dust and fireballs: many round puffs with light from above. heat: how hot over time. These bring their own shading ---- */
function puffs(o, k, shades, s) {
  const r = chance(k.seed), q = o.soft ? 1 : 2, S = s * q, t = k.t, v = (x, d) => { const a = over(x, t); return a == null ? d : a; }, N = new Float32Array(S * S), Z = new Float32Array(S * S).fill(-9), H = new Float32Array(S * S), out = new Float32Array(s * s * 4);
  const spread = v(o.spread, .2 + .36 * Math.sqrt(t)), size = v(o.size, .3 + .2 * Math.sqrt(t)), thick = v(o.thick, .9 * (1 - smooth(.3, 1, t))), rough = v(o.rough, .9 + t), rise = v(o.rise, 0), tall = v(o.tall, 1), heatNow = v(o.heat, 0), boil = o.boil ?? 1, soft = o.soft ? .7 - t * .3 : 1.8 - t, hard = o.soft ? 60 : 5, flat = o.shade ?? 1;
  for (let i = 0, n = clamp(Math.round(o.count ?? 24), 3, 48); i < n; i++) {
    const a = r() * TAU, up = r.in(-1, 1), w = Math.sqrt(1 - up * up), far = Math.pow(r(), .6), big = r.in(.55, 1.05) * (1.15 - far * .45), hot = r.in(.7, 1.25), z = i * 7.3, x = Math.cos(a) * w * far * spread * .5 + .5, y = (up * far * spread * tall - rise) * .5 + .5, deep = Math.sin(a) * w * far * spread, R = Math.max(.01, big * size * .5);
    const X0 = Math.max(0, Math.floor((x - R * 1.35) * S)), X1 = Math.min(S - 1, Math.ceil((x + R * 1.35) * S)), Y0 = Math.max(0, Math.floor((y - R * 1.35) * S)), Y1 = Math.min(S - 1, Math.ceil((y + R * 1.35) * S));
    for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { const u = (X / S - x) / R, e = (Y / S - y) / R, d = u * u + e * e; if (d > 1.8) continue; const b = fbm(u * 1.9 + z, e * 1.9 - t * boil, z + t * boil * .7, 3) * rough, h = 1 + b - d, i = Y * S + X; if (h <= 0) continue; const top = deep * .5 + Math.sqrt(h) * R * 2; if (top > Z[i]) { Z[i] = top; H[i] = hot + b * .9; } N[i] += Math.min(1, h * soft) * (1 - N[i]) * thick; }
  }
  const hotter = [[0, shades.dark], [.28, shades.deep], [.55, shades.main], [.82, shades.light], [1.05, shades.core], [1.6, '#ffffff']].map(([a, c]) => [a, rgb(c)]), body = rgb(o.color || '#ffffff'), cold = o.shadow ? rgb(o.shadow) : body.map(x => x * .34);
  each(s, s, (x, y, i) => { let R = 0, G = 0, B = 0, A = 0; for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) { const X = x * q + a, Y = y * q + b, o = Y * S + X, al = N[o]; if (al < .003) continue; const g = (j, w) => Z[j] > -5 ? Z[j] : Z[o] - .05 * w, gx = (g(Y * S + Math.min(S - 1, X + 1), 1) - g(Y * S + Math.max(0, X - 1), 1)) * S / 2, gy = (g(Math.min(S - 1, Y + 1) * S + X, 1) - g(Math.max(0, Y - 1) * S + X, 1)) * S / 2, l = clamp((gx * -.35 + gy * -.8 + .9) / Math.sqrt(gx * gx + gy * gy + hard) * .5 * flat + .5), lit = smooth(.28, .95, l); let c = [0, 1, 2].map(j => mix(cold[j], body[j], lit)); if (heatNow > 0) { const h = H[o] * heatNow - (1 - l) * .28 * clamp(heatNow), m = smooth(.06, .5, h); let n = 1; while (n < hotter.length - 1 && hotter[n][0] < h) n++; const p = hotter[n - 1], e = hotter[n], w = clamp((h - p[0]) / (e[0] - p[0])); c = c.map((z, j) => mix(z, mix(p[1][j], e[1][j], w), m)); } R += c[0] * al; G += c[1] * al; B += c[2] * al; A += al; } if (A) { out[i * 4] = R / A; out[i * 4 + 1] = G / A; out[i * 4 + 2] = B / A; out[i * 4 + 3] = A / q / q; } });
  return out;
}

const SIZES = [64, 128, 256, 512, 1024], FRAMES = [1, 4, 16, 64], NAMES = [...Object.keys(BRUSH), 'puffs'];
function paint(p, shades) {
  const grid = Math.sqrt(p.frames || 1), [W, H] = p.size, s = W / grid, h = H / grid, n = grid * grid, data = Buffer.alloc(W * H * 4), look = table(p.color || 'glow', shades), seed = p.seed || 1, tile = { x: p.tile === 'x' || p.tile === 'both', y: p.tile === 'y' || p.tile === 'both' };
  const steps = p.draw.map((d, i) => ({ ...d, seed: d.seed ?? seed + i * 13 }));
  for (let f = 0; f < n; f++) {
    const t = n > 1 ? f / (p.loop ? n : n - 1) : 0, sum = new Float32Array(s * h); let body = null;
    for (const d of steps) {
      const k = { seed: d.seed, f, n, t, tile }, now = {}; for (const [key, v] of Object.entries(d)) now[key] = key === 'points' ? v : over(v, t);
      if (d.brush === 'puffs') { body = puffs(d, k, shades, s); continue; }
      const power = now.power ?? 1; if (power <= 0 && d.mix !== 'mask') continue;
      const c = { w: s, h, d: new Float32Array(s * h) }; BRUSH[d.brush](c, now, t, chance(d.seed), k); const how = d.mix || (d.brush === 'fade' ? 'mask' : 'add');
      for (let i = 0; i < sum.length; i++) { const v = c.d[i] * (how === 'mask' ? 1 : power); sum[i] = how === 'mask' ? sum[i] * mix(1, v, Math.min(1, power)) : how === 'max' ? Math.max(sum[i], v) : how === 'cut' ? Math.max(0, sum[i] - v) : sum[i] + v; if (how === 'mask' && body) body[i * 4 + 3] *= mix(1, v, Math.min(1, power)); }
    }
    const ox = f % grid * s, oy = Math.floor(f / grid) * h, e0 = Math.max(1, s * .012), e1 = s * .06;
    each(s, h, (x, y, i) => { // nothing may touch the edge of a frame, or the picture looks cut off
      let g = 1; if (!tile.x && p.edge !== false) g *= smooth(e0, e1, Math.min(x, s - 1 - x)); if (!tile.y && p.edge !== false) g *= smooth(e0, e1, Math.min(y, h - 1 - y));
      const v = sum[i] * g, j = Math.min(300, Math.max(0, v * 200 | 0)) * 3, o = ((y + oy) * W + x + ox) * 4, a = clamp(v); if (!body) { data[o] = look[j]; data[o + 1] = look[j + 1]; data[o + 2] = look[j + 2]; data[o + 3] = a * 255; return; }
      const b = body[i * 4 + 3] * g, al = a + b * (1 - a); data[o + 3] = al * 255; for (let c = 0; c < 3; c++) data[o + c] = al ? clamp((look[j + c] * a + body[i * 4 + c] * b * (1 - a)) / al, 0, 255) : 0;
    });
  }
  let seen = 0; for (let i = 3; i < data.length; i += 4) seen += data[i]; return { width: W, height: H, data, grid, cover: seen / 255 / (W * H) };
}
/* ---- what every brush takes, with the lowest and highest number that makes sense. null: words or points ---- */
const LIMITS = {
  glow: { size: [.01, 3], sharp: [.2, 8], squash: [.05, 10] }, rays: { count: [1, 120], length: [.02, 1.6], width: [.002, .3], inner: [0, 1], even: null, hard: null }, ring: { radius: [.02, 1.2], width: [.002, .4], rough: [0, 1.5], torn: [0, 2], count: [1, 60], sides: [0, 12], squash: [.05, 10] },
  lightning: { from: [-1.3, 1.3], to: [-1.3, 1.3], count: [0, 24], inner: [0, 1], length: [.03, 1.3], random: null, flicker: [0, 1], forks: [0, 12], reach: [.05, 1], rough: [.02, .4], thick: [.002, .08], glow: [0, .15], spread: [.1, 2], detail: [.3, 3], change: [1, 64] },
  noise: { look: null, scale: [.5, 60], flow: [-8, 8], bend: [0, 2], contrast: [.3, 6], boil: [0, 6], loop: null, polar: null, twist: [-4, 4], arms: [0, 12], detail: [0, 3] }, line: { points: null, closed: null, smooth: null, copies: [1, 36], size: [.05, 3], thick: [.001, .15], glow: [0, .2], taper: [0, 1] },
  signs: { count: [3, 80], radius: [.05, .97], size: [.01, .25], thick: [.001, .03], glow: [0, .1] }, streak: { length: [.1, 2], width: [.005, 1], tail: [0, 1] }, pieces: { count: [1, 12], size: [.05, 1], corners: [1, 6], fill: [0, 1] },
  flame: { width: [.1, 1.2], speed: [0, 3], tear: [0, 2], out: [0, 1], lean: [-1, 1], detail: [0, 2], tip: [.2, 2], tall: [.2, 1.3] }, cracks: { count: [2, 20], detail: [.3, 3], size: [.1, 1.4], thick: [.2, 4], glow: [0, .15] }, fade: { side: null, from: [0, 1], to: [0, 1] },
  puffs: { count: [3, 48], spread: [0, 1], size: [.03, 1], thick: [0, 1.5], rough: [0, 2.5], rise: [-1, 1], tall: [.2, 3], heat: [0, 2], boil: [0, 4], soft: null, shade: [0, 1.5], color: null, shadow: null },
}, EVERY = { brush: null, mix: null, seed: null, power: [0, 5], at: [-1.5, 1.5], spin: [-7200, 7200] };
function wrong(b) { // what doesn't fit in one brush stroke
  const own = LIMITS[b.brush], out = []; for (const [k, v] of Object.entries(b)) {
    const l = k in own ? own[k] : EVERY[k]; if (l === undefined) { out.push(`the ${b.brush} brush has no ${k}. It has ${Object.keys(own).join(', ')}, power, at, spin, mix, seed`); continue; } if (!l) continue;
    const list = Array.isArray(v) && Array.isArray(v[0]) ? v.flatMap(p => p[1]) : [v].flat(); if (!list.length || !list.every(Number.isFinite)) out.push(`${b.brush}.${k} has to be a number${/^(at|from|to|squash|scale|flow|length|size)$/.test(k) ? ' or two' : ''}, or [[time, value], …] over the frames`); else if (list.some(x => x < l[0] || x > l[1])) out.push(`${b.brush}.${k} has to be from ${l[0]} to ${l[1]}, you gave ${list.find(x => x < l[0] || x > l[1])}`);
  }
  if (b.look && !['veins', 'cloud', 'streaks'].includes(b.look)) out.push('noise.look has to be veins, cloud or streaks'); if (b.side && !['left', 'right', 'top', 'bottom', 'sides', 'ends', 'round'].includes(b.side)) out.push('fade.side has to be left, right, top, bottom, sides, ends or round'); return out;
}
module.exports = { paint, wrong, BRUSHES: NAMES, LIMITS, SIZES, FRAMES };
