// Auto Playtest: plays the game once from start to end and says for each check if it works.
// Nothing counts as working because the AI says so. Every check reads a real value out of the running game.
const PIECE = 3, FPS = 3, MOST_FRAMES = 90, MOST_TIME = +process.env.PLAY_TIME || 240000; // the clip is recorded in pieces of 3 seconds, 30 seconds at most
const ERRORS = 'No errors in the scripts';
const wait = ms => new Promise(r => setTimeout(r, ms)), short = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const CALLED = { character_navigation: 'walking there', user_keyboard_input: 'pressing the keys', user_mouse_input: 'clicking', execute_luau: 'its code', screen_capture: 'the picture' };
const READY = 'local player = game:GetService("Players").LocalPlayer\nfor _ = 1, 80 do\n\tlocal body = player.Character\n\tif body and body:FindFirstChildOfClass("Humanoid") and body:FindFirstChild("HumanoidRootPart") then\n\t\treturn true\n\tend\n\ttask.wait(.1)\nend\nreturn false';

// tries the check until it's true or the time is up. A text or a number isn't an answer: in Luau both would count as true
const trying = (code, seconds) => `local function test()
${/\breturn\b/.test(code) ? code : 'return ' + code}
end
local limit = os.clock() + ${seconds}
local ran, good, why
repeat
	ran, good, why = pcall(test)
	if ran and good and type(good) ~= "string" and type(good) ~= "number" then
		return "yes"
	end
	task.wait(.15)
until os.clock() > limit
if not ran then
	return "broken", tostring(good)
elseif good == nil and why == nil then
	return "broken", "it gave back nothing. It has to return true or false"
elseif type(good) == "string" or type(good) == "number" then
	return "broken", "it gave back " .. tostring(good) .. ". It has to return true or false"
end
return "no", if why == nil then "" else tostring(why)`;

