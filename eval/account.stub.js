// Test stand-in for the login. Sends one step straight to OpenRouter, built the same way as Roshift's live gateway builds it for "test-model"
const fs = require('fs'); let n = 0; const LOG = process.env.CALLS, MOST = +process.env.MOST_CALLS || 8;
module.exports = () => ({ turn: () => 0, in: () => true, usage: async () => ({ error: 'test' }), status: async () => ({ in: true, known: true, plan: 'max' }),
  async ai(b, signal) {
    if (n >= MOST) return Response.json({ error: 'TEST CAP: the same number of steps for both versions.', code: 'cap' }, { status: 402 });
    n++; fs.writeFileSync(LOG + '.messages.json', JSON.stringify(b.messages)); fs.writeFileSync(LOG + '.system.txt', String(b.messages[0].content)); const at = Date.now(), body = { model: 'nvidia/nemotron-3.5-super-vl:free', models: ['nvidia/nemotron-3.5-super-vl:free', 'nvidia/nemotron-3.5-lightning:free'], messages: b.messages, tools: b.tools, stream: true, max_tokens: 12000, reasoning: b.effort ? { effort: b.effort } : { enabled: true }, session_id: 'chat-' + b.chat };
    if (process.env.FAKE) { const f = require(process.env.FAKE); return f(b, n); }
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }).catch(e => { n--; throw e; });
    const row = { n, status: r.status, asked: JSON.stringify(b.messages).length + JSON.stringify(b.tools).length };
    if (!r.ok) { const t = await r.text(); fs.appendFileSync(LOG, JSON.stringify({ ...row, error: t.slice(0, 600), limit: r.headers.get('x-ratelimit-limit'), left: r.headers.get('x-ratelimit-remaining'), reset: r.headers.get('x-ratelimit-reset') }) + '\n'); if (r.status !== 200) n--; return Response.json({ error: 'The model is busy right now.', after: 15 }, { status: 503 }); }
    const [a, c] = r.body.tee(); (async () => { let t = ''; for await (const p of c) t += Buffer.from(p).toString('utf8'); const u = [...t.matchAll(/"usage":(\{.*?\})\s*\}/g)].at(-1)?.[1]; fs.appendFileSync(LOG, JSON.stringify({ ...row, ms: Date.now() - at, model: /"model":"([^"]+)"/.exec(t)?.[1], usage: u?.slice(0, 300) }) + '\n'); })().catch(() => {});
    return new Response(a, { headers: { 'Content-Type': 'text/event-stream' } });
  },
  login() {}, cancel() {}, finish: async () => '/', logout: async () => ({}), buy() {}, manage() {} });
