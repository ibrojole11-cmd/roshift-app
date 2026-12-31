// The Roshift window for Mac and Windows. It starts the server in ../content and shows it.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, nativeTheme, screen, shell, utilityProcess } = require('electron'), fs = require('fs'), path = require('path');
const updater = require('./updater.js');
const SHELL = 2; // raise this, and "shell" in build/pack.js, when something in this folder changes. Older apps then ask for a new download
const REPO = 'https://github.com/ibrojole11-cmd/roshift-app/releases/latest/download/', PORT = +process.env.PORT || 4780, HOME = `http://localhost:${PORT}/`;
const mac = process.platform === 'darwin', win = process.platform === 'win32', testing = !!process.env.ROSHIFT_SMOKE;
if (process.env.ROSHIFT_DATA) app.setPath('userData', process.env.ROSHIFT_DATA);
if (win) app.setAppUserModelId('com.roshift.app');
nativeTheme.themeSource = 'dark';

const data = app.getPath('userData'), log = text => { console.log(text); try { fs.appendFileSync(path.join(data, 'roshift.log'), `${new Date().toISOString()} ${text}\n`); } catch {} };
const bundled = app.isPackaged ? path.join(process.resourcesPath, 'content') : path.join(__dirname, '..', 'content');
const updates = updater.make({ bundled, home: path.join(data, 'versions'), from: process.env.ROSHIFT_UPDATES || REPO, shell: SHELL, get: (u, o) => net.fetch(u, { cache: 'no-store', ...o }), log });
let page = null, server = null, using = null, ready = '', askedShell = false, leaving = false;
const say = (what, on) => page && !page.isDestroyed() && page.webContents.send('say', what, on);
const show = () => { if (!page) return open(); if (page.isMinimized()) page.restore(); page.show(); page.focus(); if (mac) app.focus({ steal: true }); };
const outside = url => { try { const u = new URL(url); if (u.protocol === 'https:') shell.openExternal(u.href); } catch {} };

/* ---- the server ---- */
function start() { // resolves once it answers, or says why it can't
  using = updates.pick(); log(`starting version ${using.version}${using.bundled ? '' : ' (updated)'}`);
  return new Promise(done => {
    const mine = server = utilityProcess.fork(path.join(using.dir, 'server.js'), [], { cwd: using.dir, env: { ...process.env, PORT: String(PORT), ROSHIFT_VERSION: using.version }, serviceName: 'Roshift', stdio: 'pipe' }); let over = false;
    const end = x => { if (over) return; over = true; clearTimeout(slow); done(x); }, slow = setTimeout(() => { end('slow'); mine.kill(); }, 20000);
    mine.stdout?.on('data', d => log(String(d).trim())); mine.stderr?.on('data', d => log(String(d).trim()));
    mine.on('message', m => { if (m.ready) end(''); if (m.failed) end(m.failed); if (m.arrived) show(); });
    mine.on('exit', () => { if (!over) return end('stopped'); if (mine === server && !leaving) { log('the server stopped, starting it again'); setTimeout(() => { if (!leaving && mine === server) run(); }, 800); } });
  });
}
const stop = () => new Promise(done => { const s = server; server = null; if (!s || !s.pid) return done(); s.once('exit', done); s.kill(); setTimeout(done, 3000); });
let falls = [];
async function run() {
  falls = [...falls.filter(t => Date.now() - t < 60000), Date.now()]; let wrong = falls.length > 5 ? 'stopped' : await start();
  if (wrong && wrong !== 'EADDRINUSE' && !using.bundled) { updates.broken(using.version); wrong = await start(); } // a bad update never locks you out
  if (!wrong) { updates.tidy(using.version); page?.loadURL(HOME); return true; }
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
  page.on('close', keep); page.on('closed', () => { pay.close(); page = null; }); page.on('resize', () => pay.place()); page.webContents.on('did-navigate', () => pay.close()); page.on('enter-full-screen', () => say('full', true)); page.on('leave-full-screen', () => say('full', false));
  page.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; }); // links open in your browser, never in here. Only paying does, see pay.js
  page.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(HOME)) { e.preventDefault(); outside(url); } });
  page.webContents.on('did-finish-load', () => { if (ready) say('update', true); if (page?.isFullScreen()) say('full', true); });
  page.webContents.on('context-menu', (e, p) => { const m = [...p.dictionarySuggestions.slice(0, 4).map(w => ({ label: w, click: () => page.webContents.replaceMisspelling(w) })), ...(p.dictionarySuggestions.length ? [{ type: 'separator' }] : []), ...(p.isEditable ? [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] : p.selectionText.trim() ? [{ role: 'copy' }] : [])]; if (m.length) Menu.buildFromTemplate(m).popup({ window: page }); });
  page.webContents.session.setPermissionRequestHandler((w, what, ok) => ok(['notifications', 'clipboard-sanitized-write', 'fullscreen'].includes(what) && w.getURL().startsWith(HOME)));
  if (server) page.loadURL(HOME);
}
const mineOnly = e => e.senderFrame?.url.startsWith(HOME);
ipcMain.on('open', (e, url) => { if (mineOnly(e)) outside(String(url)); });
ipcMain.on('restart', async e => { if (!mineOnly(e) || !ready) return; ready = ''; await stop(); run(); });

const pay = require('./pay.js').make({ window: () => page, mineOnly, outside, testing, log }); // Stripe's page, inside the window

/* ---- updates: soon after opening, then every 3 hours ---- */
async function look(asked) {
  try {
    const x = await updates.check(ready || using.version);
    if (x.ready) { ready = x.ready; say('update', true); if (asked) show(); }
    else if (x.shell && (!askedShell || asked)) { askedShell = true; const n = await dialog.showMessageBox({ message: 'There’s a new Roshift', detail: 'This update needs a new download. Your chats and settings stay.', buttons: ['Download', 'Later'], defaultId: 0, cancelId: 1, noLink: true }); if (n.response === 0) outside(REPO + (mac ? 'Roshift-Mac.dmg' : 'Roshift-Windows.exe')); }
    else if (asked) dialog.showMessageBox({ message: ready ? 'An update is ready' : 'You have the newest Roshift', detail: ready ? 'Press Restart in the sidebar to use it.' : `Version ${using.version}`, buttons: ['OK'], noLink: true });
    return x;
  } catch (e) { log('update check: ' + e.message); if (asked) dialog.showMessageBox({ message: 'Couldn’t check for updates', detail: 'Check your internet and try again.', buttons: ['OK'], noLink: true }); return { error: e.message }; }
}
function menu() {
  const check = { label: 'Check for Updates…', click: () => look(true) };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: 'Roshift', submenu: [{ role: 'about' }, check, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }] : [{ label: 'File', submenu: [check, { type: 'separator' }, { role: 'quit' }] }]),
    { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] }, { role: 'windowMenu' },
  ]));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', show); app.on('activate', () => { if (app.isReady()) show(); }); app.on('window-all-closed', () => { if (!mac) app.quit(); });
  app.on('before-quit', () => { leaving = true; }); app.on('will-quit', () => server?.kill());
  app.whenReady().then(async () => {
    menu(); open(); if (!await run()) return; app.setAboutPanelOptions({ applicationName: 'Roshift', applicationVersion: using.version, copyright: 'Roshift is not affiliated with Roblox Corporation.' });
    setTimeout(look, testing ? 0 : 4000); setInterval(look, 3 * 36e5).unref?.();
  });
}
