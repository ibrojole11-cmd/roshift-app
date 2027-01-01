// Does the heavy part beside the app, so nothing hangs: paints the pictures, models the shapes and films the preview. Everything lands in files, so what is there is never made twice
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { paint } = require('./paint.js'), { shape } = require('./shapes.js'), { scene, stage } = require('./preview.js'), { player } = require('./body.js'), { PNG, chunk, decode, movie } = require('../pictures.js');
function png(w, h, data, level = 6) { const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([PNG, chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level })), chunk('IEND', Buffer.alloc(0))]); }
const save = (file, data) => { fs.writeFileSync(file + '.new', data); fs.renameSync(file + '.new', file); };

function work({ plan, dir, files, film = true }, say) {
  const pictures = {}, shapes = {}, problems = [], made = { pictures: 0, shapes: 0 }; fs.mkdirSync(dir, { recursive: true });
  const P = Object.entries(plan.pictures), S = Object.entries(plan.shapes); say(`Painting ${P.length} picture${P.length === 1 ? '' : 's'}`);
  for (const [name, p] of P) {
    const file = path.join(dir, files[name]); let img = null; if (fs.existsSync(file)) try { img = decode(fs.readFileSync(file)); } catch {} // a broken file is simply painted again
    if (!img) { say(`Painting ${name}`); try { img = paint(p, p.shades); } catch (e) { problems.push(`picture ${name}: ${e.message}`); continue; } made.pictures++; save(file, png(img.width, img.height, img.data)); }
    let sum = 0; for (let i = 3; i < img.data.length; i += 4) sum += img.data[i]; const cover = sum / 255 / (img.width * img.height);
    if (cover < .002) problems.push(`picture ${name}: almost nothing can be seen on it. Make the brushes bigger, thicker or stronger`); else if (cover > .97 && !p.tile) problems.push(`picture ${name}: it’s completely filled, so it would look like a square. Leave the edges free, or add the fade brush`);
    pictures[name] = { ...img, grid: Math.sqrt(p.frames) };
  }
  for (const [name, s] of S) { say(`Modelling ${name}`); const file = path.join(dir, files['#' + name]); try { if (fs.existsSync(file)) { shapes[name] = JSON.parse(fs.readFileSync(file, 'utf8')); continue; } } catch {} try { const m = shape(s); made.shapes++; save(file, JSON.stringify(m)); shapes[name] = m; } catch (e) { problems.push(`shape ${name}: ${e.message}`); } }
  if (problems.length) return { problems };
  const sizes = Object.fromEntries(Object.entries(shapes).map(([k, m]) => [k, { size: m.size, triangles: m.f.length }])); for (const i of plan.items) if (i.shape) { const s = shapes[i.shape].size; i.size = typeof i.size === 'number' ? s.map(x => x * i.size) : i.size; }
  if (!film) return { problems, sizes, made };
  say('Filming the preview'); const long = plan.length + plan.tail, fps = Math.min(15, 75 / long), n = Math.max(6, Math.round(long * fps)), draw = scene(plan, pictures, shapes), shots = [], W = 480, H = 320; for (let i = 0; i < n; i++) shots.push({ at: i / fps, data: draw(i / fps) });
  /* the sheet for the AI: nine moments. More of them in the busy beginning */
  const fly = plan.travel, hit = fly ? fly.start + fly.time : Math.min(...plan.items.filter(i => i.stage === 'main').map(i => i.start), long * .3), rest = k => hit + (long - hit) * k, moments = fly ? [fly.start * .7, fly.start + fly.time * .5, hit - fly.time * .08, hit + .04, hit + .1, hit + .22, rest(.3), rest(.55), rest(.8)] : [hit * .6, hit + .04, hit + .1, hit + .2, hit + .4, rest(.3), rest(.45), rest(.65), rest(.85)], sheet = Buffer.alloc(W * 3 * H * 3 * 4), near = fly && scene(plan, pictures, shapes, { end: true }); moments.forEach((t, i) => { const d = (near && t > hit ? near : draw)(t); for (let y = 0; y < H; y++) d.copy(sheet, ((Math.floor(i / 3) * H + y) * W * 3 + i % 3 * W) * 4, y * W * 4, (y + 1) * W * 4); });
  save(path.join(dir, 'preview.png'), movie(shots.map(s => ({ at: s.at, png: png(W, H, s.data, 4) }))).png); save(path.join(dir, 'sheet.png'), png(W * 3, H * 3, sheet)); return { problems, sizes, made, camera: { eye: draw.look.map((l, i) => +(l + (draw.eye[i] - l) * .72).toFixed(2)), look: draw.look }, moments: moments.map(t => +t.toFixed(2)) };
}

