// Puts a whole new Roshift in place of this one, and takes Roshift off the computer.
// Mac: the new app is unpacked next to your data, and once this one has closed a few lines of shell script swap the two. Windows: the installer does it without asking anything.
const { spawn, execFile } = require('child_process'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const run = (cmd, ...a) => new Promise((ok, no) => execFile(cmd, a, { timeout: 300000 }, (e, out, err) => e ? no(Error(`${path.basename(cmd)}: ${String(err || e.message).trim().slice(0, 300)}`)) : ok(String(out).trim())));
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }, away = d => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
const WAIT = 'i=0; while kill -0 "$1" 2>/dev/null; do i=$((i+1)); [ $i -gt 300 ] && exit 1; sleep 0.1; done; '; // until this app has closed, 30 seconds at most
exports.SWAP = WAIT + 'old="$3.old"; rm -rf "$old"; mv "$3" "$old" || { [ "$4" = 1 ] && open "$3"; exit 1; }; if mv "$2" "$3"; then rm -rf "$old"; else rm -rf "$3"; mv "$old" "$3"; fi; [ "$4" = 1 ] && open "$3"'; // process, new app, this app, open it again. If anything goes wrong the old app goes back
exports.CLEAN = WAIT + 'shift; sleep 1; rm -rf "$@"'; // process, then everything to delete
const later = (script, ...a) => spawn('/bin/sh', ['-c', script, 'roshift', String(process.pid), ...a], { detached: true, stdio: 'ignore', cwd: os.tmpdir() }).unref();
exports.make = ({ app, trash, data, get, log = () => {} }) => {
  const mac = process.platform === 'darwin', win = process.platform === 'win32', home = path.join(data, 'app'), note = path.join(home, 'ready.json');
  const here = mac ? path.resolve(process.execPath, '../../..') : path.dirname(process.execPath), gone = path.join(here, 'Uninstall Roshift.exe');
  const kind = mac ? (process.arch === 'arm64' || app.runningUnderARM64Translation ? 'mac-arm64' : 'mac-x64') : win ? 'win' : 'linux'; // the real chip, also when the Intel app runs on an Apple chip
  const may = d => { try { fs.accessSync(d, fs.constants.W_OK); return true; } catch { return false; } };
  const can = () => app.isPackaged && (mac ? here.endsWith('.app') && !here.includes('/AppTranslocation/') && may(path.dirname(here)) && may(here) : win && fs.existsSync(gone)); // not when it was opened straight from the download window
  let busy = false; const staged = () => { const r = read(note); return r && fs.existsSync(r.at) ? r : null; };
  async function bring(url, { sha256, size }, version, part = () => {}) { // downloads the new app, checks it, and has it waiting
    if (staged()?.version === version) return; busy = true; away(home); fs.mkdirSync(home, { recursive: true });
    try {
      const to = path.join(home, win ? 'Roshift-Windows.exe' : 'Roshift.dmg'), off = new AbortController(), hash = crypto.createHash('sha256'); let timer, got = 0, last = -1; const alive = () => { clearTimeout(timer); timer = setTimeout(() => off.abort(), 60000); };
      alive(); const out = fs.createWriteStream(to), done = new Promise((ok, no) => { out.on('finish', ok); out.on('error', no); }); done.catch(() => {});
      try {
        const r = await get(url, { signal: off.signal }); if (!r.ok) throw Error('the new app ' + r.status); const from = r.body.getReader();
        for (let x; !(x = await from.read()).done;) { alive(); hash.update(x.value); got += x.value.length; if (got > 600e6) throw Error('That download is too big'); if (!out.write(x.value)) await Promise.race([new Promise(ok => out.once('drain', ok)), done]); const n = Math.min(99, Math.floor(got / size * 100)); if (n > last) part(last = n); }
      } finally { clearTimeout(timer); out.end(); }
      await done; if (hash.digest('hex') !== sha256) throw Error('The download is damaged'); let at = to;
      if (mac) {
        const disk = path.join(home, 'disk'), box = path.join(home, 'new'); at = path.join(box, 'Roshift.app'); fs.mkdirSync(disk); fs.mkdirSync(box);
        await run('/usr/bin/hdiutil', 'attach', to, '-nobrowse', '-readonly', '-noautoopen', '-quiet', '-mountpoint', disk);
        try { await run('/usr/bin/ditto', path.join(disk, 'Roshift.app'), at); } finally { await run('/usr/bin/hdiutil', 'detach', disk, '-force', '-quiet').catch(() => {}); }
        await run('/usr/bin/codesign', '--verify', '--deep', '--strict', at); const v = await run('/usr/bin/plutil', '-extract', 'CFBundleShortVersionString', 'raw', path.join(at, 'Contents', 'Info.plist')); if (v !== version) throw Error(`The new app says it is ${v}`); fs.rmSync(to, { force: true });
      }
      fs.writeFileSync(note, JSON.stringify({ version, at })); part(0);
    } catch (e) { part(0); try { away(home); } catch {} throw e; } finally { busy = false; }
  }
  function swap(reopen) { // call this right before closing
    const r = staged(); if (!r || !can()) return false; log(`putting version ${r.version} in place`);
    if (mac) later(exports.SWAP, r.at, here, reopen ? '1' : '0'); else spawn(r.at, ['--updated', '/S', ...(reopen ? ['--force-run'] : [])], { detached: true, stdio: 'ignore', cwd: os.tmpdir() }).unref();
    return true;
  }
  async function remove(all) { // the app itself. all: your chats, settings and sign-in on this computer too
    if (!can()) throw Error('This copy can’t remove itself');
    if (mac) { await trash(here); if (all) { const lib = path.join(os.homedir(), 'Library'); return () => later(exports.CLEAN, data, path.join(lib, 'Caches', 'com.roshift.app'), path.join(lib, 'HTTPStorages', 'com.roshift.app'), path.join(lib, 'Saved Application State', 'com.roshift.app.savedState'), path.join(lib, 'Preferences', 'com.roshift.app.plist')); } return () => {}; }
    return () => spawn(gone, ['/S', ...(all ? ['--delete-app-data'] : [])], { detached: true, stdio: 'ignore', cwd: os.tmpdir() }).unref();
  }
  const tidy = (version, newer) => { try { const r = read(note); if (!busy && fs.existsSync(home) && !(r && newer(r.version, version))) away(home); } catch {} }; // what is left after an update
  return { kind, can, bring, staged, swap, remove, tidy, here };
};
