// Reads Luau code into a tree, so scripts can be checked without running them. read(code) gives back { body, comments }, or throws { message, line } at the first mistake.
// Nodes are { k: kind, line, … }. Types are read and skipped, only a simple type name is kept (type: 'Player').
const KEYS = new Set('and break do else elseif end false for function if in local nil not or repeat return then true until while'.split(' '));
const OPS = ['...', '..=', '//=', '::', '->', '==', '~=', '<=', '>=', '..', '//', '+=', '-=', '*=', '/=', '%=', '^=', ...'+-*/%^#<>=(){}[];:,.?|&@!'];
const BIN = { or: [1, 1], and: [2, 2], '<': [3, 3], '>': [3, 3], '<=': [3, 3], '>=': [3, 3], '~=': [3, 3], '==': [3, 3], '..': [5, 4], '+': [6, 6], '-': [6, 6], '*': [7, 7], '/': [7, 7], '//': [7, 7], '%': [7, 7], '^': [10, 9] }, UNARY = 8;
const fail = (message, line) => { throw Object.assign(Error(message), { luau: true, line }); };

function tokens(code, from = 0, line = 1, inside) { // inside: reading the { } part of a `text`
  const out = [], comments = []; let i = from, depth = 0; const end = code.length;
  const long = at => { const m = /^\[(=*)\[/.exec(code.slice(at, at + 40)); return m ? m[1].length : -1; };
  const longText = (at, n) => { const close = ']' + '='.repeat(n) + ']', stop = code.indexOf(close, at + n + 2); if (stop < 0) fail('a long text or comment is never closed', line); const v = code.slice(at + n + 2, stop); return { v, to: stop + close.length }; };
  const push = (t, v, to) => { out.push({ t, v, line, pos: i, end: to }); i = to; };
  while (i < end) {
    const c = code[i];
    if (c === '\n') { line++; i++; continue; } if (/\s/.test(c) || c === '\uFEFF') { i++; continue; }
    if (c === '#' && i === 0 && code[1] === '!') { i = code.indexOf('\n'); if (i < 0) i = end; continue; }
    if (c === '-' && code[i + 1] === '-') {
      const n = long(i + 2), at = line; if (n >= 0) { const { v, to } = longText(i + 2, n); comments.push({ v, line: at }); line += v.split('\n').length - 1; i = to; } else { let to = code.indexOf('\n', i); if (to < 0) to = end; comments.push({ v: code.slice(i + 2, to), line: at }); i = to; } continue;
    }
    if (/[A-Za-z_]/.test(c)) { const w = /^\w+/.exec(code.slice(i, i + 300))[0]; push(KEYS.has(w) ? 'key' : 'name', w, i + w.length); continue; }
    if (/\d/.test(c) || c === '.' && /\d/.test(code[i + 1] || '')) { const m = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*)?\.?[\d_]*(?:[eE][+-]?[\d_]+)?i?)/.exec(code.slice(i, i + 100))[0]; if (/^[A-Za-z_]/.test(code[i + m.length] || '')) fail(`${m}${code[i + m.length]} isn’t a number`, line); push('num', m, i + m.length); continue; }
    if (c === '"' || c === "'") {
      let j = i + 1, v = '', at = line; for (;; j++) {
        if (j >= end || code[j] === '\n') fail('a text is never closed', at); if (code[j] === c) break;
        if (code[j] === '\\') { j++; if (code[j] === 'z') { while (/\s/.test(code[j + 1] || '')) { if (code[j + 1] === '\n') line++; j++; } continue; } if (code[j] === '\n') line++; if (code[j] === '\r' && code[j + 1] === '\n') { j++; line++; } v += { n: '\n', t: '\t', r: '\r' }[code[j]] ?? code[j]; continue; } v += code[j];
      }
      out.push({ t: 'str', v, line: at, pos: i, end: j + 1 }); i = j + 1; continue;
    }
    if (c === '[' && long(i) >= 0) { const at = line, { v, to } = longText(i, long(i)); out.push({ t: 'str', v, line: at, pos: i, end: to }); line += v.split('\n').length - 1; i = to; continue; }
    if (c === '`') {
      const at = line, parts = []; let j = i + 1, v = ''; for (;;) {
        if (j >= end || code[j] === '\n') fail('a ` text is never closed', at); if (code[j] === '`') break;
        if (code[j] === '\\') { if (code[j + 1] === '\n') line++; v += code[j + 1]; j += 2; continue; }
        if (code[j] === '{') { if (code[j + 1] === '{') fail('{{ isn’t allowed in a ` text', line); const r = tokens(code, j + 1, line, true); parts.push(r.out); comments.push(...r.comments); line = r.line; j = r.at; v += '\0'; continue; } v += code[j++];
      }
      out.push({ t: 'interp', v, parts, line: at, pos: i, end: j + 1 }); i = j + 1; continue;
    }
    const op = OPS.find(o => code.startsWith(o, i)); if (!op) fail(`“${c}” doesn’t belong here`, line); if (op === '!') fail(code[i + 1] === '=' ? '!= isn’t Luau, use ~=' : '! isn’t Luau, use not', line);
    if (inside && op === '{') depth++; if (inside && op === '}' && !depth--) return { out, comments, line, at: i + 1 };
    push('op', op, i + op.length);
  }
  if (inside) fail('a { in a ` text is never closed', line); return { out, comments, line };
}

