// Automatic updates. The app is two parts: this shell (the window) and the content (everything you see and the server behind it).
// New content is downloaded in the background, checked, unpacked next to the old one and used from the next start, or at once when you press Restart.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const newer = (a, b) => { const [x, y] = [a, b].map(v => String(v).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
exports.newer = newer;
exports.pack = dir => { // folder -> one file. Only used when building
  const files = {}; (function walk(d, at) { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) e.isDirectory() ? walk(path.join(d, e.name), at + e.name + '/') : files[at + e.name] = fs.readFileSync(path.join(d, e.name)).toString('base64'); })(dir, '');
  return zlib.gzipSync(JSON.stringify(files), { level: 9 });
};
exports.make = ({ bundled, home, from, shell, get, log = () => {} }) => { // bundled: the content inside the app. home: where updates go. shell: this shell's number
  const list = path.join(home, 'using.json'), versionOf = dir => read(path.join(dir, 'version.json'))?.version;
  const state = () => read(list) || {}, save = s => { fs.mkdirSync(home, { recursive: true }); fs.writeFileSync(list + '.new', JSON.stringify(s)); fs.renameSync(list + '.new', list); };
  function pick() { // the newest content that works
    const own = { dir: bundled, version: versionOf(bundled) || '0.0.0', bundled: true }, s = state(); if (!/^\d+\.\d+\.\d+$/.test(s.version || '')) return own;
    const dir = path.join(home, s.version); return newer(s.version, own.version) && !(s.bad || []).includes(s.version) && versionOf(dir) === s.version ? { dir, version: s.version } : own;
  }
  function broken(version) { const s = state(); save({ ...s, bad: [...new Set([...(s.bad || []), version])].slice(-20) }); log(`version ${version} didn't start, going back`); }
  async function check(now) { // -> { ready: version } when a new one is in place, { shell: true } when the whole app has to be downloaded again
    const r = await get(from + 'update.json'); if (!r.ok) throw Error('update.json ' + r.status); const m = await r.json();
    if (!/^\d+\.\d+\.\d+$/.test(m.version) || !/^[0-9a-f]{64}$/.test(m.sha256) || !/^[\w.-]+$/.test(m.file)) throw Error('That update isn’t right');
    if (!newer(m.version, now) || (state().bad || []).includes(m.version)) return {}; if (m.shell > shell) return { shell: true, version: m.version };
    const dir = path.join(home, m.version); if (versionOf(dir) !== m.version) {
      const f = await get(from.replace('/latest/download/', `/download/v${m.version}/`) + m.file); if (!f.ok) throw Error(m.file + ' ' + f.status); const data = Buffer.from(await f.arrayBuffer());
      if (crypto.createHash('sha256').update(data).digest('hex') !== m.sha256) throw Error('The download is damaged'); const files = JSON.parse(zlib.gunzipSync(data, { maxOutputLength: 200 << 20 }).toString('utf8')), tmp = dir + '.part';
      fs.rmSync(tmp, { recursive: true, force: true }); for (const [name, body] of Object.entries(files)) { const to = path.join(tmp, name); if (!to.startsWith(tmp + path.sep)) throw Error('Bad file name'); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, Buffer.from(body, 'base64')); }
      if (versionOf(tmp) !== m.version) throw Error('The update has the wrong version'); fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
    }
    save({ ...state(), version: m.version }); log(`version ${m.version} is ready`); return { ready: m.version };
  }
  function tidy(using) { try { for (const e of fs.readdirSync(home, { withFileTypes: true })) if (e.isDirectory() && /^\d+\.\d+\.\d+(\.part)?$/.test(e.name) && e.name !== using && e.name !== state().version) fs.rmSync(path.join(home, e.name), { recursive: true, force: true }); } catch {} }
  return { pick, broken, check, tidy };
};
