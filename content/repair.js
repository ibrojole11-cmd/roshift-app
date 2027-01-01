// Models don't always send a tool what it takes: a list as text, one thing instead of a list of one, a name from another program.
// This works out what was meant, using the tool's own description of its input. It never guesses at code: if a text can't be read for sure, it stays wrong and the model is asked again.
const same = k => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
const NAMES = { // what other programs call the same thing
  label: ['name', 'title', 'option', 'value', 'text', 'choice', 'header'], about: ['description', 'detail', 'details', 'explanation', 'hint'], question: ['prompt', 'text', 'title', 'ask'], many: ['multiSelect', 'multi', 'multiple', 'allow_multiple'],
  old_string: ['old_str', 'old_text', 'old_code', 'old', 'search', 'find', 'original', 'before'], new_string: ['new_str', 'new_text', 'new_code', 'new', 'replace', 'replacement', 'replace_with', 'content', 'code', 'text', 'source', 'after', 'updated'],
  path: ['file_path', 'script_path', 'instance_path', 'full_path', 'file', 'filename', 'instance', 'target', 'location'], edits: ['edit', 'changes', 'replacements', 'modifications'], changes: ['change', 'edits', 'instances', 'operations', 'actions'], actions: ['action', 'inputs', 'events', 'keys', 'steps'],
  code: ['script', 'source', 'luau', 'lua', 'python', 'command'], class_name: ['class', 'type', 'instance_type', 'script_type'], properties: ['props'], action: ['type', 'op', 'operation', 'kind'], query: ['search', 'text', 'pattern', 'keyword', 'q', 'name'],
  size: ['scale', 'dimensions'], position: ['pos', 'location', 'origin'], rotation: ['rot', 'orientation', 'angles'], color: ['colour', 'color3'], parts: ['part', 'pieces', 'blocks'], shape: ['type'], parent: ['parent_path'], asset_id: ['id'], prompt: ['description', 'text'], keyframes: ['frames', 'poses'], items: ['item', 'assets'], steps: ['actions'], images: ['image', 'urls'], ignore_case: ['case_insensitive'],
  tasks: ['todos', 'todo', 'items', 'list', 'plan', 'steps', 'tasklist'], text: ['task', 'content', 'title', 'name', 'description', 'label'], state: ['status'], done: ['completed', 'finished'], doing: ['current', 'inprogress', 'active'], add: ['new', 'newtasks', 'addtasks'],
};
const STATES = { pending: 'waiting', todo: 'waiting', open: 'waiting', notstarted: 'waiting', inprogress: 'doing', active: 'doing', current: 'doing', started: 'doing', completed: 'done', complete: 'done', finished: 'done' };
const TRIPLES = /^(size|position|orientation|rotation|cframe|pivot|color3?|ambient|outdoorambient|velocity|offset)$/i, WRAPS = ['arguments', 'args', 'parameters', 'params', 'input', 'inputs'], CHATTER = /^(description|explanation|reason|reasoning|thought|thoughts|comment|comments|note|notes|summary|title|id)$/;

