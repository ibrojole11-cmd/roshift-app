// Your Roshift account. Logging in happens in the browser: the website asks Google who you are, then hands a one-time code back to this computer.
// The login is saved in your home folder (.roshift/account.json), readable only by you. The page never sees it, only your name, photo, plan and usage.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const SITE = process.env.ROSHIFT_SITE || 'https://test-landing-jako13.vercel.app';
const DB = process.env.ROSHIFT_DB || 'https://njturzgyxibtwrgsdpjl.supabase.co', KEY = 'sb_publishable_XqUNc2Vg7JEGgOjgCW0XWA_3_f0KFAO'; // this key is meant to be public
const HOME = process.env.ROSHIFT_HOME || path.join(os.homedir(), '.roshift'), FILE = path.join(HOME, 'account.json');
const STRIPE = process.env.ROSHIFT_DB ? /^https?:\/\// : /^https:\/\/(checkout|billing)\.stripe\.com\//;
const b64 = n => crypto.randomBytes(n).toString('base64url'), plain = (text, more) => Object.assign(Error(text), { plain: true, ...more });

module.exports = (port, changed, arrived) => { // changed: somebody logged in or out. arrived: the browser just came back, from logging in or from paying
  let me = null, asked = null, going = null, turn = 0; // me: the saved login. asked: a login waiting in the browser
  try { const x = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (x.refresh_token && x.user?.id) me = x; } catch {}
  function keep(next) {
    me = next; if (!me) { fs.rmSync(FILE, { force: true }); return; }
    fs.mkdirSync(HOME, { recursive: true, mode: 0o700 }); fs.writeFileSync(FILE + '.new', JSON.stringify(me), { mode: 0o600 }); fs.renameSync(FILE + '.new', FILE);
  }
  const set = next => { keep(next); turn++; changed(); };
  const ask = async (at, body, more = {}) => {
    let r; try { r = await fetch(DB + at, { method: body ? 'POST' : 'GET', headers: { apikey: KEY, 'Content-Type': 'application/json', ...more }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(25000) }); } catch { throw plain('Roshift can’t be reached. Check your internet and try again.', { offline: true }); }
    return { code: r.status, data: await r.json().catch(() => null) };
  };
  const session = x => { const m = x.user.user_metadata || {}, photo = m.avatar_url || m.picture || ''; return { access_token: x.access_token, refresh_token: x.refresh_token, until: Date.now() + (x.expires_in || 3600) * 1000, user: { id: x.user.id, email: x.user.email || '', name: String(m.full_name || m.name || x.user.email || 'You').slice(0, 60), photo: /^https:\/\//.test(photo) ? photo : '' } }; };
  function token() { // a login lasts an hour, then it is swapped for a new one. Only one swap at a time
    if (!me) throw plain('Log in first.', { out: true }); if (me.until - Date.now() > 60000) return me.access_token;
    return going ??= (async () => {
      const was = me; try {
        const { code, data } = await ask('/auth/v1/token?grant_type=refresh_token', { refresh_token: was.refresh_token });
        if (me !== was) throw plain('Log in first.', { out: true }); // logged out in the meantime
        if (code === 200 && data?.access_token) { keep(session(data)); return me.access_token; }
        if (code === 400 || code === 401 || code === 403) { set(null); throw plain('You were logged out. Log in again.', { out: true }); }
        throw plain('Roshift can’t be reached right now. Try again in a minute.', { offline: true });
      } finally { going = null; }
    })();
  }
  const mine = async () => ({ Authorization: `Bearer ${await token()}` });
  let offer = { at: 0, yearly: false, off: 0, save: 0 }; // what the server sells right now: yearly plans, percent off a month, and percent off a year
  const some = n => Number.isInteger(n) && n > 0 && n < 91 ? n : 0;
  const offers = async () => { if (Date.now() - offer.at > 3e5) try { const { code, data } = await ask('/functions/v1/billing'); if (code === 200 && data) { const d = data.sale || data; offer = { at: Date.now(), yearly: d.yearly === true, off: some(d.off), save: data.sale ? some(d.save) : 20 }; } else offer.at = Date.now() - 24e4; } catch { offer.at = Date.now() - 24e4; } return offer; }; // no answer: asked again in a minute
  const trips = []; // the random words of payments that were opened. Stripe's page comes back with one, so no other website can pretend
  const pay = async body => {
    const word = b64(18), { code, data } = await ask('/functions/v1/billing', { ...body, app: true, back: `${port}.${word}` }, await mine());
    if (code !== 200 || !STRIPE.test(data?.url || '')) throw plain(data?.error || 'The payment page can’t be reached right now. Nothing was charged.'); trips.push(word); if (trips.length > 20) trips.shift(); return { url: data.url, home: SITE };
  };
  const door = async (options = {}) => { try { return await fetch(DB + '/functions/v1/ai', { ...options, headers: { apikey: KEY, 'Content-Type': 'application/json', ...await mine() } }); } catch (e) { if (e.plain && e.out) throw plain(e.message, { act: 'login' }); throw e; } };
  return {
    turn: () => turn, in: () => !!me,
    ai: (body, signal) => door({ method: 'POST', body: JSON.stringify(body), signal }), // one step of a chat. The server checks your limits first
    async usage() { // what you used and when it resets, straight from the server
      if (!me) return { error: 'Log in first.' }; try { const r = await door({ signal: AbortSignal.timeout(20000) }), x = await r.json(); return r.ok ? x : { error: x?.error || 'Your usage can’t be loaded right now.' }; } catch (e) { return { error: e.plain ? e.message : 'Your usage can’t be loaded right now.' }; }
    },
    login() { // gives back the page to open in the browser
      const secret = b64(48), word = b64(24); asked = { secret, word, at: Date.now() };
      return { url: `${SITE}/?app=${port}.${word}.${crypto.createHash('sha256').update(secret).digest('base64url')}` };
    },
    cancel() { asked = null; return {}; },
    async finish(q) { // the browser comes back here with the code
      const a = asked, word = q.get('state') || '', code = q.get('code') || '';
      if (!a || Date.now() - a.at > 6e5 || word.length !== a.word.length || !crypto.timingSafeEqual(Buffer.from(word), Buffer.from(a.word)) || !code) return `${SITE}/?signed=no`;
      asked = null; try { const { code: got, data } = await ask('/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: a.secret }); if (got !== 200 || !data?.user?.id) return `${SITE}/?signed=no`; set(session(data)); arrived?.(); return `${SITE}/?signed=yes`; } catch { return `${SITE}/?signed=no`; }
    },
    paid(q) { // back from Stripe: a plan, an amount, "no" for nothing bought, or "back" from changing a card or plan
      const what = /^(lite|plus|max|no|back|\d{1,3})$/.exec(q.get('paid') || '')?.[0] || 'back', i = trips.indexOf(q.get('word') || ''); if (i >= 0) { trips.splice(i, 1); arrived?.(what); }
      return `${SITE}/?paid=${what}&app=1`;
    },
    async logout() { const was = me; set(null); if (was) await ask('/auth/v1/logout?scope=local', {}, { Authorization: `Bearer ${was.access_token}` }).catch(() => {}); return {}; },
    async status() { // who is logged in, their plan and what they bought
      if (!me) return { in: false }; let row = null, late = false; const { yearly, off, save } = await offers(), sale = { yearly, off, save };
      try { const { code, data } = await ask('/rest/v1/accounts?select=plan,paid_plan,status,renews_at,cancels,extra_bought_cents,extra_used_cents,launch_spot' + (yearly ? ',yearly' : ''), null, await mine()); if (code === 200) row = data?.[0] || {}; } catch (e) { if (e.out) return { in: false }; late = true; }
      if (!me) return { in: false }; const { name, email, photo, id } = me.user, base = { in: true, id, name, email, photo, sale };
      if (!row) return { ...base, known: false, offline: late };
      return { ...base, known: true, plan: row.plan || 'none', paid: !!row.paid_plan, late: row.status === 'past_due', renews: row.renews_at || '', cancels: !!row.cancels, yearly: !!row.yearly, launch: !!row.launch_spot, bought: { total: (row.extra_bought_cents || 0) / 100, used: (row.extra_used_cents || 0) / 100 } };
    },
    async feedback({ stars, message = '', asked = '', answer = '', model = '', version = '' }) { // what somebody thinks of an answer. Only the makers of Roshift can read it
      if (![1, 2, 3, 4, 5].includes(stars)) throw plain('Pick 1 to 5 stars first.'); const cut = (t, n) => String(t).slice(0, n) || null;
      const { code, data } = await ask('/rest/v1/feedback', { stars, message: cut(message, 2000), asked: cut(asked, 4000), answer: cut(answer, 8000), model: cut(model, 60), app_version: cut(version, 20) }, { ...await mine(), Prefer: 'return=minimal' });
      if (code !== 201) throw plain(data?.message === 'Too much feedback' ? 'That’s a lot of feedback for one day. Thank you! Try again tomorrow.' : 'Your feedback couldn’t be sent right now. Try again in a minute.'); return {};
    },
    buy: b => pay({ do: 'buy', agreed: b.agreed === true, ...(b.plan ? { plan: String(b.plan), ...(['month', 'year'].includes(b.every) && { every: b.every }) } : { dollars: +b.dollars }) }),
    manage: () => pay({ do: 'manage' }),
  };
};
