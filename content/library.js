// Everything the AI can look up about Roblox: the texts in knowledge/, the guides in skills.js and the engine's own classes, members and enums.
// match() finds the few texts that fit what somebody wrote. lookUp() answers an exact question like Humanoid.MoveTo.
const fs = require('fs'), path = require('path'), SKILLS = require('./skills.js');
const DIR = path.join(__dirname, 'knowledge'), API = JSON.parse(fs.readFileSync(path.join(DIR, 'api.json'), 'utf8'), (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.assign(Object.create(null), v) : v); // no inherited names, so a question about “constructor” finds nothing by accident

/* ---- reading the files ---- */
const cards = [];
for (const kind of ['studio', 'luau', 'safety', 'systems']) for (const file of fs.readdirSync(path.join(DIR, kind)).filter(f => f.endsWith('.md')).sort()) {
  const [, head, text] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(fs.readFileSync(path.join(DIR, kind, file), 'utf8').replace(/\r/g, '')) || [null, '', ''];
  const h = Object.fromEntries(head.split('\n').map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()])), list = t => (t || '').split(/[\s,]+/).filter(Boolean);
  cards.push({ id: file.slice(0, -3), kind, title: h.title, about: h.about, tags: h.tags || '', needs: list(h.needs), guide: h.guide, sources: list(h.sources), checked: h.checked, text: text.trim() });
}

