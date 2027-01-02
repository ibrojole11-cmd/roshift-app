// Reads the game's scripts and finds what is wrong with them, without running them. Everything here is worked out from the code, the game's own tree and the engine's official list of classes.
// It only says what it can be sure about: when a value can't be known from the code, nothing is said.
// Levels: error (it breaks or does nothing), risk (it can be cheated, or loses data), tip (it works, but there is a better way).
const L = require('./luau.js'), LIB = require('./library.js'), P = require('./project.js'); const { API, member, chain, isA, closest } = LIB;
const SERVICES = new Set(Object.entries(API.classes).filter(([, c]) => c.service).map(([n]) => n)); for (const s of ['Workspace', 'Players', 'Lighting', 'ReplicatedStorage']) SERVICES.add(s);
const GLOBALS = new Set([...Object.values(API.globals).flatMap(g => Object.keys(g.m || {})), ...Object.keys(API.libraries), ...Object.keys(API.types), 'game', 'Game', 'workspace', 'Workspace', 'script', 'plugin', 'shared', '_G', '_VERSION', 'Enum', 'Instance', 'settings', 'UserSettings', 'elapsedTime', 'ElapsedTime', 'time', 'tick', 'wait', 'Wait', 'spawn', 'Spawn', 'delay', 'Delay', 'loadstring', 'newproxy', 'gcinfo', 'stats', 'version', 'printidentity', 'ypcall', 'warn', 'require', 'typeof', 'self', 'getfenv', 'setfenv', 'collectgarbage', 'PluginManager', 'DebuggerManager', 'vector', 'buffer']);
const LOOKUP = new Set(['WaitForChild', 'FindFirstChild', 'FindFirstChildOfClass', 'FindFirstChildWhichIsA', 'FindFirstAncestor', 'FindFirstAncestorOfClass', 'FindFirstAncestorWhichIsA', 'FindFirstDescendant', 'GetService', 'FindService', 'IsA', 'GetPropertyChangedSignal', 'GetAttribute', 'GetAttributeChangedSignal', 'HasTag', 'GetTagged']);
const CLIENT_ONLY = { FireServer: 1, InvokeServer: 1, OnClientEvent: 1, OnClientInvoke: 1, RenderStepped: 1, PreRender: 1, BindToRenderStep: 1 }, SERVER_ONLY = { FireClient: 1, FireAllClients: 1, InvokeClient: 1, OnServerEvent: 1, OnServerInvoke: 1, BindToClose: 1 }, CLIENT_SERVICES = { UserInputService: 1, ContextActionService: 1 }, SERVER_SERVICES = { DataStoreService: 1, MessagingService: 1, MemoryStoreService: 1, ServerScriptService: 1, ServerStorage: 1 };
const PAIR = { FireServer: 'OnServerEvent', FireClient: 'OnClientEvent', FireAllClients: 'OnClientEvent', InvokeServer: 'OnServerInvoke', InvokeClient: 'OnClientInvoke' };
const CAN_FAIL = /^(GetAsync|SetAsync|UpdateAsync|IncrementAsync|RemoveAsync|GetSortedAsync|RequestAsync|PostAsync|PublishAsync|SubscribeAsync|TeleportAsync|UserOwnsGamePassAsync|GetProductInfo\w*|FilterStringAsync|ComputeAsync)$/, MONEY = /price|cost|damage|dmg|coins?$|cash|money|reward|gold|gems|payout/i;
const OFTEN = /^(Activated|MouseButton1Click|Triggered|Touched|InputBegan|OnServerEvent|OnClientEvent|Heartbeat|Stepped|RenderStepped|PreRender|PreSimulation|PostSimulation|PreAnimation)$/;
const short = p => p.replace(/^game\./, ''), low = t => t.toLowerCase();
const guess = (name, all) => { const g = closest(name, all, name.length > 5 ? 2 : 1); return g && g !== name ? g : null; };

/* ---- where a script runs ---- */
function place(s) { // server, client, module, or none with the reason
  const [, top, second] = P.parts(s.path).filter(x => typeof x === 'string'), copy = top === 'StarterGui' || top === 'StarterPack' || top === 'StarterPlayer';
  if (s.class === 'ModuleScript') return { side: top === 'ServerScriptService' || top === 'ServerStorage' ? 'server' : top === 'StarterGui' || top === 'StarterPlayer' || top === 'ReplicatedFirst' ? 'client' : null, module: true, copy };
  if (s.context && s.context !== 'Legacy') return { side: low(s.context), copy, ...(s.context === 'Client' && copy && { twice: true }) };
  if (s.class === 'LocalScript') return { side: 'client', copy, never: ['ServerScriptService', 'ServerStorage', 'ReplicatedStorage', 'Workspace', 'Lighting', 'SoundService'].includes(top) };
  return { side: 'server', copy, never: !['ServerScriptService', 'Workspace'].includes(top) };
}
function template(p, s) { // inside a tool or model that gets cloned to somewhere else, or could be
  for (let n = p.nodes.get(P.under(s.path)); n && n.path !== 'game'; n = p.nodes.get(P.under(n.path))) if (P.under(n.path) !== 'game' && !['Folder', 'StarterPlayerScripts', 'StarterCharacterScripts'].includes(n.cls) && !/Script$/.test(n.cls)) return true; return false;
}

