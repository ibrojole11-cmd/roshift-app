#!/usr/bin/env node
// Roshift server. Start it with: node server.js   Then open http://localhost:4780
// It gives out the dashboard and the plugin, and passes tools from the AI to Roblox Studio and the answers back.
// It only listens on this computer. Other websites can't use it: see allowed().
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), dns = require('dns'), net = require('net'), crypto = require('crypto');
const TOOLS = require('./tools.js'), pictures = require('./pictures.js'), SKILLS = require('./skills.js'), repair = require('./repair.js'), RIGS = require('./rigs.js'), FRAMES = Symbol('frames');
const PORT = +process.env.PORT || 4780, HOLD = +process.env.HOLD || 15000, GONE = HOLD + 10000, MB = 1 << 20;
const byName = new Map(TOOLS.map(t => [t.name, t])), wait = ms => new Promise(r => setTimeout(r, ms));

/* ---- Studio windows. Each one, and each side of a playtest, keeps one request open here ---- */
const peers = new Map(), calls = new Map(); // calls: id -> what is waiting for an answer
let wanted = true, lastNote = ''; // wanted: false after Disconnect in the dashboard
const online = p => p.held || Date.now() - p.seen < GONE;
const peer = dm => [...peers.values()].filter(p => p.dm === dm && online(p)).sort((a, b) => b.since - a.since)[0];
const connected = () => wanted && !!peer('Edit');

function release(p, extra) { // answers the request a Studio window has open
  const res = p.held; if (!res) return; p.held = null; clearTimeout(p.timer); p.seen = Date.now();
  const list = wanted ? p.queue.splice(0) : []; list.forEach(c => { c.sent = true; });
  send(res, 200, { calls: list.map(c => ({ call: c.id, tool: c.tool, args: c.args, reply: c.reply })), paused: !wanted, ...extra });
}
function poll(body, res) {
  let p = peers.get(body.id);
  if (!p) { p = { id: body.id, dm: ['Edit', 'Client', 'Server'].includes(body.dm) ? body.dm : 'Edit', since: Date.now(), queue: [] }; peers.set(p.id, p); console.log(p.dm === 'Edit' ? `Studio connected: ${body.info?.place || 'a place'}` : `Playtest connected: ${p.dm}`); }
  if (p.held) release(p);
  Object.assign(p, { held: res, seen: Date.now(), info: body.info || {} });
  res.on('close', () => { if (p.held === res) { p.held = null; clearTimeout(p.timer); } });
  if (p.queue.length && wanted || body.fresh && wanted) release(p); else p.timer = setTimeout(() => release(p), HOLD);
  tell();
}
function leave(id) {
  const p = peers.get(id); if (!p) return; peers.delete(id); if (p.held) release(p);
  for (const c of [...calls.values()]) if (c.peer === p) c.fail(Error(p.dm === 'Edit' ? 'Studio disconnected before it finished.' : 'The playtest ended before it finished.'));
  if (p.dm === 'Edit') console.log('Studio disconnected');
  tell();
}
setInterval(() => { for (const p of peers.values()) if (!online(p)) leave(p.id); }, 1000).unref();

