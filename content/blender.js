// The Blender connection. Connect finds Blender on this computer, puts Roshift's small add-on in it and opens it.
// The add-on (roshift_blender.py) then calls this server, so nothing in Blender has to be opened to the network.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { spawn, execFile } = require('child_process');
const HOME = process.env.ROSHIFT_HOME || path.join(os.homedir(), '.roshift'), SETTINGS = path.join(HOME, 'blender.json'), ADDON = path.join(HOME, 'blender', 'roshift_link.py'), FROM = path.join(__dirname, 'roshift_blender.py');
const OLDEST = 3.3, OPENING = +process.env.BLENDER_WAIT || 75000, wait = ms => new Promise(r => setTimeout(r, ms));
const plain = (text, more) => Object.assign(Error(text), { plain: true, ...more });

/* ---- where Blender is ---- */
const dirs = at => { try { return fs.readdirSync(at, { withFileTypes: true }).filter(d => d.isDirectory() || d.isSymbolicLink()).map(d => d.name); } catch { return []; } };
const ask = (cmd, args, ms = 8000) => new Promise(done => execFile(cmd, args, { timeout: ms, windowsHide: true }, (e, out) => done(e ? '' : String(out))));
const versionIn = folder => dirs(folder).filter(n => /^\d+\.\d+$/.test(n)).sort((a, b) => b - a)[0]; // Blender keeps its own files in a folder named after its version
async function look(exe, kept) { // kept: where that folder is
  if (!exe || !fs.existsSync(exe)) return null;
  const version = versionIn(kept) || /Blender (\d+\.\d+)/.exec(await ask(exe, ['--version'], 20000))?.[1]; return version ? { exe, version } : null;
}
async function find() { // the newest Blender on this computer
  const at = new Set(), home = os.homedir(), found = [];
  if (process.env.ROSHIFT_BLENDER) return look(process.env.ROSHIFT_BLENDER, '');
  if (process.platform === 'darwin') {
    for (const folder of ['/Applications', path.join(home, 'Applications')]) for (const n of dirs(folder)) { if (/^blender.*\.app$/i.test(n)) at.add(path.join(folder, n)); else if (/^blender/i.test(n)) for (const m of dirs(path.join(folder, n))) if (/^blender.*\.app$/i.test(m)) at.add(path.join(folder, n, m)); }
    at.add(path.join(home, 'Library/Application Support/Steam/steamapps/common/Blender/Blender.app'));
    for (const line of (await ask('/usr/bin/mdfind', ['kMDItemCFBundleIdentifier == "org.blenderfoundation.blender"'])).split('\n')) if (/\.app$/.test(line) && !/^\/Volumes\/|\/\.Trash\//.test(line)) at.add(line); // not the one inside the opened download
    for (const app of at) { const b = await look(path.join(app, 'Contents/MacOS/Blender'), path.join(app, 'Contents/Resources')); if (b) found.push({ ...b, app }); }
  } else if (process.platform === 'win32') {
    for (const base of new Set([process.env.ProgramFiles, process.env.ProgramW6432, process.env['ProgramFiles(x86)']])) if (base) { for (const n of dirs(path.join(base, 'Blender Foundation'))) at.add(path.join(base, 'Blender Foundation', n, 'blender.exe')); at.add(path.join(base, 'Steam/steamapps/common/Blender/blender.exe')); }
    const open = /"([^"]+?blender[^"\\]*\.exe)"/i.exec(await ask('reg', ['query', 'HKCR\\blendfile\\shell\\open\\command', '/ve']))?.[1]; if (open) at.add(path.join(path.dirname(open), 'blender.exe')); // what opens .blend files
    for (const line of (await ask('where', ['blender'])).split(/\r?\n/)) if (/\.exe$/i.test(line)) at.add(line.trim());
    for (const exe of at) { const b = await look(exe, path.dirname(exe)); if (b) { const quiet = path.join(path.dirname(exe), 'blender-launcher.exe'); found.push({ ...b, exe: fs.existsSync(quiet) ? quiet : exe }); } } // the launcher opens it without a black window
  } else {
    for (const line of (await ask('which', ['-a', 'blender'])).split('\n')) if (line) at.add(line);
    for (const folder of ['/opt', home]) for (const n of dirs(folder)) if (/^blender/i.test(n)) at.add(path.join(folder, n, 'blender'));
    for (const exe of at) { const b = await look(exe, path.dirname(exe)); if (b) found.push(b); }
  }
  return found.sort((a, b) => b.version - a.version)[0] || null;
}
function folders() { // Blender's folder for your own things. It has one folder in it for each version
  if (process.env.BLENDER_USER_RESOURCES) return [process.env.BLENDER_USER_RESOURCES];
  const base = process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Application Support/Blender') : process.platform === 'win32' ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData/Roaming'), 'Blender Foundation/Blender') : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'blender');
  return dirs(base).filter(n => /^\d+\.\d+$/.test(n)).map(n => path.join(base, n)).concat(base);
}
const startup = folder => path.join(folder, 'scripts', 'startup', 'roshift_link.py');
function put(file) { const now = fs.readFileSync(FROM); try { if (fs.readFileSync(file).equals(now)) return; } catch {} fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, now); }

