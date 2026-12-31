// Automatic updates. The app is two parts: this shell (the window) and the content (everything you see and the server behind it).
// New content is downloaded in the background, checked, unpacked next to the old one and used from the next start, or at once when you press Restart.
// When the shell changed too, the whole app is downloaded and swapped, see install.js.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const newer = (a, b) => { const [x, y] = [a, b].map(v => String(v).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
exports.newer = newer;
exports.pack = dir => { // folder -> one file. Only used when building
  const files = {}; (function walk(d, at) { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) e.isDirectory() ? walk(path.join(d, e.name), at + e.name + '/') : files[at + e.name] = fs.readFileSync(path.join(d, e.name)).toString('base64'); })(dir, '');
  return zlib.gzipSync(JSON.stringify(files), { level: 9 });
};
exports.make = ({ bundled, home, from, shell, get, install, log = () => {} }) => { // bundled: the content inside the app. home: where updates go. shell: this shell's number
  const list = path.join(home, 'using.json'), versionOf = dir => read(path.join(dir, 'version.json'))?.version;
  const state = () => read(list) || {}, save = s => { fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(list + '.new', JSON.stringify(s)); fs.renameSync(list + '.new', list); };
  function pick() { // the newest content that works
    const own = { dir: bundled, version: versionOf(bundled) || '0.0.0', bundled: true }, s = state(); if (!/^\d+\.\d+\.\d+$/.test(s.version || '')) return own;
    const dir = path.join(home, s.version); return newer(s.version, own.version) && !(s.bad || []).includes(s.version) && versionOf(dir) === s.version ? { dir, version: s.version } : own;
  }
  function broken(version) { const s = state(); save({ ...s, bad: [...new Set([...(s.bad || []), version])].slice(-20) }); log(`version ${version} didn't start, going back`); }
  const tried = version => save({ ...state(), tried: [...new Set([...(state().tried || []), version])].slice(-20) }); // each whole new app is put in place once, so a swap that fails can't go round in circles
  async function check(now, { bring = true, part } = {}) { // -> { ready: version, whole } when a new one is in place, { found: version } when it only had to look, { shell: true } when the app has to be downloaded by hand
    const r = await get(from + 'update.json'); if (!r.ok) throw Error('update.json ' + r.status); const m = await r.json();
    if (!/^\d+\.\d+\.\d+$/.test(m.version) || !/^[0-9a-f]{64}$/.test(m.sha256) || !/^[\w.-]+$/.test(m.file)) throw Error('That update isn’t right');
    if (!newer(m.version, now) || (state().bad || []).includes(m.version)) return {}; const at = from.replace('/latest/download/', `/download/v${m.version}/`), whole = m.app > shell && !(state().tried || []).includes(m.version) && install?.can() && m.apps?.[install.kind];
    if (whole && !(/^[\w.-]+$/.test(whole.file) && /^[0-9a-f]{64}$/.test(whole.sha256) && whole.size > 0)) throw Error('That update isn’t right');
    if (m.shell > shell && !whole) return { shell: true, version: m.version }; if (!bring) return { found: m.version };
    if (whole) try { await install.bring(at + whole.file, whole, m.version, part); log(`version ${m.version} is ready (the whole app)`); return { ready: m.version, whole: true }; } catch (e) { log('the new app: ' + e.message); if (m.shell > shell) return { shell: true, version: m.version, error: e.message }; } // the content on its own still works with this shell
    const dir = path.join(home, m.version); if (versionOf(dir) !== m.version) {
      const f = await get(at + m.file); if (!f.ok) throw Error(m.file + ' ' + f.status); const data = Buffer.from(await f.arrayBuffer());
      if (crypto.createHash('sha256').update(data).digest('hex') !== m.sha256) throw Error('The download is damaged'); const files = JSON.parse(zlib.gunzipSync(data, { maxOutputLength: 200 << 20 }).toString('utf8')), tmp = dir + '.part';
      fs.rmSync(tmp, { recursive: true, force: true }); for (const [name, body] of Object.entries(files)) { const to = path.join(tmp, name); if (!to.startsWith(tmp + path.sep)) throw Error('Bad file name'); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, Buffer.from(body, 'base64')); }
      if (versionOf(tmp) !== m.version) throw Error('The update has the wrong version'); fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
    }
    save({ ...state(), version: m.version }); log(`version ${m.version} is ready`); return { ready: m.version };
  }
  function tidy(using) { try { for (const e of fs.readdirSync(home, { withFileTypes: true })) if (e.isDirectory() && /^\d+\.\d+\.\d+(\.part)?$/.test(e.name) && e.name !== using && e.name !== state().version) fs.rmSync(path.join(home, e.name), { recursive: true, force: true }); } catch {} }
  return { pick, broken, check, tidy, tried };
};