const answering = new (require('async_hooks').AsyncLocalStorage)(); // which answer of the AI the work belongs to, so undo knows what to take back
function ask(dm, tool, args, seconds = 60) { // one tool, in one side of Studio
  if (!connected()) return Promise.reject(Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.'));
  const p = peer(dm); if (!p) return Promise.reject(Error(`${dm} only exists during a playtest. Use start_stop_play first.`));
  return new Promise((done, stop) => {
    const c = { id: crypto.randomUUID(), tool, args, peer: p, frames: [], reply: answering.getStore()?.mark }, end = f => x => { clearTimeout(timer); calls.delete(c.id); const i = p.queue.indexOf(c); if (i >= 0) p.queue.splice(i, 1); f(x); };
    const timer = setTimeout(() => c.fail(Error(`${tool} took longer than ${seconds} seconds.`)), seconds * 1000);
    c.done = end(done); c.fail = end(stop); calls.set(c.id, c); p.queue.push(c); release(p);
  });
}

/* ---- what the dashboard is told, the moment it changes ---- */
const watchers = new Set(); let said = '';
const state = () => { const e = peer('Edit'); return { studio: connected(), wanted, place: e?.info.place || '', placeId: e?.info.placeId || 0, playing: !!peer('Server'), note: lastNote, oldPlugin: !!e && !newPlugin(e, 8), ...BLENDER.state(), links: CONNECT.has(), account: ACCOUNT.turn(), usage, paid }; };
let paid = null; // the last time the browser came back from Stripe's page
const newPlugin = (p, need = 2) => (+/\d+/.exec(p.info.version || '')?.[0] || 1) >= need; // Studio only loads a new plugin when it is opened again
function tell(force) { const now = JSON.stringify(state()); if (now === said && !force) return; said = now; for (const w of watchers) w.write(`data: ${now}\n\n`); }

/* ---- pictures the tools made. The newest 60 are in memory, the rest only on disk ---- */
const media = new Map(), stored = new Map(), blobs = new Map();
const limit = (map, most) => { while (map.size > most) map.delete(map.keys().next().value); };
// pictures in a chat are still there after the app was closed. The oldest go when there are more than 400 or 200 MB
const PICTURES = path.join(process.env.ROSHIFT_HOME || path.join(require('os').homedir(), '.roshift'), 'pictures');
function store(id, png) {
  fs.mkdir(PICTURES, { recursive: true }, e => e || fs.writeFile(path.join(PICTURES, id + '.png'), png, async () => { try {
    const all = (await Promise.all((await fs.promises.readdir(PICTURES)).filter(f => /^[\w-]+\.png$/.test(f)).map(async f => { const s = await fs.promises.stat(path.join(PICTURES, f)).catch(() => null); return s && { f, size: s.size, at: s.mtimeMs }; }))).filter(Boolean).sort((a, b) => b.at - a.at);
    let size = 0; for (const [i, x] of all.entries()) if ((size += x.size) > 2e8 || i >= 400) await fs.promises.unlink(path.join(PICTURES, x.f)).catch(() => {});
  } catch {} }));
}
function dropPictures({ all, pictures }) { // the chats they were in are deleted
  const gone = async ids => { for (const id of ids) if (/^[\w-]+$/.test(id)) { media.delete(id); await fs.promises.unlink(path.join(PICTURES, id + '.png')).catch(() => {}); } };
  if (all) fs.promises.readdir(PICTURES).then(l => gone(l.map(f => f.replace(/\.png$/, ''))), () => {}); else if (Array.isArray(pictures)) gone(pictures.slice(0, 2000).map(String));
}
function keep(png, more) { const id = crypto.randomUUID(); store(id, png); media.set(id, png); limit(media, 60); return { url: `/media/${id}.png`, bytes: png.length, ...more }; }
function blob(data) { const id = crypto.randomUUID(); blobs.set(id, data); limit(blobs, 150); return id; }
function readBlob(body) {
  const b = blobs.get(body.blob); if (!b) throw Error('That picture is gone. Start again.');
  const at = Math.max(0, body.from | 0);
  if (b.v && body.list === 'all') return { data: Object.fromEntries(['v', 'f', 'n', 'fn', 'uv', 'fuv', 'w'].filter(k => b[k]).map(k => [k, b[k]])) };
  if (b.v) return { data: (['f', 'n', 'fn', 'uv', 'fuv', 'w'].includes(body.list) ? b[body.list] : b.v).slice(at, at + Math.min(8000, body.count | 0)) };
  const row = b.width * 4; return { data: b.data.subarray(body.row * row, (body.row + body.rows) * row).toString('base64') };
}

/* ---- getting things from the web. Only real web addresses, never this computer or the home network ---- */
const inside = new net.BlockList();
for (const [ip, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) inside.addSubnet(ip, n);
for (const [ip, n] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['2002::', 16]]) inside.addSubnet(ip, n, 'ipv6');
const isPrivate = ip => { const old = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (old) ip = old[1]; return /^::ffff:/i.test(ip) || inside.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4'); };
const safeLookup = (host, options, back) => dns.lookup(host, { ...options, all: true }, (e, list) => {
  if (e) return back(e); if (list.some(a => isPrivate(a.address))) return back(Error('That address is on this computer or network, so it’s blocked.'));
  options.all ? back(null, list) : back(null, list[0].address, list[0].family);
});
function download(link, most = 20 * MB, allow = () => true, hops = 0) {
  return new Promise((done, stop) => {
    let url; try { url = new URL(link); } catch { return stop(Error('That isn’t a web link.')); }
    const bare = url.hostname.replace(/^\[|\]$/g, '');
    if (!/^https?:$/.test(url.protocol) || (net.isIP(bare) && isPrivate(bare))) return stop(Error('Only normal web links work.'));
    if (!allow(url)) return stop(Error('Only the Roblox docs can be read: create.roblox.com/docs or github.com/Roblox/creator-docs.'));
    const req = (url.protocol === 'https:' ? https : http).get(url, { lookup: safeLookup, headers: { 'User-Agent': 'Mozilla/5.0', Accept: '*/*' }, timeout: 20000 }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return hops > 4 ? stop(Error('Too many redirects.')) : done(download(new URL(res.headers.location, url).href, most, allow, hops + 1)); }
      if (res.statusCode !== 200) { res.resume(); return stop(Error(`${url.host} answered ${res.statusCode}.`)); }
      const all = []; let size = 0; res.on('data', d => { size += d.length; if (size > most) { req.destroy(); stop(Error(`That file is bigger than ${most / MB} MB.`)); } else all.push(d); });
      res.on('end', () => done(Buffer.concat(all))); res.on('error', stop);
    });
    req.on('timeout', () => req.destroy(Error(`${url.host} took too long.`))); req.on('error', e => stop(/^(ENOTFOUND|EAI_AGAIN|ECONN|ENET|EHOST|ETIMEDOUT|EPIPE)/.test(e.code || '') ? Error(`Couldn’t reach ${url.host}. Check your internet and try again.`) : e));
  });
}
function readFile(file, kinds, most = 20 * MB) { // only pictures and models, so the AI can't read other files
  const full = path.resolve(String(file).replace(/^~(?=\/)/, require('os').homedir())); let info;
  try { info = fs.statSync(full); } catch { throw Error(`There is no file at ${file}`); }
  if (!info.isFile() || info.size > most) throw Error(`That file is bigger than ${most / MB} MB, or isn’t a file.`);
  const data = fs.readFileSync(full), kind = pictures.kindOf(data) || (/\.obj$/i.test(full) ? 'obj' : null);
  if (!kinds.includes(kind)) throw Error(`That has to be ${kinds.join(', ').toUpperCase()}.`);
  return { data, kind, name: path.basename(full).replace(/\.\w+$/, '') };
}
function picture(data, name) { const img = pictures.fit(pictures.decode(data)); return { blob: blob(img), width: img.width, height: img.height, name }; }

