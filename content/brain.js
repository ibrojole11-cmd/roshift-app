// What Roshift works out by itself around the AI, without using any of your AI limit: what is in your game, which knowledge fits the message, and whether the scripts that were written are right.
// Nothing here is needed for an answer. When Studio is busy or something can't be read, the AI simply goes on without it.
const P = require('./project.js'), R = require('./review.js'), LIB = require('./library.js'), SKILLS = require('./skills.js');
const BROKEN = /(n['’]?t|not|never) (even )?(work|run|show|do anything)|nothing happens|\b(broken?|bugs?|bugged|errors?|glitch\w*|lag\w*|slow\w*|crash\w*|cheat\w*|hack\w*|exploit\w*|fix\w*|check|review|problems?|wrong|secure|safe)\b/i;
const COMPLEX = /\b(inventor(y|ies)|backpack|drag(ging|gable)?|drop ?downs?|(skill|talent|tech|upgrade|ability) ?trees?|craft(ing)?|trad(e|es|ing)|market ?place|auction|loadouts?|mini ?maps?|world ?map|(ring|radial|wheel) ?menus?|emote ?wheel|tabs?|filters?|search ?bar|sort(ing)?|editor|customi[sz](e|er|ation)|advanced|complex|complicated|detailed|dashboard|admin ?panel)\b/i;
const SCREEN = /\b(ui|guis?|huds?|menus?|interface|(shop|store|start|title|loading|end|win|death|inventory|settings|pass|reward) ?screens?|inventory|backpack|leaderboards?|scoreboards?|hotbar|crosshair|kill ?feed|loadout|health ?bar|battle ?pass|daily rewards?)\b|\b(add|make|build|create|want|need|give|new|better|upgrade|improve|redesign|polish|restyle)\b.{0,40}\b(shop|store)\b/i; // something people will look at on the screen
const ONLY_WORDS = /\bdo ?n?['’]?o?t (build|change|make|edit|touch)( it| any\w*)?( yet)?( in my game)?\s*($|[.,;!\n]|just|only)|\b(just|only) (tell|explain|the plan|a plan|answer)|^\s*(why|whats?|where|when|who|which|is|are|does|how (do|does|can|much|many))\b(?! if)/i; // a question, not a job
const CHANGES = new Set(['multi_edit', 'execute_luau', 'edit_instances', 'insert_asset', 'add_sounds', 'import_assets', 'undo_redo', 'generate_procedural_model', 'blender_to_studio', 'generate_mesh', 'generate_animation', 'generate_avatar', 'vfx_gen', 'make_ability']), WAIT = 8000;

module.exports = function setup({ use, state }) {
  let game = null, stale = true, place = null; const chats = new Map(); // game: the last look at the open place. stale: something may have changed scripts behind our back
  const soon = (work, ms = WAIT) => { let t; return Promise.race([work, new Promise((_, no) => { t = setTimeout(() => no(Error('Reading the game took too long.')), ms); })]).finally(() => clearTimeout(t)); };
  async function look(fresh) { // fresh: read every script again. Otherwise only what was changed
    const s = state(); if (!s.studio) throw Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.');
    const all = fresh || stale || !game || place !== s.placeId + s.place; const next = await soon(P.scan(use, all ? null : game), fresh ? 20000 : WAIT); game = next; place = s.placeId + s.place; stale = false; return game;
  }
  function memo(chat, fresh) { if (fresh || !chats.has(chat)) { chats.delete(chat); chats.set(chat, { cards: new Set(), map: '', code: new Map(), guides: new Set() }); } while (chats.size > 40) chats.delete(chats.keys().next().value); return chats.get(chat); }

  const sourceOf = path => { const full = String(path || ''), s = game?.scripts.find(s => s.path === full || s.path === 'game.' + full); return s?.source || ''; }; // as it was at the last look
  const again = chat => { memo(chat, true); }; // it can't see its guides any more, so it may read them again

  /* ---- with every message: the game as it is now, and what is worth knowing for this ---- */
  function finder(text) { // how well a script fits what somebody wrote
    const ask = new Set(LIB.terms(text)); return s => { const name = new Set(LIB.terms(P.nameOf(s.path))), body = new Set(LIB.terms(s.source.slice(0, 20000))); let n = 0, in_ = 0; for (const w of ask) { if (name.has(w)) n += 4; if (body.has(w)) in_++; } return n + (in_ > 1 || n ? in_ : 0); };
  }
  function picks(p, text, letters) { // the scripts that matter, and what they are connected to
    const find = finder(text), base = new Map(p.scripts.map(s => [s.path, find(s)])), top = Math.max(0, ...base.values()); if (top < 4) return [];
    const near = new Map(); for (const s of p.scripts) if (base.get(s.path) >= Math.max(4, top * .6)) for (const o of p.scripts) if (o !== s) { const a = P.nameOf(o.path), b = P.nameOf(s.path); if (s.source.includes('require') && new RegExp(`\\b${a.replace(/\W/g, '\\$&')}\\b`).test(s.source) || o.source.includes('require') && new RegExp(`\\b${b.replace(/\W/g, '\\$&')}\\b`).test(o.source)) near.set(o.path, 3); }
    return P.sources(p, s => { const n = (base.get(s.path) || 0) + (near.get(s.path) || 0); return n >= Math.max(3, top * .3) ? n : 0; }, letters);
  }
  async function before(chat, text, fit, fresh, read = []) { // the words that go in front of the message. read: gets the name of each guide that came along, for the page
    const m = memo(chat, fresh), out = [], known = LIB.search(text); if (!known.length && !BROKEN.test(text)) return '';
    if (state().studio) try {
      const p = await look(true), map = P.map(p, fit.map); let t = '';
      if (map !== m.map) t = (m.map ? 'The game has changed since the last look. Now:\n' : '') + map; m.map = map;
      const found = R.review(p), worst = found.filter(o => o.level === 'error' || BROKEN.test(text)).slice(0, 12); if (worst.length) t += `\n\nWhat Roshift's own check finds in the scripts${BROKEN.test(text) ? '. It reads code but can’t play the game, so look for what it can’t see too' : '. These were there before. Fix one only if it is in the way or was asked for, and mention the rest at the end'}:\n${R.words(worst)}`;
      const own = picks(p, text, fit.code), bad = own.length || !BROKEN.test(text) ? [] : P.sources(p, s => worst.filter(o => o.path === s.path).length, fit.code); // nothing named, but something is wrong: the scripts the check points at
      for (const s of [...own, ...bad]) { if (m.code.get(s.path) === s.source) continue; m.code.set(s.path, s.source); t += `\n\n<script path="${s.path}" class="${s.class}">\n${s.source}\n</script>`; }
      if (t) out.push(`<project note="read from Studio a moment ago">\n${t.trim()}\n</project>`);
    } catch (e) { if (!/took too long|isn’t connected|Error/.test(e.message)) console.error('Reading the game:', e.message); }
    const cards = LIB.match(text, { most: fit.cards, skip: m.cards }); for (const c of cards) { m.cards.add(c.id); read.push(c.title); }
    if (cards.length) out.push(`<knowledge note="from Roshift's library, checked against Roblox's docs. Use what fits">\n${cards.map(LIB.show).join('\n\n')}\n</knowledge>`);
    const guide = !ONLY_WORDS.test(text) && (LIB.match(text, { most: 1 })[0]?.guide || !BROKEN.test(text) && SCREEN.test(text) && 'ui'); for (const g of !guide ? [] : guide === 'ui' ? ['ui', 'looks', 'screens', ...(COMPLEX.test(text) ? ['complex_ui'] : [])] : [guide]) if (!m.guides.has(g)) { m.guides.add(g); read.push(g); out.push(`<guide name="${g}" note="the same text the skill tool gives, so you don't need to ask for it">\n${SKILLS[g]}\n</guide>`); } // how to design a screen, and what belongs on it
    return out.join('\n\n');
  }

  /* ---- while it works ---- */
  function begin(run) { run.touched = new Set(); run.failed = new Map(); run.old = game && !stale ? new Set(R.review(game).map(R.id)) : null; run.checks = 0; }
  async function after(run, name, args, result, error) { // something to add to a tool's answer, or nothing
    if (error) {
      const key = name + JSON.stringify(args), n = (run.failed.get(key) || 0) + 1; run.failed.set(key, n); let t = n > 1 ? `\nYou have now sent exactly this ${n} times. It will keep failing. Look at the real state, or do it in another way.` : '';
      if (name === 'multi_edit' && /old_string/.test(error)) { const s = await soon(P.readScript(use, args.path)).catch(() => null); if (s && s.source.length < 9000) t += `\nThis is the script as it is now:\n${s.source}`; }
      return t;
    }
    if (!CHANGES.has(name)) return ''; if (name === 'execute_luau' && args.data_model && args.data_model !== 'Edit') return '';
    if (name !== 'multi_edit') { if (/^(execute_luau|undo_redo|insert_asset|add_sounds|import_assets)$/.test(name)) stale = true; run.changed = true; return ''; }
    const path = result?.path || args.path; run.touched.add(path); if (game) game.scripts = game.scripts.filter(s => s.path !== path);
    try { const p = await look(), found = R.review(p, { only: new Set([path]), alone: true }).filter(o => o.level !== 'tip').slice(0, 8); return found.length ? `\nRoshift read the script and found:\n${R.words(found)}\nFix these now. If something is only missing because you haven't made it yet, make it next.` : ''; } catch { return ''; }
  }
  async function finished(run, fit, said) { // it says it's done. Is it? Gives back what is still wrong, or nothing
    if (run.checks >= fit.rounds || !run.touched.size && !run.changed) return null; let p; try { p = await look(); } catch { return null; }
    const now = R.review(p).filter(o => o.level !== 'tip' && (run.touched.has(o.path) || run.old && !run.old.has(R.id(o)))).slice(0, 12), key = now.map(R.id).join('\n');
    const lied = !run.tested && /\b(I|I’ve|I've|we)\b[^.!?\n]{0,30}\b(play)?tested\b|\bplaytest (passed|ran|showed)|\btested and work/i.test(said) && !/(n['’]t|\bnot|\bnever|\buntested)\b[^.!?\n]{0,30}test|untested/i.test(said);
    if (!lied && (!now.length || key === run.lastKey)) return null; run.checks++; run.lastKey = key; const parts = [];
    if (now.length) parts.push(`Roshift read all scripts together and found:\n${R.words(now)}\nFix what is wrong. If one of these is fine as it is, leave it and say why in one short sentence.`);
    if (lied) parts.push('You wrote that you tested it, but no playtest ran in this reply. Play it now with playtest, or say honestly that it isn’t tested.');
    return { count: now.length, text: `[Note from Roshift: ${parts.join('\n\n')} Don’t repeat your summary.]` };
  }
  function readBefore(chat, name) { const m = memo(chat); if (m.guides.has(name)) return true; m.guides.add(name); return false; }

  /* ---- the tools ---- */
  const own = {
    async project_map() { const p = await look(true); return { map: P.map(p, 12000) }; },
    async check_scripts({ paths }) {
      const p = await look(true), all = p.scripts.map(s => s.path), full = x => all.find(a => a === x || a === 'game.' + x || a.endsWith('.' + x)) || null, only = paths?.length ? paths.map(full) : null, gone = paths?.filter((x, i) => !only[i]) || [];
      const found = R.review(p, { only: only && new Set(only.filter(Boolean)) }); return { checked: only ? only.filter(Boolean).length : all.length, problems: found.length ? R.words(found.slice(0, 40)) : 'None found.', ...(found.length > 40 && { more: found.length - 40 }), ...(gone.length && { not_found: gone }), note: 'This reads the code. It doesn’t run the game, so a playtest is still needed to know that it plays right.' };
    },
    look_up: ({ query }) => LIB.lookUp(query),
  };
  return { before, again, sourceOf, begin, after, finished, readBefore, own };
};