/* ---- searching ---- */
const STOP = new Set('a an the and or but if so of to in on at for from with by as is are was be been it its this that these those i im me my we our you your u they them he she his her do does did dont doesnt can cant could would should will wont just like want wanna need please pls plz make makes making made create add adds adding put get gets got give gives have has had some something thing things stuff all any every each really very more most much also too then than when where what which who how why there here up out into not no yes ok okay hey hi hello thanks one two three build builds built new good nice cool best better game games roblox studio script scripts code work works working using use used let lets keep go now again still only own same other about after before between over under back way lot bit find cause causes reason everything explain tell show change changes happen happens press fix right wrong really look looks'.split(' '));
const ALIAS = { gun: 'weapon', guns: 'weapon', bad: 'enemy', guys: 'enemy', killer: 'monster', cash: 'coins', bucks: 'coins', gold: 'coins', remotes: 'remote', hud: 'ui', gui: 'ui', menu: 'ui', button: 'ui', buttons: 'ui', screen: 'ui', hp: 'health', lagging: 'lag', lags: 'lag', laggy: 'lag', bots: 'npc', bot: 'npc', mobs: 'mob', cam: 'camera', anim: 'animation', anims: 'animation', vip: 'gamepass', hacking: 'hacker', hackers: 'hacker', exploiting: 'exploit', broke: 'broken', bugged: 'bug', glitch: 'bug', glitching: 'bug', lvl: 'level', lvls: 'level', multiplayer: 'server', mp: 'server', friends: 'party', persistent: 'save', remember: 'save', remembers: 'save', rejoin: 'save', store: 'shop', minigames: 'minigame' };
const BROKEN = /(n['’]?t|not|never|stop(s|ped)?) (even )?(work|run|show|do anything)|nothing happens|\b(broken?|bugs?|bugged|errors?|glitch\w*|whats? wrong|fix)\b/i; // “it doesn’t work” in all its forms
const stem = w => { if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3); else if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'; else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2); else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1); if (/([bdgmnprt])\1$/.test(w) && w.length > 4) w = w.slice(0, -1); return w.length > 4 && w.endsWith('e') ? w.slice(0, -1) : w; };
const split = t => String(t).replace(/['’]/g, '').replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z][a-z\d]+/g) || [];
const terms = t => split(t).filter(w => !STOP.has(w)).map(w => stem(Object.hasOwn(ALIAS, w) ? ALIAS[w] : w));
const count = list => { const m = new Map(); for (const w of list) m.set(w, (m.get(w) || 0) + 1); return m; };
const docs = cards.map(c => { const words = [[c.tags, 4], [c.title, 4], [c.about, 2], [c.text, 1]].map(([t, w]) => [count(terms(t)), w]), all = new Map(); for (const [m, w] of words) for (const [k, n] of m) all.set(k, (all.get(k) || 0) + (w > 1 ? w : Math.min(n, 3) * .5)); return { c, all }; });
const seen = new Map(); for (const d of docs) for (const [w, n] of d.all) seen.set(w, (seen.get(w) || 0) + (n >= 2 ? 1 : .4)); // only mentioned counts less than being about it
const rare = w => Math.log(1 + (docs.length - seen.get(w) + .5) / (seen.get(w) + .5));
function near(a, b, most) { // how many letters differ, or more than most. Two letters the wrong way round count as one
  if (Math.abs(a.length - b.length) > most) return most + 1; let two = null, one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const now = [i]; for (let j = 1; j <= b.length; j++) { now[j] = Math.min(one[j] + 1, now[j - 1] + 1, one[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) now[j] = Math.min(now[j], two[j - 2] + 1); } two = one; one = now; }
  return one[b.length];
}
const closest = (word, all, most = word.length > 7 ? 2 : 1) => { let best = null, at = most + 1; const w = word.toLowerCase(); for (const x of all) { const d = near(w, x.toLowerCase(), most); if (d < at) { at = d; best = x; } } return best; };
const known = w => seen.has(w) ? [w, 1] : w.length > 4 ? (x => x && x[0] === w[0] && !w.startsWith(x) ? [x, .7] : null)(closest(w, seen.keys())) : null; // typos
function search(text, plain) { // every text with a score, best first. plain: don't think of mistakes by yourself
  const ask = new Map(!plain && BROKEN.test(text) ? [[stem('bug'), .6]] : []); for (const w of terms(text).slice(0, 400)) { const k = known(w); if (k) ask.set(k[0], Math.max(ask.get(k[0]) || 0, k[1])); }
  return docs.map(({ c, all }) => { let score = 0, hits = 0; for (const [w, sure] of ask) { const n = all.get(w); if (n) { score += sure * rare(w) * n / (n + 1.5) * 2.5; if (n >= 2) hits++; } } return { c, score, hits }; }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
}
function match(text, { most = 3, skip = new Set() } = {}) { // the texts that are worth giving to the AI with this message
  const found = search(text).filter(x => x.hits), top = found[0]?.score || 0; if (top < 2.55) return [];
  const out = found.filter(x => x.score >= Math.max(2.55, top * .5)).map(x => x.c), first = out[0], broken = BROKEN.test(text) && search(text, true).find(x => x.hits && x.score >= 2 && x.c.kind === 'systems')?.c; let list = out.slice(0, most);
  if (broken && !list.includes(broken)) list = [list[0], broken, ...list.slice(1, most - 1)]; // something is broken: also what it's about
  for (const id of first?.needs || []) if (list.length < Math.min(most, 3) && !list.some(c => c.id === id)) list.push(cards.find(c => c.id === id)); // what usually goes with it
  return list.filter(c => c && !skip.has(c.id));
}
const show = c => `# ${c.title}\n${c.text}`;

/* ---- the engine's classes, members and enums ---- */
const KIND = { p: 'property', m: 'method', e: 'event', c: 'callback', k: 'constant', n: 'constructor', '?': 'member' };
const groups = [['classes', API.classes], ['types', API.types], ['libraries', API.libraries]];
const chain = name => { const out = []; for (let c = name; c && API.classes[c]; c = API.classes[c].up) out.push(c); return out; };
function member(cls, name) { for (const c of chain(cls)) { const m = API.classes[c].m[name]; if (m) return { from: c, m }; } const t = API.types[cls]?.m[name] || API.libraries[cls]?.m[name]; if (t) return { from: cls, m: t }; for (const c of chain(cls)) if (API.also.members[c]?.includes(name)) return { from: c, m: ['?', '', '', 'Exists, but Roblox’s docs say nothing about it.'] }; return null; }
const isA = (cls, up) => chain(cls).includes(up);
const flags = m => (m[1].includes('d') ? ` OUTDATED${m[4] ? ': ' + m[4] : ''}.` : '') + (m[1].includes('r') ? ' Read only.' : '') + (m[1].includes('y') ? ' Yields.' : '') + (m[1].includes('s') || m[1].includes('n') ? ' Not usable in game scripts.' : '');
const line = (from, name, m) => `${from}${m[0] === 'm' && API.classes[from] ? ':' : '.'}${name}${m[0] === 'p' || m[0] === 'k' ? ': ' + m[2] : m[2]} (${KIND[m[0]]}) ${m[3] || ''}${flags(m)}`;
const allNames = () => [...Object.keys(API.classes), ...Object.keys(API.types), ...Object.keys(API.libraries), ...Object.keys(API.enums)];
function whole(name) { // one class, type or library
  const lower = name.toLowerCase(); for (const [kind, all] of groups) {
    const key = Object.hasOwn(all, name) ? name : Object.keys(all).find(k => k.toLowerCase() === lower); if (!key) continue; const c = all[key];
    const list = Object.entries(c.m).filter(([, m]) => !/[dsn]/.test(m[1])), own = Object.create(null); for (const [n, m] of list) (own[KIND[m[0]]] ||= []).push(m[0] === 'p' || m[0] === 'k' ? `${n}: ${m[2]}${m[1].includes('r') ? ' (read only)' : ''}` : n + m[2]);
    return { name: key, ...(kind === 'classes' && { gets_also_from: chain(key).slice(1).join(' > ') || undefined }), about: c.s, ...(c.d && { outdated: c.d === true ? 'Don’t use it in new work.' : c.d }), ...(c.service && { service: `game:GetService("${key}")` }), ...(c.nonew && !c.service && { note: 'Can’t be made with Instance.new.' }), ...Object.fromEntries(Object.entries(own).map(([k, v]) => [k === 'property' ? 'properties' : k + 's', v.slice(0, 70)])) };
  }
  const e = name.replace(/^Enum\./i, ''), en = Object.keys(API.enums).find(k => k.toLowerCase() === e.toLowerCase()); return en ? { name: 'Enum.' + en, items: API.enums[en].filter(i => !i.endsWith('!')) } : null;
}
function exact(ask) {
  const t = ask.trim().replace(/\(.*$/, '').replace(/^game:GetService\(["'](\w+)["']\)/, '$1').replace(/^game\./, ''); if (!/^[\w.:]+$/.test(t)) return null;
  if (/^Enum\.\w+\.\w+$/.test(t)) { const [, e, i] = t.split('.'), items = API.enums[e]; return items ? { answer: items.some(x => x.replace('!', '') === i) ? `${t} exists.` : `${t} doesn’t exist.`, items: items.filter(x => !x.endsWith('!')) } : null; }
  const [a, b] = t.split(/[.:]/).filter(x => x !== 'Enum'); if (!b) { const c = whole(t); if (c) return c; }
  if (b) {
    const cls = groups.map(([, all]) => Object.keys(all).find(k => k.toLowerCase() === a.toLowerCase())).find(Boolean); if (!cls) return null;
    const names = [...chain(cls).flatMap(c => Object.keys(API.classes[c].m)), ...Object.keys(API.types[cls]?.m || {}), ...Object.keys(API.libraries[cls]?.m || {})], hit = member(cls, b) || member(cls, names.find(n => n.toLowerCase() === b.toLowerCase()) || '');
    if (hit) { const n = Object.entries((API.classes[hit.from] || API.types[hit.from] || API.libraries[hit.from]).m).find(([, m]) => m === hit.m)?.[0] || b; return { answer: line(hit.from, n, hit.m) }; } const guess = closest(b, names, 3); return { answer: `${cls} has no ${b}.`, ...(guess && { did_you_mean: line(member(cls, guess).from, guess, member(cls, guess).m) }), all: names.slice(0, 80) };
  }
  const has = []; for (const [, all] of groups) for (const [c, x] of Object.entries(all)) { const n = Object.keys(x.m).find(k => k === a) || Object.keys(x.m).find(k => k.toLowerCase() === a.toLowerCase()); if (n) has.push([/d/.test(x.m[n][1]) ? 1 : 0, line(c, n, x.m[n])]); } has.sort((x, y) => x[0] - y[0]);
  return has.length ? { found: has.slice(0, 8).map(x => x[1]) } : null;
}
function lookUp(query, given = new Set()) { // names, or a question. Several with commas
  const asks = String(query).split(/[,\n;]+/).map(x => x.trim()).filter(Boolean).slice(0, 6), out = [];
  for (const q of asks) {
    const hit = exact(q); if (hit) { out.push({ asked: q, ...hit }); continue; }
    const inside = [...q.matchAll(/\b[A-Z]\w+(?:[.:]\w+)+|\b[A-Z][a-z]+[A-Z]\w+/g)].map(m => exact(m[0])).filter(Boolean).slice(0, 2), one = /^\w+$/.test(q) && closest(q, allNames(), 2);
    const texts = search(q).filter(x => x.hits).slice(0, 2).map(x => x.c); if (texts[1] && search(q)[1].score < search(q)[0].score * .6) texts.pop();
    const guides = Object.keys(SKILLS).filter(k => terms(q).includes(stem(k)));
    out.push({ asked: q, ...(inside.length && { api: inside }), ...(one && !inside.length && { did_you_mean: one }), ...(texts.length && { texts: texts.map(c => { const old = given.has(c.id); given.add(c.id); return old ? `# ${c.title}\n(You already have this one above.)` : show(c); }) }), ...(guides.length && { guides: `The skill tool has more: ${guides.join(', ')}` }), ...(!inside.length && !one && !texts.length && { nothing: 'Nothing here about that. Try another word, or http_get on the Roblox docs.' }) });
  }
  return out.length === 1 ? out[0] : { answers: out };
}
module.exports = { terms, cards, search, match, show, lookUp, member, chain, isA, closest, API };