function read(code) {
  const { out, comments, line } = tokens(code); return { body: parse(out, line, true), comments };
}
function parse(list, lastLine, whole) {
  let i = 0; const EOF = { t: 'eof', v: 'the end of the script', line: lastLine }; const at = () => list[i] || EOF, ahead = n => list[i + n] || EOF;
  const is = v => { const t = at(); return (t.t === 'op' || t.t === 'key') && t.v === v; }, take = v => is(v) ? list[i++] : null, word = (w, n = 0) => ahead(n).t === 'name' && ahead(n).v === w, isOp = (n, v) => ahead(n).t === 'op' && ahead(n).v === v;
  const seen = t => t.t === 'eof' ? 'the end of the script' : t.t === 'str' ? 'a text' : `“${t.v}”`;
  const need = (v, why, opened) => take(v) || fail(`expected “${v}”${why ? ` ${why}` : ''}${opened && opened !== at().line ? ` (to close line ${opened})` : ''}, but found ${seen(at())}`, at().line);
  const name = why => at().t === 'name' ? list[i++] : fail(`expected a name${why ? ' ' + why : ''}, but found ${seen(at())}`, at().line);

  /* ---- types: read past them ---- */
  function type() { // gives back a plain name like Player, or null
    take('|') || take('&'); let first = single(), many = false; while (is('|') || is('&') || is('?')) { if (take('?')) continue; i++; single(); many = true; } return many ? null : first;
  }
  function single() {
    const t = at();
    if (t.t === 'str') { i++; return null; } if (['nil', 'true', 'false'].includes(t.v) && t.t === 'key') { i++; return null; }
    if (is('<')) { generics(); params(); need('->', 'in this type'); result(); return null; }
    if (is('(')) { params(); if (take('->')) result(); return null; }
    if (take('{')) { while (!is('}')) { if ((word('read') || word('write')) && !isOp(1, ':')) i++; if (take('[')) { type(); need(']'); need(':'); type(); } else if (at().t === 'name' && isOp(1, ':')) { i += 2; type(); } else type(); if (!take(',') && !take(';')) break; } need('}', 'in this type', t.line); return null; }
    if (word('typeof') && isOp(1, '(')) { i += 2; expr(); need(')'); return null; }
    if (take('...')) { type(); return null; }
    const n = name('for a type'); let full = n.v; if (take('.')) full = name().v && null; if (is('<')) { typeArgs(); full = null; } take('...'); return full;
  }
  function params() { const t = need('('); while (!is(')')) { if (at().t === 'name' && isOp(1, ':')) i += 2; if (take('...')) { if (!is(')') && !is(',')) type(); } else { type(); take('...'); } if (!take(',')) break; } need(')', 'in this type', t.line); }
  function result() { if (take('...')) type(); else type(); }
  function typeArgs() { need('<'); while (!is('>')) { if (take('...')) type(); else { type(); take('...'); } if (!take(',')) break; } need('>', 'in this type'); }
  function generics() { need('<'); while (!is('>')) { name('for a type'); take('...'); if (take('=')) type(); if (!take(',')) break; } need('>', 'in this type'); }

  /* ---- values ---- */
  function func(line, self, label) {
    if (is('<')) generics(); need('(', 'after function'); const args = self ? [{ n: 'self', line }] : []; let more = false;
    while (!is(')')) { if (take('...')) { more = true; if (take(':')) type(); break; } const n = name('for an argument'), a = { n: n.v, line: n.line }; if (take(':')) a.type = type(); args.push(a); if (!take(',')) break; } need(')', 'after the arguments');
    if (take(':')) result(); const body = block(['end']); need('end', 'for this function', line); return { k: 'Func', line, args, more, body, label };
  }
  function table() {
    const line = need('{').line, items = [];
    while (!is('}')) {
      if (take('[')) { const key = expr(); need(']'); need('='); items.push({ key, v: expr() }); } else if (at().t === 'name' && isOp(1, '=')) { const n = name(); i++; items.push({ n: n.v, line: n.line, v: expr() }); } else items.push({ v: expr() });
      if (!take(',') && !take(';')) break;
    }
    need('}', 'for this table', line); return { k: 'Table', line, items };
  }
  function args() {
    const t = at(); if (t.t === 'str' || t.t === 'interp') return [basic()]; if (is('{')) return [table()];
    need('('); const list = []; while (!is(')')) { list.push(expr()); if (!take(',')) break; } need(')', 'for this call', t.line); return list;
  }
  function basic() {
    const t = at();
    if (t.t === 'num') { i++; return { k: 'Num', v: +String(t.v).replace(/_/g, ''), line: t.line }; } if (t.t === 'str') { i++; return { k: 'Str', v: t.v, line: t.line }; }
    if (t.t === 'interp') { i++; return { k: 'Interp', line: t.line, v: t.v, parts: t.parts.map(p => { if (!p.length) fail('{} in a ` text is empty', t.line); return parse(p, t.line); }) }; }
    if (take('nil')) return { k: 'Nil', line: t.line }; if (take('true')) return { k: 'Bool', v: true, line: t.line }; if (take('false')) return { k: 'Bool', v: false, line: t.line }; if (take('...')) return { k: 'More', line: t.line };
    if (is('{')) return table(); while (is('@')) attribute(); if (take('function')) return func(t.line);
    if (take('if')) { const list = [expr()]; need('then', 'in this if'); list.push(expr()); while (take('elseif')) { list.push(expr()); need('then', 'in this if'); list.push(expr()); } need('else', 'in this if value'); list.push(expr()); return { k: 'If?', line: t.line, list }; }
    return suffixed();
  }
  function suffixed() {
    const t = at(); let e; if (take('(')) { e = { k: 'Paren', v: expr(), line: t.line }; need(')', '', t.line); } else if (t.t === 'name') { i++; e = { k: 'Name', n: t.v, line: t.line }; } else fail(`${seen(t)} doesn’t belong here`, t.line);
    for (;;) {
      const n = at();
      if (take('.')) { const m = name('after the dot'); e = { k: 'Dot', of: e, n: m.v, line: m.line }; }
      else if (take('[')) { const key = expr(); need(']', '', n.line); e = key.k === 'Str' ? { k: 'Dot', of: e, n: key.v, line: n.line, text: true } : { k: 'At', of: e, key, line: n.line }; }
      else if (is(':') && ahead(1).t === 'name') { i++; const m = name('after the :'); if (is('<') && isOp(1, '<')) { i++; typeArgs(); need('>'); } if (!is('(') && !is('{') && at().t !== 'str' && at().t !== 'interp') fail(`expected ( after :${m.v}`, m.line); e = { k: 'Call', fn: { k: 'Dot', of: e, n: m.v, line: m.line }, method: true, args: args(), line: m.line }; }
      else if (is('(') || is('{') || n.t === 'str' || n.t === 'interp') e = { k: 'Call', fn: e, args: args(), line: n.line };
      else if (is('<') && isOp(1, '<') && ahead(1).pos === n.end) { i++; typeArgs(); need('>'); }
      else return e;
    }
  }
  function expr(limit = 0) {
    const t = at(); let e; if (is('not') || is('-') || is('#')) { i++; e = { k: 'Un', op: t.v, v: expr(UNARY), line: t.line }; } else e = basic();
    while (take('::')) { const y = type(); e = { k: 'Cast', v: e, type: y, line: t.line }; }
    for (;;) { const o = at(), p = (o.t === 'op' || o.t === 'key') && BIN[o.v]; if (!p || p[0] <= limit) return e; i++; e = { k: 'Bin', op: o.v, a: e, b: expr(p[1]), line: o.line }; }
  }
  const values = () => { const l = [expr()]; while (take(',')) l.push(expr()); return l; };
  function attribute() { need('@'); if (take('[')) { let d = 1; while (d && at().t !== 'eof') { if (is('[')) d++; if (is(']')) d--; i++; } } else name('after @'); }

  /* ---- statements ---- */
  function block(stops) {
    const out = []; for (;;) {
      while (take(';')); const t = at(); if (t.t === 'eof' || t.t === 'key' && stops.includes(t.v)) return out; const s = statement(); out.push(s);
      if (['Return', 'Break', 'Continue'].includes(s.k)) { while (take(';')); const n = at(); if (n.t !== 'eof' && !(n.t === 'key' && stops.includes(n.v))) { if (n.t === 'key' && ['end', 'else', 'elseif', 'until'].includes(n.v)) return out; fail(`nothing can come after ${s.k.toLowerCase()} in the same block, but found ${seen(n)}`, n.line); } return out; }
    }
  }
  function names() { const l = []; do { const n = name(), x = { n: n.v, line: n.line }; if (take('<')) { name(); need('>'); } if (take(':')) x.type = type(); l.push(x); } while (take(',')); return l; }
  function statement() {
    while (is('@')) attribute(); const t = at(), line = t.line;
    if (take('if')) { const list = [{ test: expr() }]; need('then', 'in this if'); list[0].body = block(['elseif', 'else', 'end']); for (;;) { if (take('elseif')) { const test = expr(); need('then', 'in this elseif'); list.push({ test, body: block(['elseif', 'else', 'end']) }); } else if (take('else')) { list.push({ body: block(['end']) }); break; } else break; } need('end', 'for this if', line); return { k: 'If', line, list }; }
    if (take('while')) { const test = expr(); need('do', 'in this while'); const body = block(['end']); need('end', 'for this while', line); return { k: 'While', line, test, body }; }
    if (take('do')) { const body = block(['end']); need('end', 'for this do', line); return { k: 'Do', line, body }; }
    if (take('repeat')) { const body = block(['until']); need('until', 'for this repeat', line); return { k: 'Repeat', line, body, test: expr() }; }
    if (take('for')) {
      const vars = names(); if (vars.length === 1 && take('=')) { const v = values(); if (v.length < 2 || v.length > 3) fail('for needs a start and an end, like for i = 1, 10 do', line); need('do', 'in this for'); const body = block(['end']); need('end', 'for this for', line); return { k: 'For', line, vars, v, body, count: true }; }
      need('in', 'in this for'); const v = values(); need('do', 'in this for'); const body = block(['end']); need('end', 'for this for', line); return { k: 'For', line, vars, v, body };
    }
    if (take('function')) { let to = name('for this function'), path = { k: 'Name', n: to.v, line: to.line }, self = false; while (is('.') || is(':')) { self = at().v === ':'; i++; to = name(); path = { k: 'Dot', of: path, n: to.v, line: to.line }; if (self) break; } return { k: 'Function', line, path, self, fn: func(line, self, to.v) }; }
    if (is('local') || word('const') && ahead(1).t === 'name' && (isOp(2, '=') || isOp(2, ':') || isOp(2, ','))) { i++; if (take('function')) { const n = name(); return { k: 'LocalFunction', line, n: n.v, fn: func(line, false, n.v) }; } const vars = names(); return { k: 'Local', line, vars, v: take('=') ? values() : [] }; }
    if (take('return')) { const stop = at(), none = stop.t === 'eof' || is(';') || stop.t === 'key' && ['end', 'else', 'elseif', 'until'].includes(stop.v); return { k: 'Return', line, v: none ? [] : values() }; }
    if (take('break')) return { k: 'Break', line };
    if (word('continue') && !['(', '=', '.', ':', '[', ',', '+=', '-='].some(o => isOp(1, o))) { i++; return { k: 'Continue', line }; }
    if ((word('type') || word('export') && word('type', 1)) && (ahead(word('export') ? 2 : 1).t === 'name' || ahead(1).v === 'function')) {
      if (word('export')) i++; i++; if (take('function')) { const n = name(); func(line, false, n.v); return { k: 'Type', line, n: n.v }; } const n = name(); if (is('<')) generics(); need('=', 'for this type'); type(); return { k: 'Type', line, n: n.v };
    }
    const e = suffixed(); if (is('=') || is(',')) { const to = [e]; while (take(',')) to.push(suffixed()); need('='); for (const x of to) if (!['Name', 'Dot', 'At'].includes(x.k)) fail('only a name or a field can get a value', x.line); return { k: 'Set', line, to, v: values() }; }
    const o = at(); if (o.t === 'op' && /^(\+|-|\*|\/|\/\/|%|\^|\.\.)=$/.test(o.v)) { i++; return { k: 'Set', line, to: [e], op: o.v, v: [expr()] }; }
    if (o.t === 'op' && o.v === '+' && isOp(1, '+')) fail('++ isn’t Luau, use += 1', o.line);
    if (e.k !== 'Call') fail(`this line does nothing: expected = or a call after it, but found ${seen(o)}`, e.line); return { k: 'Do it', line, v: e };
  }
  if (!whole) { const e = expr(); if (at().t !== 'eof') fail(`${seen(at())} doesn’t belong here`, at().line); return e; }
  const body = block([]); if (at().t !== 'eof') fail(`${seen(at())} doesn’t belong here`, at().line); return body;
}

// goes through every node. see(node, parents) can give back false to skip what is inside
function walk(node, see, up = []) {
  if (Array.isArray(node)) { for (const n of node) walk(n, see, up); return; }
  if (!node || typeof node !== 'object') return; let next = up; if (node.k) { if (see(node, up) === false) return; next = [...up, node]; }
  for (const key in node) { const v = node[key]; if (v && typeof v === 'object') walk(v, see, next); }
}
module.exports = { read, walk };
