// vfx-gen: makes whole visual effects. The AI writes the design (colours, pictures, shapes, layers, timing), this checks it, paints and models everything,
// uploads it to the person's Roblox account, lets the plugin build it in Studio, and only says it's there when Studio has counted and checked it.
// Nothing here is a ready effect: without a design from the AI nothing comes out. Every effect is kept in ~/.roshift/vfx, so it can be changed and a step that failed can be tried again.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { compile, change } = require('./vfx/design.js'), { start, png } = require('./vfx/worker.js'), { decode } = require('./pictures.js');
const sha = x => crypto.createHash('sha1').update(typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x)).digest('hex'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), wait = ms => new Promise(r => setTimeout(r, ms)), read = f => fs.readFileSync(path.join(__dirname, 'vfx', f), 'utf8');
const STEPS = [['make', 'Paint and model'], ['upload', 'Upload to Roblox'], ['build', 'Build in Studio'], ['film', 'Play in Studio']];
const WHITE = '#white', short = t => String(t).split('\nstack traceback')[0].slice(0, 300);

module.exports = ({ ask, peer, connected, current, keep, blob, movie, frames: FRAMES, home, reopen }) => {
  const DIR = path.join(home, 'vfx'), FILES = path.join(DIR, 'files'), jobs = new Map(); // jobs: what is being made right now
  const clean = n => String(n || '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 50), idOf = n => clean(n).toLowerCase().replace(/ /g, '-'), fileOf = id => path.join(DIR, id + '.json');
  const load = name => { try { return JSON.parse(fs.readFileSync(fileOf(idOf(name)), 'utf8')); } catch { return null; } }, save = p => { fs.mkdirSync(DIR, { recursive: true }); const f = fileOf(p.id); fs.writeFileSync(f + '.new', JSON.stringify(p)); fs.renameSync(f + '.new', f); };
  const all = () => { try { return fs.readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => load(f.slice(0, -5))).filter(Boolean).sort((a, b) => b.at - a.at); } catch { return []; } };
  const need = name => { const p = load(name); if (p) return p; const l = all().slice(0, 12).map(x => x.name); throw Error(`There is no effect called ${name}. ${l.length ? 'You have: ' + l.join(', ') + '.' : 'Make one first with action create.'}`); };
  const place = () => String(peer('Edit')?.info.placeId || 0), mark = (p, step, state, note) => { p.steps[step] = { state, ...(note && { note }) }; p.at = Date.now(); save(p); };
  const words = plan => Object.fromEntries(Object.entries(plan.items.reduce((m, i) => (m[i.class] = (m[i.class] || 0) + 1, m), {})));

  /* ---- the steps. Each one can be done again on its own ---- */
  const files = plan => Object.fromEntries([...Object.entries(plan.pictures).map(([k, v]) => [k, sha({ v, by: 1 }) + '.png']), ...Object.entries(plan.shapes).map(([k, v]) => ['#' + k, sha({ v, by: 1 }) + '.mesh'])]);
  async function make(p, job) {
    const plan = compile(p.design), f = files(plan), dir = path.join(FILES, p.id); mark(p, 'make', 'working'); const r = await start({ plan, dir, files: f }, t => { job.now = t; }); if (r.problems.length) throw bad(r.problems);
    for (const i of plan.items) if (i.shape) { const s = r.sizes[i.shape].size; i.size = (typeof i.size === 'number' ? s.map(x => x * i.size) : i.size).map(x => +Math.max(.01, x).toFixed(3)); } Object.assign(p, { plan, files: f, moments: r.moments, made: r.made, camera: r.camera }); mark(p, 'make', 'done');
    const old = new Set(Object.values(f).concat('preview.png', 'sheet.png')); for (const x of fs.readdirSync(dir)) if (!old.has(x) && Date.now() - fs.statSync(path.join(dir, x)).mtimeMs > 7 * 864e5) fs.rmSync(path.join(dir, x), { force: true }); // pictures of older versions
  }
  async function upload(p, job) { // every picture and shape once for each place. What is already there isn't sent again
    const ups = (p.uploads ||= {})[place()] ||= {}, dir = path.join(FILES, p.id), glow = p.plan.items.some(i => i.glow > 0), list = [...Object.entries(p.files), ...(glow ? [[WHITE, WHITE]] : [])].filter(([, f]) => !ups[f]); mark(p, 'upload', 'working'); let n = 0;
    const one = async ([name, f]) => {
      const title = `${p.name} ${name.replace('#', '')}`.slice(0, 50); for (let round = 0; ; round++) {
        let uri, why; if (f.endsWith('.mesh')) { const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), r = await ask('Edit', 'upload_mesh', { name: title, blob: blob({ v: m.v, f: m.f, n: m.n, fn: m.fn, uv: m.uv, fuv: m.fuv }), vertices: m.v.length, triangles: m.f.length, normals: m.n.length, spots: m.uv.length }, 180); uri = r.uri; why = r.error; }
        else { const img = f === WHITE ? { width: 64, height: 64, data: Buffer.alloc(64 * 64 * 4, 255) } : decode(fs.readFileSync(path.join(dir, f))), r = (await ask('Edit', 'upload_image', { images: [{ from: name, name: title, width: img.width, height: img.height, blob: blob(img) }] }, 180)).images[name]; if (typeof r === 'string') uri = r; else why = r?.error; }
        if (uri && /^rbx\w+:\/\/./.test(uri)) { ups[f] = uri; n++; job.now = `Uploaded ${n} of ${list.length}`; save(p); return; }
        if (round < 3 && /RateLimit|too many|try again later|429|timed? ?out/i.test(why || '')) { job.now = 'Roblox wants a short break'; await wait(4000 * (round + 1)); continue; } throw Error(`${name.replace('#', '')} couldn’t be uploaded. ${why || 'Roblox gave no address back.'}`);
      }
    };
    const todo = [...list]; let first; await Promise.all([0, 1, 2].map(async () => { while (todo.length && !first) try { await one(todo.shift()); } catch (e) { first ||= e; } })); if (first) throw first; mark(p, 'upload', 'done', `${list.length} new, ${Object.keys(p.files).length + (glow ? 1 : 0) - list.length} were already there`);
  }
  const ready = p => { const ups = p.uploads[place()]; return p.plan.items.map(({ picture, shape, ...i }) => ({ ...i, ...(picture && { texture: ups[p.files[picture]] }), ...(shape && { mesh: ups[p.files['#' + shape]] }), ...(i.glow > 0 && { white: ups[WHITE] }) })); };
  function difference(was, now) { // what has to change in Studio, so everything else stays like the person left it
    const old = new Map(was.map(i => [i.name, i])), add = [], alter = [], fresh = new Set(), PAIRS = [['at', 'to', 'turn', 'bend'], ['texture', 'glow', 'white']], HARD = ['class', 'on', 'stage', 'mesh', 'white']; for (const i of [...now.filter(i => !i.on), ...now.filter(i => i.on)]) { // what rides on a shape goes with it when the shape is made new
      const o = old.get(i.name); old.delete(i.name); if (!o) { add.push(i); continue; } if (HARD.some(k => !same(o[k], i[k])) || fresh.has(i.on) || !o.from !== !i.from || Object.keys(o.props).some(k => !(k in i.props))) { add.push(i); fresh.add(i.name); continue; }
      const c = {}; for (const k of new Set([...Object.keys(o), ...Object.keys(i)])) if (k !== 'props' && !same(o[k], i[k])) c[k] = i[k] ?? false; for (const g of PAIRS) if (g.some(k => k in c)) for (const k of g) if (i[k] != null) c[k] = i[k]; const props = Object.fromEntries(Object.entries(i.props).filter(([k, v]) => !same(o.props[k], v))); if (Object.keys(props).length) c.props = props; if (Object.keys(c).length) alter.push({ name: i.name, ...c });
    } return { add, change: alter, remove: [...old.keys()] };
  }
  async function build(p, job) {
    mark(p, 'build', 'working'); job.now = 'Building it in Studio'; const items = ready(p), { length, loop, tail, travel, shake, curves } = p.plan, settings = { length, loop, tail, travel: travel || false, shake: shake || false }, was = p.built?.place === place() && !p.whole ? p.built : null, base = { id: p.id, name: p.name, position: p.position, move: p.move, settings, count: items.length, player: read('VfxPlayer.luau'), client: read('VfxClient.client.luau') };
    const whole = { ...base, whole: true, add: items, change: [], remove: [], curves }; let sent = whole; if (was) { const now = {}; for (const k of new Set([...Object.keys(was.curves), ...Object.keys(curves)])) if (!same(was.curves[k], curves[k])) now[k] = curves[k] || false; sent = { ...base, ...difference(was.items, items), curves: now, settings: Object.fromEntries(Object.entries(settings).filter(([k, v]) => !same(was.settings?.[k], v))) }; }
    let r = await ask('Edit', 'import_vfx', sent, 180); if (r.missing) r = await ask('Edit', 'import_vfx', sent = whole, 180); // somebody deleted it in Studio, so it's built new
    if (r.objects !== items.length || r.broken?.length) throw Error(`Studio built ${r.objects ?? 0} of ${items.length} objects. ${(r.broken || []).slice(0, 5).join('. ')}`);
    Object.assign(p, { built: { place: place(), items, curves, settings }, whole: false, move: false, studio: { template: r.template, placed: r.placed, objects: r.objects, instances: r.instances, notes: r.notes || [], ...(!sent.whole && { changed_only: { added: sent.add.length, changed: sent.change.length, removed: sent.remove.length } }) } }); mark(p, 'build', 'done');
  }
  async function film(p, job) { // a look at the real thing. If Studio can't take pictures, the effect is still there
    mark(p, 'film', 'working'); job.now = 'Playing it in Studio'; try { job.film = await shoot(p, {}); mark(p, 'film', 'done'); } catch (e) { mark(p, 'film', 'skipped', short(e.message)); }
  }
  async function shoot(p, { seconds }) {
    const long = Math.min(12, seconds || p.plan.length + (p.plan.loop ? Math.min(1, p.plan.tail) : 0) + .2), r = await ask('Edit', 'play_vfx', { name: p.name, id: p.id, seconds: long, stop: p.plan.loop ? Math.max(.5, long - p.plan.tail) : undefined, fps: Math.min(10, Math.max(4, 40 / long)), ...p.camera }, 150); if (!r.pictures?.length) throw Error('Studio played it, but no picture came back.');
    const shots = r.pictures.sort((a, b) => a.at - b.at), some = [...new Set([0, .1, .2, .35, .55, .8].map(k => Math.round(k * (shots.length - 1))))]; return { media: keep(movie(shots).png, { type: 'recording' }), frames: some.map(i => shots[i].png), seconds: r.seconds, emitted: r.emitted };
  }
  const bad = list => Object.assign(Error(`The design needs ${list.length === 1 ? 'a fix' : list.length + ' fixes'} before anything is made:\n- ${list.join('\n- ')}`), { design: true });

  function run(p, from = 'make') { // goes through the steps and keeps going when nobody waits
    const busy = jobs.get(p.id); if (busy && !busy.over) throw Error(`${p.name} is still being made (${busy.now}). Ask with action status.`);
    const job = { now: 'Starting', at: Date.now(), over: false }; jobs.set(p.id, job); const todo = STEPS.slice(STEPS.findIndex(s => s[0] === from)).map(s => s[0]); for (const s of todo) p.steps[s] = { state: 'waiting' }; save(p);
    job.done = (async () => { let step; try { for (step of todo) { if (step === 'upload') { if (!connected()) { job.waits = 'Roblox Studio isn’t connected. Open Studio with the Roshift plugin, then use action retry.'; return; } if (!current()) { job.waits = reopen; return; } } await { make, upload, build, film }[step](p, job); } } catch (e) { job.error = { step, message: e.message, design: e.design }; mark(p, step, 'failed', short(e.message)); } finally { job.over = true; job.took = Math.round((Date.now() - job.at) / 1000); } })(); return job;
  }
  function tell(p, job, { fresh } = {}) { // what the AI gets to know, and nothing that isn't true
    const inside = p.steps.build?.state === 'done' && p.steps.upload?.state === 'done', steps = Object.fromEntries(STEPS.map(([k, label]) => [label, p.steps[k]?.note ? `${p.steps[k].state}: ${p.steps[k].note}` : p.steps[k]?.state || 'waiting'])), dir = path.join(FILES, p.id), out = { name: p.name, status: job && !job.over ? 'working' : inside ? 'done' : p.steps.make?.state === 'done' && !job?.error ? 'waiting for Studio' : 'failed', in_studio: inside, steps };
    if (job && !job.over) return { ...out, now: job.now, next: 'It goes on by itself. Ask again with action status. Don’t say it’s in Studio yet.' };
    if (p.steps.make?.state === 'done') { const n = p.plan.numbers; Object.assign(out, { made: { pictures: n.pictures, shapes: n.shapes, layers: n.layers, particles_at_once: n.particles, seconds: p.plan.length, goes_on: p.plan.loop || undefined }, layers: [...new Set(p.plan.items.map(i => i.layer))] }); if (p.plan.better.length) out.could_be_better = p.plan.better; }
    if (inside) Object.assign(out, { studio: { ...p.studio, notes: p.studio.notes.length ? p.studio.notes : undefined }, kinds: words(p.plan), use: `require(ReplicatedStorage.VFX.VfxPlayer).play("${p.name}", position) in a Script or LocalScript. The copy in the Workspace plays by itself in a playtest: its attribute AutoPlay is Loop, Once or Off.` }); else if (job?.waits) out.next = job.waits;
    const media = [], frames = []; if (fresh && p.steps.make?.state === 'done') { media.push(keep(fs.readFileSync(path.join(dir, 'preview.png')), { type: 'effect' })); frames.push(fs.readFileSync(path.join(dir, 'sheet.png'))); out.picture = `The first picture is Roshift’s own preview, not Studio: nine moments at ${p.moments.join(', ')} seconds.`; if (job?.film) { media.push(job.film.media); frames.push(...job.film.frames); out.picture += ` The ${job.film.frames.length} after it are from the real Studio.`; } else if (inside && p.steps.film?.state === 'skipped') out.picture += ` Studio couldn’t film it (${p.steps.film.note}), so how it looks in Studio wasn’t seen.`; out.look = 'Look at the pictures like an art director. Is there a clear build-up, a strong hit, depth and a soft ending? If something is weak, fix it with action edit.'; }
    return { ...out, ...(media.length && { media }), ...(frames.length && { [FRAMES]: frames }) };
  }
  async function finish(p, job, seconds = 100) { await Promise.race([job.done, wait(seconds * 1000)]); if (job.over && job.error) { const { step, message, design } = job.error; if (design) throw Error(message); throw Error(`${p.name} isn’t finished in Studio. The step “${STEPS.find(s => s[0] === step)[1]}” failed: ${design ? message : short(message)} What was already made is saved. Fix the cause, then use action retry.`); } return tell(p, job, { fresh: true }); }
  const parse = (x, what) => { if (typeof x !== 'string') return x; try { return JSON.parse(x); } catch { throw Error(`${what} has to be an object, and this text isn’t valid JSON.`); } };

  const ACT = {
    async create({ name, design, position }) {
      if (!clean(name)) throw Error('Give the effect a name.'); if (!design) throw Error('Send your design. Read the guide vfx first: it explains colours, brushes, shapes, layers and timing. You design the effect yourself.'); design = parse(design, 'design'); const plan = compile(design); if (plan.problems.length) throw bad(plan.problems);
      const was = load(name), p = { ...(was || {}), id: idOf(name), name: was?.name || clean(name), design, position: position || was?.position, move: !!position, steps: {}, whole: true, versions: (was?.versions || 0) + 1, made_at: was?.made_at || Date.now() }; return finish(p, run(p));
    },
    async edit({ name, changes, position }) {
      const p = need(name); if (!changes && position) { p.position = position; p.move = true; return finish(p, run(p, p.steps.build?.state === 'done' ? 'build' : 'make')); } if (!changes) throw Error('Send changes: only what has to be different, like { layers: { "ground wave": { props: { … } } } }. Read the effect with action read first.'); const { design, done } = change(p.design, parse(changes, 'changes')); if (!done.length) throw Error('Nothing in changes is part of an effect. Use colors, pictures, shapes, layers, boost, shake or travel.'); const plan = compile(design); if (plan.problems.length) throw bad(plan.problems);
      const busy = jobs.get(p.id); if (busy && !busy.over) throw Error(`${p.name} is still being made (${busy.now}). Ask with action status.`); if (position) { p.position = position; p.move = true; } p.before = p.design; p.design = design; p.versions++; const r = await finish(p, run(p)); return { ...r, did: done };
    },
    async retry({ name }) { const p = need(name), at = STEPS.map(s => s[0]).find(s => !['done', 'skipped'].includes(p.steps[s]?.state)) || 'build'; if (at === 'build' && p.steps.build?.state === 'done') p.whole = true; return finish(p, run(p, at === 'film' ? 'build' : at)); },
    async status({ name }) { const p = need(name), job = jobs.get(p.id); if (job && !job.over) { await Promise.race([job.done, wait(45000)]); if (job.over) return finish(need(name), job); } return tell(job ? need(name) : p, job); },
    read: async ({ name }) => { const p = need(name); return { name: p.name, design: p.design, in_studio: p.steps.build?.state === 'done' }; },
    list: async () => ({ effects: all().slice(0, 40).map(p => ({ name: p.name, idea: p.design.idea, in_studio: p.steps.build?.state === 'done', layers: p.plan?.numbers.layers })) }),
    async play({ name, seconds }) { const p = need(name); studio(p); const f = await shoot(p, { seconds }); return { name: p.name, played: true, seconds: f.seconds, particles_emitted: f.emitted, media: [f.media], [FRAMES]: f.frames }; },
    async export({ name }) { const p = need(name); studio(p); const r = await ask('Edit', 'export_vfx', { name: p.name, id: p.id }, 300); if (!r.saved) return { saved: false, note: 'The person closed the save window, so there is no file.' }; return { saved: true, note: 'The person chose where to save it. The .rbxm file holds the whole effect with its player, and can be dragged into any place of the same account.' }; },
  };
  const studio = p => { if (!connected()) throw Error('Roblox Studio isn’t connected. Open Studio with the Roshift plugin and press Connect.'); if (!current()) throw Error(reopen); if (p.steps.build?.state !== 'done') throw Error(`${p.name} isn’t in Studio yet. Use action retry.`); };
  return { run: async ({ action, ...a }) => { const f = ACT[action]; if (action !== 'list' && !a.name) throw Error('name is missing: which effect?'); return f(a); }, compile, all, get: name => { const p = load(name); return p && { ...p, dir: path.join(FILES, p.id), inside: p.steps.build?.state === 'done' && p.steps.upload?.state === 'done', here: p.built?.place === place(), busy: !!jobs.get(p.id) && !jobs.get(p.id).over }; } };
};
