// What Roshift remembers: every chat, and short notes about a game or about you. Kept in files on this computer, never on a server.
// The AI doesn't carry all of it around. It gets only the notes you asked for, and looks in an old chat when you point to it, so chats stay fast and don't eat your limit.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const MOST_TURNS = 400, MOST_TEXT = 12000, PAGE = 5000, MOST_NOTES = 60, MOST_CHATS = 1000;
const STOP = new Set('a an and are as at be but by can could did do does for from had has have how i if in is it its make me my of on or our please so that the their them then there this to was we were what when where which who will with would you your'.split(' '));
const stem = w => w.length > 4 ? w.replace(/(ings?|ers?|ed|es|s)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w;
const terms = t => (String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(w => w.length > 1 && !STOP.has(w)).map(stem);
const short = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const SECRET = /\b(sk|pk|rk|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{12,}|\b[A-Za-z0-9+/_-]{40,}\b|\bpass(word|code)?\s*(is|:|=)/i;

module.exports = function setup(home) {
  const dir = path.join(home, 'memory'), notesAt = path.join(dir, 'notes.json'), chats = new Map(); let notes = { off: false, everywhere: [], games: {} }, read = false;
  const fileOf = id => path.join(dir, 'chat-' + crypto.createHash('sha1').update(String(id)).digest('hex').slice(0, 20) + '.json');
  function write(file, data) { try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const t = file + '.new'; fs.writeFileSync(t, JSON.stringify(data), { mode: 0o600 }); fs.renameSync(t, file); } catch (e) { console.error('Memory:', e.code || e.message); } }
  function open() { // everything is read once. A broken file is left out, the rest still works
    if (read) return; read = true; let files = []; try { files = fs.readdirSync(dir); } catch { return; }
    try { const n = JSON.parse(fs.readFileSync(notesAt, 'utf8')), list = l => Array.isArray(l) ? l.filter(x => x && typeof x.text === 'string') : []; notes = { off: n.off === true, everywhere: list(n.everywhere), games: Object.fromEntries(Object.entries(n.games || {}).map(([k, g]) => [k, { name: String(g?.name || ''), list: list(g?.list) }])) }; } catch {}
    for (const f of files) if (/^chat-\w+\.json$/.test(f)) try { const c = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (c.id && Array.isArray(c.turns)) chats.set(c.id, c); } catch {}
  }
  const where = s => s?.placeId ? { key: 'id ' + s.placeId, name: s.place } : s?.place && !/^(place\s?\d*|baseplate|untitled|game|classic baseplate|flat terrain|village|a place)(\.rbxlx?)?$/i.test(s.place.trim()) ? { key: 'name ' + s.place.toLowerCase().trim(), name: s.place } : null; // a place that was never named can't be told apart from the next one
  const gameOf = (chat, s) => where(s) || chats.get(chat)?.game || { key: 'chat ' + chat, name: '' };

  /* ---- chats ---- */
  function keep(id, turns, s, title) { // what was said so far. turns: { id, text, reply, at }. title: the name in the sidebar
    open(); if (notes.off) return; id = String(id); const c = chats.get(id) || { id, at: 0, title: '', turns: [] }, old = new Map(c.turns.map(t => [t.id, t])); let same = turns.length === c.turns.length;
    const next = turns.slice(-MOST_TURNS).map(t => { const was = old.get(t.id), now = { id: t.id, at: +t.at || (typeof t.id === 'number' && t.id > 1e12 ? t.id : was?.at || Date.now()), text: String(t.text || '').slice(0, MOST_TEXT), reply: String(t.reply || was?.reply || '').slice(0, MOST_TEXT), did: was?.did || [], mark: was?.mark }; if (!was || was.text !== now.text || was.reply !== now.reply) same = false; return now; });
    if (!next.length) return; const g = where(s); if (g && g.key !== c.game?.key) { c.game = g; same = false; }
    const name = short(title, 60) || c.title || short(next[0].text || 'Pictures', 60); if (same && chats.has(id) && name === c.title) return; c.turns = next; c.title = name; c.at = Math.max(c.at, ...next.map(t => t.at)); chats.set(id, c); write(fileOf(id), c);
    if (chats.size > MOST_CHATS) forget([...chats.values()].sort((a, b) => a.at - b.at)[0].id);
  }
  function done(id, turn, more) { // a reply ended: what it said, and what it did
    open(); const c = chats.get(String(id)), t = c?.turns.find(x => x.id === turn); if (!t) return; Object.assign(t, { reply: String(more.reply || '').slice(0, MOST_TEXT), did: more.did.slice(0, 60), mark: more.mark }); c.at = Date.now(); write(fileOf(id), c);
  }
  const did = (id, turn) => chats.get(String(id))?.turns.find(t => t.id === turn)?.did || [];
  const marks = id => { open(); return (chats.get(String(id))?.turns || []).map(t => t.mark).filter(Boolean); }; // what its steps in Studio are called
  function forget(id) { open(); chats.delete(String(id)); fs.rmSync(fileOf(id), { force: true }); const k = 'chat ' + id; if (notes.games[k]) { delete notes.games[k]; write(notesAt, notes); } }
  function forgetAll() { open(); for (const id of [...chats.keys()]) forget(id); }

  /* ---- looking things up ---- */
  const day = at => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  function around(text, want) { // the part where the words are
    const flat = String(text).replace(/\s+/g, ' ').trim(); if (flat.length <= 320) return flat; let best = 0, top = -1;
    for (let i = 0; i < flat.length; i += 110) { const has = new Set(terms(flat.slice(i, i + 300))), n = want.filter(w => has.has(w)).length; if (n > top) { top = n; best = i; } }
    return (best ? '…' : '') + flat.slice(best, best + 300).trim() + (best + 300 < flat.length ? '…' : '');
  }
  function search({ query = '', chat, start }, here, s) {
    open(); if (notes.off) throw Error('The person turned memory off in Settings, Data. Ask them what you need to know.');
    if (chat) {
      const c = chats.get(String(chat)) || [...chats.values()].find(x => x.title.toLowerCase() === String(chat).toLowerCase()); if (!c) throw Error(`There is no chat ${chat} in memory. Search first. Every result has its chat id.`);
      const head = { chat: c.id, title: c.title, game: c.game?.name || undefined, messages: c.turns.length };
      if (!start) { // the whole chat in short, so nobody pays for reading all of it
        const all = c.turns.map((t, i) => [t, i]), some = all.length > 40 ? [...all.slice(0, 6), ...all.slice(-34)] : all, per = Math.min(420, Math.max(80, 3600 / some.length)); return { ...head, in_short: some.map(([t, i]) => `${i + 1}. They: ${short(t.text || '(a picture)', per * .5)} You: ${short(t.reply || '(no answer)', per * .4)}${t.did.length ? ` Done: ${short(t.did.join('; '), per * .25)}` : ''}`), ...(some.length < all.length && { left_out: `Messages 7 to ${all.length - 34}` }), tip: 'This is usually enough. start gives the exact words from that message on.' };
      }
      let at = Math.max(1, Math.floor(start)), n = 0; const list = []; for (; at <= c.turns.length; at++) { const t = c.turns[at - 1], one = { message: at, when: day(t.at), person: t.text, you: t.reply, ...(t.did.length && { you_did: t.did }) }, size = JSON.stringify(one).length; if (list.length && n + size > PAGE) break; list.push(size > PAGE ? { ...one, person: t.text.slice(0, PAGE / 2), you: t.reply.slice(0, PAGE / 2), cut: true } : one); n += size; }
      return { ...head, now: list, ...(at <= c.turns.length && { more: `Use start ${at} for the rest.` }) };
    }
    const want = [...new Set(terms(query))], g = gameOf(here, s), line = l => l.map(x => x.text), all = { notes: { this_game: line(notes.games[g.key]?.list || []), everywhere: line(notes.everywhere) } };
    const recent = [...chats.values()].sort((a, b) => b.at - a.at), card = c => ({ chat: c.id, title: c.title, when: day(c.at), messages: c.turns.length, ...(c.game?.name && { game: c.game.name }), ...(c.id === String(here) && { this_chat: true }) });
    if (!want.length) return { ...all, newest_chats: recent.filter(c => c.id !== String(here)).slice(0, 30).map(card) };
    const docs = []; for (const c of recent) c.turns.forEach((t, i) => docs.push({ c, t, i, words: new Set(terms(`${t.text} ${t.reply} ${t.did.join(' ')}`)), head: new Set(terms(c.title)) }));
    const rare = new Map(want.map(w => [w, Math.log(1 + docs.length / (1 + docs.filter(d => d.words.has(w)).length))])), total = [...rare.values()].reduce((a, b) => a + b, 0) || 1;
    const hits = docs.map(d => ({ d, n: want.reduce((n, w) => n + (d.words.has(w) ? rare.get(w) : 0) + (d.head.has(w) ? .3 * rare.get(w) : 0), 0) / total + (d.c.game?.key === g.key ? .12 : 0) + Math.max(0, .08 - (Date.now() - d.t.at) / 864e5 * .002), found: want.filter(w => d.words.has(w)).length })).filter(x => x.found >= Math.min(want.length, want.length > 3 ? 2 : 1)).sort((a, b) => b.n - a.n).slice(0, 7);
    return { ...all, found: hits.map(({ d: { c, t, i } }) => ({ ...card(c), message: i + 1, when: day(t.at), person: around(t.text, want), you: around(t.reply, want), ...(t.did.length && { you_did: short(t.did.join('; '), 300) }) })), ...(hits.length ? { tip: 'chat gives one of these in short. chat with start gives the exact words from a message on.' } : { nothing: 'Nothing in memory fits these words. Try others, or ask the person.' }) };
  }

  /* ---- notes ---- */
  function remember({ add, forget: out, where: scope = 'this_game' }, here, s) {
    open(); if (notes.off) throw Error('The person turned memory off in Settings, Data, so nothing was saved.'); if (!add && !out) throw Error('Send add, forget, or both.');
    const g = gameOf(here, s), list = scope === 'everywhere' ? notes.everywhere : (notes.games[g.key] ||= { name: g.name || '', list: [] }).list, done = {};
    if (out) { const want = terms(out), all = [notes.everywhere, notes.games[g.key]?.list || []], most = all.flat().map(x => { const has = new Set(terms(x.text)); return [x, want.filter(w => has.has(w)).length / (want.length || 1)]; }).sort((a, b) => b[1] - a[1])[0]; if (!most || most[1] < .6) { if (!add) throw Error(`No note says “${short(out, 80)}”. These are saved: ${all.flat().map(x => x.text).join(' | ') || 'none'}`); } else { for (const l of all) { const i = l.indexOf(most[0]); if (i >= 0) l.splice(i, 1); } done.forgot = most[0].text; } }
    if (add) { const text = short(add, 600); if (SECRET.test(text)) throw Error('That looks like a password or a key. Those are never saved.'); const same = t => (t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(' '), key = same(text), i = list.findIndex(x => same(x.text) === key); if (i >= 0) list.splice(i, 1); list.push({ text, at: Date.now() }); while (list.length > MOST_NOTES) list.shift(); done.saved = text; done.for = scope === 'everywhere' ? 'every game' : g.name || 'this chat'; }
    write(notesAt, notes); return done;
  }
  function brief(here, s) { // what comes along with the first message of a chat. Short, because it costs a little every time
    open(); if (notes.off) return ''; const g = gameOf(here, s), cut = (l, most) => { const out = []; let n = 0; for (const x of [...l].reverse()) { if ((n += x.text.length) > most) break; out.unshift('- ' + x.text); } return out.join('\n'); };
    const mine = cut(notes.games[g.key]?.list || [], 1400), all = cut(notes.everywhere, 700);
    const parts = []; if (mine) parts.push(`About this game:\n${mine}`); if (all) parts.push(`About the person:\n${all}`);
    return parts.join('\n');
  }
  function show() { open(); return { off: notes.off, chats: chats.size, have: Object.fromEntries([...chats.values()].map(c => [c.id, c.turns.length])), notes: [...notes.everywhere.map(n => ({ text: n.text, for: 'Every game', key: '' })), ...Object.entries(notes.games).flatMap(([key, g]) => g.list.map(n => ({ text: n.text, for: g.name || 'One chat', key })))] }; }
  function change({ off, drop, all, chat, chats: many, clear, named }) { // from Settings, Data, and when chats are deleted
    open(); if (typeof off === 'boolean') { notes.off = off; write(notesAt, notes); }
    if (drop) { const l = drop.key ? notes.games[drop.key]?.list : notes.everywhere, i = l?.findIndex(x => x.text === drop.text) ?? -1; if (i >= 0) { l.splice(i, 1); write(notesAt, notes); } }
    if (clear) { notes = { ...notes, everywhere: [], games: {} }; write(notesAt, notes); } if (chat) forget(chat); if (all) forgetAll();
    for (const c of Array.isArray(many) ? many.slice(0, 1000) : []) if (c?.id && Array.isArray(c.turns)) keep(c.id, c.turns, null, c.title); // chats from before there was a memory
    const c = named && chats.get(String(named.id)), name = short(named?.title, 60); if (c && name && c.title !== name) { c.title = name; write(fileOf(c.id), c); } // renamed in the sidebar
    return show();
  }
  return { keep, done, did, marks, search, remember, brief, show, change };
};
