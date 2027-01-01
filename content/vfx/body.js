// The R15 body without Studio or Blender: where every part is in a pose, feet and hands that stay at a place, and a whole move worked out for every moment.
// The same measures as in roshift_blender.py and the same turns as in Motion.luau, so what the preview shows is what plays in Studio. In studs, y is up, the front is -z, right is +x.
const { turn, mul, go, add, times, ONE } = require('./motion.js'), { clamp, mix } = require('./lines.js'), D = Math.PI / 180;
const PARTS = { LowerTorso: ['', [0, 2, 0], [0, -.2, 0], [2, .4, 1]], UpperTorso: ['LowerTorso', [0, .2, 0], [0, -.8, 0], [2, 1.6, 1]], Head: ['UpperTorso', [0, .8, 0], [0, -.5, 0], [1.2, 1.2, 1.2]] };
for (const [s, k] of [['Left', -1], ['Right', 1]]) Object.assign(PARTS, { [s + 'UpperArm']: ['UpperTorso', [k, .563, 0], [-k * .5, .394, 0], [1, 1.169, 1]], [s + 'LowerArm']: [s + 'UpperArm', [0, -.334, 0], [0, .259, 0], [1, 1.052, 1]], [s + 'Hand']: [s + 'LowerArm', [0, -.501, 0], [0, .125, 0], [1, .3, 1]], [s + 'UpperLeg']: ['LowerTorso', [k * .5, -.2, 0], [0, .421, 0], [1, 1.217, 1]], [s + 'LowerLeg']: [s + 'UpperLeg', [0, -.401, 0], [0, .379, 0], [1, 1.193, 1]], [s + 'Foot']: [s + 'LowerLeg', [0, -.547, 0], [0, .102, 0], [1, .3, 1]] });
const NAMES = Object.keys(PARTS), LIMBS = Object.fromEntries(['Left', 'Right'].flatMap(s => [['Arm', 'Hand'], ['Leg', 'Foot']].map(([l, end]) => [s + end, [`${s}Upper${l}`, `${s}Lower${l}`, s + end]])));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], size = a => Math.hypot(...a), unit = a => times(a, 1 / (size(a) || 1)), flip = m => [0, 1, 2].map(c => [0, 1, 2].map(r => m[r][c]));

function stand(vals) { // angles of every joint -> { part: { at, turn } }
  const out = {}; for (const p of NAMES) { const [up, on, own] = PARTS[p], h = out[up] || { at: [0, 0, 0], turn: ONE }, v = vals[p] || [0, 0, 0], r = mul(h.turn, turn(v)); out[p] = { at: sub(add(h.at, go(h.turn, add(on, [v[3] || 0, v[4] || 0, v[5] || 0]))), go(r, own)), turn: r }; } return out;
}
function angles(m, near) { // a turn back into three angles, the ones closest to where it was
  const y = Math.asin(clamp(m[2][0], -1, 1)) / D, x = Math.atan2(-m[2][1], m[2][2]) / D, z = Math.atan2(-m[1][0], m[0][0]) / D, all = [[x, y, z], [x + 180, 180 - y, z + 180]].map(v => v.map((a, i) => a + 360 * Math.round((near[i] - a) / 360))), far = v => v.reduce((s, a, i) => s + Math.abs(a - near[i]), 0); return far(all[1]) < far(all[0]) - .01 ? all[1] : all[0];
}
const quat = m => { const [[a, b, c], [d, e, f], [g, h, i]] = m, t = a + e + i; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [s / 4, (f - h) / s, (g - c) / s, (b - d) / s]; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [(f - h) / s, s / 4, (d + b) / s, (g + c) / s]; } else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(g - c) / s, (d + b) / s, s / 4, (h + f) / s]; } else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(b - d) / s, (g + c) / s, (h + f) / s, s / 4]; } return q; };
function between(m, n, k) { if (k >= 1) return n; if (k <= 0) return m; const a = quat(m), b = quat(n); let c = a.reduce((s, x, i) => s + x * b[i], 0); const g = c < 0 ? -1 : 1, o = Math.acos(Math.min(1, c * g)), s = Math.sin(o), [w, x, y, z] = a.map((v, i) => s < 1e-4 ? v : v * Math.sin((1 - k) * o) / s + b[i] * g * Math.sin(k * o) / s); return [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]]; }

