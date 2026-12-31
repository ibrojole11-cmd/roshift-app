// The Roshift window for Mac and Windows. It starts the server in ../content and shows it.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, nativeTheme, powerMonitor, screen, shell, utilityProcess } = require('electron'), fs = require('fs'), path = require('path');
const updater = require('./updater.js');
const SHELL = 3; // raise this, and "app" in build/pack.js, when something in this folder changes. Installed apps then swap the whole app, not only the content
const REPO = 'https://github.com/ibrojole11-cmd/roshift-app/releases/latest/download/', PORT = +process.env.PORT || 4780, HOME = `http://localhost:${PORT}/`;
const mac = process.platform === 'darwin', win = process.platform === 'win32', testing = !!process.env.ROSHIFT_SMOKE;
if (process.env.ROSHIFT_DATA) app.setPath('userData', process.env.ROSHIFT_DATA);
if (win) app.setAppUserModelId('com.roshift.app');
nativeTheme.themeSource = 'dark';

const data = app.getPath('userData'), log = text => { console.log(text); try { fs.appendFileSync(path.join(data, 'roshift.log'), `${new Date().toISOString()} ${text}\n`); } catch {} };
const bundled = app.isPackaged ? path.join(process.resourcesPath, 'content') : path.join(__dirname, '..', 'content');
const get = (u, o) => net.fetch(u, { cache: 'no-store', ...o }), install = require('./install.js').make({ app, trash: shell.trashItem, data, get, log });
const updates = updater.make({ bundled, home: path.join(data, 'versions'), from: process.env.ROSHIFT_UPDATES || REPO, shell: SHELL, get, install, log });
const settings = path.join(data, 'settings.json'); let conf = { auto: true }; try { conf = { ...conf, ...JSON.parse(fs.readFileSync(settings, 'utf8')) }; } catch {} // auto: updates install by themselves
let page = null, server = null, using = null, ready = null, found = '', part = 0, looking = null, askedShell = false, leaving = false, ending = false; // ready: { version, whole }, downloaded and waiting. found: only seen. ending: the computer is shutting down, or the app is already being changed
const send = (...a) => page && !page.isDestroyed() && page.webContents.send(...a), say = (what, on) => send('say', what, on);
const now = () => ({ version: using?.version || '', auto: conf.auto !== false, ready: ready?.version || '', found, part, busy: !!looking, can: install.can(), kind: install.kind }), news = () => send('app', now());
const show = () => { if (!page) return open(); if (page.isMinimized()) page.restore(); page.show(); page.focus(); if (mac) app.focus({ steal: true }); };
const outside = url => { try { const u = new URL(url); if (u.protocol === 'https:') shell.openExternal(u.href); } catch {} };

/* ---- the server ---- */
function start() { // resolves once it answers, or says why it can't
  using = updates.pick(); log(`starting version ${using.version}${using.bundled ? '' : ' (updated)'}`);
  return new Promise(done => {
    const mine = server = utilityProcess.fork(path.join(using.dir, 'server.js'), [], { cwd: using.dir, env: { ...process.env, PORT: String(PORT), ROSHIFT_VERSION: using.version }, serviceName: 'Roshift', stdio: 'pipe' }); let over = false;
    const end = x => { if (over) return; over = true; clearTimeout(slow); done(x); }, slow = setTimeout(() => { end('slow'); mine.kill(); }, 20000);
    mine.stdout?.on('data', d => log(String(d).trim())); mine.stderr?.on('data', d => log(String(d).trim()));
    mine.on('message', m => { if (m.ready) end(''); if (m.failed) end(m.failed); if (m.arrived) show(); if ('left' in m) mine.emit('left'); if ('working' in m) mine.emit('working', m.working); });
    mine.on('exit', () => { if (!over) return end('stopped'); if (mine === server && !leaving) { log('the server stopped, starting it again'); setTimeout(() => { if (!leaving && mine === server) run(); }, 800); } });
  });
}
const stop = () => new Promise(done => { const s = server; server = null; if (!s || !s.pid) return done(); s.once('exit', done); s.kill(); setTimeout(done, 3000); });
let falls = [];
async function run() {
  falls = [...falls.filter(t => Date.now() - t < 60000), Date.now()]; let wrong = falls.length > 5 ? 'stopped' : await start();
  if (wrong && wrong !== 'EADDRINUSE' && !using.bundled) { updates.broken(using.version); wrong = await start(); } // a bad update never locks you out
  if (!wrong) { updates.tidy(using.version); install.tidy(using.version, updater.newer); page?.loadURL(HOME); return true; }
  log('could not start: ' + wrong); if (testing) return app.exit(1);
  const again = dialog.showMessageBoxSync({ type: 'error', message: wrong === 'EADDRINUSE' ? 'Roshift is already running' : 'Roshift couldn’t start', detail: wrong === 'EADDRINUSE' ? 'Another copy is open on this computer, maybe in a Terminal window. Close it, then try again.' : 'Try again. If it keeps happening, download Roshift again from the website.', buttons: ['Try again', 'Quit'], defaultId: 0, cancelId: 1, noLink: true });
  if (again === 0) { falls = []; return run(); } leaving = true; app.quit(); return false;
}

