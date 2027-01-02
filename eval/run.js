// node run.js <old|new> <out folder> T1 T2 …   Runs the standard tasks through the real app code of that version
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'); const E = __dirname, S = path.dirname(E);
const [, , ver, out, ...ids] = process.argv, TASKS = require('./tasks.json'), PORT = 4780, CONTROL = 4998, B = `http://localhost:${PORT}`;
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => { for (const id of ids) {
  const T = TASKS.find(t => t.id === id), dir = path.join(E, out, id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const app = path.join(E, 'app-' + ver); fs.rmSync(app, { recursive: true, force: true }); fs.cpSync(ver === 'old' ? path.join(E, 'old/content') : '/home/user/roshift-app/content', app, { recursive: true }); fs.copyFileSync(path.join(E, 'account.stub.js'), path.join(app, 'account.js'));
  const log = n => fs.openSync(path.join(dir, n), 'w');
  const srv = spawn('node', ['server.js'], { cwd: app, env: { ...process.env, NODE_USE_ENV_PROXY: 1, PORT, HOLD: 3000, ROSHIFT_HOME: path.join(dir, 'home'), CALLS: path.join(dir, 'calls.jsonl'), MOST_CALLS: T.steps }, stdio: ['ignore', log('server.log'), log('server.err')] });
  await wait(600);
  let src = fs.readFileSync(path.join(E, 'studio.luau'), 'utf8').replaceAll('http://localhost:4780', B); fs.writeFileSync(path.join(E, 'studio.run.luau'), src);
  const sim = spawn(S + '/tc/lune/bin/lune', ['run', 'studio.run.luau'], { cwd: E, env: { ...process.env, CONTROL, FIXTURE: T.fixture ? path.join(E, 'fixture') : '', SHOTS: '0', PLUGIN: path.join(app, 'Roshift.rbxm'), ROSHIFT_PORT: PORT }, stdio: ['ignore', log('studio.log'), log('studio.err')] });
  const H = { 'Content-Type': 'application/json', 'X-Roshift': 'app' }, get = async p => (await fetch(B + p)).json();
  try {
    let ok = false; for (let i = 0; i < 100 && !ok; i++) { await wait(100); ok = (await get('/api/state').catch(() => ({}))).studio; } if (!ok) throw Error('Studio did not connect');
    fs.writeFileSync(path.join(dir, 'before.json'), await (await fetch(`http://localhost:${CONTROL}/dump`)).text());
    const t0 = Date.now(), r = await (await fetch(B + '/api/ai/start', { method: 'POST', headers: H, body: JSON.stringify({ chat: 'eval-' + id, model: 'shift-pulsar', effort: 'Adaptive', mode: 'full', turns: [{ id: 'a', text: T.prompt }] }) })).json(); if (!r.run) throw Error(JSON.stringify(r));
    const text = await (await fetch(B + '/api/ai/run/' + r.run)).text(); // stays open until it's done
    const last = await (await fetch(B + '/api/ai/run/' + r.run)).text(); fs.writeFileSync(path.join(dir, 'reply.json'), JSON.stringify({ id, version: ver, prompt: T.prompt, seconds: (Date.now() - t0) / 1000, ...JSON.parse(last.trim().split('\n')[0].slice(6)) }, null, 1));
    fs.writeFileSync(path.join(dir, 'after.json'), await (await fetch(`http://localhost:${CONTROL}/dump`)).text());
    const blocks = JSON.parse(fs.readFileSync(path.join(dir, 'reply.json'))).all; const calls = fs.existsSync(path.join(dir, 'calls.jsonl')) ? fs.readFileSync(path.join(dir, 'calls.jsonl'), 'utf8').trim().split('\n').length : 0;
    console.log(id, ver, `${Math.round((Date.now() - t0) / 1000)}s`, calls + ' calls', blocks.map(b => b.k === 'tool' ? `${b.tool}:${b.state}` : b.k === 'fail' ? 'FAIL ' + b.text : b.k).join(' '));
  } catch (e) { console.log(id, 'PROBLEM', e.message); }
  srv.kill(); sim.kill(); await wait(500);
} })();