function bend(hip, end, r, pole, a, b) { // two bones that reach from hip to end. Gives back how both are turned and how much was missing
  const d = sub(end, hip), far = size(d), up = far > 1e-6 ? times(d, -1 / far) : [0, 1, 0]; let n = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-4, far)), x;
  if (pole) x = cross(up, times(go(r, pole), -1)); else { n = Math.max(n, Math.min(a + b, .66)); const s = go(r, [1, 0, 0]); x = sub(s, times(up, dot(s, up))); if (size(x) < .35) x = add(x, times(cross(up, times(go(r, [0, .5, -1]), -1)), .35 - size(x))); }
  x = size(x) > 1e-4 ? unit(x) : go(r, [1, 0, 0]); const side = cross(x, up), c = (a * a + n * n - b * b) / (2 * a * n), s = Math.sqrt(Math.max(0, 1 - c * c)), knee = sub(sub(hip, times(up, a * c)), times(side, a * s)), tip = sub(hip, times(up, n)), face = u => { const y = unit(u); return [x, y, cross(x, y)]; };
  return [face(sub(hip, knee)), face(sub(knee, tip)), Math.max(0, far - a - b)];
}
const CORNERS = [[-.45, -.5], [-.45, .5], [.45, -.5], [.45, .5]];
function sole(at, t) { // where the ankle is when the foot stands there. A tipped foot stands on its toe or heel
  const s = go(t, [1, 0, 0]); s[1] = 0; const x = size(s) > .01 ? unit(s) : [1, 0, 0], flat = [x, [0, 1, 0], cross(x, [0, 1, 0])], c = CORNERS.map(([a, b]) => [a, 0, b]).sort((a, b) => go(t, a)[1] - go(t, b)[1])[0]; return add(sub(add(at, go(flat, c)), go(t, c)), go(t, [0, .252, 0]));
}