/* a character that does a move while its effects play. Everything was made before, so this only films it: a square for the chat and nine moments for the AI */
function perform({ casts, keyframes, seconds, dir }, say) {
  const list = casts.map(c => ({ ...c, pictures: Object.fromEntries(Object.entries(c.plan.pictures).map(([k, p]) => [k, { ...decode(fs.readFileSync(path.join(c.dir, c.files[k]))), grid: Math.sqrt(p.frames) }])), shapes: Object.fromEntries(Object.keys(c.plan.shapes).map(k => [k, JSON.parse(fs.readFileSync(path.join(c.dir, c.files['#' + k]), 'utf8'))])) }));
  const move = player({ keyframes, seconds }), ends = list.map(c => c.plan.loop ? (c.until ?? seconds) + c.plan.tail : c.start + c.plan.length + c.plan.tail), long = Math.min(10, Math.max(seconds + .25, ...ends)), fps = Math.min(20, 72 / long), n = Math.ceil(long * fps), size = 480, draw = stage(list, move, { size, seconds }), shots = []; say('Filming the character with its effects');
  for (let i = 0; i < n; i++) { shots.push({ at: i / fps, png: png(size, size, draw(i / fps), 6) }); if (i % 12 === 0) say(`Filming, ${Math.round(i / n * 100)}%`); }
  const moments = [0]; for (const s of [...new Set(list.map(c => c.start))].sort((a, b) => a - b).slice(0, 3)) moments.push(s + .07, s + .25); moments.push(long * .92); while (moments.length < 9) { moments.sort((a, b) => a - b); let at = 1; for (let i = 2; i < moments.length; i++) if (moments[i] - moments[i - 1] > moments[at] - moments[at - 1]) at = i; moments.push((moments[at] + moments[at - 1]) / 2); } moments.sort((a, b) => a - b);
  const sheet = Buffer.alloc(size * 3 * size * 3 * 4); moments.forEach((t, i) => { const d = draw(t); for (let y = 0; y < size; y++) d.copy(sheet, ((Math.floor(i / 3) * size + y) * size * 3 + i % 3 * size) * 4, y * size * 4, (y + 1) * size * 4); });
  fs.mkdirSync(dir, { recursive: true }); save(path.join(dir, 'preview.png'), movie(shots).png); save(path.join(dir, 'sheet.png'), png(size * 3, size * 3, sheet)); return { moments: moments.map(t => +t.toFixed(2)), long: +long.toFixed(2), camera: { eye: draw.eye, look: draw.look } };
}
const threads = (() => { try { return require('worker_threads'); } catch { return null; } })();
if (threads && !threads.isMainThread && threads.workerData?.vfx) { try { threads.parentPort.postMessage({ done: (threads.workerData.vfx.casts ? perform : work)(threads.workerData.vfx, t => threads.parentPort.postMessage({ say: t })) }); } catch (e) { threads.parentPort.postMessage({ error: e.message }); } }
function start(job, say = () => {}) { // beside the app when that works, otherwise right here
  return new Promise((done, stop) => {
    let heard = false; const here = () => { try { done((job.casts ? perform : work)(job, say)); } catch (e) { stop(e); } }; let w; try { w = new threads.Worker(__filename, { workerData: { vfx: job } }); } catch { return setImmediate(here); }
    const late = setTimeout(() => { w.terminate(); stop(Error('Painting took longer than 5 minutes. Use smaller pictures, fewer frames or fewer brushes.')); }, 3e5);
    w.on('message', m => { heard = true; if (m.say) return say(m.say); clearTimeout(late); if (m.error) stop(Error(m.error)); else done(m.done); }); w.on('error', e => { clearTimeout(late); if (heard) stop(e); else here(); }); w.on('exit', () => clearTimeout(late));
  });
}
module.exports = { start, work, png };
