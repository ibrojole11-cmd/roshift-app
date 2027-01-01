// ElevenLabs, Figma and Roblox uploads. You paste a key in Settings, and it is saved in your home folder (.roshift/connections.json), readable only by you.
// Each key only ever goes to its own service. The page and the AI never see it, only whether it's there.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), pictures = require('./pictures.js');
const HOME = process.env.ROSHIFT_HOME || path.join(os.homedir(), '.roshift'), FILE = path.join(HOME, 'connections.json'), SOUNDS = path.join(HOME, 'sounds');
const AT = { elevenlabs: process.env.ROSHIFT_ELEVENLABS || 'https://api.elevenlabs.io', figma: process.env.ROSHIFT_FIGMA || 'https://api.figma.com', roblox: process.env.ROSHIFT_OPENCLOUD || 'https://apis.roblox.com' };
const NAMES = { elevenlabs: 'ElevenLabs', figma: 'Figma', roblox: 'Roblox sound uploads' }, HEADER = { elevenlabs: 'xi-api-key', figma: 'X-Figma-Token', roblox: 'x-api-key' };
const plain = text => Object.assign(Error(text), { plain: true }), wait = ms => new Promise(r => setTimeout(r, ms)), MB = 1 << 20;
const words = d => { const x = d?.detail ?? d?.err ?? d?.message ?? d?.error ?? d?.errors?.[0]?.message ?? ''; return String(typeof x === 'object' ? x?.message || x?.[0]?.msg || x?.status || '' : x).replace(/\s+/g, ' ').slice(0, 200); }; // every service says what's wrong in its own way