/* ---- from a few poses to the whole move ---- */
const EASE = { linear: t => t, hold: () => 0, speed_up: t => t * t * t, slow_down: t => 1 - (1 - t) ** 3, overshoot: t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2, elastic: t => t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t - .075) * 2 * Math.PI / .3) + 1, bounce: t => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; } };
function curve(pts, loop) { // pts: [time, value, ease]. smooth flows through without stopping and never goes past a pose
  const n = pts.length, slope = i => (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]), tilt = pts.map((_, i) => { const a = i ? slope(i - 1) : loop ? slope(n - 2) : 0, b = i < n - 1 ? slope(i) : loop ? slope(0) : 0; return a * b <= 0 ? 0 : 2 * a * b / (a + b); });
  return t => { if (n < 2 || t <= pts[0][0]) return pts[0][1]; let i = 0; while (i < n - 1 && t >= pts[i + 1][0]) i++; if (i === n - 1) return pts[i][1]; const [t0, a, e] = pts[i], [t1, b] = pts[i + 1], h = t1 - t0, k = (t - t0) / h; if (e && e !== 'smooth') return mix(a, b, EASE[e](k)); const k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * h * tilt[i] + (3 * k2 - 2 * k3) * b + (k3 - k2) * h * tilt[i + 1]; };
}
function tidy(list) { // says in words what is wrong with the poses
  const keys = list.map((k, i) => {
    const say = t => { throw Error(`Keyframe ${i + 1}: ${t}`); }, right = (v, what) => { if (!Array.isArray(v) || ![3, 6].includes(v.length) || v.some(x => typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 3600)) say(`${what} needs three numbers, or six.`); return v; }, poses = {}, reach = {};
    for (const [p, v] of Object.entries(k.poses || {})) { if (!PARTS[p]) say(`${p} isn’t a part of an R15 body. They are: ${NAMES.join(', ')}.`); poses[p] = [...right(v, p), 0, 0, 0].slice(0, 6); }
    for (const [p, v] of Object.entries(k.reach || {})) { if (!LIMBS[p]) say(`reach works for ${Object.keys(LIMBS).join(', ')}.`); if (v) reach[p] = right(v, 'reach ' + p); } return { time: k.time, poses, reach, ease: k.ease || 'smooth' };
  }).sort((a, b) => a.time - b.time);
  if (keys.length < 2) throw Error('An animation needs at least 2 keyframes.'); if (keys[0].time !== 0) throw Error('The first keyframe has to be at time 0.'); if (keys.at(-1).time < .1) throw Error('That is too short to see.'); if (keys.some((k, i) => i && k.time - keys[i - 1].time < .008)) throw Error('Two keyframes are at the same time.'); return keys;
}
function bake(list, loop = false) { // -> { seconds, keyframes: straight steps from moment to moment, far: what couldn't reach }
  const keys = tidy(list), end = keys.at(-1).time, fps = end > 6 ? 30 : 60, n = Math.round(end * fps), far = {}, tracks = {};
  for (const p of NAMES) { // the first pose is whole. What the last one doesn't say goes back to how it began
    const mine = keys.filter(k => k.poses[p]); if (!mine.length) continue; const first = keys[0].poses[p] || [0, 0, 0, 0, 0, 0], pts = mine.map(k => [k.time, k.poses[p], k.ease]); if (pts[0][0] > 0) pts.unshift([0, first, keys[0].ease]); if (loop) { if (pts.at(-1)[0] === end) pts.pop(); pts.push([end, first, 'smooth']); } else if (pts.at(-1)[0] < end) pts.push([end, first.map((x, i) => i < 3 ? x + 360 * Math.round((pts.at(-1)[1][i] - x) / 360) : x), 'smooth']);
    tracks[p] = [0, 1, 2, 3, 4, 5].map(i => curve(pts.map(([t, v, e]) => [t, v[i], e]), loop));
  }
  const held = Object.keys(LIMBS).filter(e => keys.some(k => k.reach[e])).map(e => { const mine = keys.filter(k => k.reach[e]), full = mine.length === keys.length; return { e, turned: mine.some(k => k.reach[e].length > 3), at: [0, 1, 2, 3, 4, 5].map(i => curve(mine.map(k => [k.time, k.reach[e][i] || 0, k.ease]), loop && full)), on: full ? () => 1 : curve(keys.map(k => [k.time, k.reach[e] ? 1 : 0, k.ease === 'hold' ? 'hold' : 'linear'])) }; });
  let last = null; const every = []; for (let f = 0; f <= n; f++) {
    const t = Math.min(end, f / fps), vals = Object.fromEntries(Object.entries(tracks).map(([p, c]) => [p, c.map(x => x(t))]));
    const put = (limb, turns, w) => LIMBS[limb].forEach((p, i) => { if (!turns[i]) return; const v = vals[p] || [0, 0, 0, 0, 0, 0]; vals[p] = [...angles(between(turn(v), turns[i], w), last?.[p] || v), ...v.slice(3)]; }), joint = (now, top) => { const [up, on] = PARTS[top], h = now[up]; return [h.turn, add(h.at, go(h.turn, add(on, (vals[top] || []).slice(3).concat(0, 0, 0).slice(0, 3))))]; };
    for (const h of held) {
      const w = clamp(h.on(t)); if (w <= 0) continue; const top = LIMBS[h.e][0], foot = h.e.endsWith('Foot'), v = h.at.map(c => c(t)), [r, hip] = joint(stand(vals), top); let u, l, miss, s = h.turned || foot ? turn(v.slice(3)) : null;
      if (foot) [u, l, miss] = bend(hip, sole(v.slice(0, 3), s), r, null, .822, .926); else { const out = h.e.startsWith('Right') ? 1 : -1, lean = [out * .5, 0, 0]; for (let i = 0; i < 6; i++) [u, l, miss] = bend(add(hip, go(i ? u : r, lean)), add(v.slice(0, 3), s ? go(s, [0, .125, 0]) : i ? go(l, [0, .125, 0]) : [0, .1, 0]), r, [out * .45, -1, .6], .728, .76); } // the arm hangs half a stud beside its joint
      if (miss > .06 && w > .95 && miss > (far[h.e]?.by || 0)) far[h.e] = { by: miss, at: t }; put(h.e, [mul(flip(r), u), mul(flip(u), l), s && mul(flip(l), s)], w);
    }
    for (const s of ['Left', 'Right']) { const now = stand(vals), { at, turn: r1 } = now[s + 'Foot'], low = Math.min(...CORNERS.map(([x, z]) => add(at, go(r1, [x, -.15, z]))[1])); if (low > -.01 || low < -.8) continue; const [r, hip] = joint(now, s + 'UpperLeg'), goal = add(add(at, go(r1, [0, .102, 0])), [0, -low, 0]); if (hip[1] - goal[1] < .3) continue; const [u, l] = bend(hip, goal, r, null, .822, .926); put(s + 'Foot', [mul(flip(r), u), mul(flip(u), l), mul(flip(l), r1)], 1); } // a foot that goes a little through the floor is lifted onto it
    every.push(vals); last = vals;
  }
  return { seconds: +end.toFixed(4), keyframes: fewer(every, fps, end), far };
}
function fewer(every, fps, end) { // as few moments as possible without changing how it looks
  const n = every.length - 1, parts = NAMES.filter(p => every.some(v => v[p]?.some(x => Math.abs(x) > .001))), row = f => parts.flatMap(p => every[f][p] || [0, 0, 0, 0, 0, 0]), rows = every.map((_, f) => row(f)), keep = [0];
  while (keep.at(-1) < n) { const a = keep.at(-1); let b = a + 1; while (b < n && b - a < 12) { let ok = true; for (let f = a + 1; ok && f <= b; f++) { const k = (f - a) / (b + 1 - a); for (let i = 0; i < rows[f].length; i++) if (Math.abs(mix(rows[a][i], rows[b + 1][i], k) - rows[f][i]) > (i % 6 < 3 ? .35 : .0045)) { ok = false; break; } } if (!ok) break; b++; } keep.push(b); }
  return keep.map(f => ({ time: +Math.min(end, f / fps).toFixed(5), easing: 'Linear', poses: Object.fromEntries(parts.map((p, i) => [p, rows[f].slice(i * 6, i * 6 + 6).map((x, j) => +x.toFixed(j < 3 ? 3 : 4))])) }));
}
function player({ keyframes: K, seconds, looped }) { // the move at any second. Afterwards the body goes back to standing
  return T => { const over = looped ? 0 : clamp((T - seconds) / .2), t = looped ? T % seconds : Math.min(T, seconds); let i = 0; while (i < K.length - 2 && t >= K[i + 1].time) i++; const a = K[i], b = K[i + 1], k = clamp((t - a.time) / (b.time - a.time)), out = {}; for (const p of new Set([...Object.keys(a.poses), ...Object.keys(b.poses)])) out[p] = [0, 1, 2, 3, 4, 5].map(j => mix(a.poses[p]?.[j] || 0, b.poses[p]?.[j] || 0, k) * (1 - over)); return out; };
}
module.exports = { PARTS, NAMES, LIMBS, stand, bake, player };
