// The acceptance test of vfx-gen in the real Roblox Studio, started by real-studio.sh:
//   curl -fsSL https://raw.githubusercontent.com/ibrojole11-cmd/roshift-app/vfx-gen/test/real-studio.sh | bash
// It plays the part of the AI: sends the blue lightning design, changes it, and asks Studio itself what is really there.
const fs = require('fs'), path = require('path'), B = `http://127.0.0.1:${process.env.PORT || 4780}`, OUT = process.env.OUT || '.', NAME = 'Lightning Impact', H = { 'Content-Type': 'application/json', 'X-Roshift': 'app' };
const wait = ms => new Promise(r => setTimeout(r, ms)), get = at => fetch(B + at).then(r => r.json()), tool = (name, args) => fetch(B + '/api/tool', { method: 'POST', headers: H, body: JSON.stringify({ name, args }) }).then(r => r.json());
const lines = [], pictures = []; let bad = 0; const say = t => { console.log(t); lines.push(t); }, is = (what, ok, why) => { if (!ok) bad++; say(`${ok ? '  OK  ' : '  NOT OK  '}${what}${ok || why == null ? '' : '\n      ' + (typeof why === 'string' ? why : JSON.stringify(why)).slice(0, 900)}`); return ok; };
const luau = async code => { const r = await tool('execute_luau', { code }); if (!r.ok) return { error: r.error }; const s = typeof r.result === 'string' ? r.result : JSON.stringify(r.result), m = /@@(.*?)@@/s.exec(s.replace(/\\"/g, '"')); try { return JSON.parse(m[1]); } catch { return { error: s.slice(0, 600) }; } };
async function vfx(args) { // big effects take longer than one answer, so it asks until it's over
  let r = await tool('vfx_gen', args), now = ''; while (r.ok && r.result.status === 'working') { if (r.result.now !== now) console.log('      ' + (now = r.result.now) + ' ...'); r = await tool('vfx_gen', { action: 'status', name: args.name }); }
  const x = r.ok ? r.result : { error: r.error }; for (const m of x.media || []) { const file = `${pictures.length + 1}.png`; try { fs.writeFileSync(path.join(OUT, file), Buffer.from(await (await fetch(B + m.url)).arrayBuffer())); pictures.push([file, m.type === 'recording' ? 'Real Roblox Studio' : 'Roshift’s own preview']); } catch {} } return x;
}
const LOOK = `local RS, H = game:GetService("ReplicatedStorage"), game:GetService("HttpService")
local m, t = workspace:FindFirstChild("VFX") and workspace.VFX:FindFirstChild("${NAME}"), RS:FindFirstChild("VFX") and RS.VFX:FindFirstChild("${NAME}")
local function f(n) for _, x in m:GetDescendants() do if x:GetAttribute("Item") == n then return x end end end
local function out(v) print("@@" .. H:JSONEncode(v) .. "@@") return "@@" .. H:JSONEncode(v) .. "@@" end
if not m or not t then return out({ gone = true, placed = m ~= nil, template = t ~= nil }) end
`;
function page() { const e = s => String(s).replace(/[&<]/g, c => ({ '&': '&amp;', '<': '&lt;' })[c]); fs.writeFileSync(path.join(OUT, 'result.txt'), lines.join('\n') + '\n'); fs.writeFileSync(path.join(OUT, 'result.html'), `<!doctype html><meta charset="utf-8"><title>vfx-gen in Roblox Studio</title><style>body{background:#161616;color:#eee;font:15px/1.5 system-ui;max-width:900px;margin:30px auto;padding:0 20px}img{width:100%;border-radius:10px;margin:6px 0 24px}pre{white-space:pre-wrap;background:#222;padding:16px;border-radius:10px}</style><h1>vfx-gen in Roblox Studio</h1>${pictures.map(([f, t]) => `<div>${e(t)}</div><img src="${f}">`).join('')}<pre>${e(lines.join('\n'))}</pre>`); }
(async () => {
  for (const f of ['result.html', 'result.txt']) fs.rmSync(path.join(OUT, f), { force: true }); for (let i = 0; ; i++) { try { await get('/api/state'); break; } catch { if (i > 60) { console.log(`Roshift didn’t start. Look in ${path.join(OUT, 'server.log')}`); process.exit(1); } await wait(300); } }
  const put = await fetch(B + '/api/plugin/add', { method: 'POST', headers: H, body: '{}' }).then(r => r.json()); if (!put.ok || put.added === false) say('  The new plugin couldn’t be put in your Documents folder. When your Mac asks if Terminal may open Documents, press Allow. Then run this again.');
  console.log('\n3. Now close Roblox Studio completely (Command + Q), open it again, and make a NEW Baseplate.\n   Then press the Roshift button in the Plugins tab if it doesn’t connect by itself.\n   This uploads the pictures and shapes of the effect to your Roblox account.\n   I’m waiting for Studio ...');
  const from = Date.now(); let s, told = false; for (;;) { s = await get('/api/state'); if (s.studio && !s.oldPlugin) break; if (s.studio && s.oldPlugin && !told) { told = true; console.log('   Studio is connected, but with the old plugin. Close Studio completely and open it again.'); } if (Date.now() - from > 15 * 60000) { console.log('   Studio didn’t connect in 15 minutes, so I stopped. Nothing was tested.'); process.exit(1); } await wait(1000); }
  say(`\nStudio is connected: ${s.place || 'no name'}`); const mark = Date.now();

  console.log('\n4. Making the blue lightning ground impact. This can take a few minutes ...');
  let r = await vfx({ action: 'create', name: NAME, design: require('./vfx-design.js'), position: [0, 0, 0] });
  const inside = is('made, uploaded and built in Studio', r.in_studio && r.status === 'done', r.error || r.steps); if (r.steps) for (const [k, v] of Object.entries(r.steps)) say(`        ${k}: ${v}`); if (r.studio?.notes) say('        Studio says: ' + [].concat(r.studio.notes).join(' | '));
  if (inside) {
    const film = r.steps['Play in Studio']; is('Studio played it and took pictures', film === 'done', film);
    let v = await luau(LOOK + `local k, real, empty = {}, 0, 0 for _, x in t:GetDescendants() do k[x.ClassName] = (k[x.ClassName] or 0) + 1 if x:IsA("ParticleEmitter") or x:IsA("Beam") then if x.Texture:match("^rbxassetid://%d+") then real += 1 else empty += 1 end end end
return out({ kinds = k, real = real, empty = empty, placed = #m:GetDescendants() })`);
    is('Studio itself finds the effect in Workspace and ReplicatedStorage', v.kinds, v); if (v.kinds) { say('        ' + Object.entries(v.kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ')); is(`every particle and beam has its own uploaded picture (${v.real})`, v.real > 0 && !v.empty, v); }

    console.log('\n5. Changing it: a slower wave, and something moved by hand before that ...');
    v = await luau(LOOK + `m:PivotTo(CFrame.new(12, 0, 0)) f("sparks").Acceleration = Vector3.new(0, 7, 0) return out({ done = true })`); is('moved and changed by hand', v.done, v);
    r = await vfx({ action: 'edit', name: NAME, changes: { layers: { 'ground wave': { props: { Lifetime: 1.1 } } } } }); is('only the wave was changed', r.in_studio && r.studio?.changed_only?.changed === 1 && !r.studio.changed_only.added && !r.studio.changed_only.removed, r.error || r.studio);
    v = await luau(LOOK + `return out({ wave = f("ground wave").Lifetime.Max, x = m:GetPivot().X, hand = f("sparks").Acceleration.Y })`); is('the wave is slower, and what was done by hand stayed', Math.abs(v.wave - 1.1) < .01 && Math.abs(v.x - 12) < .1 && v.hand === 7, v);

    console.log('\n6. Studio now opens its save window. Press Save to keep the effect as a Roblox model file ...');
    r = await tool('vfx_gen', { action: 'export', name: NAME }); if (r.ok && !r.result.saved) say('  The save window was closed, so there is no model file. That’s fine.'); else is('saved as a Roblox model file', r.ok && r.result.saved, r.error);
  }
  say(`\n${bad ? `${bad} thing${bad === 1 ? '' : 's'} didn’t work.` : 'Everything worked in real Roblox Studio.'} It took ${Math.round((Date.now() - mark) / 1000)} seconds.`); page();
  console.log(`\nCopy everything from “Studio is connected” to here and send it to Claude.\nThe pictures are in ${path.join(OUT, 'result.html')}\n${inside ? 'You can look at the effect in Studio: Workspace > VFX > ' + NAME + '. Press Play to see it.\n' : ''}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('The test stopped: ' + e.message); process.exit(1); });
