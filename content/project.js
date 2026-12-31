// What is in the open game: its scripts, their code, and where everything sits. Only reads, never changes anything.
// scan() asks the plugin once, map() makes the short overview the AI gets, sources() picks the scripts that matter for a request.
const L = require('./luau.js');
const PLACES = ['ReplicatedStorage', 'ServerScriptService', 'ServerStorage', 'StarterGui', 'StarterPlayer', 'StarterPack', 'ReplicatedFirst', 'Lighting', 'SoundService', 'Teams'], REMOTE = /^(Unreliable)?Remote(Event|Function)$|^Bindable(Event|Function)$/, SCRIPT = /^(Script|LocalScript|ModuleScript)$/;
const MOST_SCRIPTS = 400, MOST_CODE = 2e6;

const parts = path => [...String(path).matchAll(/\[(\d+)\]|\["((?:[^"\\]|\\.)*)"\]|([^.[\]]+)/g)].map(m => m[1] ? +m[1] : m[2] != null ? m[2].replace(/\\(.)/g, '$1') : m[3]);
const piece = name => /^[A-Za-z_]\w*$/.test(name) ? '.' + name : `["${name.replace(/["\\]/g, '\\$&')}"]`;
const under = path => { const cut = /^(.*?)((?:\.[^.[\]]+|\["(?:[^"\\]|\\.)*"\])(?:\[\d+\])?)$/.exec(path); return cut ? cut[1] : ''; };
const nameOf = path => { const p = parts(path).filter(x => typeof x === 'string'); return p.at(-1) || ''; };
const clean = text => text.split('\n').map(l => l.replace(/^\d+\t/, '')).join('\n');

async function readScript(use, path) { let first = await use('script_read', { path }), out = clean(first.source); for (let n = 2000; n < first.total_lines && n < 20000; n += 2000) out += '\n' + clean((await use('script_read', { path, start_line: n + 1 })).source); return { path: first.path || path, class: first.class, source: out, lines: first.total_lines }; }
async function scan(use, last) { // last: an earlier look. Scripts that are still in there aren't read again
  const arr = x => Array.isArray(x) ? x : [], all = x => x.catch(() => null), ask = (path, more) => all(use('search_game_tree', { path, class_name: 'Instance', limit: 1000, ...more }));
  const [found, world, ...rest] = await Promise.all([use('search_game_tree', { class_name: 'LuaSourceContainer', limit: 1000 }), ask('game.Workspace', { max_depth: 4 }), ...PLACES.map(p => ask('game.' + p))]);
  const nodes = new Map(), node = (path, cls, count) => { let n = nodes.get(path); if (!n) { nodes.set(path, n = { path, name: nameOf(path), cls, count, kids: new Map() }); const up = path === 'game' ? null : nodes.get(under(path)); if (up) { if (!up.kids.has(n.name)) up.kids.set(n.name, n); up.have = (up.have || 0) + 1; } } return n; };
  node('game', 'DataModel', -1); for (const list of [world, ...rest]) for (const i of arr(list?.instances)) // an empty list can arrive as {}
    node(i.path, i.class, i.children);
  const list = arr(found.instances).filter(i => SCRIPT.test(i.class)).slice(0, MOST_SCRIPTS); let size = 0;
  const old = new Map((last?.scripts || []).map(s => [s.path, s])), scripts = (await Promise.all(list.map(async i => { if (old.get(i.path)?.class === i.class) return old.get(i.path); try { return await readScript(use, i.path); } catch { return null; } }))).filter(s => s && (size += s.source.length) < MOST_CODE);
  const odd = scripts.filter(s => s.class !== 'ModuleScript' && !s.known).slice(0, 80);
  await Promise.all(odd.map(async s => { const p = (await all(use('inspect_instance', { path: s.path })))?.properties; if (!p) return; s.known = true; s.off = p.Enabled === false || p.Disabled === true; s.context = /(\w+)$/.exec(String(p.RunContext?.name || p.RunContext || 'Legacy'))[1]; }));
  return { nodes, scripts, total: found.total, more: found.total > scripts.length };
}
const full = n => !!n && n.count === (n.have || 0); // every child is known, so a name that isn't there really isn't there
function tree(s) { if (s.read === undefined) try { s.read = L.read(s.source); } catch (e) { if (!e.luau) throw e; s.read = { error: { line: e.line, message: e.message } }; } return s.read; }

/* ---- the overview ---- */
function about(s) { // one line on what a script does, from its code
  const t = s.source, out = [], has = (r, w) => { if (r.test(t)) out.push(w); };
  const made = [...t.matchAll(/^\s*function\s+\w+[.:](\w+)\s*\(([^)\n]*)\)/gm)].map(m => `${m[1]}(${m[2].replace(/\s*:\s*[^,]+/g, '')})`); if (s.class === 'ModuleScript' && made.length) out.push('has ' + made.slice(0, 8).join(', ') + (made.length > 8 ? ' …' : ''));
  const req = [...new Set([...t.matchAll(/require\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map(m => (/(\w+)["')\]]*\s*$/.exec(m[1]) || [])[1]).filter(Boolean))]; if (req.length) out.push('uses ' + req.slice(0, 6).join(', '));
  const near = (r, w) => { const n = [...new Set([...t.matchAll(r)].map(m => m[1]))]; if (n.length) out.push(w + ' ' + n.slice(0, 5).join(', ')); };
  near(/(\w+)\.On(?:Server|Client)(?:Event|Invoke)\b/g, 'hears'); near(/(\w+):(?:FireServer|InvokeServer|FireClient|FireAllClients)\b/g, 'sends'); has(/GetDataStore|GetOrderedDataStore/, 'saves data'); has(/leaderstats/, 'leaderstats'); has(/PathfindingService/, 'pathfinding'); has(/ProcessReceipt|PromptProductPurchase|PromptGamePass/, 'Robux'); return out.join('; ');
}
function map(p, most = 3200) { // short: scripts first, then remotes, then what the containers hold
  const out = [], line = t => { if (out.join('\n').length + t.length < most) out.push(t); else if (out.at(-1) !== '…') out.push('…'); };
  if (!p.scripts.length) line('No scripts yet.'); else line(`Scripts (${p.total}):`);
  for (const s of p.scripts) { const d = about(s); line(`- ${s.path.replace(/^game\./, '')} (${s.class}, ${s.lines} lines${s.off ? ', switched off' : ''}${tree(s).error ? `, broken at line ${s.read.error.line}` : ''})${d ? ': ' + d : ''}`); }
  const remotes = [...p.nodes.values()].filter(n => REMOTE.test(n.cls)); if (remotes.length) line('Remotes: ' + remotes.map(n => `${n.path.replace(/^game\./, '')} (${n.cls})`).join(', '));
  const short = k => { const n = new Map(); for (const x of k) { const key = `${x.name}\0${x.cls}`; n.set(key, (n.get(key) || 0) + 1); } return [...n].slice(0, 14).map(([key, c]) => { const [name, cls] = key.split('\0'); return `${name}${cls === name || cls === 'Folder' ? '' : ` (${cls})`}${c > 1 ? ` ×${c}` : ''}`; }).join(', ') + (n.size > 14 ? ` and ${n.size - 14} more kinds` : ''); };
  const all = path => [...p.nodes.values()].filter(n => under(n.path) === path && !SCRIPT.test(n.cls) && !REMOTE.test(n.cls));
  for (const place of ['Workspace', ...PLACES]) { const kids = all('game.' + place).filter(n => !['Camera', 'Terrain', 'StarterPlayerScripts', 'StarterCharacterScripts'].includes(n.cls)); if (!kids.length) continue; line(`${place}: ${short(kids)}`); for (const k of kids.filter(k => k.cls === 'Folder' || k.cls === 'Configuration').slice(0, 6)) { const inside = all(k.path); if (inside.length) line(`  ${place}.${k.name}: ${short(inside)}`); } }
  return out.join('\n');
}
function sources(p, find, letters) { // whole scripts that fit the request, as far as they fit. find(text) scores words
  const scored = p.scripts.map(s => ({ s, n: find(s) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n), out = []; let left = letters;
  for (const { s } of scored) if (s.source.length < left) { out.push(s); left -= s.source.length + 80; if (out.length === 6) break; } return out;
}
module.exports = { scan, map, sources, tree, full, parts, piece, under, nameOf, readScript, clean };