module.exports = function setup({ changed, download, blob, keep, studio }) { // studio: runs a tool in Studio. changed: something was connected or disconnected
  let keys = {}; try { const x = JSON.parse(fs.readFileSync(FILE, 'utf8')); for (const s in NAMES) if (typeof x[s]?.key === 'string') keys[s] = x[s]; } catch {}
  function save() { fs.mkdirSync(HOME, { recursive: true, mode: 0o700 }); fs.writeFileSync(FILE + '.new', JSON.stringify(keys), { mode: 0o600 }); fs.renameSync(FILE + '.new', FILE); changed(); }
  const has = () => Object.fromEntries(Object.keys(NAMES).map(s => [s, !!keys[s]]));

  /* ---- talking to a service ---- */
  async function ask(s, at, { body, key = keys[s]?.key, sound, seconds = 60, tries = 0 } = {}) {
    if (!key) throw plain(`${NAMES[s]} ${s === 'roblox' ? 'aren’t' : 'isn’t'} connected yet. Open Settings, Connectors and press Connect next to ${NAMES[s]}.`);
    const form = body instanceof FormData; let r;
    try { r = await fetch(AT[s] + at, { method: body ? 'POST' : 'GET', headers: { [HEADER[s]]: key, ...(body && !form && { 'Content-Type': 'application/json' }) }, body: form ? body : body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(seconds * 1000) }); }
    catch (e) { throw plain(e.name === 'TimeoutError' ? `${NAMES[s]} took too long to answer. Try again.` : `${NAMES[s]} can’t be reached. Check your internet and try again.`); }
    if (r.ok && sound) { const data = Buffer.from(await r.arrayBuffer()); if (data.length < 200) throw plain(`${NAMES[s]} sent back an empty sound. Try again.`); return data; }
    const data = await r.json().catch(() => null), why = words(data); if (r.ok) return data;
    const again = +r.headers.get('retry-after') || 0;
    if (r.status === 429 && s === 'elevenlabs' && tries < 3 && again <= 8) { await wait((again || 1.5 * (tries + 1)) * 1000); return ask(s, at, { body, key, sound, seconds, tries: tries + 1 }); } // small plans only make a few at once
    throw Object.assign(plain(r.status === 429 ? `${NAMES[s]} says it’s too much at once${again ? `, wait ${again > 5400 ? Math.round(again / 3600) + ' hours' : again > 90 ? Math.round(again / 60) + ' minutes' : again + ' seconds'}` : ''}.${s === 'figma' ? ' Free Figma plans only allow a few reads.' : ''}`
      : /paid (plan|subscri|user)|upgrade|free (plan|tier|user)/i.test(why) && !/quota|credits/i.test(why) ? `${NAMES[s]} needs a paid plan for this. It said: ${why}`
      : r.status === 402 || /quota|credits/i.test(why) ? `${NAMES[s]} has no credits left on this account.${why ? ` It said: ${why}` : ''}` : r.status === 401 || r.status === 403 ? `${NAMES[s]} didn’t allow this.${why ? ` It said: ${why}` : ''} The key may be wrong or miss a permission. Make a new one and connect again in Settings, Connectors.`
      : r.status >= 500 ? `${NAMES[s]} has a problem right now. Try again in a minute.` : `${NAMES[s]} said no: ${why || `error ${r.status}`}`), { code: r.status, why });
  }
  async function connect({ service: s, key, user }) {
    if (!Object.hasOwn(NAMES, s)) throw plain('There is no connector like that.'); key = String(key || '').trim();
    if (!/^[\x21-\x7e]{8,4000}$/.test(key)) throw plain('That doesn’t look like a key. Copy all of it and paste it again.');
    const id = +(String(user || '').match(/\d+/)?.[0] || 0); if (s === 'roblox' && !id) throw plain('Your Roblox user ID is missing. It’s the number in the web address of your profile.');
    const [at, fine] = { elevenlabs: ['/v2/voices?page_size=1', e => /missing_permission|permission/i.test(e.why)], figma: ['/v1/me', e => /scope/i.test(e.why)], roblox: ['/assets/v1/operations/roshift-check', e => e.code === 404 || e.code === 400] }[s];
    try { await ask(s, at, { key, seconds: 20 }); } catch (e) { if (!e.code || e.code >= 500 || e.code === 429) throw e; if (!fine(e)) throw plain(`${s === 'roblox' ? 'Roblox' : NAMES[s]} didn’t accept this key. Check that you copied all of it.`); }
    keys[s] = { key, ...(id && { user: id }) }; save(); return { links: has() };
  }
  function disconnect({ service: s }) { if (keys[s]) { delete keys[s]; save(); } return { links: has() }; }

  /* ---- sounds. Kept as files, so they still play and can be uploaded tomorrow ---- */
  const soundFile = id => { const f = /^[\w-]{1,80}$/.test(id) && path.join(SOUNDS, id + '.mp3'); return f && fs.existsSync(f) ? f : null; };
  function saveSound(name, data, kind, by) { // kind: voice, sound or music. by: who speaks
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sound'}-${crypto.randomBytes(4).toString('hex')}`;
    fs.mkdirSync(SOUNDS, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(SOUNDS, id + '.mp3'), data);
    return { sound: id, bytes: data.length, media: [{ url: `/media/${id}.mp3`, type: 'sound', name, kind, ...(by && { by }) }], next: 'The person can listen to it in the chat. sound_to_studio brings it into the game.' };
  }
  let voices = null;
  async function findVoices({ search, gender, language } = {}) {
    if (search || gender || language || !voices) { const q = new URLSearchParams({ page_size: '100', ...(search && { search }), ...(gender && { gender }), ...(language && { language }) }), got = (await ask('elevenlabs', '/v2/voices?' + q)).voices || []; if (search || gender || language) return got; voices = got; }
    return voices;
  }
  async function makeVoice({ text, voice, name, model = 'eleven_multilingual_v2', stability, style, speed }) {
    let use; if (voice && /^[A-Za-z0-9]{18,24}$/.test(voice)) use = { voice_id: voice, name: voice };
    else { const all = await findVoices(); use = voice ? all.find(v => v.name.toLowerCase() === voice.toLowerCase()) || all.find(v => v.name.toLowerCase().startsWith(voice.toLowerCase())) || (await findVoices({ search: voice }))[0] : all[0]; }
    if (!use) throw plain(voice ? `There is no voice called ${voice} in this ElevenLabs account. list_voices shows the ones there are.` : 'There are no voices in this ElevenLabs account yet. Add one on elevenlabs.io.');
    const settings = Object.fromEntries(Object.entries({ stability, style, speed }).filter(([, v]) => v !== undefined));
    const data = await ask('elevenlabs', `/v1/text-to-speech/${use.voice_id}?output_format=mp3_44100_128`, { body: { text, model_id: model, ...(Object.keys(settings).length && { voice_settings: settings }) }, sound: true, seconds: 120 });
    return { voice: use.name, ...saveSound(name || text.slice(0, 30), data, 'voice', use.name.split(' - ')[0]) };
  }
  async function makeSound({ prompt, name, seconds, loop, closeness }) {
    const data = await ask('elevenlabs', '/v1/sound-generation?output_format=mp3_44100_128', { body: { text: prompt, ...(seconds !== undefined && { duration_seconds: seconds }), ...(loop && { loop: true }), ...(closeness !== undefined && { prompt_influence: closeness }) }, sound: true, seconds: 120 });
    return { ...(loop && { loops: true }), ...saveSound(name || prompt.slice(0, 30), data, 'sound') };
  }
  async function makeMusic({ prompt, name, seconds, singing }) { // ElevenLabs picks the model and the format that fit the account
    const data = await ask('elevenlabs', '/v1/music', { body: { prompt, ...(seconds !== undefined && { music_length_ms: Math.round(seconds * 1000) }), force_instrumental: !singing }, sound: true, seconds: 420 });
    return saveSound(name || prompt.slice(0, 30), data, 'music');
  }
  async function listVoices(args) { return { voices: (await findVoices(args)).slice(0, 40).map(v => ({ name: v.name, id: v.voice_id, ...(v.labels && Object.keys(v.labels).length && { about: Object.values(v.labels).filter(Boolean).join(', ') }), ...(v.description && { description: String(v.description).slice(0, 160) }) })) }; }
  async function upload(id, name) { // gives back the Roblox id. Each sound only goes up once
    const file = soundFile(id); if (!file) throw plain(`There is no sound called ${id}. Make it first with make_sound, make_voice or make_music.`);
    const done = file.replace(/mp3$/, 'json'), me = keys.roblox?.user; try { const x = JSON.parse(fs.readFileSync(done, 'utf8')); if (x.asset && (!me || x.user === me)) return x.asset; } catch {}
    const form = new FormData(); form.append('request', JSON.stringify({ assetType: 'Audio', displayName: name.slice(0, 50), description: 'Made with Roshift', creationContext: { creator: { userId: String(me) } } }));
    form.append('fileContent', new Blob([fs.readFileSync(file)], { type: 'audio/mpeg' }), id + '.mp3');
    let job = await ask('roblox', '/assets/v1/assets', { body: form, seconds: 90 }); const at = String(job?.path || (job?.operationId ? 'operations/' + job.operationId : '')); if (!/^operations\/[\w-]+$/.test(at)) throw plain('Roblox took the sound, but didn’t say what happens with it. Look on create.roblox.com under Audio.');
    for (let i = 0; i < 40 && !job.done; i++) { await wait(Math.min(500 + i * 250, 3000)); job = await ask('roblox', '/assets/v1/' + at); }
    if (!job.done) throw plain('Roblox is still working on the sound. Try sound_to_studio again in a minute.');
    if (job.error) throw plain(`Roblox didn’t take the sound: ${words(job.error) || 'no reason given'}`);
    const asset = String(job.response?.assetId || ''), look = job.response?.moderationResult?.moderationState || ''; if (!/^\d+$/.test(asset)) throw plain('Roblox gave no id for the sound. Look on create.roblox.com under Audio.');
    if (/reject/i.test(look)) throw plain('Roblox’s moderation said no to this sound. Make a different one.');
    fs.writeFileSync(done, JSON.stringify({ asset, user: me })); return asset;
  }
  async function toStudio({ sound, name, parent = 'game.SoundService', looped, volume, distance }) {
    if (!keys.roblox && !fs.existsSync(path.join(SOUNDS, sound + '.json'))) throw plain('Roblox needs a key of its own for sounds. Open Settings, Connectors and press Connect next to Roblox sound uploads. The sound is saved, so you don’t have to make it again.');
    name ||= sound.replace(/-[0-9a-f]{8}$/, '').split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join(''); const asset = await upload(sound, name);
    const r = await studio('edit_instances', { changes: [{ action: 'create', class_name: 'Sound', parent, name, properties: { SoundId: 'rbxassetid://' + asset, ...(looped !== undefined && { Looped: looped }), ...(volume !== undefined && { Volume: volume }), ...(distance !== undefined && { RollOffMaxDistance: distance }) } }] });
    return { path: r.changes[0].path, sound_id: 'rbxassetid://' + asset, note: 'It belongs to the person’s own Roblox account, so it plays in their own games. In a group game, the group needs permission for it on create.roblox.com. Roblox may need a minute to check it before it plays.' };
  }

  /* ---- Figma ---- */
  const seen = new Map(); // what was read already, because Figma counts every read
  function linkOf(text) { // a link to one frame, like https://www.figma.com/design/abc/My-Game?node-id=12-34
    let u; try { u = new URL(text); } catch { throw plain('That isn’t a Figma link. In Figma, right click the frame, then Copy as, Copy link to selection.'); }
    const m = /^\/(?:file|design|proto|board|buzz|slides)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?/.exec(u.pathname); if (!/(^|\.)figma\.com$/.test(u.hostname) || !m) throw plain('That isn’t a link to a Figma file.');
    const node = (u.searchParams.get('node-id') || '').replace(/-/g, ':'); if (!/^[\dI][\d:;]*$/.test(node)) throw plain('This link opens the whole file. In Figma, right click the one frame you want, then Copy as, Copy link to selection.');
    return { file: m[2] || m[1], node };
  }
  async function frame(link, fresh) {
    const { file, node } = linkOf(link), id = file + ' ' + node, old = seen.get(id); if (old && !fresh && Date.now() - old.at < 36e5) return old;
    const r = await ask('figma', `/v1/files/${file}/nodes?ids=${encodeURIComponent(node)}`, { seconds: 90 }), top = r?.nodes?.[node]?.document || Object.values(r?.nodes || {})[0]?.document;
    if (!top) throw plain('That frame isn’t in the file any more. Copy a new link.'); if (!top.absoluteBoundingBox) throw plain('That is a whole page. Pick one frame on it and copy its link.');
    const now = { file, node, top, name: r.name, at: Date.now(), pics: new Map() }; seen.set(id, now); if (seen.size > 20) seen.delete(seen.keys().next().value); return now;
  }
  async function render(f, ids, scale) { // pictures of layers, as Figma draws them. Gives back a map from id to PNG
    const out = new Map(), left = ids.filter(id => { const k = id + '@' + scale; if (f.pics.has(k)) out.set(id, f.pics.get(k)); return !f.pics.has(k); });
    for (let i = 0; i < left.length; i += 40) {
      const part = left.slice(i, i + 40), { images = {} } = await ask('figma', `/v1/images/${f.file}?ids=${encodeURIComponent(part.join(','))}&scale=${scale}&format=png`, { seconds: 120 });
      await Promise.all(part.map(async id => { const url = images[id]; if (!url) return; try { const png = await download(url); out.set(id, png); f.pics.set(id + '@' + scale, png); } catch {} }));
    }
    return out;
  }
  const hex = c => '#' + [c.r, c.g, c.b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join(''), r3 = n => Math.round(n * 1000) / 1000, r1 = n => Math.round(n * 10) / 10;
  const shown = n => n.visible !== false && n.opacity !== 0, paints = list => (list || []).filter(p => p.visible !== false && p.opacity !== 0), kids = n => (n.children || []).filter(shown);
  async function readFrame({ link, fresh }) {
    const f = await frame(link, fresh), b0 = f.top.absoluteBoundingBox, lines = []; let count = 0;
    const walk = (n, deep) => {
      count++; const b = n.absoluteBoundingBox; if (!b || lines.length > 260) return; const fill = paints(n.fills).at(-1);
      lines.push(`${'  '.repeat(deep)}${n.type.toLowerCase()} “${n.name.slice(0, 40)}” ${Math.round(b.width)}×${Math.round(b.height)} at ${Math.round(b.x - b0.x)},${Math.round(b.y - b0.y)}${fill ? ' ' + (fill.type === 'SOLID' ? hex(fill.color) : fill.type.toLowerCase().replace(/_/g, ' ')) : ''}${n.characters ? ` “${n.characters.replace(/\s+/g, ' ').slice(0, 80)}” ${n.style?.fontFamily || ''} ${n.style?.fontWeight || ''} ${n.style?.fontSize || ''}` : ''}`);
      if (deep < 8) kids(n).forEach(k => walk(k, deep + 1));
    }; walk(f.top, 0);
    const big = Math.max(b0.width, b0.height), png = (await render(f, [f.top.id], r3(Math.min(2, Math.max(.05, 1200 / big))))).get(f.top.id);
    return { file: f.name, frame: f.top.name, width: Math.round(b0.width), height: Math.round(b0.height), layers: count, outline: lines.join('\n').slice(0, 14000), ...(png ? { media: [keep(png, { type: 'figma' })] } : { picture: 'Figma gave no picture this time.' }) };
  }
  // Figma font -> Roblox font and the height of one line of it, compared to the size of its letters. Roblox counts the line, Figma the letters
  const FONTS = { 'builder sans': ['BuilderSans', 1.2], gotham: ['GothamSSm', 1.2], montserrat: ['Montserrat', 1.22], roboto: ['Roboto', 1.17], 'roboto mono': ['RobotoMono', 1.32], 'roboto condensed': ['RobotoCondensed', 1.17], 'source sans pro': ['SourceSansPro', 1.26], 'source sans 3': ['SourceSansPro', 1.26], nunito: ['Nunito', 1.36], oswald: ['Oswald', 1.48], fredoka: ['FredokaOne', 1.21], 'fredoka one': ['FredokaOne', 1.21], 'luckiest guy': ['LuckiestGuy', 1], bangers: ['Bangers', 1.07], ubuntu: ['Ubuntu', 1.15], merriweather: ['Merriweather', 1.26], 'press start 2p': ['PressStart2P', 1], inconsolata: ['Inconsolata', 1.05], 'titillium web': ['TitilliumWeb', 1.52], 'josefin sans': ['JosefinSans', 1], 'permanent marker': ['PermanentMarker', 1.46], creepster: ['Creepster', 1.18], 'indie flower': ['IndieFlower', 1.46], kalam: ['Kalam', 1.59], 'patrick hand': ['PatrickHand', 1.35], 'denk one': ['DenkOne', 1.36], michroma: ['Michroma', 1.42], 'special elite': ['SpecialElite', 1], 'amatic sc': ['AmaticSC', 1.26], arimo: ['Arimo', 1.15], arial: ['Arimo', 1.15], helvetica: ['Arimo', 1.15], jura: ['Jura', 1.18], sarpanch: ['Sarpanch', 1.5], 'grenze gotisch': ['GrenzeGotisch', 1.35] };
  const WEIGHT = [[150, 'Thin'], [250, 'ExtraLight'], [350, 'Light'], [450, 'Regular'], [550, 'Medium'], [650, 'SemiBold'], [750, 'Bold'], [850, 'ExtraBold'], [Infinity, 'Heavy']], weight = w => WEIGHT.find(([most]) => (w || 400) < most)[1];
  const SHAPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'REGULAR_POLYGON', 'TEXT_PATH', 'STAMP', 'WASHI_TAPE']), BOXES = new Set(['FRAME', 'GROUP', 'SECTION', 'INSTANCE', 'COMPONENT', 'COMPONENT_SET', 'RECTANGLE', 'ELLIPSE', 'TRANSFORM_GROUP']);
  function convert(top) { // the layers as Roblox objects: { c: class, n: name, p: properties, k: children, pic: id of the layer to draw as a picture }
    const notes = new Set(), pics = new Set(), fonts = new Set(), backs = new Set(); let count = 0;
    const turned = n => Math.abs(n.rotation || 0) > .001, icon = n => SHAPES.has(n.type) || (kids(n).length > 0 && !paints(n.fills).length && kids(n).every(icon));
    const odd = n => { const fills = paints(n.fills); return turned(n) || kids(n).some(k => k.isMask) || (n.type === 'ELLIPSE' && n.arcData && (n.arcData.innerRadius > 0 || Math.abs(Math.abs(n.arcData.endingAngle - n.arcData.startingAngle) - Math.PI * 2) > .01)) || (!kids(n).length && n.type !== 'TEXT' && (fills.length > 1 || fills.some(f => f.type === 'IMAGE' || f.type === 'PATTERN') || paints(n.strokes).some(s => s.type === 'IMAGE') || n.strokeDashes?.length)); };
    const make = (c, n, p, k) => { count++; return { c, n, p, k: k || [] }; };
    function gradient(g, w, h) {
      const [a, b] = g.gradientHandlePositions || [{ x: 0, y: .5 }, { x: 1, y: .5 }], dx = (b.x - a.x) * w, dy = (b.y - a.y) * h, long = Math.hypot(dx, dy) || 1, turn = Math.atan2(dy, dx), round = g.type !== 'GRADIENT_LINEAR', stops = [...g.gradientStops].sort((x, y) => x.position - y.position);
      const span = Math.abs(w * dx / long) + Math.abs(h * dy / long) || 1, along = p => round ? p : .5 + (((a.x - .5) * w + dx * p) * dx + ((a.y - .5) * h + dy * p) * dy) / long / span;
      const at = stops.map(s => ({ t: along(s.position), c: [s.color.r, s.color.g, s.color.b, (s.color.a ?? 1) * (g.opacity ?? 1)] })), mix = t => { const i = at.findIndex(s => s.t >= t); if (i < 0) return at.at(-1).c; if (!i) return at[0].c; const x = at[i - 1], y = at[i], f = (t - x.t) / (y.t - x.t || 1); return x.c.map((v, j) => v + (y.c[j] - v) * f); };
      const points = [0, ...at.map(s => s.t).filter(t => t > .001 && t < .999), 1].slice(0, 19), full = points.map(t => [r3(t), mix(t)]).filter((p, i, all) => !i || p[0] > all[i - 1][0]);
      return make('UIGradient', 'Gradient', { Color: full.map(([t, c]) => [t, hex({ r: c[0], g: c[1], b: c[2] })]), ...(full.some(([, c]) => c[3] < .999) && { Transparency: full.map(([t, c]) => [t, r3(1 - c[3])]) }), ...(round ? { Type: g.type === 'GRADIENT_ANGULAR' ? 'Conical' : 'Elliptical', Offset: [r3(a.x - .5), r3(a.y - .5)], ...(g.type === 'GRADIENT_ANGULAR' ? { Rotation: r1(turn * 180 / Math.PI) } : { Scale: r3(Math.max(.01, Math.hypot(b.x - a.x, b.y - a.y) * 2)) }) } : { Rotation: r1(turn * 180 / Math.PI) }) });
    }
    function paint(n, w, h, p, k, text) { // the fill. Solid ones on top of each other are mixed
      const list = paints(n.fills); if (!list.length) return false; const color = text ? 'TextColor3' : 'BackgroundColor3', clear = text ? 'TextTransparency' : 'BackgroundTransparency', last = list.at(-1);
      if (last.type.startsWith('GRADIENT')) { p[color] = '#ffffff'; p[clear] = 0; k.push(gradient(last, w, h)); if (last.type === 'GRADIENT_DIAMOND') notes.add('Diamond gradients became round ones.'); return true; }
      if (list.some(f => f.type !== 'SOLID') && last.type !== 'SOLID') { p[clear] = 1; return false; }
      let r = [0, 0, 0], a = 0; for (const f of list) if (f.type === 'SOLID') { const o = (f.opacity ?? 1) * (f.color.a ?? 1), all = o + a * (1 - o); r = all ? [f.color.r, f.color.g, f.color.b].map((v, i) => (v * o + r[i] * a * (1 - o)) / all) : r; a = all; }
      p[color] = hex({ r: r[0], g: r[1], b: r[2] }); p[clear] = r3(1 - a); return true;
    }
    function edges(n, w, h, k, text) {
      const radii = n.rectangleCornerRadii, most = Math.min(w, h) / 2; if (!text) {
        if (n.type === 'ELLIPSE') k.push(make('UICorner', 'Corner', { CornerRadius: [.5, 0] })); // round when it's a circle
        else if (radii?.some(r => r !== radii[0])) k.push(make('UICorner', 'Corner', Object.fromEntries(['TopLeftRadius', 'TopRightRadius', 'BottomRightRadius', 'BottomLeftRadius'].map((c, i) => [c, [0, r1(Math.min(radii[i], most))]])))); else { const r = n.cornerRadius || radii?.[0] || 0; if (r) k.push(make('UICorner', 'Corner', { CornerRadius: r >= most ? [.5, 0] : [0, r1(r)] })); }
      }
      const s = paints(n.strokes).at(-1), sides = n.individualStrokeWeights;
      if (s && sides && !text && s.type === 'SOLID') for (const [side, box] of [['top', [0, 0, 1, 0, 1, 0, 0, 1]], ['bottom', [0, 0, 1, 0, 1, 0, 0, 1]], ['left', [0, 0, 0, 0, 0, 1, 1, 0]], ['right', [0, 0, 0, 0, 0, 1, 1, 0]]]) { const t = sides[side]; if (!t) continue; const flat = side === 'top' || side === 'bottom';
        k.push({ ...make('Frame', side[0].toUpperCase() + side.slice(1) + 'Line', { BorderSizePixel: 0, BackgroundColor3: hex(s.color), BackgroundTransparency: r3(1 - (s.opacity ?? 1) * (s.color.a ?? 1)), AnchorPoint: [side === 'right' ? 1 : 0, side === 'bottom' ? 1 : 0], Position: [side === 'right' ? 1 : 0, 0, side === 'bottom' ? 1 : 0, 0], Size: flat ? [1, 0, 0, t] : [0, t, 1, 0] }), loose: true }); }
      else if (s && n.strokeWeight) { const more = [], p = { Thickness: r1(n.strokeWeight), ApplyStrokeMode: text ? 'Contextual' : 'Border', ...(!text && { BorderStrokePosition: { INSIDE: 'Inner', CENTER: 'Center', OUTSIDE: 'Outer' }[n.strokeAlign] || 'Inner' }) }; if (s.type === 'SOLID') { p.Color = hex(s.color); p.Transparency = r3(1 - (s.opacity ?? 1) * (s.color.a ?? 1)); } else if (s.type.startsWith('GRADIENT')) { p.Color = '#ffffff'; more.push(gradient(s, w, h)); } k.push(make('UIStroke', 'Stroke', p, more)); }
      for (const e of n.effects || []) if (e.visible !== false) { if (/SHADOW/.test(e.type)) k.push(make('UIShadow', 'Shadow', { BlurRadius: [0, r1(e.radius)], Offset: [0, r1(e.offset?.x || 0), 0, r1(e.offset?.y || 0)], ...(!text && { Spread: [0, r1(e.spread || 0), 0, r1(e.spread || 0)] }), Color: hex(e.color), Transparency: r3(1 - (e.color.a ?? 1)), ...(text ? { Mode: 'Text' } : { Inset: e.type === 'INNER_SHADOW', ShowBehindParent: !!e.showShadowBehindNode }) })); else if (/BLUR/.test(e.type)) notes.add(`Blur isn’t possible in Roblox, so ${n.name} has none.`); }
    }
    const safe = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    function writing(n, p, w, h, k) {
      const s = n.style || {}, [font, tall] = FONTS[String(s.fontFamily || '').toLowerCase()] || (fonts.add(s.fontFamily || 'the font'), ['BuilderSans', 1.2]), size = s.fontSize || 14, cased = t => s.textCase === 'UPPER' ? t.toUpperCase() : s.textCase === 'LOWER' ? t.toLowerCase() : s.textCase === 'TITLE' ? t.replace(/(^|\s)\S/g, x => x.toUpperCase()) : t;
      const letters = [...n.characters], over = n.characterStyleOverrides || [], table = n.styleOverrideTable || {}, plainText = !over.some(o => o && table[o]); let text = cased(n.characters);
      const mark = (t, o) => { const f = paints(o.fills).at(-1), a = [f?.type === 'SOLID' && `color="${hex(f.color)}"`, o.fontSize && `size="${Math.round(o.fontSize * tall)}"`, o.fontWeight && `weight="${Math.round(o.fontWeight / 100) * 100}"`].filter(Boolean).join(' '), d = o.textDecoration || s.textDecoration; t = safe(cased(t)); if (o.italic) t = `<i>${t}</i>`; if (d === 'UNDERLINE') t = `<u>${t}</u>`; if (d === 'STRIKETHROUGH') t = `<s>${t}</s>`; return a ? `<font ${a}>${t}</font>` : t; };
      if (!plainText || /UNDER|STRIKE/.test(s.textDecoration || '')) { text = ''; let i = 0; while (i < letters.length) { let j = i; while (j < letters.length && (over[j] || 0) === (over[i] || 0)) j++; text += mark(letters.slice(i, j).join(''), table[over[i] || 0] || {}); i = j; } p.RichText = true; }
      Object.assign(p, { Text: text, FontFace: { family: `rbxasset://fonts/families/${font}.json`, weight: weight(s.fontWeight), style: s.italic ? 'Italic' : 'Normal' }, TextSize: r1(Math.min(100, size * tall)), TextWrapped: s.textAutoResize !== 'WIDTH_AND_HEIGHT', TextXAlignment: { CENTER: 'Center', RIGHT: 'Right' }[s.textAlignHorizontal] || 'Left', TextYAlignment: { CENTER: 'Center', BOTTOM: 'Bottom' }[s.textAlignVertical] || 'Top', BackgroundTransparency: 1 });
      if (s.lineHeightPx && h > s.lineHeightPx * 1.5) p.LineHeight = r3(Math.min(3, Math.max(1, s.lineHeightPx / (size * tall)))); if (!paint(n, w, h, p, k, true)) p.TextTransparency = 1; if (size * tall > 100) notes.add(`Roblox text goes up to 100, so ${n.name} is smaller.`);
    }
    function one(n, from, zero) { // from: the box this sits in
      const b = n.absoluteBoundingBox; if (!b || !shown(n)) return null; if (count > 900) throw plain('This frame has too many layers. Pick a smaller part of the design.');
      const p = { Position: [0, r1(b.x - from.x), 0, r1(b.y - from.y)], Size: [0, r1(b.width), 0, r1(b.height)], BorderSizePixel: 0 }, name = n.name.slice(0, 50) || n.type;
      if (icon(n) || odd(n)) { const r = n.absoluteRenderBounds; if (!r) return null; pics.add(n.id); if (n.characters !== undefined || JSON.stringify(n).includes('"characters"')) notes.add(`${name} is a picture, because it’s turned or masked. Its text can’t change.`);
        const image = { ...make('ImageLabel', name, { ...p, BackgroundTransparency: 1, ScaleType: 'Stretch' }), pic: n.id }; // the picture also has its shadow, so it can be bigger than the layer
        const same = Math.abs(r.x - b.x) + Math.abs(r.y - b.y) + Math.abs(r.width - b.width) + Math.abs(r.height - b.height) < 1; if (same) return image;
        image.n = 'Picture'; image.p.Position = [0, r1(r.x - b.x), 0, r1(r.y - b.y)]; image.p.Size = [0, r1(r.width), 0, r1(r.height)]; return make('Frame', name, { ...p, BackgroundTransparency: 1 }, [image]); }
      const k = [], soft = (n.opacity ?? 1) < .999;
      if (n.type === 'TEXT') { writing(n, p, b.width, b.height, k); edges(n, b.width, b.height, k, true); if (soft) p.TextTransparency = r3(1 - (1 - (p.TextTransparency || 0)) * n.opacity); return make('TextLabel', name, p, k); }
      if (!BOXES.has(n.type)) { notes.add(`${name} was left out: ${n.type.toLowerCase().replace(/_/g, ' ')} doesn’t exist in Roblox.`); return null; }
      if (!paint(n, b.width, b.height, p, k)) p.BackgroundTransparency = 1; edges(n, b.width, b.height, k); const back = paints(n.fills).findLast(f => f.type === 'IMAGE');
      const inside = kids(n).map(c => one(c, b)).filter(Boolean), round = k.some(x => x.c === 'UICorner'), scroll = /SCROLLING/.test(n.overflowDirection || '') && !zero, press = !zero && (/(^|[^a-z])(btn|button)([^a-z]|$)/i.test(n.name) || n.interactions?.some(i => i.trigger?.type === 'ON_CLICK'));
      if (n.clipsContent && inside.length) p.ClipsDescendants = true;
      const flow = ['HORIZONTAL', 'VERTICAL'].includes(n.layoutMode) && n.layoutWrap !== 'WRAP' && inside.length > 1 && !kids(n).some(c => c.layoutPositioning === 'ABSOLUTE') && !k.some(x => x.loose) && inside.length === kids(n).length;
      if (flow) { const flat = n.layoutMode === 'HORIZONTAL', far = n.primaryAxisAlignItems || 'MIN', off = n.counterAxisAlignItems || 'MIN', H = { MIN: 'Left', CENTER: 'Center', MAX: 'Right', SPACE_BETWEEN: 'Left', BASELINE: 'Left' }, V = { MIN: 'Top', CENTER: 'Center', MAX: 'Bottom', SPACE_BETWEEN: 'Top', BASELINE: 'Bottom' };
        inside.forEach((x, i) => { x.p.LayoutOrder = i + 1; delete x.p.Position; }); k.push(make('UIListLayout', 'Layout', { FillDirection: flat ? 'Horizontal' : 'Vertical', SortOrder: 'LayoutOrder', Padding: [0, r1(n.itemSpacing || 0)], HorizontalAlignment: H[flat ? far : off], VerticalAlignment: V[flat ? off : far], ...(far === 'SPACE_BETWEEN' && { [flat ? 'HorizontalFlex' : 'VerticalFlex']: 'SpaceBetween' }) }));
        const pad = { PaddingLeft: n.paddingLeft, PaddingRight: n.paddingRight, PaddingTop: n.paddingTop, PaddingBottom: n.paddingBottom }; if (Object.values(pad).some(Boolean)) k.push(make('UIPadding', 'Padding', Object.fromEntries(Object.entries(pad).filter(([, v]) => v).map(([x, v]) => [x, [0, v]])))); }
      let c = 'Frame'; if (scroll) { c = 'ScrollingFrame'; const right = Math.max(b.width, ...kids(n).map(x => x.absoluteBoundingBox ? x.absoluteBoundingBox.x + x.absoluteBoundingBox.width - b.x : 0)), low = Math.max(b.height, ...kids(n).map(x => x.absoluteBoundingBox ? x.absoluteBoundingBox.y + x.absoluteBoundingBox.height - b.y : 0)); Object.assign(p, { CanvasSize: [0, r1(right), 0, r1(low)], ScrollBarThickness: 6, ScrollingDirection: /AND/.test(n.overflowDirection) ? 'XY' : /HOR/.test(n.overflowDirection) ? 'X' : 'Y' }); }
      else if (press) { c = 'TextButton'; Object.assign(p, { Text: '', AutoButtonColor: true }); } else if (inside.length && (soft || (round && n.clipsContent))) { c = 'CanvasGroup'; if (soft) p.GroupTransparency = r3(1 - n.opacity); }
      if (soft && c !== 'CanvasGroup') p.BackgroundTransparency = r3(1 - (1 - (p.BackgroundTransparency || 0)) * n.opacity);
      let ref; const look = back && { ScaleType: { FIT: 'Fit', TILE: 'Tile', STRETCH: 'Stretch' }[back.scaleMode] || 'Crop', ImageTransparency: r3(1 - (back.opacity ?? 1)) }; if (back) { if (c === 'Frame' || c === 'TextButton') { c = c === 'Frame' ? 'ImageLabel' : 'ImageButton'; delete p.Text; ref = back.imageRef; backs.add(ref); Object.assign(p, look); } else if (!flow) { backs.add(back.imageRef); inside.unshift({ ...make('ImageLabel', 'Background', { Size: [1, 0, 1, 0], BackgroundTransparency: 1, BorderSizePixel: 0, ...look }), ref: back.imageRef }); } else notes.add(`The picture behind ${name} couldn’t come along. Put it on a layer of its own in Figma.`); }
      inside.forEach((x, i) => { x.p.ZIndex = i + 1; }); k.forEach(x => { if (x.loose) x.p.ZIndex = inside.length + 1; delete x.loose; }); return { ...make(c, name, p, [...k, ...inside]), ...(ref && { ref }) };
    }
    const tree = one(top, top.absoluteBoundingBox, true); if (!tree) throw plain('There is nothing to see in that frame.'); if (fonts.size) notes.add(`Roblox doesn’t have ${[...fonts].join(', ')}, so Builder Sans is used.`);
    return { tree, pics: [...pics], backs: [...backs], notes: [...notes], count };
  }
  async function toUI({ link, name, fresh }) {
    const f = await frame(link, fresh), { tree, pics, backs, notes, count } = convert(f.top), b = f.top.absoluteBoundingBox; if (pics.length > 60) throw plain(`This frame needs ${pics.length} pictures. That’s a lot of uploads. Pick a smaller part of the design, or flatten its drawings into fewer layers in Figma.`);
    const drawn = pics.length ? await render(f, pics, 2) : new Map(), blobs = [], same = new Map(), at = {}, missing = pics.filter(id => !drawn.has(id));
    if (backs.length) { const { meta } = await ask('figma', `/v1/files/${f.file}/images`, { seconds: 90 }); await Promise.all(backs.map(async ref => { try { const png = await download(meta.images[ref]); if (pictures.kindOf(png) !== 'png') throw 0; drawn.set(ref, png); } catch { notes.push('A picture behind other layers couldn’t come along. Only PNG pictures work there. Put it on a layer of its own in Figma.'); } })); }
    for (const [id, png] of drawn) { const sum = crypto.createHash('sha256').update(png).digest('hex'); if (!same.has(sum)) { const img = pictures.fit(pictures.decode(png)); same.set(sum, blobs.push({ blob: blob(img), width: img.width, height: img.height, name: `${f.top.name} picture ${blobs.length + 1}`.slice(0, 50) })); } at[id] = same.get(sum); }
    const point = n => { if (n.pic || n.ref) { n.i = at[n.pic || n.ref]; delete n.pic; delete n.ref; } n.k.forEach(point); }; point(tree);
    const made = await studio('import_ui', { name: name || f.top.name, from: f.file + ' ' + f.node, width: r1(b.width), height: r1(b.height), tree, images: blobs }, 60 + blobs.length * 10);
    return { ...made, layers: count, pictures: blobs.length, notes: [...notes, ...(missing.length ? [`${missing.length} pictures didn’t arrive from Figma.`] : []), ...Object.values(made.notes || {})] };
  }
  const soundAt = id => { const f = soundFile(id); return f && fs.readFileSync(f); };
  return { has, connect, disconnect, soundAt, tools: { list_voices: listVoices, make_voice: makeVoice, make_sound: makeSound, make_music: makeMusic, sound_to_studio: toStudio, read_figma: readFrame, figma_to_studio: toUI } };
};