/* ---- the window ---- */
const place = path.join(data, 'window.json');
function open() {
  let at = {}; try { at = JSON.parse(fs.readFileSync(place, 'utf8')); } catch {}
  const seen = Number.isFinite(at.x) && screen.getAllDisplays().some(d => at.x < d.workArea.x + d.workArea.width - 80 && at.x + at.width > d.workArea.x + 80 && at.y >= d.workArea.y - 10 && at.y < d.workArea.y + d.workArea.height - 60);
  page = new BrowserWindow({
    width: at.width || 1280, height: at.height || 820, ...(seen && { x: at.x, y: at.y }), minWidth: 420, minHeight: 520, show: false, backgroundColor: '#111111', title: 'Roshift', icon: mac ? undefined : path.join(__dirname, 'icon.png'),
    ...(mac ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 18, y: 14 } } : win ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#181818', symbolColor: '#c9c9c9', height: 42 } } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  if (at.max) page.maximize(); page.once('ready-to-show', () => { page.show(); });
  const keep = () => { try { if (!page.isDestroyed() && !page.isMinimized()) fs.writeFileSync(place, JSON.stringify({ ...page.getNormalBounds(), max: page.isMaximized() })); } catch {} };
  page.on('close', keep); page.on('closed', () => { pay.close(); page = null; quietly(); }); page.on('session-end', () => { ending = true; }); page.on('resize', () => pay.place()); page.webContents.on('did-navigate', () => pay.close()); page.on('enter-full-screen', () => say('full', true)); page.on('leave-full-screen', () => say('full', false));
  page.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; }); // links open in your browser, never in here. Only paying does, see pay.js
  page.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) { e.preventDefault(); outside(url); } });
  page.webContents.on('did-finish-load', () => { news(); if (page?.isFullScreen()) say('full', true); });
  page.webContents.on('context-menu', (e, p) => { const m = [...p.dictionarySuggestions.slice(0, 4).map(w => ({ label: w, click: () => page.webContents.replaceMisspelling(w) })), ...(p.dictionarySuggestions.length ? [{ type: 'separator' }] : []), ...(p.isEditable ? [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] : p.selectionText.trim() ? [{ role: 'copy' }] : [])]; if (m.length) Menu.buildFromTemplate(m).popup({ window: page }); });
  page.webContents.session.setPermissionRequestHandler((w, what, ok) => ok(['notifications', 'clipboard-sanitized-write', 'fullscreen'].includes(what) && w.getURL().startsWith(HOME)));
  if (server) page.loadURL(HOME);
}
const mineOnly = e => e.senderFrame?.url.startsWith(HOME);
ipcMain.on('open', (e, url) => { if (mineOnly(e)) outside(String(url)); });
ipcMain.on('restart', e => { if (mineOnly(e)) use(); });

const pay = require('./pay.js').make({ window: () => page, mineOnly, outside, testing, log }); // Stripe's page, inside the window

