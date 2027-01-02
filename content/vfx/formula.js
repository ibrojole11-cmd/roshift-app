// A little sum the AI writes, like "ring(r, .6, .05) * (.5 + .5 * sin(a * 12 + t * 2))", worked out for every dot of a picture.
// It's read piece by piece here and never run as code, so it can only do maths
const { clamp, mix, smooth, noise, fbm, ridge } = require('./lines.js');
const TAU = Math.PI * 2, bit = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function cells(x, y, seed = 0) { let best = 9; const X = Math.floor(x), Y = Math.floor(y); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = X + i + bit(X + i, Y + j, seed), b = Y + j + bit(X + i, Y + j, seed + 5); best = Math.min(best, Math.hypot(a - x, b - y)); } return best; }
const WORDS = { // name: [fewest numbers, most numbers, what it does]
  sin: [1, 1, Math.sin], cos: [1, 1, Math.cos], tan: [1, 1, Math.tan], abs: [1, 1, Math.abs], sqrt: [1, 1, x => Math.sqrt(Math.max(0, x))], exp: [1, 1, x => Math.exp(Math.min(50, x))], log: [1, 1, x => Math.log(Math.max(1e-9, x))], floor: [1, 1, Math.floor], fract: [1, 1, x => x - Math.floor(x)], sign: [1, 1, Math.sign],
  min: [2, 8, Math.min], max: [2, 8, Math.max], pow: [2, 2, (x, p) => Math.pow(Math.max(0, x), p)], length: [2, 2, Math.hypot], angle: [2, 2, (x, y) => (Math.atan2(y, x) / TAU + 1) % 1], clamp: [1, 3, clamp], mix: [3, 3, mix], step: [2, 2, (at, x) => x < at ? 0 : 1], smooth: [3, 3, (a, b, x) => a > b ? 1 - smooth(b, a, x) : smooth(a, b === a ? a + 1e-6 : b, x)], if: [3, 3, (q, a, b) => q > 0 ? a : b],
  rand: [1, 2, (x, y = 0) => bit(x, y, 0)], noise: [2, 5, noise], cloud: [2, 5, (x, y, z = 0, px = 0, py = 0) => fbm(x, y, z, 4, px, py)], veins: [2, 5, (x, y, z = 0, px = 0, py = 0) => ridge(x, y, z, 4, px, py)], cells: [2, 3, cells],
  ring: [3, 3, (d, at, wide) => Math.exp(-Math.pow((d - at) / Math.max(1e-4, wide), 2))], glow: [2, 2, (d, size) => Math.exp(-Math.abs(d) / Math.max(1e-4, size) * 2.5)],
}, NAMES = ['x', 'y', 'u', 'v', 'r', 'a', 't', 'f', 'seed', 'pi', 'tau', 'below'];
const made = new Map();
function read(text) { // gives a function of { x, y, … }
  if (made.has(text)) return made.get(text); if (typeof text !== 'string' || !text.trim()) throw Error('value is empty. Write a sum like "glow(r, .4) * (.6 + .4 * sin(a * tau * 5))"'); if (text.length > 1500) throw Error('value is too long. At most 1500 letters');
  const parts = text.match(/\d+\.?\d*(?:e-?\d+)?|\.\d+(?:e-?\d+)?|[a-z_]\w*|<=|>=|==|[-+*/%^(),<>]|\S/gi) || []; let i = 0, n = 0;
  const near = () => `near “${parts.slice(Math.max(0, i - 3), i + 2).join(' ')}”`, eat = p => { if (parts[i] !== p) throw Error(`“${p}” is missing ${near()}`); i++; };
  const LEVELS = [['<', '>', '<=', '>=', '=='], ['+', '-'], ['*', '/', '%']], DO = { '<': (a, b) => s => a(s) < b(s) ? 1 : 0, '>': (a, b) => s => a(s) > b(s) ? 1 : 0, '<=': (a, b) => s => a(s) <= b(s) ? 1 : 0, '>=': (a, b) => s => a(s) >= b(s) ? 1 : 0, '==': (a, b) => s => Math.abs(a(s) - b(s)) < 1e-6 ? 1 : 0, '+': (a, b) => s => a(s) + b(s), '-': (a, b) => s => a(s) - b(s), '*': (a, b) => s => a(s) * b(s), '/': (a, b) => s => { const d = b(s); return a(s) / (Math.abs(d) < 1e-6 ? 1e-6 : d); }, '%': (a, b) => s => { const x = a(s), d = b(s) || 1e-6; return x - Math.floor(x / d) * d; } };
  const level = (k, deep) => { if (k > 2) return minus(deep); let a = level(k + 1, deep); while (LEVELS[k].includes(parts[i])) { const how = parts[i++]; a = DO[how](a, level(k + 1, deep)); n++; } return a; };
  const minus = deep => { if (deep > 60) throw Error('too many brackets inside each other'); if (parts[i] === '-') { i++; const a = minus(deep + 1); return s => -a(s); } if (parts[i] === '+') { i++; return minus(deep + 1); } const a = one(deep + 1); if (parts[i] !== '^') return a; i++; const b = minus(deep + 1); return s => { const x = a(s), p = b(s); return Number.isInteger(p) ? Math.pow(x, p) : Math.pow(Math.max(0, x), p); }; };
  const one = deep => {
    const p = parts[i]; if (p === undefined) throw Error('it stops too early'); if (++n > 400) throw Error('it has too many parts'); i++;
    if (p === '(') { const a = level(0, deep); eat(')'); return a; } if (/^[\d.]/.test(p) && p !== '.') { const x = +p; return () => x; } const w = p.toLowerCase();
    if (Object.hasOwn(WORDS, w) && parts[i] === '(') { i++; const list = []; if (parts[i] !== ')') do list.push(level(0, deep)); while (parts[i] === ',' && ++i); eat(')'); const [few, most, f] = WORDS[w]; if (list.length < few || list.length > most) throw Error(`${w} takes ${few === most ? few : `${few} to ${most}`} number${most > 1 ? 's' : ''}, you gave ${list.length}`); const [a, b, c] = list; return list.length === 1 ? s => f(a(s)) : list.length === 2 ? s => f(a(s), b(s)) : list.length === 3 ? s => f(a(s), b(s), c(s)) : s => f(...list.map(x => x(s))); }
    if (w === 'pi') return () => Math.PI; if (w === 'tau') return () => TAU; if (NAMES.includes(w)) return s => s[w]; throw Error(/^[a-z_]/i.test(p) ? `there is no “${p}”. Names: ${NAMES.join(', ')}. Functions: ${Object.keys(WORDS).join(', ')}` : `“${p}” doesn’t belong there, ${near()}`);
  };
  const go = level(0, 0); if (i < parts.length) throw Error(`“${parts[i]}” doesn’t belong there, ${near()}`); if (made.size > 300) made.clear(); made.set(text, go); return go;
}
module.exports = { read, WORDS: Object.keys(WORDS), NAMES };