module.exports = ({ use, ask, peer, repair, tool, check, keep, frames, movie }) => {
  function film() { // records while the checks run. Nobody has to know how long they will take
    const shots = []; let on = true, held = 0, piece = Promise.resolve(), why = '', end = 0;
    const going = (async () => {
      while (on && shots.length < MOST_FRAMES) {
        if (held) { await wait(50); continue; }
        piece = ask('Client', 'screen_record', { seconds: PIECE, fps: FPS, width: 480 }, 60);
        try { const got = (await piece).pictures.sort((a, b) => a.at - b.at), from = got[0]?.at || 0; for (const f of got) shots.push({ at: end + f.at - from, png: f.png }); end = (shots.at(-1)?.at || 0) + 1 / FPS; if (!got.length) break; }
        catch (e) { why = e.message; break; }
      }
    })();
    return {
      async still() { held++; try { await piece.catch(() => {}); const r = await ask('Client', 'screen_capture', { width: 960 }, 60); return Buffer.from(r.png, 'base64'); } finally { held--; } }, // one clear picture, between two pieces
      async done() { on = false; await going; if (shots.length < 2) return { why }; try { return { clip: keep(movie(shots).png, { type: 'recording' }) }; } catch (e) { return { why: e.message }; } },
    };
  }
  function ready(checks) { // everything is looked at before the game starts, so a typing mistake doesn't cost a playtest
    const names = new Set();
    return checks.map((c, n) => {
      let name = short(c.name, 80); while (names.has(name.toLowerCase())) name += ' again'; names.add(name.toLowerCase()); if (!c.expect.trim()) throw Error(`checks[${n + 1}].expect is empty.`);
      const steps = (c.steps || []).map((s, i) => {
        const schema = tool(s.tool).input_schema, args = repair.fix(schema, s.args || {}, []); try { check(schema, args); } catch (e) { throw Error(`checks[${n + 1}].steps[${i + 1}] (${s.tool}): ${e.message}`); }
        if (s.tool === 'execute_luau' && args.data_model !== 'Client') args.data_model = 'Server'; return { tool: s.tool, args };
      });
      return { name, steps, expect: c.expect, side: c.side || 'Server', within: c.within ?? 5 };
    });
  }
  async function works(c) { // '' when it does, or why not
    const r = await ask(c.side, 'execute_luau', { code: trying(c.expect, c.within), timeout: c.within + 12 }, c.within + 25).catch(e => ({ returned: ['broken', e.message] }));
    const [said, why] = r.returned || []; return said === 'yes' ? '' : said === 'no' ? short(why || 'It didn’t happen', 220) : 'The test itself has a mistake: ' + short(why || 'it gave back nothing', 220);
  }
  async function log(level, since) { // the same line many times is one line
    const out = new Map(); for (const dm of ['Server', 'Client']) for (const m of Object.values((await ask(dm, 'get_console_output', { level, since, limit: 200 }, 20).catch(() => ({}))).messages || {})) { const t = short(m.text, 400); if (t && !/RoshiftCode|^Roshift[:. ]/.test(t)) out.set(t, { side: dm, text: t, times: (out.get(t)?.times || 0) + 1 }); }
    return [...out.values()].map(({ times, ...x }) => ({ ...x, ...(times > 1 && { times }) }));
  }

  return async function playtest({ checks }, { live = () => {}, off, mine } = {}) { // live: shows it in the chat. off: the person pressed Stop. mine: the AI started the playtest that is running
    const all = ready(checks), list = [...all.map(c => ({ name: c.name, state: 'waiting' })), { name: ERRORS, state: 'waiting' }], gone = () => off?.aborted;
    const show = () => live({ play: list.map(c => [c.name, c.state, c.why || '']) }), stop = () => use('start_stop_play', { action: 'stop' }); show();
    if (peer('Server') || peer('Client')) { if (!mine) throw Error('The person is playing the game in Studio right now. Don’t stop them. Finish, and say that you couldn’t test it yet because they were playing.'); await stop(); }
    const since = Math.floor(Date.now() / 1000) - 1, pics = []; let camera, clip = {}, errors = [], warnings = [], stuck = '';
    const here = () => { if (!peer('Server')) throw Error('The playtest was stopped in Studio before it was finished. The person may have pressed Stop. Don’t start it again by yourself, and say what wasn’t tested.'); };
    try {
      await use('start_stop_play', { action: 'play' }); if (gone()) throw Error('Stopped');
      await ask('Client', 'execute_luau', { code: READY, timeout: 15 }, 25).catch(() => {}); // a game with a menu first may have no character yet, and that's fine
      camera = film(); const from = Date.now();
      for (const [i, c] of all.entries()) {
        const row = list[i]; if (gone()) throw Error('Stopped'); if (Date.now() - from > MOST_TIME) { row.state = 'skip'; row.why = 'There was no time left for this one'; continue; }
        row.state = 'doing'; show(); let why = '';
        for (const s of c.steps) {
          if (gone()) throw Error('Stopped');
          try { if (s.tool === 'screen_capture') { if (pics.length < 4) pics.push(await camera.still()); } else await use(s.tool, s.args); } catch (e) { if (s.tool === 'screen_capture') continue; why = short(`${CALLED[s.tool][0].toUpperCase() + CALLED[s.tool].slice(1)} didn’t work: ${e.message}`, 220); break; }
        }
        if (peer('Server') && !why) why = await works(c);
        here();
        row.state = why ? 'bad' : 'ok'; row.why = why; if (why && pics.length < 4) await camera.still().then(p => pics.push(p), () => {}); show();
      }
      if (!pics.length) await camera.still().then(p => pics.push(p), () => {}); // one look at how it ended
      const end = list.at(-1); end.state = 'doing'; show(); errors = await log('error', since); warnings = (await log('warning', since)).filter(w => /infinite yield|exhausted|deprecated/i.test(w.text)).slice(0, 5); here();
      const own = errors.filter(e => /:\d+:/.test(e.text)); end.state = own.length ? 'bad' : 'ok'; end.why = own.length ? short(own[0].text, 180) : ''; show();
    } finally {
      const clipped = camera?.done(); if (gone()) clipped?.catch(() => {}); else clip = await clipped || {};
      if (peer('Server') || peer('Client')) await stop().catch(e => { stuck = e.message; });
    }
    const bad = list.filter(c => c.state !== 'ok');
    return { passed: !bad.length, checks: list.map(c => ({ name: c.name, works: c.state === 'ok', ...(c.why && { why: c.why }) })), ...(errors.length && { errors: errors.slice(0, 15) }), ...(warnings.length && { warnings }), ...(clip.why && !clip.clip && { no_clip: clip.why }), ...(stuck && { still_playing: stuck }), media: clip.clip ? [clip.clip] : [], [frames]: pics };
  };
};
module.exports.trying = trying; module.exports.ERRORS = ERRORS;