/* ---- what a module gives back ---- */
function gives(s) {
  if (s.gives !== undefined && s.givesOf === s.source) return s.gives; const { body } = P.tree(s); let out = null;
  if (body) {
    const last = body.at(-1), names = new Map(); let open = true;
    if (last?.k === 'Return' && last.v.length === 1) {
      let v = last.v[0]; while (v.k === 'Cast' || v.k === 'Paren') v = v.v; if (v.k === 'Call' && v.fn.k === 'Dot' && v.fn.n === 'freeze') v = v.args[0] || v;
      const fields = t => { for (const i of t.items) if (i.n) names.set(i.n, i.v.k === 'Func' ? { args: i.v.args.map(a => a.n), more: i.v.more } : {}); else if (i.key?.k === 'Str') names.set(i.key.v, {}); else open = true; };
      if (v.k === 'Table') { open = false; fields(v); }
      else if (v.k === 'Name') {
        const made = body.find(x => x.k === 'Local' && x.vars.some(y => y.n === v.n)), start = made?.v[made.vars.findIndex(y => y.n === v.n)]; let t = start; while (t?.k === 'Cast' || t?.k === 'Paren') t = t.v;
        if (t?.k === 'Table') { open = false; fields(t); L.walk(body, n => {
          const mine = x => x?.k === 'Name' && x.n === v.n;
          if (n.k === 'Function' && n.path.k === 'Dot' && mine(n.path.of)) names.set(n.path.n, { args: n.fn.args.map(a => a.n), more: n.fn.more, self: n.self }); if (n.k === 'Set') n.to.forEach((x, i) => { if (x.k === 'Dot' && mine(x.of)) names.set(x.n, n.v[i]?.k === 'Func' ? { args: n.v[i].args.map(a => a.n), more: n.v[i].more } : {}); if (x.k === 'At' && mine(x.of) || mine(x)) open = true; });
          if (n.k === 'Call' && n.fn.k === 'Name' && ['setmetatable', 'rawset'].includes(n.fn.n) && mine(n.args[0])) open = true;
        }); }
      }
    }
    const returns = []; L.walk(body, (n, up) => { if (n.k === 'Func') return false; if (n.k === 'Return') returns.push(n); }); out = { names, open, none: !returns.length, many: last?.k === 'Return' && last.v.length !== 1 };
  }
  s.gives = out; s.givesOf = s.source; return out;
}

