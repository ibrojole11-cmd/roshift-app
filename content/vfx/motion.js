// Where everything is at a moment. The same rules as VfxPlayer.luau in Studio: change one, change both.
const { chance, clamp, mix, rgb, noise } = require('./lines.js'), D = Math.PI / 180;
const ease = { linear: t => t, in: t => t * t * t, out: t => 1 - (1 - t) ** 3, inout: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, hold: () => 0, back: t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2, elastic: t => t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t - .075) * 2 * Math.PI / .3) + 1, bounce: t => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; } };
const blend = (a, b, k) => Array.isArray(a) || Array.isArray(b) ? [0, 1, 2].map(i => mix(a[i] ?? a, b[i] ?? b, k)) : typeof a === 'string' ? rgb(a).map((x, i) => mix(x, rgb(b)[i], k)) : mix(a, b, k);
function at(keys, t) { if (t <= keys[0][0]) return blend(keys[0][1], keys[0][1], 0); for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return blend(keys[i - 1][1], keys[i][1], ease[keys[i][2] || 'linear']((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]))); return blend(keys.at(-1)[1], keys.at(-1)[1], 0); }
/* turns are kept as 3 columns: where x, y and z point */
const mul = (a, b) => [0, 1, 2].map(c => [0, 1, 2].map(r => a[0][r] * b[c][0] + a[1][r] * b[c][1] + a[2][r] * b[c][2])), go = (m, v) => [0, 1, 2].map(r => m[0][r] * v[0] + m[1][r] * v[1] + m[2][r] * v[2]), add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], times = (a, k) => a.map(x => x * k);
const turn = ([x, y, z]) => { const [cx, sx, cy, sy, cz, sz] = [x, y, z].flatMap(d => [Math.cos(d * D), Math.sin(d * D)]), X = [[1, 0, 0], [0, cx, sx], [0, -sx, cx]], Y = [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]], Z = [[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]]; return mul(mul(X, Y), Z); }; // CFrame.Angles
const ONE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

const begins = (plan, i) => i.start + (i.hit && plan.travel ? plan.travel.start + plan.travel.time : 0) + (i.late ? plan.length : 0); // late: it waits until an effect that goes on is stopped
function when(plan, item, T) { // 0 to 1 through its own time, or null while it isn't there
  const t = T - begins(plan, item); if (t < 0) return null; const len = item.length || plan.length; if (item.loop) return T > plan.length + .4 ? null : (t % len) / len; return item.length && t > item.length ? null : t / len;
}
function place(plan, item, T, byName) { // { at, turn } inside the effect
  const t = Math.max(0, T - begins(plan, item)), m = plan.curves[item.layer] || {}, k = clamp(item.loop ? when(plan, item, T) ?? 0 : t / (item.length || plan.length)), v = n => m[n] && at(m[n], k), R = turn(item.turn); let p = item.at.slice(), M = R;
  if (item.on) { const h = place(plan, byName[item.on], T, byName); let q = item.at; if (m.Move) q = add(q, v('Move')); return { at: add(h.at, go(h.turn, q)), turn: mul(h.turn, M), host: h, move: m.Move ? v('Move') : [0, 0, 0] }; }
  if (m.Move) p = add(p, go(turn([0, item.around || 0, 0]), v('Move'))); if (item.throw) { const f = item.throw, land = f.floor == null ? 1e9 : fall(p[1] - f.floor, f.speed[1], f.gravity), s = Math.min(t, land); p = [p[0] + f.speed[0] * s, Math.max(f.floor ?? -1e9, p[1] + f.speed[1] * s - f.gravity * s * s / 2), p[2] + f.speed[2] * s]; M = mul(turn(times(f.spin, s)), M); }
  if (item.wander) p = add(p, [0, 1, 2].map(i => (noise(t * 3 + i * 9.1, item.start * 7 + i, i * 3.3) - .5) * 2 * item.wander)); if (m.Turn) M = mul(M, turn(v('Turn'))); let O = ONE; if (m.Orbit) { O = turn(v('Orbit')); p = go(O, p); M = mul(O, M); }
  let o = [0, 0, 0]; if (plan.travel) { const f = plan.travel; o = times(f.to, item.hit ? 1 : ease[f.ease](clamp((T - f.start) / f.time))); } return { at: add(p, o), turn: M, orbit: O, origin: o };
}
const fall = (h, up, g) => h <= 0 && up <= 0 ? 0 : (up + Math.sqrt(Math.max(0, up * up + 2 * g * h))) / g; // seconds until it lands
module.exports = { begins, at, ease, when, place, turn, mul, go, add, times, ONE, fall };