/* ---- reading JSON that isn't quite JSON: 'single' quotes, True and None, extra commas, names without quotes, new lines and "quotes" inside a text ---- */
function loose(text, names, closers) { // names: every name this tool knows, so a quote inside code isn't taken for the end of the code
  let steps = 0; const No = Symbol('no'), end = text.length;
  const skip = i => { for (;;) { while (i < end && /\s/.test(text[i])) i++; if (text.startsWith('//', i)) { const n = text.indexOf('\n', i); i = n < 0 ? end : n; } else return i; } };
  const known = i => { const m = /^\s*(["']?)([A-Za-z_][\w-]*)\1\s*:/.exec(text.slice(i, i + 80)); return m && (names.has(same(m[2])) || m[1] && /^[A-Z]/.test(m[2])); };
  const ESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };
  function read(from, to) { let out = ''; for (let i = from; i < to; i++) { if (text[i] !== '\\') { if (text[i] !== '\r') out += text[i]; continue; } const c = text[++i]; if (c === 'u' && /^[\da-f]{4}$/i.test(text.slice(i + 1, i + 5))) { out += String.fromCharCode(parseInt(text.slice(i + 1, i + 5), 16)); i += 4; } else out += ESC[c] ?? ('"\'\\/`'.includes(c) ? c : '\\' + c); } return out; }
  // every value calls next(value, place) and gives back No when the rest doesn't fit, so another end of a text can be tried
  function value(i, inside, next) {
    if (++steps > 200000) return No; i = skip(i); const c = text[i];
    if (c === '{' || c === '[') return c === '{' ? object(i + 1, {}, next) : array(i + 1, [], next);
    if (c === '"' || c === "'") {
      const triple = text.startsWith(c.repeat(3), i) && c.repeat(3), from = i + (triple ? 3 : 1);
      for (let j = from; j < end; j++) {
        if (text[j] === '\\') { j++; continue; } if (triple ? !text.startsWith(triple, j) : text[j] !== c) continue;
        const after = j + (triple ? 3 : 1), k = skip(after), ends = k >= end || text[k] === (inside === '[' ? ']' : '}') || text[k] === ',' && (inside === '[' ? /["'{[\d\-tfnTFN\]]/.test(text[skip(k + 1)] || ']') : known(k + 1) || text[skip(k + 1)] === '}');
        if (!ends && !(inside === '' && k >= end)) continue; const r = next(read(from, j), after); if (r !== No) return r;
      }
      return No;
    }
    const m = /^(?:-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|true|false|null|True|False|None|undefined|nil)(?![\w.])/.exec(text.slice(i, i + 40)); if (!m) return No;
    const w = m[0]; return next(/^[tT]/.test(w) ? true : /^[fF]/.test(w) ? false : /^[nNu]/.test(w) ? null : Number(w), i + w.length);
  }
  const closed = (i, c) => text[i] === c ? i + 1 : i >= end && closers ? i : -1;
  function array(i, out, next) {
    i = skip(i); const done = closed(i, ']'); if (done >= 0) return next(out, done);
    return value(i, '[', (v, at) => { at = skip(at); const more = text[at] === ',' ? at + 1 : text[at] === '{' && text[i] === '{' ? at : -1; return more >= 0 ? array(more, [...out, v], next) : closed(at, ']') >= 0 ? next([...out, v], closed(at, ']')) : No; });
  }
  function object(i, out, next) {
    i = skip(i); const done = closed(i, '}'); if (done >= 0) return next(out, done);
    const m = /^(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|([A-Za-z_][\w-]*))\s*[:=]/.exec(text.slice(i, i + 300)); if (!m) return No;
    return value(i + m[0].length, '{', (v, at) => { at = skip(at); const now = { ...out, [m[1] ?? m[2] ?? m[3]]: v }, stop = closed(at, '}'); return text[at] === ',' ? object(at + 1, now, next) : stop >= 0 ? next(now, stop) : No; });
  }
  try { const r = value(0, '', (v, at) => skip(at) >= end ? { v } : No); return r === No ? undefined : r.v; } catch (e) { if (e instanceof RangeError) return undefined; throw e; }
}
function parse(text, names, closers) { // text -> what it holds, or undefined
  let t = text.trim(); const fence = /^```[\w-]*\s*\n?([\s\S]*?)\n?\s*```$/.exec(t); if (fence) t = fence[1].trim();
  try { return JSON.parse(t); } catch {}
  for (let s = t, i = 0; i < 3 && /^[[{]/.test(s) && /[}\]]\s*$/.test(s); i++) { s = s.replace(/[}\]]\s*$/, ''); try { const v = JSON.parse(s); if (v && typeof v === 'object') return v; } catch {} } // one bracket too many at the end
  if (!/^[[{]/.test(t) || t.length > 400000) return undefined;
  return loose(t, names, closers);
}
const namesIn = (schema, out = new Set()) => { for (const [k, s] of Object.entries(schema?.properties || {})) { out.add(same(k)); for (const x of NAMES[k] || []) out.add(same(x)); namesIn(s, out); } if (schema?.items) namesIn(schema.items, out); return out; };

/* ---- code ---- */
function code(text) { // code in a ``` box, or with every new line written as \n
  const fence = /^\s*```[\w-]*[ \t]*\n([\s\S]*?)\n?[ \t]*```\s*$/.exec(text); if (fence) text = fence[1];
  if (text.includes('\n') || !/\\[nrt"]/.test(text)) return text;
  let quote = ''; for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === '\\') { if (!quote) { try { return JSON.parse(`"${text.replace(/(^|[^\\])((?:\\\\)*)"/g, '$1$2\\"')}"`); } catch { return text; } } i++; } else if (quote) { if (c === quote) quote = ''; } else if (/["'`]/.test(c)) quote = c; }
  return text; // every \n is inside a text of the code itself, where it belongs
}

/* ---- making it fit ---- */
function fix(schema, args, notes = []) {
  const names = namesIn(schema), read = t => { let v = t; for (let i = 0; i < 4 && typeof v === 'string'; i++) { const x = parse(v, names, true); if (x === undefined) return i ? v : undefined; v = x; } return v; };
  const plainObject = v => v && typeof v === 'object' && !Array.isArray(v), fits = (s, o) => plainObject(o) && (s.required || []).every(r => o[r] != null);
  function whole(list) { // one change sent as two things: the old text, then the new one
    const has = (x, k) => plainObject(x) && Object.keys(x).some(n => same(n) === same(k)), out = [];
    for (const x of list) { const last = out.at(-1); if (last && has(last, 'old_string') && !has(last, 'new_string') && has(x, 'new_string') && !has(x, 'old_string')) out[out.length - 1] = { ...last, ...x }; else out.push(x); } return out;
  }
  function fit(s, v, key) {
    if (!s) return v;
    if (s.type === 'array') {
      const item = s.items || {};
      if (typeof v === 'string') { const x = read(v); if (x !== undefined && typeof x === 'object' && x) v = x; else if (item.type === 'number') { const t = v.replace(/(vector3|cframe|color3)\.\w+/gi, ''), n = t.match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi); if (n && !/[a-z]{2}/i.test(t)) v = n.map(Number); } else if (item.type === 'string' && v.trim()) v = /^[\w ]+(,[\w ]+)+$/.test(v) ? v.split(',').map(x => x.trim()) : [v]; else if (key === 'tasks' && v.trim()) v = v.split('\n').filter(x => x.trim()); else return v; }
      if (plainObject(v)) {
        const k = Object.keys(v), inner = k.length === 1 && Array.isArray(v[k[0]]) && !Object.hasOwn(item.properties || {}, k[0]) && v[k[0]];
        if (inner) v = inner; else if (k.length && k.every(x => /^\d+$/.test(x))) v = k.sort((a, b) => a - b).map(x => v[x]);
        else if (item.type === 'number') { const at = ['x', 'y', 'z'].map(a => v[a] ?? v[a.toUpperCase()]); if (at.every(n => n != null)) v = at; } else if (item.properties) v = [v];
      }
      if (Array.isArray(v) && v.length === 1 && Array.isArray(v[0]) && item.type !== 'array') v = v[0];
      if (typeof v === 'number' && item.type === 'number') v = s.minItems === 3 ? key === 'size' ? [v, v, v] : v : [v];
      if (Array.isArray(v) && item.properties?.old_string) v = whole(v);
      return Array.isArray(v) ? v.filter(x => x != null).map(x => fit(item, x)) : v;
    }
    if (s.type === 'object') {
      if (typeof v === 'string') { const x = read(v); if (x && typeof x === 'object') v = x; }
      if (Array.isArray(v) && v.length === 1 && plainObject(v[0])) v = v[0];
      if (typeof v === 'string' && v.trim() && s.properties?.text && s.required?.length === 1 && s.required[0] === 'text') v = { text: v }; // a task sent as just its words
      if (typeof v === 'string' && v.trim() && s.properties?.label) v = { label: v }; // a choice sent as just its words
      if (!plainObject(v)) return v;
      return s.properties ? object(s, v) : Object.fromEntries(Object.entries(v).filter(([, x]) => x != null).map(([k, x]) => [k, loosen(k, x)]));
    }
    if (s.type === 'number' && Array.isArray(v) && v.length === 1) v = v[0]; // [3] for 3
    if (s.type === 'number') return typeof v === 'string' && v.trim() && Number.isFinite(+v) ? +v : v;
    if (s.type === 'boolean') return typeof v === 'string' && /^(true|false|yes|no|1|0)$/i.test(v.trim()) ? /^(true|yes|1)$/i.test(v.trim()) : v === 1 ? true : v === 0 ? false : v;
    if (s.type === 'string') {
      if (['new_string', 'code', 'old_string'].includes(key)) { if (Array.isArray(v) && v.every(x => typeof x === 'string')) v = v.join('\n'); if (typeof v === 'string') v = code(v); }
      if (Array.isArray(v) && v.length === 1) v = v[0]; if (typeof v === 'number' || typeof v === 'boolean') v = String(v);
      if (s.enum && typeof v === 'string' && !s.enum.includes(v)) { const n = same(v); v = s.enum.find(e => same(e) === n) ?? (s.enum.includes(STATES[n]) ? STATES[n] : v); }
    }
    return v;
  }
  function loosen(k, x) { // a property of an instance: nobody knows its type here, so only clear cases are changed
    if (typeof x === 'string' && /^\s*[[{]/.test(x) && !/^(text|source|value)$/i.test(k)) { const y = parse(x, names); if (y && typeof y === 'object') return y; }
    if (TRIPLES.test(k)) { if (typeof x === 'string' && /^[\w.]*\(?\s*-?[\d.]+(\s*,\s*-?[\d.]+){2}\s*\)?$/.test(x)) return x.match(/-?\d*\.?\d+(?=\s*[,)]|\s*$)/g).map(Number); if (plainObject(x)) { const at = ['x', 'y', 'z'].map(a => x[a] ?? x[a.toUpperCase()]), c = ['r', 'g', 'b'].map(a => x[a] ?? x[a.toUpperCase()]); if (at.every(n => typeof n === 'number')) return at; if (c.every(n => typeof n === 'number')) return c; } }
    return x;
  }
  function object(s, v) {
    const props = s.properties, out = {}, left = {}; let keys = Object.keys(v);
    if (keys.length === 1 && WRAPS.includes(same(keys[0])) && !Object.hasOwn(props, keys[0])) { const inner = typeof v[keys[0]] === 'string' ? read(v[keys[0]]) : v[keys[0]]; if (plainObject(inner)) { v = inner; keys = Object.keys(v); } }
    for (const k of keys) if (v[k] != null) { if (Object.hasOwn(props, k)) out[k] = v[k]; else left[k] = v[k]; }
    for (const k of Object.keys(left)) { const p = Object.keys(props).find(p => !(p in out) && same(p) === same(k)); if (p) { out[p] = left[k]; delete left[k]; } }
    for (const [p, sub] of Object.entries(props)) if (!(p in out) && sub.type === 'array' && sub.items?.properties && Object.keys(left).length) { // the one thing in the list was sent without the list
      const one = object(sub.items, { ...left }); if (fits(sub.items, one) && Object.keys(one).length) { out[p] = [one]; for (const k of Object.keys(left)) delete left[k]; }
    }
    for (const p of [...(s.required || []), ...Object.keys(props)]) if (!(p in out)) { const k = Object.keys(left).find(k => (NAMES[p] || []).some(n => same(n) === same(k))); if (k) { out[p] = left[k]; delete left[k]; } }
    if (props.properties && props.class_name) for (const k of Object.keys(left)) if (/^[A-Z]/.test(k)) { out.properties = typeof out.properties === 'string' ? read(out.properties) : out.properties; out.properties = { ...out.properties, [k]: left[k] }; delete left[k]; } // Size or Color next to the name instead of in properties
    for (const k of Object.keys(left)) if (!CHATTER.test(k)) notes.push(`${k} isn’t something this tool takes, so it was left out`);
    for (const p in out) out[p] = fit(props[p], out[p], p);
    if (props.action?.enum?.includes('create') && !out.action) out.action = out.path ? 'set' : out.class_name ? 'create' : undefined; if (out.action === undefined) delete out.action;
    return out;
  }
  return object(schema, args);
}
function example(s, key, sent = []) { // sent: what the model filled in itself, so it sees how those should look too
  // the smallest thing that would be right, to show the model
  if (s.type === 'array') return s.minItems === 3 && s.items.type === 'number' ? [0, 0, 0] : Array.from({ length: Math.max(1, s.minItems || 1) }, () => example(s.items || {}, key));
  if (s.type === 'object') { const need = [...new Set([...(s.required || []), ...sent.filter(k => s.properties?.[k])])]; if (s.properties?.old_string) need.unshift('old_string'); return Object.fromEntries(need.map(k => [k, example(s.properties[k], k)])); }
  return s.enum ? s.enum[0] : s.type === 'number' ? 1 : s.type === 'boolean' ? true : key === 'path' ? 'game.ServerScriptService.Main' : '…';
}
function toolName(name, all) { // functions.multi_edit, multiEdit and Multi-Edit all mean multi_edit
  if (all.includes(name)) return name; const n = same(String(name).split(/[.:/]/).pop()); return all.find(x => same(x) === n) || (/^ask(the)?(user|person|player)?(a|input)?(questions?)?$/.test(n) && all.includes('ask_question') ? 'ask_question' : name);
}
function written(text, all) { // tools asked for in the words instead of the proper way -> [{ name, args }], and the words without them
  const calls = []; const words = text.replace(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>|<function=([\w.-]+)>([\s\S]*?)<\/function>/g, (whole, body, name, params) => {
    if (body) { const inner = /^<function=([\w.-]+)>([\s\S]*?)<\/function>$/.exec(body); if (inner) [, name, params] = inner; else { const x = parse(body, new Set(['name', 'arguments', 'parameters'])); if (!x || typeof x.name !== 'string') return whole; const a = x.arguments ?? x.parameters ?? {}; name = x.name; if (!all.includes(toolName(name, all))) return whole; calls.push({ name, text: typeof a === 'string' ? a : JSON.stringify(a) }); return ''; } }
    if (!all.includes(toolName(name, all))) return whole; const args = {}; for (const m of params.matchAll(/<parameter=([\w.-]+)>\n?([\s\S]*?)\n?<\/parameter>/g)) args[m[1]] = m[2]; calls.push({ name, text: JSON.stringify(args) }); return '';
  });
  return calls.length ? { calls, words: words.trim() } : null;
}
module.exports = { fix, parse: (text, schema, closers) => parse(text, namesIn(schema), closers), example, toolName, written };