/* ---- tools that need more than one step, or don't need Studio at all ---- */
const tasks = require('./tasks.js');
const own = {
  vfx_gen: a => VFX.run(a),
  update_tasks: a => tasks.answer(tasks.update('', a), true),
  get_studio_state: async () => connected() ? { connected: true, ...await ask('Edit', 'get_studio_state', {}), playing: !!peer('Server') || !!peer('Client'), data_models: ['Edit', 'Server', 'Client'].filter(peer) } : { connected: false, playing: false, data_models: [] },
  async start_stop_play({ action }) {
    const running = () => peer('Server') || peer('Client');
    if (action === 'stop') {
      if (!running()) return { playing: false, note: 'No playtest was running.' };
      await ask(peer('Server') ? 'Server' : 'Edit', 'stop_play', {}, 10);
      for (let i = 0; i < 150 && running(); i++) await wait(100);
      if (running()) throw Error('The playtest didn’t stop. Press Stop in Studio.');
      for (let i = 0; i < 50 && (await ask('Edit', 'get_studio_state', {})).playing; i++) await wait(200); // Studio needs a moment to close it, and can't start another before that
      return { playing: false };
    }
    if (running()) return { playing: true, note: 'A playtest is already running.' };
    const { already } = await ask('Edit', 'start_play', { mode: action });
    const ready = () => peer('Server') && (action === 'run' || peer('Client'));
    for (let i = 0; i < (already ? 50 : 450) && !ready(); i++) await wait(100);
    if (!ready()) throw Error(already ? 'A playtest was started by hand and the plugin isn’t in it. Stop it, then try again.' : 'The playtest didn’t start in 45 seconds.');
    return { playing: true, data_models: ['Edit', 'Server', 'Client'].filter(peer) };
  },
  async store_image({ path: file }) { const f = readFile(file === 'roshift-icon.png' ? path.join(__dirname, file) : file, ['png', 'jpg', 'webp', 'gif']), id = 'roshift://image/' + (stored.size + 1); stored.set(id, f); return { image: id, name: f.name, type: f.kind }; },
  async upload_image({ images }) {
    const list = await Promise.all(images.map(async from => { const f = stored.get(from); if (from.startsWith('roshift://') && !f) throw Error(`${from} isn’t stored. Use store_image first.`); return { from, ...picture(f ? f.data : await download(from), f ? f.name : decodeURIComponent(new URL(from).pathname.split('/').pop()).replace(/\.\w+$/, '') || 'Image') }; }));
    return ask('Edit', 'upload_image', { images: list }, 180);
  },
  async import_assets(args) {
    const items = args.items.map(({ file, scale, ...item }) => {
      if (!file) { if (['mesh', 'image', 'model', 'audio'].includes(item.type) && !item.asset_id) throw Error(`${item.name}: ${item.type === 'audio' ? 'sounds need a Roblox id. make_sound and sound_to_studio do that, or upload the file on create.roblox.com first.' : 'send a file or an asset_id.'}`); return item; }
      if (item.type === 'mesh') { const m = pictures.readObj(readFile(file, ['obj']).data.toString('utf8'), scale); return { ...item, blob: blob(m), vertices: m.v.length, triangles: m.f.length }; }
      if (item.type === 'image') return { ...item, ...picture(readFile(file, ['png']).data, item.name) };
      throw Error(`${item.name}: files only work for OBJ models and PNG images.`);
    });
    return ask('Edit', 'import_assets', { ...args, items }, 300);
  },
  async http_get({ url, search }) {
    const docs = u => u.protocol === 'https:' && (u.hostname === 'create.roblox.com' && u.pathname.startsWith('/docs') || /^(raw\.githubusercontent|github)\.com$/.test(u.hostname) && /^\/Roblox\/creator-docs\//i.test(u.pathname));
    let text = (await download(url.replace(/^https:\/\/github\.com\/(Roblox\/creator-docs)\/blob\//i, 'https://raw.githubusercontent.com/$1/'), 5 * MB, docs)).toString('utf8');
    if (/^\s*<(!doctype|html)/i.test(text)) text = text.replace(/<(script|style|svg|head)\b[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|li|h\d|tr|pre)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
    if (search) { const words = search.toLowerCase().split(/\s+/), parts = text.split(/\n\s*\n/); const hits = parts.map((p, i) => [p, i]).filter(([p]) => words.every(w => p.toLowerCase().includes(w))); return { url, matches: hits.slice(0, 20).map(([p, i]) => (/^#|^\s*- name/.test(parts[i - 1] || '') ? parts[i - 1] + '\n\n' : '') + p).map(x => x.slice(0, 3000)), total: hits.length }; }
    return { url, text: text.slice(0, 40000), cut: text.length > 40000 };
  },
  async generate_procedural_model(args) {
    if (!args.parts && !args.prompt) throw Error('Send parts, or a prompt.'); const e = peer('Edit');
    if (e && !newPlugin(e) && args.parts?.some(p => p.repeat || p.mirror || p.group || p.light)) throw Error(REOPEN);
    return ask('Edit', 'generate_procedural_model', args, 400);
  },
  /* Blender */
  connect_blender: async () => { const s = await BLENDER.connect(); return { connected: true, version: s.blenderVersion, note: 'Read the skill called blender before you build.' }; },
  async run_blender({ look, ...args }) {
    const r = await BLENDER.use('run', args, Math.min(args.timeout || 60, 280) + 15); if (!look) return r;
    try { const { png, width, height, views } = await BLENDER.use('look', {}, 120); return { ...r, views, width, height, media: [keep(Buffer.from(png, 'base64'), { type: 'blender' })] }; } catch (e) { return { ...r, look: 'No picture: ' + e.message }; }
  },
  async look_blender(args) { const { png, ...r } = await BLENDER.use('look', args, 120); return { ...r, media: [keep(Buffer.from(png, 'base64'), { type: 'blender' })] }; },
  async animate_blender(args) {
    let r; try { r = await BLENDER.use('animate', args, 290); } catch (e) { throw /^KeyError: 'animate'/.test(e.message) ? Error(OLD_BLENDER) : e; }
    if (args.rig === 'R6' && r.rig !== 'R6') throw Error(OLD_BLENDER);
    const { film, sheet, ...more } = r, png = pictures.movie(film.map(f => ({ at: f.at, png: Buffer.from(f.png, 'base64') }))).png;
    return { ...more, picture: 'Nine moments, left to right and top to bottom, at the seconds in moments. Each one from the front corner and from the right side.', media: [keep(png, { type: 'animation' })], [FRAMES]: [Buffer.from(sheet, 'base64')] };
  },
  async animation_to_studio({ name, publish = true, play = true }) {
    if (!connected()) throw Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.'); if (!newPlugin(peer('Edit'), 3)) throw Error(REOPEN);
    let r; try { r = await BLENDER.use('bake', { name }, 90); } catch (e) { throw /^KeyError: 'bake'/.test(e.message) ? Error(OLD_BLENDER) : e; }
    if (r.rig === 'R6' && !newPlugin(peer('Edit'), 5)) throw Error(REOPEN);
    const { changed_by_hand, seconds, keyframes, body, ...clip } = r, made = await ask('Edit', 'generate_animation', { ...clip, keyframes, only: body === 'upper', publish, play, replace: true }, 180);
    return { ...made, ...(changed_by_hand && { note: 'With the changes the person made by hand in Blender.' }) };
  },
  async blender_to_studio({ position, parent, ...args }) {
    if (!connected()) throw Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.'); if (!newPlugin(peer('Edit'))) throw Error(REOPEN);
    const { meshes, notes, lights = [], zero = [0, 0, 0], points = [], pivots = [], ...r } = await BLENDER.use('send', args, 180), skins = [...new Set(meshes.map(m => m.texture).filter(Boolean))], textures = {};
    if (skins.length && !newPlugin(peer('Edit'), 4)) throw Error(REOPEN);
    for (const name of skins) textures[name] = (await skin(name)).spec;
    const made = await ask('Edit', 'import_model', { name: r.name, position, parent, textures, lights, zero, points, pivots, meshes: meshes.map(({ v, f, n, fn, uv, fuv, ...m }) => ({ ...m, blob: blob({ v, f, n, fn, uv, fuv }), vertices: v.length, triangles: f.length, normals: n.length, spots: uv?.length || 0 })) }, 600);
    for (const [name, maps] of Object.entries(made.textures || {})) for (const [map, uri] of Object.entries(maps)) remember(textures[name]?.maps[map], uri);
    return { ...made, textures: skins.length ? skins : undefined, size: r.size, triangles: r.triangles, notes: [...notes, ...(made.notes || [])] };
  },
  /* Blender: finishing, bones and first person */
  async bake_blender(args) { const r = await job('bake_skin', args, 285); return args.undo ? r : { ...r, ...await peek() }; },
  check_blender: args => job('check', args, 90), export_blender: args => job('export', args, 180),
  async rig_blender(args) { const { png, ...r } = await job('rig', args, 200); return { ...r, picture: 'Left: the bones, from the front and the side. Right: bent to test the skin.', media: [keep(Buffer.from(png, 'base64'), { type: 'blender' })] }; },
  animate_rig: async args => filmed(await job('animate_rig', args, 290), 'Eight moments, left to right and top to bottom. Each one from the front corner and from the side.'),
  animate_fps: async args => filmed(await job('animate_fps', args, 290), 'Every animation through the player’s eyes, one after the other.'),
  async rig_to_studio({ model, body, position, parent, scale = 1, clips }) {
    if (!connected()) throw Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.'); if (!newPlugin(peer('Edit'), 6)) throw Error(REOPEN);
    const { meshes, notes, clips: has, ...r } = await job('rig_send', { model, scale }, 180), moves = has.length ? (await job('clips', { model: r.name, scale, clips }, 90)).clips : [];
    body ||= r.kind === 'first-person arms' || r.points.some(p => p.name === 'RightGrip') ? 'viewmodel' : r.kind === 'mechanical' ? 'prop' : 'character'; const held = body === 'viewmodel';
    if (held && parent) throw Error('Viewmodels always go to ReplicatedStorage.Rigs. Leave parent out.');
    const skins = [...new Set(meshes.map(m => m.texture).filter(Boolean))], textures = {}; for (const name of skins) textures[name] = (await skin(name)).spec;
    const made = await ask('Edit', 'import_rig', { ...r, name: RIGS.safe(r.name), body, parent, folder: held ? 'ReplicatedStorage.Rigs' : undefined, position, textures, meshes: meshes.map(({ v, f, n, fn, uv, fuv, w, ...m }) => ({ ...m, blob: blob({ v, f, n, fn, uv, fuv, w }), vertices: v.length, triangles: f.length, normals: n.length, spots: uv?.length || 0, ...(w && { uses: [...new Set(w.flatMap(x => x.filter((_, i) => i % 2 === 0)))].sort((a, b) => a - b) }) })) }, 600);
    for (const [name, maps] of Object.entries(made.textures || {})) for (const [map, uri] of Object.entries(maps)) remember(textures[name]?.maps[map], uri);
    const kit = await ask('Edit', 'import_kit', { items: [RIGS.player(), ...(body === 'character' ? [RIGS.mover()] : []), ...RIGS.clips(r.name, moves)] }, 120);
    return { ...made, textures: skins.length ? skins : undefined, triangles: r.triangles, animations: moves.map(c => c.name), ...(r.kind === 'mechanical' && { turns_around: Object.fromEntries(r.bones.filter(b => b.axis).map(b => [b.name, b.axis])) }), scripts: 'ReplicatedStorage.Rigs', next: NEXT[body], notes: [...notes, ...(made.notes || []), ...(kit.kept || []), ...(moves.length ? [] : ['It has no animations yet. Make them with animate_rig or animate_fps and send it again.'])] };
  },
  async undo_redo({ replies, ...args }) {
    const from = answering.getStore(); if (replies) { if (!from?.marks) throw Error('replies only works in a chat. Use steps.'); if (connected() && !newPlugin(peer('Edit'), 4)) throw Error(REOPEN); }
    return ask('Edit', 'undo_redo', { ...args, ...(replies && { replies, mark: from.mark, marks: [from.mark, ...from.marks] }) }, 120);
  },
  ask_question: async () => { throw Error('This only works inside a chat in Roshift.'); }, // the person answers it there, see ai.js
  look_closer: async () => { throw Error('This only works inside a chat that has a photo or video in it.'); }, // the page does it, see ai.js
  search_memory: async args => MEMORY.search(args, '', state()), remember: async args => MEMORY.remember(args, '', state()),
  async texture_blender({ look = true, ...args }) {
    let r; try { r = await BLENDER.use('texture', args, 200); } catch (e) { throw /^KeyError: 'texture'/.test(e.message) ? Error(OLD_BLENDER) : e; }
    const { png: close, ...rest } = r, media = close ? [keep(Buffer.from(close, 'base64'), { type: 'blender' })] : [], first = close ? 'First picture, one row for each texture: one tile in the sun, nine tiles together, and its colour, bumps, roughness (dark is shiny) and height alone.' : ''; if (!look) return { ...rest, views: first, media };
    try { const { png, width, height, views } = await BLENDER.use('look', {}, 200); return { ...rest, views: [first, (first ? 'Second picture: ' : '') + views].filter(Boolean).join(' '), width, height, media: [...media, keep(Buffer.from(png, 'base64'), { type: 'blender' })] }; } catch (e) { return { ...rest, views: first, media, look: 'No picture: ' + e.message }; }
  },
  async texture_to_studio({ material, name, studs_per_tile, apply_to }) { // so the same texture works on normal parts
    if (!connected()) throw Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.');
    const s = await skin(material), need = Object.entries(s.spec.maps).filter(([map, p]) => map !== 'glow' && !p.uri).map(([map, p]) => ({ ...p, name: `${material} ${map}`.slice(0, 50), from: map })), ids = {};
    if (need.length) for (const [map, uri] of Object.entries((await ask('Edit', 'upload_image', { images: need }, 300)).images)) { if (typeof uri !== 'string') throw Error(uri.error); remember(s.spec.maps[map], uri); }
    for (const [map, p] of Object.entries(s.spec.maps)) if (p.uri) ids[{ color: 'color_map', normal: 'normal_map', rough: 'roughness_map', metal: 'metalness_map' }[map]] = p.uri; delete ids.undefined;
    return ask('Edit', 'generate_material', { name: name || material, base_material: s.roblox, studs_per_tile: studs_per_tile || s.tile || 8, apply_to, ...ids }, 90);
  },
  async check_usage({ which = 'both' }) { // asks Roshift's server, because only that one counts
    const u = await ACCOUNT.usage(); if (u.error) throw Error(u.error); newest(light(u));
    const zone = { hour: 'numeric', minute: '2-digit' }, line = id => { const l = u.limits?.find(x => x.id === id); if (!l) return null; const ends = l.ends ? Date.parse(l.ends) : 0, min = Math.max(1, Math.round((ends - Date.now()) / 6e4)), used = Math.min(100, Math.round(l.percent));
      return { used_percent: used, left_percent: 100 - used, resets: !ends ? 'It starts with the first message.' : `${new Date(ends).toLocaleString('en-US', min > 720 ? { weekday: 'long', ...zone } : zone)}, in ${min > 2880 ? Math.round(min / 1440) + ' days' : min > 90 ? Math.round(min / 60) + ' hours' : min + ' minutes'}` }; };
    if (u.admin) { const l = u.limits[0], used = Math.min(100, Math.floor(l.percent)); return { plan: 'Admin', admin_usage: { used_percent: used, left_percent: 100 - used, used: `$${l.used.toFixed(2)}`, budget: `$${l.limit.toFixed(2)}`, resets: 'Never. It stops at 98%.' }, meters: [['Admin usage', used, '']] }; }
    const out = {}, names = { five_hours: ['five', '5-hour limit'], week: ['week', 'Weekly limit'], month: ['month', 'Safety limit'] }, want = [...which === 'week' ? [] : ['five_hours'], ...which === '5_hours' ? [] : ['week'], ...u.which === 'month' && u.stage !== 'ok' ? ['month'] : []]; // the month only when it is what stops you
    for (const k of want) { const l = line(names[k][0]); if (l) out[k] = l; }
    const week = u.limits?.find(x => x.id === 'week'); if (out.five_hours && week?.percent >= 98) out.five_hours = { used_percent: 0, left_percent: 0, paused: 'The weekly limit is used up, so the 5-hour limit doesn’t work until the week resets.', resets: line('week').resets }; // the same as the server does
    return { plan: u.plan, ...out, extra_usage_left: `$${(u.extra?.left || 0).toFixed(2)}`, meters: Object.keys(out).map(k => [names[k][1], out[k].used_percent, out[k].resets, ...out[k].paused ? [true] : []]) };
  },
  /* ElevenLabs and Figma. See connect.js */
  ...Object.fromEntries(['list_voices', 'make_voice', 'make_sound', 'make_music', 'sound_to_studio', 'read_figma', 'figma_to_studio'].map(n => [n, a => { if (n.endsWith('_studio')) { if (!connected()) throw Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.'); if (!newPlugin(peer('Edit'), 3)) throw Error(REOPEN); } return CONNECT.tools[n](a); }])),
  skill: async ({ name }) => ({ name, guide: SKILLS[name] }),
  playtest: args => PLAY(args, answering.getStore() || {}),
  async subagent({ keywords = [] }) {
    const tree = await use('search_game_tree', { max_depth: 2, limit: 300 }), scripts = await use('search_game_tree', { class_name: 'LuaSourceContainer', limit: 300 });
    const matches = {}; for (const w of keywords.slice(0, 8)) matches[w] = (await use('script_grep', { query: w, ignore_case: true })).matches;
    return { state: await use('get_studio_state', {}), instances: tree.instances, total_instances: tree.total, scripts: scripts.instances, matches };
  },
};
const uploaded = new Map(); // pictures that are already on Roblox, for this place. Sending a model again doesn't upload them again
const remember = (p, uri) => { if (p?.key) { p.uri = uri; uploaded.set(p.key, uri); limit(uploaded, 500); } };
async function skin(material) { // the pictures of one Blender material
  let r; try { r = await BLENDER.use('maps', { material }, 120); } catch (e) { throw /^KeyError: 'maps'/.test(e.message) ? Error(OLD_BLENDER) : e; }
  const maps = {}; for (const [map, png] of Object.entries(r.maps)) { const data = Buffer.from(png, 'base64'), key = crypto.createHash('sha1').update(String(peer('Edit')?.info.placeId || 0)).update(data).digest('hex'), uri = uploaded.get(key); maps[map] = uri ? { uri, key } : { ...picture(data, `${material} ${map}`), key }; }
  return { ...r, spec: { maps, ...(r.look === 'lava' ? { glow: 3 } : {}), ...(r.alpha ? { alpha: true } : {}) } };
}
const job = async (name, args, seconds) => { try { return await BLENDER.use(name, args, seconds); } catch (e) { throw e.message.startsWith(`KeyError: '${name}'`) ? Error(OLD_BLENDER) : e; } };
const peek = async () => { try { const { png, width, height, views } = await BLENDER.use('look', {}, 200); return { views, width, height, media: [keep(Buffer.from(png, 'base64'), { type: 'blender' })] }; } catch (e) { return { look: 'No picture: ' + e.message }; } };
const filmed = ({ film, sheet, ...r }, picture) => ({ ...r, picture, ...(film?.length && { media: [keep(pictures.movie(film.map(f => ({ at: f.at, png: Buffer.from(f.png, 'base64') }))).png, { type: 'animation' })] }), ...(sheet && { [FRAMES]: [Buffer.from(sheet, 'base64')] }) }); // the person gets the film, the AI the sheet
const NEXT = { character: 'It stands, walks and runs by itself when its Humanoid moves. On the server, local hit = require(ReplicatedStorage.Rigs.RigPlayer).act(model, "attack", "Hit") plays a move for everybody and gives the seconds until it hits.', viewmodel: 'In a LocalScript: clone the arms and the weapon into workspace.CurrentCamera, RigPlayer.new(clone, RigPlayer.clips(name)) for each, set Instant = true, and every RenderStep Step(dt) and put PrimaryPart.CFrame of both on the camera. The skill rigs has it in full.', prop: 'In a LocalScript: local rig = require(ReplicatedStorage.Rigs.RigPlayer).new(model) rig:Start() rig:Play("open", { hold = true }).' };
const OLD_BLENDER = 'Blender was opened before Roshift was updated, so it can’t do this yet. Ask the person to save their work, close Blender, and connect it again.';
const BRAIN = require('./brain.js')({ use, state }); Object.assign(own, BRAIN.own);
const PLAY = require('./playtest.js')({ use, ask, peer, repair, tool: n => byName.get(n), check, keep, frames: FRAMES, movie: pictures.movie });
const REOPEN = 'Roshift’s plugin in Studio was updated, but Studio still has the old one open. Ask the person to close Roblox Studio and open it again once. After that this works.';
const VFX = require('./vfx.js')({ ask, peer, connected, current: () => newPlugin(peer('Edit'), 7), keep: (...a) => keep(...a), blob: m => blob(m), movie: f => pictures.movie(f), frames: FRAMES, home: process.env.ROSHIFT_HOME || path.join(require('os').homedir(), '.roshift'), reopen: REOPEN });
own.check_screen = require('./screen.js')({ ask, peer });
own.make_ability = require('./ability.js')({ ask, connected, current: () => newPlugin(peer('Edit'), 8), blender: async name => { try { return await BLENDER.use('bake', { name }, 90); } catch (e) { throw /^KeyError: 'bake'/.test(e.message) ? Error(OLD_BLENDER) : e; } }, keep: (...a) => keep(...a), movie: f => pictures.movie(f), frames: FRAMES, home: process.env.ROSHIFT_HOME || path.join(require('os').homedir(), '.roshift'), reopen: REOPEN, vfx: VFX });
const SLOW = { generate_mesh: 400, generate_avatar: 90, generate_animation: 120, insert_asset: 120, find_sounds: 90, add_sounds: 90 };

const span = (a, b) => b == null ? `at least ${a}` : a == null ? `at most ${b}` : a === b ? a : `${a} to ${b}`;
function tidy(schema, args) { // something optional that is sent empty counts as not sent
  const out = {}; for (const k in args) { const v = args[k], empty = v === null || typeof v === 'string' && !v.trim() || Array.isArray(v) && !v.length; if (!empty || !schema.properties[k]) out[k] = v; else if (schema.required.includes(k)) { if (v === '' || typeof v === 'string') throw Error(`${k} is empty.`); out[k] = v; } } return out;
}
function check(schema, value, at = '') { // is this what the tool can take? Says what is wrong in words
  const name = at || 'The input', is = Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (schema.type && schema.type !== is || is === 'number' && !Number.isFinite(value)) throw Error(`${name} has to be ${/^[ao]/.test(schema.type) ? 'an' : 'a'} ${schema.type}.`);
  if (schema.enum && !schema.enum.includes(value)) throw Error(`${name} has to be one of: ${schema.enum.join(', ')}.`);
  if (is === 'string' && value.length > schema.maxLength) throw Error(`${name} can have ${schema.maxLength} letters at most.`);
  if (value < schema.minimum || value > schema.maximum) throw Error(`${name} has to be ${span(schema.minimum, schema.maximum)}.`);
  if (is === 'string' && /(^|\.)color$/.test(at) && /#/.test(schema.description) && !/^#?([\da-f]{3}|[\da-f]{6})$/i.test(value.trim())) throw Error(`${name} has to be a colour like #c4281c.`);
  if (is === 'array') { if (value.length < schema.minItems || value.length > schema.maxItems) throw Error(`${name} needs ${span(schema.minItems, schema.maxItems)} item${(schema.maxItems ?? schema.minItems) === 1 ? '' : 's'}.`); value.forEach((v, i) => check(schema.items, v, `${at}[${i + 1}]`)); }
  if (is === 'object' && schema.properties) {
    for (const r of schema.required) if (value[r] === undefined) throw Error(`${at ? at + '.' : ''}${r} is missing.`);
    for (const k in value) { if (!Object.hasOwn(schema.properties, k)) throw Error(`${at ? at + '.' : ''}${k} isn’t something this tool takes.`); check(schema.properties[k], value[k], (at ? at + '.' : '') + k); }
  }
}
const known = name => /^vfx[-_ ]?gen$/i.test(name) ? 'vfx_gen' : name; // the effect maker, however the AI writes its name
function use(name, args, from) { return from ? answering.run(from, () => run(name, args)) : run(name, args); } // from: the answer of the AI it belongs to
async function run(name, args = {}) { // runs one tool, whoever asks for it
  name = known(name);
  const t = byName.get(name); if (!t) throw Error(`There is no tool called ${name}.`);
  if (args && typeof args === 'object' && !Array.isArray(args)) args = tidy(t.input_schema, args); check(t.input_schema, args);
  if (own[name]) return own[name](args);
  const { data_model, ...rest } = args, dm = t.dm === 'client' ? 'Client' : t.dm === 'view' ? peer('Client') ? 'Client' : 'Edit' : t.dm === 'any' ? data_model || 'Edit' : 'Edit';
  const seconds = name === 'execute_luau' ? Math.min(args.timeout || 30, 300) + 10 : name === 'screen_record' ? 120 : t.dm === 'client' ? 150 : SLOW[name];
  if (args?.rig === 'R6' && /^generate_/.test(name) && peer('Edit') && !newPlugin(peer('Edit'), 5)) throw Error(REOPEN);
  if (name === 'check_model' && peer('Edit') && !newPlugin(peer('Edit'))) throw Error(REOPEN);
  let r; try { r = await ask(dm, name, rest, seconds); } catch (e) { e.message = e.message.replace(/Nothing found at (nil)?\.(?= )/, 'A path is missing.'); throw e; }
  if (name === 'screen_capture') return { width: r.width, height: r.height, data_model: r.data_model, ...(r.note && { note: r.note }), media: [keep(Buffer.from(r.png, 'base64'), { type: 'screenshot' })] };
  if (name === 'screen_record') {
    const shots = r.pictures.sort((a, b) => a.at - b.at), { png, frames } = pictures.movie(shots), some = [...new Set([0, 1, 2, 3, 4, 5].map(i => Math.round(i * (shots.length - 1) / 5)))];
    return { frames, seconds: r.seconds, media: [keep(png, { type: 'recording' })], [FRAMES]: some.map(i => shots[i].png) }; // the AI can't watch a moving picture, so it gets 6 moments of it
  }
  return r;
}

/* ---- the AI. Everything about it is in ai.js ---- */
const light = ({ hours, models, projects, efforts, tasks, ...now }) => now; // only the numbers of this moment, without the history
let usage = null; const newest = u => { usage = { ...u, at: Date.now() }; tell(); }; // the newest usage, as the server counted it
const MEMORY = require('./memory.js')(process.env.ROSHIFT_HOME || path.join(require('os').homedir(), '.roshift'));
const AI = require('./ai.js')({ use, memory: MEMORY, state, brain: BRAIN, account: () => ACCOUNT, used: newest, check: (name, args) => { const t = byName.get(known(name)); if (!t) throw Error(`There is no tool called ${name}.`); check(t.input_schema, args); }, media, frames: FRAMES, tools: TOOLS.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })) });

/* ---- the import test in the dashboard. Adds a small sample house and an animation, clearly named as samples ---- */
const box = (name, size, position, color, material, more) => ({ name, size, position, color, material, ...more });
const SAMPLE = { folder: 'Roshift Import Test', items: [
  { name: 'Sample House', type: 'parts', source: 'Sample', position: [0, 6, -30], parts: [
    box('Floor', [22, 1, 18], [0, .5, 0], '#8b8d90', 'Concrete'), box('BackWall', [20, 9, 1], [0, 5.5, -7.5], '#e9e3d6', 'SmoothPlastic'), box('LeftWall', [1, 9, 14], [-9.5, 5.5, 0], '#e9e3d6', 'SmoothPlastic'), box('RightWall', [1, 9, 14], [9.5, 5.5, 0], '#e9e3d6', 'SmoothPlastic'),
    box('FrontLeft', [8, 9, 1], [-6, 5.5, 7.5], '#e9e3d6', 'SmoothPlastic'), box('FrontRight', [8, 9, 1], [6, 5.5, 7.5], '#e9e3d6', 'SmoothPlastic'), box('OverDoor', [4, 2, 1], [0, 9, 7.5], '#e9e3d6', 'SmoothPlastic'), box('Door', [4, 7, .4], [0, 4.5, 7.5], '#7a4a2b', 'Wood'),
    box('WindowLeft', [3.4, 3.4, 1.2], [-6, 6, 7.5], '#9fd3ff', 'Glass', { transparency: .35 }), box('WindowRight', [3.4, 3.4, 1.2], [6, 6, 7.5], '#9fd3ff', 'Glass', { transparency: .35 }),
    box('RoofBack', [23, 6, 9.5], [0, 13, -4.75], '#a4452f', 'Slate', { shape: 'wedge' }), box('RoofFront', [23, 6, 9.5], [0, 13, 4.75], '#a4452f', 'Slate', { shape: 'wedge', rotation: [0, 180, 0] }), box('Chimney', [2, 6, 2], [6, 15, -3], '#8f3e2d', 'Brick')] },
  { name: 'Sample Wave', type: 'animation', source: 'Sample', looped: false, keyframes: [[0, 0, 0], [.3, 150, 15], [.5, 150, 35], [.75, 152, -10], [1, 150, 35], [1.25, 152, -10], [1.5, 150, 15], [1.9, 0, 0]].map(([time, arm, hand]) => ({ time, poses: { RightUpperArm: { x: 0, y: 0, z: arm }, RightLowerArm: { x: 0, y: 0, z: hand }, Head: { x: 0, y: 0, z: arm ? -5 : 0 } } })) }] };

/* ---- the web part ---- */
function send(res, code, data, type = 'application/json; charset=utf-8', more) {
  if (res.writableEnded || res.destroyed) return;
  const body = Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', ...more }); res.end(body);
}
function allowed(req) { // stops other websites you have open from using your Studio
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || '')) return false; // a made-up name pointed at this computer
  const from = req.headers.origin; if (from && from !== `http://localhost:${PORT}` && from !== `http://127.0.0.1:${PORT}`) return false;
  if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) return req.method === 'GET' && req.headers['sec-fetch-mode'] === 'navigate';
  return req.method === 'GET' || !!req.headers['x-roshift']; // a page can't add this header to a request for another site
}
const readRaw = (req, most) => new Promise((done, stop) => { const all = []; let n = 0; req.on('data', d => { n += d.length; if (n > most) { stop(Error('Too big')); req.destroy(); } else all.push(d); }); req.on('end', () => done(Buffer.concat(all))); req.on('error', stop); });
const readBody = async (req, most) => { const raw = await readRaw(req, most); try { return JSON.parse(raw.toString('utf8') || '{}'); } catch { throw Error('That isn’t JSON'); } };
const file = (res, name, type, more) => fs.readFile(path.join(__dirname, name), (e, d) => e ? send(res, 404, `${name} is missing. Put it next to server.js.`, 'text/plain') : send(res, 200, d, type, more));

const BLENDER = require('./blender.js')({ port: PORT, hold: HOLD, tell: () => tell(), send });
const CONNECT = require('./connect.js')({ changed: () => tell(), blob, keep, studio: (name, args, seconds) => ask('Edit', name, args, seconds), download: link => process.env.ROSHIFT_FIGMA ? fetch(link).then(async r => Buffer.from(await r.arrayBuffer())) : download(link, 30 * MB) }); // that address is only changed by tests
const app = process.parentPort; // there when the Roshift app started this
app?.on('message', ({ data: m }) => {
  if (m.working) app.postMessage({ working: AI.working() });
  if (m.leave) { // Roshift is being deleted: what it put in Studio and Blender goes too. Your sign-in, chats and settings stay
    AI.stopAll(); for (const f of [() => require('./studio.js').remove(), () => BLENDER.remove()]) try { f(); } catch (e) { console.error('Deleting: ' + e.message); }
    app.postMessage({ left: true });
  }
});
const ACCOUNT = require('./account.js')(PORT, () => { usage = null; if (!ACCOUNT.in()) AI.stopAll(); tell(); }, what => { if (what) { paid = { at: Date.now(), what }; tell(); } app?.postMessage({ arrived: true }); });
const server = http.createServer(async (req, res) => {
  let at; try { at = new URL(req.url, 'http://localhost').pathname; } catch { return send(res, 400, { error: 'Bad address.' }); }
  if (!allowed(req)) return send(res, 403, { error: 'Not allowed from here.' });
  try {
    if (req.method === 'GET') {
      if (at === '/' || at === '/index.html') return file(res, 'index.html', 'text/html; charset=utf-8');
      if (at === '/tools') return file(res, 'tools.html', 'text/html; charset=utf-8');
      if (at === '/Roshift.rbxm') return file(res, 'Roshift.rbxm', 'application/octet-stream', { 'Content-Disposition': 'attachment; filename="Roshift.rbxm"' });
      if (at === '/roshift-icon.png') return file(res, 'roshift-icon.png', 'image/png');
      if (at === '/api/state') return send(res, 200, state());
      if (at === '/api/tools') return send(res, 200, TOOLS.map(({ name, description, input_schema }) => ({ name, description, input_schema }))); // hand this to your AI
      if (at === '/api/events') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write(`data: ${JSON.stringify(state())}\n\n`); watchers.add(res); return req.on('close', () => watchers.delete(res)); }
      if (at === '/api/usage') { const u = await ACCOUNT.usage(); if (!u.error) { newest(light(u)); } return send(res, 200, { ...u, at: Date.now() }); }
      if (at === '/api/account') return send(res, 200, await ACCOUNT.status());
      if (at === '/auth/done') return send(res, 302, '', 'text/plain', { Location: await ACCOUNT.finish(new URL(req.url, 'http://localhost').searchParams), 'Referrer-Policy': 'no-referrer' }); // back from Google
      if (at === '/paid') return send(res, 302, '', 'text/plain', { Location: ACCOUNT.paid(new URL(req.url, 'http://localhost').searchParams), 'Referrer-Policy': 'no-referrer' }); // back from Stripe
      const run = /^\/api\/ai\/run\/([\w-]+)$/.exec(at); if (run) return AI.watch(run[1], res) || send(res, 404, { error: 'That reply is gone.' });
      const pic = /^\/media\/([\w-]+)\.png$/.exec(at); if (pic) { const png = media.get(pic[1]) || await fs.promises.readFile(path.join(PICTURES, pic[1] + '.png')).catch(() => null); if (png) return send(res, 200, png, 'image/png'); }
      const song = /^\/media\/([\w-]+)\.mp3$/.exec(at), tune = song && CONNECT.soundAt(song[1]);
      if (tune) { const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), from = part ? +part[1] : 0, to = Math.min(tune.length - 1, part?.[2] ? +part[2] : Infinity); if (from > to) return send(res, 416, ''); return send(res, part ? 206 : 200, tune.subarray(from, to + 1), 'audio/mpeg', { 'Accept-Ranges': 'bytes', ...(part && { 'Content-Range': `bytes ${from}-${to}/${tune.length}` }) }); } // in parts, so you can jump around in it
      return send(res, 404, { error: 'Nothing here.' });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Not allowed.' });
    if (at.startsWith('/blender/')) { if (req.headers['x-roshift'] !== 'blender') return send(res, 403, { error: 'Not allowed.' }); return BLENDER.hear(at, req, await readRaw(req, 128 * MB), res); }
    const plugin = at.startsWith('/plugin/'); if (plugin !== (req.headers['x-roshift'] === 'plugin') || req.headers['x-roshift'] === 'blender') return send(res, 403, { error: 'Not allowed.' });
    const body = await readBody(req, plugin ? 64 * MB : at === '/api/ai/start' ? 48 * MB : at === '/api/ai/look' ? 24 * MB : 4 * MB);
    if (plugin) {
      if (typeof body.id !== 'string' || body.id.length > 64) return send(res, 400, { error: 'No id.' });
      if (at === '/plugin/poll') return poll(body, res);
      if (at === '/plugin/bye') { leave(body.id); return send(res, 200, {}); }
      if (at === '/plugin/blob') return send(res, 200, readBlob(body));
      if (at === '/plugin/note') { lastNote = String(body.note).slice(0, 500); console.log(lastNote); tell(); return send(res, 200, {}); }
      const c = calls.get(body.call), mine = c && c.peer.id === body.id;
      if (at === '/plugin/part') { if (mine && c.frames.length < 200) c.frames.push({ at: +body.at || 0, png: Buffer.from(body.png, 'base64') }); return send(res, 200, {}); }
      if (at === '/plugin/result') { if (mine) { c.peer.seen = Date.now(); if (body.ok) c.done(c.frames.length ? { ...body.result, pictures: c.frames } : body.result ?? {}); else c.fail(Error(body.error || 'Studio couldn’t do that.')); } return send(res, 200, {}); }
    } else {
      if (at === '/api/tool') { const t = Date.now(); try { return send(res, 200, { ok: true, result: await use(body.name, body.args), ms: Date.now() - t }); } catch (e) { return send(res, 200, { ok: false, error: e.message, ms: Date.now() - t }); } }
      const ai = { '/api/account/login': () => ACCOUNT.login(), '/api/account/cancel': () => ACCOUNT.cancel(), '/api/account/logout': () => ACCOUNT.logout(), '/api/account/buy': () => ACCOUNT.buy(body), '/api/account/manage': () => ACCOUNT.manage(), '/api/feedback': () => ACCOUNT.feedback(body), '/api/memory': () => { dropPictures(body); return MEMORY.change(body); }, '/api/blender/connect': () => BLENDER.connect(), '/api/blender/disconnect': () => BLENDER.disconnect(), '/api/link': () => CONNECT.connect(body), '/api/unlink': () => CONNECT.disconnect(body), '/api/plugin/add': () => require('./studio.js').add(), '/api/ai/start': () => AI.start(body), '/api/ai/stop': () => AI.stop(body.run), '/api/ai/task': () => ({ found: AI.task(body.run, body.n) }), '/api/ai/look': () => ({ found: AI.looked(body) }), '/api/ai/answer': () => ({ found: AI.answer(body.run, body.i, body.said) }) }[at];
      if (ai) { try { return send(res, 200, { ok: true, ...await ai() }); } catch (e) { if (!e.plain) console.error(e.message); return send(res, 200, { ok: false, error: e.plain ? e.message : 'Something went wrong. Try again.', missing: e.missing }); } }
      if (at === '/api/connect' || at === '/api/disconnect') { wanted = at === '/api/connect'; for (const p of peers.values()) release(p); tell(); return send(res, 200, state()); }
      if (at === '/api/import-test') { try { return send(res, 200, { ok: true, ...await ask('Edit', 'import_assets', SAMPLE, 60) }); } catch (e) { return send(res, 200, { ok: false, error: e.message }); } }
    }
    send(res, 404, { error: 'Nothing here.' });
  } catch (e) { send(res, 400, { error: e.message }); }
});
server.requestTimeout = 0; server.keepAliveTimeout = 65000;
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Roshift is already running, or something else uses port ${PORT}. Close it first.` : e.message); app?.postMessage({ failed: e.code }); setTimeout(() => process.exit(1), app ? 200 : 0); });
server.listen(PORT, '127.0.0.1', () => { app?.postMessage({ ready: PORT }); require('./studio.js').refresh(); console.log(`Roshift is running. Open http://localhost:${PORT} in your browser.\nTest every tool at http://localhost:${PORT}/tools\nPress Control + C to stop.`); });
