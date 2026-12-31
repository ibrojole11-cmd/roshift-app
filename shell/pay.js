// Stripe's own payment page, shown inside the Roshift window. Card numbers are typed on Stripe's page: Roshift can't see them, and nothing from it stays on this computer.
const { Menu, WebContentsView, ipcMain, session } = require('electron');
exports.make = ({ window, mineOnly, outside, testing, log }) => {
  const STRIPE = testing ? /^https?:\/\// : /^https:\/\/(checkout|billing)\.stripe\.com\//, WEB = testing ? /^https?:\/\// : /^https:\/\//; // it starts on Stripe. A bank may ask for a check on its own page
  const safe = { partition: 'pay', sandbox: true, contextIsolation: true, nodeIntegration: false }; let now = null, box = null, clean = Promise.resolve(); // now: { view, home, top, pops, slow }. box: kept in memory only
  const say = x => { const w = window(); if (w && !w.isDestroyed()) w.webContents.send('pay', x); };
  function place() { const w = window(); if (!now || !w || w.isDestroyed()) return; const { width, height } = w.getContentBounds(), top = Math.round(now.top * w.webContents.getZoomFactor()); now.view.setBounds({ x: 0, y: top, width, height: Math.max(0, height - top) }); }
  function close() {
    const was = now, w = window(); if (!was) return; now = null; clearTimeout(was.slow); for (const p of was.pops) if (!p.isDestroyed()) p.destroy();
    try { if (w && !w.isDestroyed()) { w.contentView.removeChildView(was.view); w.webContents.focus(); } } catch {} if (!was.view.webContents.isDestroyed()) was.view.webContents.close(); clean = box.clearStorageData().catch(() => {});
  }
  const failed = why => { if (!now) return; log('payment page: ' + why); close(); say({ at: 'failed' }); };
  function back(url) { // Stripe sends you to the Roshift website when you are done. The app hears it here, so that page is never opened
    if (!now) return; const what = /^(lite|plus|max|no|back|\d{1,3})$/.exec(new URL(url).searchParams.get('paid') || '')?.[0] || 'back'; close(); say({ at: 'done', what });
  }
  function guard(web, main) { // the same rules for the page and for a bank's pop-up
    const go = (e, url) => { if (!now) return e.preventDefault(); if (!WEB.test(url)) return e.preventDefault(); if (new URL(url).origin === new URL(now.home).origin) { e.preventDefault(); setImmediate(back, url); } };
    web.on('will-navigate', e => go(e, e.url)); web.on('will-redirect', e => { if (e.isMainFrame) go(e, e.url); });
    web.setWindowOpenHandler(({ url, disposition }) => { // links open in your browser. Only a real pop-up, like a bank check, opens here
      if (main && disposition === 'new-window' && (url === 'about:blank' || WEB.test(url))) return { action: 'allow', overrideBrowserWindowOptions: { width: 480, height: 640, parent: window(), autoHideMenuBar: true, backgroundColor: '#ffffff', webPreferences: safe } }; outside(url); return { action: 'deny' };
    });
    web.on('did-create-window', w => { if (!now) return w.destroy(); now.pops.push(w); guard(w.webContents); });
    web.on('context-menu', (e, p) => { const m = p.isEditable ? [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] : p.selectionText.trim() ? [{ role: 'copy' }] : []; if (m.length) Menu.buildFromTemplate(m).popup({ window: window() }); });
  }
  function open({ url, home, top }) {
    if (!STRIPE.test(url) || !WEB.test(home)) return say({ at: 'failed' }); close(); const w = window(); if (!w) return;
    if (!box) { box = session.fromPartition('pay'); const may = what => ['storage-access', 'top-level-storage-access'].includes(what); box.setPermissionRequestHandler((_, what, ok) => ok(may(what))); box.setPermissionCheckHandler((_, what) => may(what)); }
    const view = new WebContentsView({ webPreferences: safe }), web = view.webContents, mine = now = { view, home, top: Math.min(200, Math.max(0, +top || 0)), pops: [], slow: 0 }, here = () => now === mine;
    view.setBackgroundColor('#101114'); view.setVisible(false); w.contentView.addChildView(view); place(); guard(web, true);
    const host = () => { if (here()) try { const u = new URL(web.getURL()); say({ at: 'host', host: u.host, safe: u.protocol === 'https:' }); } catch {} };
    web.on('did-navigate', host); web.on('dom-ready', () => { if (!here()) return; clearTimeout(mine.slow); host(); if (!view.getVisible()) { view.setVisible(true); web.focus(); } say({ at: 'shown' }); });
    web.on('did-fail-load', (e, code, why, _, main) => { if (main && code !== -3 && here()) failed(why); }); web.on('render-process-gone', () => { if (here()) failed('it stopped'); });
    mine.slow = setTimeout(() => { if (here()) failed('too slow'); }, 25000); clean.then(() => { if (here()) web.loadURL(url).catch(() => {}); }); // did-fail-load says what went wrong
  }
  ipcMain.on('pay', (e, x) => { if (!mineOnly(e) || !x) return; if (x.do === 'open') open({ url: String(x.url), home: String(x.home), top: x.top }); else if (x.do === 'close') close(); else if (x.do === 'place' && now) { now.top = Math.min(200, Math.max(0, +x.top || 0)); place(); } });
  return { place, close };
};