/* ---- updates: soon after opening, then every 3 hours ---- */
const mb = (message, detail, buttons = ['OK']) => dialog.showMessageBox({ message, detail, buttons, defaultId: 0, cancelId: buttons.length - 1, noLink: true });
function look(asked, bring = conf.auto !== false) { // one at a time. asked: you pressed the button. bring: download it too
  return looking ||= (async () => {
    news();
    try {
      const x = await updates.check(ready?.version || using.version, { bring, part: n => { part = n; news(); } });
      if (x.ready) { ready = { version: x.ready, whole: !!x.whole }; found = ''; } else if (x.found) found = x.found; else if (!x.shell) found = '';
      if (x.shell) { found = x.version; if (!askedShell || asked) { askedShell = true; byHand(); } }
      return x;
    } catch (e) { log('update check: ' + e.message); return { error: e.message }; }
  })().finally(() => { looking = null; part = 0; news(); });
}
async function byHand() { if (testing) return log('this one has to be downloaded by hand'); const n = await mb('There’s a new Roshift', 'This one needs a new download. Your chats and settings stay.', ['Download', 'Later']); if (n.response === 0) outside(REPO + (mac ? install.kind === 'mac-x64' ? 'Roshift-Mac-Intel.dmg' : 'Roshift-Mac.dmg' : 'Roshift-Windows.exe')); }
async function use() { // the Restart button
  if (!ready || ending) return; const x = ready;
  if (x.whole) { ending = true; updates.tried(x.version); if (install.swap(true)) return app.quit(); ending = false; ready = null; news(); return byHand(); }
  ready = null; news(); await stop(); run();
}
const ask = (what, answer, ms = 3000) => new Promise(done => { const s = server; if (!s?.pid) return done(); const t = setTimeout(done, ms); s.once(answer, x => { clearTimeout(t); done(x); }); s.postMessage(what); });
async function quietly() { if (!mac || leaving || ending || conf.auto === false || !ready || ready.whole) return; if (!await ask({ working: true }, 'working') && !page && ready && !ready.whole && !leaving) use(); } // on a Mac the app stays open without a window. That is a good moment, unless it's still building
ipcMain.handle('app', async (e, what, x) => {
  if (!mineOnly(e)) return null;
  if (what === 'auto') { conf = { ...conf, auto: !!x }; try { fs.writeFileSync(settings, JSON.stringify(conf)); } catch (e) { log('settings: ' + e.message); } if (x && !ready) look(); }
  if (what === 'check') { const y = await look(true); return { ...now(), error: !!y.error }; }
  if (what === 'update') { if (!ready) { if (looking) await looking; const y = ready ? {} : await look(true, true); if (y.error) return { ...now(), error: true }; } use(); }
  if (what === 'remove') { let go; try { go = await install.remove(); } catch (e) { log('delete: ' + e.message); if (install.can()) shell.showItemInFolder(install.here); return { ...now(), error: true }; } ending = leaving = true; await ask({ leave: true }, 'left', 8000); page?.webContents.session.flushStorageData(); go(); setTimeout(() => app.quit(), 300); }
  return now();
});
function menu() {
  const check = { label: 'Check for Updates…', click: async () => { const x = await look(true); show(); if (x.error) mb('Couldn’t check for updates', 'Check your internet and try again.'); else if (!x.shell) { if (ready || found) { const n = await mb(ready ? 'An update is ready' : 'There’s an update', ready ? 'Roshift closes and opens again. It takes a few seconds.' : `Version ${found}`, [ready ? 'Restart' : 'Update', 'Later']); if (n.response === 0) { if (!ready) await look(true, true); use(); } } else mb('You have the newest Roshift', `Version ${using.version}`); } } };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: 'Roshift', submenu: [{ role: 'about' }, check, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }] : [{ label: 'File', submenu: [check, { type: 'separator' }, { role: 'quit' }] }]),
    { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] }, { role: 'windowMenu' },
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', show); app.on('activate', () => { if (app.isReady()) show(); }); app.on('window-all-closed', () => { if (!mac) app.quit(); });
  app.on('before-quit', () => { leaving = true; }); app.on('will-quit', () => { server?.kill(); if (!ending && conf.auto !== false && ready?.whole) { updates.tried(ready.version); install.swap(false); } }); // a whole new app goes in when you close Roshift, so the next time you open it, it's there
  app.whenReady().then(async () => {
    powerMonitor.on('shutdown', () => { ending = true; }); menu(); open(); if (!await run()) return; app.setAboutPanelOptions({ applicationName: 'Roshift', applicationVersion: using.version, copyright: 'Roshift is not affiliated with Roblox Corporation.' });
    setTimeout(() => look(), testing ? 0 : 4000); setInterval(() => look(), 3 * 36e5).unref?.();
  });
}