/* ---- one script ---- */
function look(p, s, game) { // game: what is known about all scripts together
  const out = [], say = (level, line, text, key) => { if (!out.some(o => o.line === line && o.text === text)) out.push({ path: s.path, line, level, text, key: key || text }); }, read = P.tree(s), spot = place(s);
  const facts = { path: s.path, uses: [], requires: [], stores: [], stats: 0, problems: out }; if (read.error) { say('error', read.error.line, `Syntax: ${read.error.message}.`); return facts; }
  const both = /:\s*Is(Server|Client|Studio)\s*\(/.test(s.source), side = both ? null : spot.side || (game.side?.get(s.path) || null), set = new Set(), globals = new Map(), later = new Map(), code = s.source, frees = /:\s*(Destroy|ClearAllChildren|AddItem)\s*\(|\.Parent\s*=\s*nil/.test(code) || /AddItem/.test(code);
  L.walk(read.body, n => { if (n.k === 'Set') for (const x of n.to) if (x.k === 'Name') { set.add(x.n); globals.set(x.n, true); } if (n.k === 'Function' && n.path.k === 'Name') globals.set(n.path.n, true); if (n.k === 'LocalFunction' && !later.has(n.n)) later.set(n.n, n.line); if (n.k === 'Local') for (const v of n.vars) if (!later.has(v.n)) later.set(v.n, n.line); });
  const wild = /\b(setfenv|getfenv|loadstring)\b/.test(code), top = '\0', home = spot.copy ? (() => { const a = P.parts(s.path).filter(x => typeof x === 'string'); return a[1] === 'StarterPlayer' ? `game.StarterPlayer.${a[2]}` : 'game.' + a[1]; })() : null;
  const find = (scope, n) => { for (let c = scope; c; c = c.up) if (c.has.has(n)) return c.has.get(n); return null; }, bind = (scope, n, v) => scope.has.set(n, v || {}), inner = scope => ({ has: new Map(), up: scope });
  const missing = new Set();
  function child(from, name, line, soft, how) { // from: a value with ref. The thing called name in it
    const n = p.nodes.get(from.ref), cls = n?.cls || from.cls;
    if (!how && cls) { if (name === 'Parent') { if (home && P.under(from.ref) === home && from.own) return {}; const up = P.under(from.ref); return up && p.nodes.has(up) && up !== 'game' ? { ref: up, own: from.own } : {}; } const m = member(cls, name); if (m) return m.m[0] === 'p' && API.classes[m.m[2].replace('?', '')] ? { cls: m.m[2].replace('?', '') } : {}; }
    const kid = n?.kids.get(name); if (kid) return { ref: kid.path, cls: kid.cls, own: from.own };
    const gone = { gone: name, in: from.ref }; if (soft || game.unsure || !P.full(n) || missing.has(from.ref + name)) return gone; if (game.made.has(name) || home && from.own && n.path === home) return gone;
    const other = [...p.nodes.values()].filter(x => x.name === name && x.path !== from.ref), inWorld = /^game\.Workspace\b/.test(from.ref); if (inWorld && other.length && game.clones) return gone;
    missing.add(from.ref + name); const g = guess(name, n.kids.keys()), where = other[0] && short(other[0].path);
    say('error', line, `There is no “${name}” in ${short(from.ref)}${how === 'WaitForChild' ? ', so this waits forever' : ''}.${g ? ` Did you mean “${g}”?` : where ? ` There is one at ${where}.` : ' Nothing in the game makes one either.'}`, `gone ${from.ref} ${name}`); return gone;
  }
  const known = v => v?.cls || (v?.ref && p.nodes.get(v.ref)?.cls) || null;
  function value(e, scope) { // what this is, as far as the code tells
    if (!e) return {};
    if (e.k === 'Paren') return value(e.v, scope); if (e.k === 'Cast') { const v = value(e.v, scope); return v.ref || v.mod || !API.classes[e.type] ? v : { cls: e.type }; }
    if (e.k === 'Name') { const b = find(scope, e.n); if (b) return set.has(e.n) ? {} : b; if (e.n === 'game') return { ref: 'game', cls: 'DataModel' }; if (e.n === 'workspace') return { ref: 'game.Workspace', cls: 'Workspace' }; if (e.n === 'script') return { ref: s.path, cls: s.class, own: true }; return {}; }
    if (e.k === 'Dot') return e.val ||= dot(e, scope); if (e.k === 'Bin' && e.op === 'or') { const v = value(e.a, scope); return v.gone ? value(e.b, scope) : v; }
    if (e.k === 'Call') return e.val ||= call(e, scope); return {};
  }
  function dot(e, scope) {
    if (e.of.k === 'Name' && !find(scope, e.of.n)) {
      if (e.of.n === 'Enum') { if (!API.enums[e.n]) { const g = guess(e.n, Object.keys(API.enums)); if (!['GetEnums', 'FromName', 'FromValue'].includes(e.n)) say('error', e.line, `Enum.${e.n} doesn’t exist.${g ? ` Did you mean Enum.${g}?` : ''}`); return {}; } return { enum: e.n }; }
      const lib = API.libraries[e.of.n] || API.types[e.of.n]; if (lib && Object.keys(lib.m).length && !lib.m[e.n] && !globals.has(e.of.n)) { const g = guess(e.n, Object.keys(lib.m)); if (g || API.libraries[e.of.n] && !['math', 'debug', 'vector'].includes(e.of.n)) say('error', e.line, `${e.of.n}.${e.n} doesn’t exist.${g ? ` Did you mean ${e.of.n}.${g}?` : ''}`); return {}; }
      if (e.of.n === 'game' && SERVICES.has(e.n)) return service(e.n, e.line);
    }
    const v = value(e.of, scope);
    if (v.enum) { const items = API.enums[v.enum]; if (!items.some(i => i.replace('!', '') === e.n) && !['Name', 'GetEnumItems', 'FromName', 'FromValue', 'Value'].includes(e.n)) { const g = guess(e.n, items); say('error', e.line, `Enum.${v.enum}.${e.n} doesn’t exist. ${g ? `Did you mean ${g}?` : `There is: ${items.filter(i => !i.endsWith('!')).slice(0, 12).join(', ')}.`}`); } return {}; }
    if (v.mod) { const g = gives(v.mod); if (g && !g.open && !g.names.has(e.n)) { const c = guess(e.n, g.names.keys()); say('error', e.line, `${P.nameOf(v.mod.path)} has no “${e.n}”. ${c ? `Did you mean “${c}”?` : `It has: ${[...g.names.keys()].slice(0, 12).join(', ') || 'nothing'}.`}`); } return { from: v.mod, field: e.n }; }
    if (v.stats) { if (!game.unsure && !member('Folder', e.n) && !game.made.has(e.n) && !missing.has('ls' + e.n)) { missing.add('ls' + e.n); const g = guess(e.n, game.statNames); say('error', e.line, `Nothing makes “${e.n}” in leaderstats.${g ? ` Did you mean “${g}”?` : game.statNames.size ? ` There is: ${[...game.statNames].slice(0, 8).join(', ')}.` : ''}`, 'stat ' + e.n); } return {}; }
    if (e.n === 'leaderstats' && !e.call) return { stats: true };
    if (known(v) === 'Players' && e.n === 'LocalPlayer') { if (side === 'server') say('error', e.line, 'Players.LocalPlayer is nil on the server. Use the player that the event gives you.'); return { cls: 'Player' }; }
    if (v.ref) return child(v, e.n, e.line); if (v.cls) { const m = member(v.cls, e.n), t = m?.m[0] === 'p' && m.m[2].replace('?', ''); return t && API.classes[t] ? { cls: t } : {}; } return {};
  }
  function service(n, line) { if (side === 'server' && CLIENT_SERVICES[n]) say('error', line, `${n} only works on the client. This script runs on the server.`); if (side === 'client' && SERVER_SERVICES[n]) say('error', line, `${n} can’t be used on the client. Ask the server with a RemoteEvent.`); return { ref: p.nodes.has('game.' + n) ? 'game.' + n : undefined, cls: n }; }
  function call(e, scope) {
    const f = e.fn, a0 = e.args[0], text = a0?.k === 'Str' ? a0.v : null;
    if (f.k === 'Name' && f.n === 'require' && !find(scope, 'require')) { const v = value(a0, scope); if (v.ref) { const cls = p.nodes.get(v.ref)?.cls; if (cls && cls !== 'ModuleScript') { say('error', e.line, `require needs a ModuleScript, but ${short(v.ref)} is a ${cls}.`); return {}; } const m = p.scripts.find(x => x.path === v.ref); if (m) { facts.requires.push({ path: m.path, line: e.line, late: e.late }); return { mod: m }; } } return {}; }
    if (f.k === 'Dot' && f.of.k === 'Name' && f.of.n === 'Instance' && (f.n === 'new' || f.n === 'fromExisting') && text) { const c = API.classes[text]; if (API.also.classes.includes(text)) return {}; if (!c || c.nonew) { const g = guess(text, Object.keys(API.classes)); say('error', e.line, c ? `Instance.new("${text}") doesn’t work: this class can’t be made by a script.` : `There is no class called “${text}”.${g ? ` Did you mean “${g}”?` : ''}`); return {}; } return { cls: text, fresh: true }; }
    if (!e.method || f.k !== 'Dot') { value(f, scope); return {}; }
    const on = value(f.of, scope), n = f.n;
    if ((n === 'GetService' || n === 'FindService') && on.ref === 'game' && text) { if (API.also.classes.includes(text)) return {}; if (!SERVICES.has(text)) { const g = guess(text, SERVICES); say('error', e.line, `There is no service called “${text}”.${g ? ` Did you mean “${g}”?` : ''}`); return {}; } return service(text, e.line); }
    if ((n === 'WaitForChild' || n === 'FindFirstChild') && text) {
      if (text === 'leaderstats') return { stats: true }; if (on.stats) return dot({ k: 'Dot', of: { k: 'Name', n: top }, n: text, line: e.line }, { has: new Map([[top, { stats: true }]]) });
      if (on.ref) return child(on, text, e.line, n === 'FindFirstChild' || e.args.length > 1 || e.args[1]?.k === 'Bool', n); return {};
    }
    if (/^FindFirst(Child|Ancestor)(OfClass|WhichIsA)$/.test(n) && text) return API.classes[text] ? { cls: text } : API.also.classes.includes(text) ? {} : (say('error', e.line, `There is no class called “${text}”.`), {});
    if (on.mod) { value(f, scope); return {}; }
    if (n === 'Clone' && on.ref) return { cls: known(on), fresh: true, kids: on.ref }; const cls = known(on); if (cls && API.classes[cls]) { const m = member(cls, n); const t = m && /\):\s*(\w+)\??$/.exec(m.m[2])?.[1]; if (t && API.classes[t] && t !== 'Instance') return { cls: t }; } return {};
  }

  /* ---- going through the code ---- */
  const ctx0 = { fns: [], safe: false, loop: null, tick: null };
  function run(list, scope, ctx) { for (const x of list) step(x, scope, ctx); }
  function step(x, scope, ctx) {
    switch (x.k) {
      case 'Local': { x.v.forEach(v => expr(v, scope, ctx)); x.vars.forEach((v, i) => { const got = x.v[i] ? value(x.v[i], scope) : {}; bind(scope, v.n, got.ref || got.mod || got.stats || got.cls || got.gone || got.from ? got : API.classes[v.type] ? { cls: v.type } : {}); }); return; }
      case 'LocalFunction': bind(scope, x.n, { fn: x.fn }); return func(x.fn, scope, ctx, x.n);
      case 'Function': if (x.path.k === 'Dot') value(x.path.of, scope); return func(x.fn, scope, ctx, x.path.n);
      case 'Set': x.v.forEach(v => expr(v, scope, ctx)); x.to.forEach((t, i) => { if (t.k === 'Name') { if (!find(scope, t.n)) { bind({ has: rootScope.has }, t.n, {}); if (!x.op) say('tip', x.line, `“${t.n}” is a global. Write “local ${t.n}” so other code can’t change it.`); } return; } assign(t, x.v[i], scope, ctx, x); }); return;
      case 'Do it': return expr(x.v, scope, ctx);
      case 'Do': return run(x.body, inner(scope), ctx);
      case 'While': expr(x.test, scope, ctx); forever(x, scope); return run(x.body, inner(scope), { ...ctx, loop: x });
      case 'Repeat': { const c = inner(scope); forever(x, scope); run(x.body, c, { ...ctx, loop: x }); return expr(x.test, c, ctx); }
      case 'For': { x.v.forEach(v => expr(v, scope, ctx)); const c = inner(scope), of = !x.count && x.v[0], v = of?.k === 'Call' && of.method ? value(of.fn.of, scope) : {}; x.vars.forEach((n, i) => bind(c, n.n, API.classes[n.type] ? { cls: n.type } : i === 1 && of?.fn?.n === 'GetPlayers' && known(v) === 'Players' ? { cls: 'Player' } : {})); return run(x.body, c, ctx); }
      case 'If': for (const b of x.list) { if (b.test) expr(b.test, scope, ctx); run(b.body, inner(scope), ctx); } return;
      case 'Return': return x.v.forEach(v => expr(v, scope, ctx));
    }
  }
  function assign(t, v, scope, ctx, x) {
    if (side === 'client' && t.k === 'Dot') { const of = t.of, chain_ = e => e?.k === 'Dot' ? [...chain_(e.of), e.n] : e?.k === 'Call' && e.method ? [...chain_(e.fn.of), e.args[0]?.k === 'Str' ? e.args[0].v : ''] : e?.k === 'Name' ? [e.n] : []; if (t.n === 'Value' && chain_(of).includes('leaderstats')) say('error', x.line, 'This changes leaderstats on the player’s own computer only. The server never sees it, and it isn’t saved. Ask the server with a remote.', 'client stats'); }
    if (t.k === 'At') { expr(t.of, scope, ctx); return expr(t.key, scope, ctx); }
    expr(t.of, scope, ctx); const on = value(t.of, scope), cls = known(on); if (SERVER_ONLY[t.n] || CLIENT_ONLY[t.n]) use(t, t.n, on, x.line, v, scope);
    if (!cls || !API.classes[cls] || on.mod) return; const m = member(cls, t.n), kid = on.ref && p.nodes.get(on.ref)?.kids.get(t.n);
    if (!m && !kid && (on.fresh && !on.kids || on.ref && SERVICES.has(cls))) { const all = chain(cls).flatMap(c => Object.keys(API.classes[c].m)), g = guess(t.n, all); say('error', t.line, `A ${cls} has no property “${t.n}”.${g ? ` Did you mean “${g}”?` : ''}`); } else if (m && m.m[1].includes('r')) say('error', t.line, `${cls}.${t.n} is read only.`); else if (m && m.m[1].includes('n')) say('error', t.line, `Scripts can’t set ${cls}.${t.n}. It is set in Studio.`);
    if (m && m.m[1].includes('d')) say('tip', t.line, `${cls}.${t.n} is outdated.${m.m[4] ? ' ' + m.m[4] : ''}`);
  }
  function func(f, scope, ctx, label, given = []) { const c = inner(scope); f.args.forEach((a, i) => bind(c, a.n, API.classes[a.type] ? { cls: a.type } : given[i] ? { cls: given[i] } : {})); run(f.body, c, { ...ctx, fns: [...ctx.fns, { f, label }], loop: null }); }
  function expr(e, scope, ctx) {
    if (!e) return;
    switch (e.k) {
      case 'Name': if (!find(scope, e.n) && !GLOBALS.has(e.n) && !globals.has(e.n) && !wild) { const at = later.get(e.n), g = !at && guess(e.n, [...later.keys(), ...GLOBALS]); say('error', e.line, `“${e.n}” isn’t defined ${at && at > e.line ? `yet here. It is made on line ${at}, so move that above this function` : 'here'}.${g ? ` Did you mean “${g}”?` : ''}`, 'undefined ' + e.n); } return;
      case 'Dot': expr(e.of, scope, ctx); value(e, scope); if (SERVER_ONLY[e.n] || CLIENT_ONLY[e.n]) use(e, e.n, value(e.of, scope), e.line, null, scope); return;
      case 'At': expr(e.of, scope, ctx); return expr(e.key, scope, ctx);
      case 'Func': return func(e, scope, ctx);
      case 'Table': for (const i of e.items) { expr(i.key, scope, ctx); expr(i.v, scope, ctx); } return;
      case 'Interp': return e.parts.forEach(x => expr(x, scope, ctx));
      case 'If?': return e.list.forEach(x => expr(x, scope, ctx));
      case 'Bin': expr(e.a, scope, ctx); return expr(e.b, scope, ctx);
      case 'Un': case 'Paren': case 'Cast': return expr(e.v, scope, ctx);
      case 'Call': return doCall(e, scope, ctx);
    }
  }
  function doCall(e, scope, ctx) {
    const f = e.fn, name = f.k === 'Dot' ? f.n : f.k === 'Name' ? f.n : '', guard = f.k === 'Name' && (name === 'pcall' || name === 'xpcall'); e.late = ctx.fns.length > 0;
    if (f.k === 'Dot') { f.call = true; expr(f.of, scope, ctx); if (!e.method) value(f, scope); } else expr(f, scope, ctx);
    const on = f.k === 'Dot' ? value(f.of, scope) : {}, cls = known(on); value(e, scope);
    if (e.method && cls && API.classes[cls] && !on.mod) { // the class is known for sure, so a function that isn't on the list would stop the script
      const m = member(cls, name); if (!m) { const g = guess(name, chain(cls).flatMap(c => Object.entries(API.classes[c].m).filter(([, x]) => x[0] === 'm').map(([k]) => k))); say('error', e.line, `${cls} has no function “${name}”.${g ? ` Did you mean :${g}()?` : ''}`); } else if (m.m[1].includes('d')) say('tip', e.line, `${cls}:${name}() is outdated.${m.m[4] ? ' ' + m.m[4] : ''}`);
    }
    if (on.mod && f.k === 'Dot') { const g = gives(on.mod)?.names.get(name); if (g?.args) { const need = g.self ? g.args.length - 1 : g.args.length; if (e.method && !g.self && g.args[0] !== 'self' && !g.more && e.args.length >= g.args.length && g.args.length) say('error', e.line, `${P.nameOf(on.mod.path)}.${name} is made with a dot, but called with a colon, so every value moves one place. Call it with a dot.`); if (!e.method && g.self && !g.more && e.args.length === need) say('error', e.line, `${P.nameOf(on.mod.path)}:${name}() is made with a colon, but called with a dot, so self is wrong. Call it with a colon.`); } }
    if (f.k === 'Name' && ['wait', 'spawn', 'delay'].includes(name) && !find(scope, name) && !globals.has(name)) say('tip', e.line, `${name}() is outdated. Use task.${name}().`);
    if (f.k === 'Dot' && f.of.k === 'Name' && f.of.n === 'Instance' && name === 'new' && e.args.length > 1) say('tip', e.line, 'Set the Parent last, after all properties, instead of as the second value of Instance.new.');
    if (e.method && (SERVER_ONLY[name] || CLIENT_ONLY[name])) { use(f, name, on, e.line, null, scope); if (name === 'InvokeClient') say('risk', e.line, 'InvokeClient can hang the server for ever when a player leaves or cheats. Use a RemoteEvent.'); }
    if (e.method && CAN_FAIL.test(name) && !ctx.safe && !ctx.fns.some(x => x.label && game.guarded(s, x.label)) && (cls ? /Store|HttpService|MessagingService|TeleportService|MarketplaceService|TextService|Path$/.test(cls) : /^(GetAsync|SetAsync|UpdateAsync|IncrementAsync|RemoveAsync)$/.test(name))) say('risk', e.line, `${name} can fail at any time. Put it in pcall and decide what happens then.`, 'pcall ' + name);
    if (ctx.tick && e.method && /^(FireServer|FireAllClients|FireClient)$/.test(name) && !steady(ctx.tick.body)) say('risk', e.line, `${name} runs on every frame here, 60 times a second. Roblox drops messages when there are too many. Send only when something changed, or about 10 times a second with a clock.`, 'flood ' + name);
    if (ctx.tick && e.method && /^(WaitForChild|InvokeServer|GetAsync|SetAsync|LoadAsset|ComputeAsync)$/.test(name) && !ctx.fns.at(-1)?.loose) say('risk', e.line, `${name} waits, and this runs on every frame, so waiting copies pile up. Get it once before the loop.`, 'slow frame ' + name);
    if (e.method && name === 'LoadAnimation' && ctx.fns.some(x => x.on && OFTEN.test(x.on))) say('tip', e.line, 'LoadAnimation runs again each time here. After 256 tracks nothing plays any more. Load it once for each character and only call Play here.', 'loads again');
    if (side === 'client' && e.method && name === 'TakeDamage') say('risk', e.line, 'Damage done on the player’s computer doesn’t count for anyone else, or lets cheaters kill. Ask the server with a remote, and let it check and do the damage.', 'client damage');
    if (e.method && (name === 'GetDataStore' || name === 'GetOrderedDataStore') && e.args[0]?.k === 'Str') facts.stores.push({ n: e.args[0].v, line: e.line });
    // events: what the function gets
    if (e.method && /^(Connect|Once|connect|ConnectParallel)$/.test(name)) {
      if (name === 'connect') say('tip', e.line, ':connect is outdated. Use :Connect.'); const ev = f.of.k === 'Dot' ? f.of : null, src = ev && value(ev.of, scope), c = known(src), m = c && member(c, ev.n), types = m?.m[0] === 'e' ? [...m.m[2].matchAll(/\w+:\s*(\w+)/g)].map(x => API.classes[x[1]] && x[1] !== 'Instance' ? x[1] : null) : ev?.n === 'OnServerEvent' ? ['Player'] : [], h = e.args[0], fn = h?.k === 'Func' ? h : h?.k === 'Name' ? find(scope, h.n)?.fn : null;
      if (ev?.n === 'OnServerEvent' && fn) { checks(fn, 1); flood(fn, e.line, 'OnServerEvent'); } if (ev?.n === 'Touched' && fn) touches(fn, e.line); if (ev?.n === 'PlayerAdded' && c === 'Players' && !ctx.fns.length && side === 'server' && !/GetPlayers\s*\(/.test(code)) say('risk', e.line, 'In Studio, and on a slow start, a player can be in before this line runs, and then gets nothing. Also go through Players:GetPlayers() once with the same function.', 'late join'); const every = ev && /^(Heartbeat|Stepped|RenderStepped|PreRender|PreSimulation|PostSimulation|PreAnimation)$/.test(ev.n);
      const spawned = ctx.fns.some(x => x.on && /^(CharacterAdded|PlayerAdded|Activated|MouseButton1Click|Triggered|Touched|OnServerEvent|OnClientEvent)$/.test(x.on)); if (every && spawned && !/:\s*Disconnect\s*\(/.test(code)) say('tip', e.line, `This ${ev.n} connection is made again each time and never disconnected, so it runs more and more often.`);
      if (h?.k === 'Func') { const sub = inner(scope); h.args.forEach((a, i) => bind(sub, a.n, API.classes[a.type] ? { cls: a.type } : types[i] ? { cls: types[i] } : {})); run(h.body, sub, { ...ctx, safe: false, fns: [...ctx.fns, { f: h, on: ev?.n }], loop: every ? h : null, tick: every ? h : ctx.tick }); if (every) piles(h, e.line, ev.n); return; }
    }
    for (const a of e.args) if (guard && a.k === 'Func') { const c = inner(scope); a.args.forEach(x => bind(c, x.n, {})); run(a.body, c, { ...ctx, safe: true, fns: [...ctx.fns, { f: a }] }); } else if (a.k === 'Func' && ctx.safe) { const c = inner(scope); a.args.forEach(x => bind(c, x.n, {})); run(a.body, c, { ...ctx, fns: [...ctx.fns, { f: a }] }); } else expr(a, scope, ctx);
  }
  function use(node, verb, on, line, v, scope) { // remotes, and things that only work on one side
    if (node.told) return; node.told = true; const cls = known(on), remote = cls ? /Remote(Event|Function)$/.test(cls) : !!PAIR[verb] || /^On(Server|Client)/.test(verb); if (cls && !remote && !['RunService', 'DataModel'].includes(cls)) return;
    if (side === 'server' && CLIENT_ONLY[verb]) say('error', line, `${verb} only works on the client. This script runs on the server.${verb === 'FireServer' ? ' To tell players something use FireClient or FireAllClients.' : ''}`); if (side === 'client' && SERVER_ONLY[verb]) say('error', line, `${verb} only works on the server. This script runs on the client.${verb.startsWith('Fire') ? ' To tell the server something use FireServer.' : ''}`);
    if (remote && !['BindToClose', 'RenderStepped', 'PreRender', 'BindToRenderStep'].includes(verb)) facts.uses.push({ verb, line, name: on.ref ? P.nameOf(on.ref) : on.gone || null }); if (verb === 'OnServerInvoke' && v?.k === 'Func') checks(v, 1);
  }
  function checks(fn, from) { // what a player's computer sends has to be looked at before it is used
    if (fn.seen) return; fn.seen = true; for (const a of fn.args.slice(from)) {
      let used = 0, tested = false, sums = false; L.walk(fn.body, (n, up) => {
        const me = x => x?.k === 'Name' && x.n === a.n; if (me(n)) used++;
        if (n.k === 'Call' && n.args.some(me) && !(n.fn.k === 'Name' && ['print', 'warn'].includes(n.fn.n)) && !(n.fn.k === 'Dot' && /^(Fire|SetAttribute|WaitForChild|TakeDamage|insert|format)/.test(n.fn.n))) tested = true; if (n.k === 'Call' && n.fn.k === 'Dot' && n.fn.of && me(n.fn.of) && n.fn.n === 'IsA') tested = true;
        if (n.k === 'At' && me(n.key) || n.k === 'Un' && n.op === 'not' && me(n.v)) tested = true; if (n.k === 'Bin') { if (['==', '~='].includes(n.op) && (me(n.a) || me(n.b))) tested = true; if (['+', '-', '*', '<', '<=', '>', '>='].includes(n.op) && (me(n.a) || me(n.b))) sums = true; } if (n.k === 'Set' && n.op && n.v.some(me)) sums = true; if (n.k === 'If') for (const b of n.list) if (me(b.test)) tested = true;
      });
      if (!used) continue; if (MONEY.test(a.n) && (sums || !tested)) say('risk', a.line, `The player’s computer sends “${a.n}”, so a cheater can send any number. Let it send only what it wants, and look the number up on the server.`, 'trusts ' + a.n); else if (!tested) say('risk', a.line, `“${a.n}” comes from the player’s computer and is used without a check. Check its type and that it is allowed.`, 'unchecked ' + a.n);
    }
  }
  const steady = body => { let clock = false; L.walk(body, n => { if (n.k === 'If' || n.k === 'Call' && n.fn.k === 'Dot' && n.fn.n === 'clock') clock = true; }); return clock; }; // it thinks before it sends
  function flood(fn, line) { // a remote that makes things, and nothing stops somebody from sending it a thousand times
    if (/cool|debounce|rate|limit|last|busy|throttle|os\.clock|tick\(|time\(/i.test(code)) return; let at = 0; L.walk(fn.body, n => { if (n.k === 'Call' && n.fn.k === 'Dot' && (n.fn.n === 'Clone' && n.method || n.fn.n === 'new' && n.fn.of.k === 'Name' && n.fn.of.n === 'Instance' || n.method && /^(SetAsync|UpdateAsync|GetAsync|TakeDamage)$/.test(n.fn.n))) at ||= n.line; });
    if (at) say('risk', line, 'A cheater can send this hundreds of times a second, and each time it makes, saves or hurts something. Remember when each player last did it, with os.clock(), and return when it is too soon.', 'no cooldown');
  }
  function touches(fn, line) { // Touched fires for every body part, many times
    if (/debounce|cool|last|touched\b(?!:)|taken|collected|used|busy|active|claimed|os\.clock|Destroy\s*\(|CanTouch\s*=\s*false|Disconnect|:Once\(/i.test(code.replace(/\.Touched\b/g, ''))) return; let gives_ = 0; L.walk(fn.body, n => { if (n.k === 'Set' && n.op && /^[+-]/.test(n.op) || n.k === 'Call' && n.method && /^(TakeDamage|FireClient|FireAllClients|LoadCharacterAsync|LoadCharacter)$/.test(n.fn.n)) gives_ ||= n.line; });
    if (gives_) say('risk', gives_, 'Touched fires many times for one step, once for each body part. This counts every one of them. Remember who touched it just now and skip them for a moment.', 'touch again'); void line;
  }
  function forever(x, scope) { // a loop that never lets anything else run
    const t = x.test, on = x.k === 'While' ? t.k === 'Bool' && t.v : t.k === 'Bool' && !t.v; if (!on) return; let stops = false, inside = false; L.walk(x.body, n => { if (['Break', 'Return'].includes(n.k)) stops = true; if (n.k === 'Call') { const c = n.fn, w = c.k === 'Name' ? c.n : c.n || ''; if (/wait|yield|async|invoke|play|step/i.test(w) || c.k === 'Name' && (globals.has(w) || find(scope, w)) || c.k === 'Dot' && c.of.k === 'Name' && value(c.of, scope).mod) stops = true; } });
    if (!stops) say('error', x.line, 'This loop never waits, so the whole game freezes. Put task.wait() in it.'); else piles(x, x.line, 'loop'); void inside;
  }
  function piles(x, line, what) { // makes things again and again and never takes them away
    if (frees || /#\s*[\w.:]*GetChildren\(\)/.test(code)) return; let at = 0; L.walk(x.body, n => { if (n.k === 'Call' && n.fn.k === 'Dot' && (n.fn.n === 'Clone' && n.method || n.fn.n === 'new' && n.fn.of.k === 'Name' && n.fn.of.n === 'Instance')) at ||= n.line; });
    if (at) say('tip', at, `This ${what === 'loop' ? 'loop' : 'runs on every ' + what + ' and'} keeps making new things, and nothing in this script ever removes one. The game gets slower the longer it runs.`, 'piles up');
  }
  const rootScope = { has: new Map(), up: null }; run(read.body, rootScope, ctx0);

  /* ---- the script as a whole ---- */
  if (side === 'server' && !/PlayerRemoving/.test(code)) { const kept = new Map(); L.walk(read.body, n => { if (n.k !== 'Set') return; for (const t of n.to) if (t.k === 'At' && t.of.k === 'Name' && t.key.k === 'Name' && /^(player|plr)$/i.test(t.key.n) && !(n.v[0]?.k === 'Nil')) { if (!kept.has(t.of.n)) kept.set(t.of.n, n.line); } }); const weak = /__mode/.test(code); if (!weak) for (const [name, line] of kept) if (!new RegExp(`\\b${name}\\s*\\[[^\\]]+\\]\\s*=\\s*nil`).test(code)) say('tip', line, `“${name}” keeps something for every player who ever joined. Clear it in Players.PlayerRemoving, or the server gets fuller all day.`, 'keeps ' + name); }
  if (/:\s*GetAsync\s*\(/.test(code) && /:\s*SetAsync\s*\(/.test(code) && !/:\s*UpdateAsync\s*\(/.test(code) && facts.stores.length) say('tip', facts.stores[0].line, 'SetAsync writes over what another server may just have saved. UpdateAsync reads and writes in one go, so nothing gets lost.', 'set over');
  if (spot.never && s.known && !template(p, s)) say('error', 1, s.class === 'LocalScript' ? `A LocalScript never runs in ${short(P.under(s.path))}. Put it in StarterPlayerScripts, StarterGui or StarterCharacterScripts.` : `A Script never runs in ${short(P.under(s.path))}. Put it in ServerScriptService.`); if (spot.twice) say('risk', 1, 'With RunContext Client this runs twice from here: the original and the copy. Use a LocalScript, or move it to ReplicatedStorage.');
  if (s.class === 'ModuleScript') { const g = gives(s); if (g?.none && code.trim()) say('error', s.lines, 'A ModuleScript has to return something. Add “return” with its table at the end.'); else if (g?.many) say('error', read.body.at(-1).line, 'A ModuleScript has to return exactly one value.'); }
  if (/\.Name\s*=\s*["']leaderstats["']/.test(code)) facts.stats = 1; if (facts.stores.length && /SetAsync|UpdateAsync/.test(code) && !/BindToClose/.test(code) && !game.closes) say('risk', facts.stores[0].line, 'Nothing saves when the server closes. Save everyone in game:BindToClose too.');
  if (side === 'client' || /^game\.(Replicated|Starter|Workspace)/.test(s.path) && s.class !== 'Script') for (const m of code.matchAll(/\bsk-[\w-]{20,}|https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/\S+|(?:api_?key|secret|password|auth_?token)\s*=\s*["'][^"'\s]{12,}["']/gi)) say('risk', code.slice(0, m.index).split('\n').length, 'There is a secret in a script that every player can read. Move it to the server, and make a new one, because this one may already be known.');
  return facts;
}

/* ---- the whole game ---- */
function review(p, { only, alone } = {}) { // only: a set of paths to report on. alone: just what each script shows by itself
  const made = new Set(), statNames = new Set(), guards = new Map(); let clones = false, closes = false;
  for (const s of p.scripts) {
    const r = P.tree(s); if (/:Clone\(/.test(s.source)) clones = true; if (/BindToClose/.test(s.source)) closes = true; if (!r.body) { for (const m of s.source.matchAll(/["']([^"'\n]{1,60})["']/g)) made.add(m[1]); continue; } const stats = /leaderstats/.test(s.source), g = new Set(); guards.set(s.path, g);
    L.walk(r.body, (n, up) => { if (n.k === 'Str') { const c = up.at(-1); if (c?.k === 'Call' && c.fn.k === 'Dot' && LOOKUP.has(c.fn.n)) return; made.add(n.v); } if (n.k === 'Table') for (const i of n.items) if (i.n) made.add(i.n); if (stats && n.k === 'Set') n.to.forEach((t, i) => { if (t.k === 'Dot' && t.n === 'Name' && n.v[i]?.k === 'Str' && n.v[i].v !== 'leaderstats') statNames.add(n.v[i].v); }); if (n.k === 'Call' && n.fn.k === 'Name' && /pcall|retry|try|attempt/i.test(n.fn.n)) for (const a of n.args) if (a.k === 'Name' || a.k === 'Dot') g.add(a.n); });
  }
  const game = { made, statNames, clones, closes, side: new Map(), unsure: !!p.more, guarded: (s, label) => !!guards.get(s.path)?.has(label) };
  // which side a shared module runs on: that of whoever requires it
  const first = p.scripts.map(s => look(p, s, game)), from = new Map(); first.forEach((f, i) => { for (const r of f.requires) { if (!from.has(r.path)) from.set(r.path, []); from.get(r.path).push(p.scripts[i].path); } });
  const sideOf = (path, seen = new Set()) => { if (seen.has(path)) return new Set(); seen.add(path); const s = p.scripts.find(x => x.path === path), k = place(s); if (k.side) return new Set([k.side]); const out = new Set(); for (const u of from.get(path) || []) for (const x of sideOf(u, seen)) out.add(x); return out; };
  for (const s of p.scripts) if (s.class === 'ModuleScript' && !place(s).side) { const x = [...sideOf(s.path)]; if (x.length === 1) game.side.set(s.path, x[0]); }
  p.scripts.forEach(s => { s.read = undefined; }); const all = p.scripts.map(s => look(p, s, game)), out = all.flatMap(f => f.problems), say = (path, line, level, text, key) => out.push({ path, line, level, text, key: key || text });
  if (!alone && !p.more) {
    const uses = all.flatMap(f => f.uses.map(u => ({ ...u, path: f.path }))), hears = new Map(); for (const u of uses) { if (!hears.has(u.verb)) hears.set(u.verb, new Set()); hears.get(u.verb).add(u.name); }
    for (const u of uses) if (u.name && PAIR[u.verb]) { const h = hears.get(PAIR[u.verb]); if (!h?.has(u.name) && !h?.has(null)) { const other = [...(h || [])].find(x => x && closest(u.name, [x], 2)); say(u.path, u.line, 'error', `Nothing listens to “${u.name}”: no script uses ${u.name}.${PAIR[u.verb]}.${other ? ` There is one for “${other}”.` : ''}`, 'unheard ' + u.name); } }
    const fired = v => Object.keys(PAIR).filter(k => PAIR[k] === v).flatMap(k => [...(hears.get(k) || [])]); for (const u of uses) if (u.name && /^On/.test(u.verb)) { const f = fired(u.verb); if (!f.includes(u.name) && !f.includes(null)) say(u.path, u.line, 'tip', `Nothing ever sends “${u.name}”, so this never runs.`, 'unsent ' + u.name); }
    const stores = new Map(); for (const f of all) for (const d of f.stores) { if (!stores.has(d.n)) stores.set(d.n, []); stores.get(d.n).push({ path: f.path, line: d.line }); } for (const [n, l] of stores) { const paths = [...new Set(l.map(x => x.path))]; if (paths.length > 1) for (const x of l) say(x.path, x.line, 'risk', `The data store “${n}” is also used in ${paths.filter(q => q !== x.path).map(short).join(', ')}. Two scripts that save the same thing overwrite each other. Let one module do it.`, 'store ' + n); }
    const stats = all.filter(f => f.stats); if (stats.length > 1) for (const f of stats) say(f.path, 1, 'risk', `leaderstats is also made in ${stats.filter(x => x !== f).map(x => short(x.path)).join(', ')}. Players get two of them, and scripts find only one.`, 'two leaderstats');
    const next = new Map(all.map(f => [f.path, f.requires.filter(r => !r.late).map(r => r.path)])), ring = (at, start, seen) => (next.get(at) || []).some(n => n === start || !seen.has(n) && (seen.add(n), ring(n, start, seen))); for (const f of all) for (const r of f.requires) if (!r.late && ring(r.path, f.path, new Set())) say(f.path, r.line, 'error', `This script and ${short(r.path)} require each other, which stops both. Move what they share to a third module, or require it inside the function that needs it.`, 'ring ' + r.path);
  }
  const rank = { error: 0, risk: 1, tip: 2 }; return out.filter(o => !only || only.has(o.path)).sort((a, b) => rank[a.level] - rank[b.level] || (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line));
}
const id = o => `${o.path}|${o.key}`;
const words = list => list.map(o => `- ${o.level === 'error' ? 'ERROR' : o.level === 'risk' ? 'RISK' : 'Tip'} ${short(o.path)}:${o.line} ${o.text}`).join('\n');
module.exports = { review, words, id, place };