const remove = () => { for (const f of folders()) fs.rmSync(startup(f), { force: true }); }; // when Roshift is deleted
module.exports = ({ port, hold, tell, send }) => {
  let conf = {}; try { conf = JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch {}
  if (typeof conf.key !== 'string' || conf.key.length < 40) conf = { key: crypto.randomBytes(32).toString('hex'), on: false };
  const save = () => { fs.mkdirSync(HOME, { recursive: true }); const tmp = SETTINGS + '.new'; fs.writeFileSync(tmp, JSON.stringify({ ...conf, port }), { mode: 0o600 }); fs.renameSync(tmp, SETTINGS); };
  if (conf.on) try { save(); if (fs.existsSync(ADDON)) put(ADDON); for (const f of folders()) if (fs.existsSync(startup(f))) put(startup(f)); } catch {} // a newer add-on is used from the next time Blender opens

  /* ---- the Blender window that is connected ---- */
  const peers = new Map(), calls = new Map(); let opening = null;
  const runs = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }, busy = p => [...calls.values()].some(c => c.peer === p);
  const online = p => runs(p.pid) && (p.held || busy(p) || Date.now() - p.seen < hold + 10000); // a big job can keep Blender from calling for a while
  const peer = () => [...peers.values()].filter(online).sort((a, b) => b.since - a.since)[0], connected = () => !!conf.on && !!peer();
  const sign = (kind, nonce, body) => crypto.createHmac('sha256', conf.key).update(`${kind}\n${nonce}\n`).update(body).digest('hex');
  const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(b); return a.length === b.length && crypto.timingSafeEqual(a, b); };
  const reply = (res, nonce, data) => { const body = JSON.stringify(data); send(res, 200, body, undefined, { 'X-Roshift-Sign': sign('reply', nonce, body) }); }; // so Blender knows it is really Roshift
  function release(p) {
    const held = p.held; if (!held) return; p.held = null; clearTimeout(p.timer); p.seen = Date.now(); const mine = conf.on && p === peer();
    reply(held.res, held.nonce, { calls: mine ? p.queue.splice(0).map(c => ({ call: c.id, tool: c.tool, args: c.args })) : [], paused: !conf.on });
  }
  function drop(p) { peers.delete(p.id); if (p.held) release(p); for (const c of [...calls.values()]) if (c.peer === p) c.fail(Error('Blender was closed before it finished.')); tell(); }
  setInterval(() => { for (const p of peers.values()) if (!online(p)) drop(p); }, 1000).unref();

  function hear(at, req, raw, res) { // a message from the add-on. Only one that knows the key counts
    const nonce = String(req.headers['x-roshift-nonce'] || ''); if (nonce.length < 16 || nonce.length > 80 || !same(req.headers['x-roshift-sign'] || '', sign(at, nonce, raw))) return send(res, 403, { error: 'Not allowed.' });
    const body = JSON.parse(raw.toString('utf8')); if (typeof body.id !== 'string' || body.id.length > 64) return send(res, 400, { error: 'No id.' });
    if (at === '/blender/poll') {
      let p = peers.get(body.id); if (!p) { if (!(body.pid > 0)) return send(res, 400, { error: 'No program.' }); p = { id: body.id, pid: body.pid, since: Date.now(), queue: [] }; peers.set(p.id, p); if (conf.on) console.log(`Blender connected: ${body.version}`); }
      if (p.held) release(p); Object.assign(p, { held: { res, nonce }, seen: Date.now(), info: { version: String(body.version || '').slice(0, 40), file: String(body.file || '').slice(0, 200) } });
      res.on('close', () => { if (p.held?.res === res) { p.held = null; clearTimeout(p.timer); p.seen = Date.now(); } });
      if (p.queue.length || body.fresh || !conf.on) release(p); else p.timer = setTimeout(() => release(p), hold);
      return tell();
    }
    if (at === '/blender/bye') { const p = peers.get(body.id); if (p) drop(p); return reply(res, nonce, {}); }
    if (at === '/blender/result') { const c = calls.get(body.call); if (c?.peer.id === body.id) { c.peer.seen = Date.now(); body.ok ? c.done(body.result ?? {}) : c.fail(Error(String(body.error || 'Blender couldn’t do that.').slice(0, 6000))); } return reply(res, nonce, {}); }
    send(res, 404, { error: 'Nothing here.' });
  }
  function use(tool, args, seconds = 60) {
    if (!connected()) return Promise.reject(Error('Blender isn’t connected. Use connect_blender first.'));
    const p = peer(); return new Promise((done, stop) => {
      const c = { id: crypto.randomUUID(), tool, args, peer: p }, end = f => x => { clearTimeout(timer); calls.delete(c.id); const i = p.queue.indexOf(c); if (i >= 0) p.queue.splice(i, 1); f(x); };
      const timer = setTimeout(() => c.fail(Error(`Blender took longer than ${seconds} seconds. If a window or menu is open in Blender, close it and try again.`)), seconds * 1000);
      c.done = end(done); c.fail = end(stop); calls.set(c.id, c); p.queue.push(c); release(p);
    });
  }

  const stay = version => { try { const base = folders().at(-1), v = /^\d+\.\d+/.exec(version)?.[0]; if (v) put(startup(process.env.BLENDER_USER_RESOURCES ? base : path.join(base, v))); } catch {} }; // so it also connects when you open Blender yourself
  async function open() {
    conf.on = true; save();
    for (let i = 0; i < 25; i++) { if (connected()) { stay(peer().info.version); return state(); } await wait(100); } // it may be open already, waiting for this
    const b = await find();
    if (!b) { conf.on = false; save(); throw plain('Blender isn’t on this computer yet. It’s free: get it from blender.org/download, then press Connect again.', { missing: true }); }
    if (b.version < OLDEST) { conf.on = false; save(); throw plain(`Your Blender is version ${b.version}. Roshift needs ${OLDEST} or newer. Update it at blender.org/download, then press Connect again.`, { missing: true }); }
    put(ADDON); stay(b.version);
    const args = ['--python', ADDON], child = b.app ? spawn('/usr/bin/open', ['-n', '-a', b.app, '--args', ...args], { stdio: 'ignore', detached: true }) : spawn(b.exe, args, { stdio: 'ignore', detached: true, cwd: os.homedir(), env: { ...process.env, ROSHIFT_HOME: HOME } });
    let failed; child.on('error', () => { failed = 'Blender couldn’t be opened.'; }); child.on('exit', code => { if (code !== 0) failed = 'Blender closed again while it was opening.'; }); child.unref();
    for (const end = Date.now() + OPENING; Date.now() < end;) { if (connected()) return state(); if (failed) throw plain(failed + ' Open it yourself, then press Connect again.'); if (!conf.on) throw plain('You disconnected Blender.'); await wait(200); }
    throw plain('Blender opened but didn’t answer. If it’s showing a message, close that, then press Connect again.');
  }
  const connect = () => opening ||= open().finally(() => { opening = null; tell(); });
  function disconnect() {
    conf.on = false; save(); for (const p of peers.values()) { release(p); } for (const c of [...calls.values()]) c.fail(Error('Blender was disconnected.'));
    for (const f of folders()) try { fs.rmSync(startup(f), { force: true }); } catch {} tell(); return state();
  }
  const state = () => ({ blender: connected(), blenderVersion: connected() ? peer().info.version : '' });
  return { hear, use, connect, disconnect, state, connected, remove };
};
module.exports.find = find;
