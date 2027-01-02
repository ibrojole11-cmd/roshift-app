// Measures the screens of the game: what is cut off, covered, crooked, too small or hard to read. A picture shows if it is beautiful, this shows if it is right.
const MOST = 2200, SHOW = 18;

// runs in Studio and only reads. Everything is asked carefully, so a property that isn't there never stops it
const READ = only => `local only = ${JSON.stringify(only || '').replace(/\\u/g, '')}
local root = if game:GetService("RunService"):IsRunning() then game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui", 5) else game:GetService("StarterGui")
local function get(i, k) local ok, v = pcall(function() return i[k] end) return if ok then v else nil end
local function rgb(c) return if typeof(c) == "Color3" then { math.round(c.R * 255), math.round(c.G * 255), math.round(c.B * 255) } else nil end
local out, screens, n, bar = {}, {}, 0, 0 pcall(function() bar = game:GetService("GuiService"):GetGuiInset().Y end)
local function name(i) local p = {} while i and i ~= root do table.insert(p, 1, i.Name) i = i.Parent end return table.concat(p, ".") end
local function read(i, up, scale, z)
	if n >= ${MOST} then return end
	n += 1
	local id, at, size = n, i.AbsolutePosition, i.AbsoluteSize
	local own = i:FindFirstChildOfClass("UIScale") if own then scale *= own.Scale end
	local o = { i = id, up = up, c = i.ClassName, n = i.Name, x = at.X, y = at.Y, w = size.X, h = size.Y, z = z, r = get(i, "AbsoluteRotation"), bt = i.BackgroundTransparency, b = rgb(i.BackgroundColor3), clip = get(i, "ClipsDescendants"), line = get(i, "BorderSizePixel"), order = i.LayoutOrder, press = i:IsA("GuiButton") or nil, auto = get(i, "AutoButtonColor") }
	local text = get(i, "Text")
	if text ~= nil then
		local shown = get(i, "ContentText") if shown == nil or shown == "" then shown = text end
		if shown == "" and i:IsA("TextBox") then shown = get(i, "PlaceholderText") or "" end
		if #shown > 0 and i.TextTransparency < .9 then
			local stop = get(utf8, "offset") and select(2, pcall(utf8.offset, shown, 61)) if type(stop) == "number" then shown = string.sub(shown, 1, stop - 1) end
			local b, f = i.TextBounds, get(i, "FontFace")
			o.t, o.tw, o.th, o.fits, o.ts, o.best, o.tc, o.ax, o.ay, o.cut, o.wrap = shown, b.X, b.Y, i.TextFits, i.TextSize * scale, i.TextScaled, rgb(i.TextColor3), i.TextXAlignment.Name, i.TextYAlignment.Name, i.TextTruncate.Name ~= "None", i.TextWrapped
			o.font = if f then string.match(f.Family, "([^/]+)%.json$") or f.Family else tostring(get(i, "Font"))
		end
	end
	local picture = get(i, "Image") if picture ~= nil then o.pic = #tostring(picture) > 0 end
	if i:IsA("ViewportFrame") then o.view = i.CurrentCamera ~= nil and i:FindFirstChildWhichIsA("BasePart", true) ~= nil end
	if i:IsA("ScrollingFrame") then local c, s = i.AbsoluteCanvasSize, i.AbsoluteWindowSize o.scroll = { c.X, c.Y, s.X, s.Y, i.CanvasPosition.X, i.CanvasPosition.Y } end
	local kids = {}
	for _, k in i:GetChildren() do
		if k:IsA("UIGridStyleLayout") then o.lay = k.ClassName elseif k:IsA("UIStroke") and k.Enabled then o.edge = (o.edge or 0) + 1 elseif k:IsA("UIGradient") and k.Enabled then o.grad = true elseif k:IsA("GuiObject") and k.Visible then table.insert(kids, k) end
	end
	table.insert(out, o)
	for _, k in kids do read(k, id, scale, k.ZIndex) end
end
for _, s in root:GetDescendants() do
	if s:IsA("ScreenGui") and s.Enabled and (only == "" or string.lower(s.Name) == string.lower(only) or string.lower(name(s)) == string.lower(only)) then
		local own = s:FindFirstChildOfClass("UIScale") n += 1
		local id = n
		for _, k in s:GetChildren() do if k:IsA("GuiObject") and k.Visible then read(k, id, if own then own.Scale else 1, k.ZIndex) end end
		table.insert(screens, { i = id, n = s.Name, x = s.AbsolutePosition.X, y = s.AbsolutePosition.Y, w = s.AbsoluteSize.X, h = s.AbsoluteSize.Y, z = s.DisplayOrder, top = bar })
	end
end
return game:GetService("HttpService"):JSONEncode({ screens = screens, things = out, more = n >= ${MOST} })`;

const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const meet = (a, b) => ({ x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), w: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) });
const px = v => String(+v.toFixed(1));

function measure({ screens, things, more }, phone = false) { // pure numbers in, words out
  const by = new Map(things.map(o => [o.i, o])), home = new Map(screens.map(s => [s.i, s])), kids = new Map(), found = [];
  for (const o of things) { if (!kids.has(o.up)) kids.set(o.up, []); kids.get(o.up).push(o); }
  const ups = function* (o) { for (let u = by.get(o.up); u; u = by.get(u.up)) yield u; }, screenOf = o => { let u = o; while (by.has(u.up)) u = by.get(u.up); return home.get(u.up); };
  const where = o => { const p = [o.n]; for (const u of ups(o)) p.unshift(u.n); return [screenOf(o)?.n, ...p].join('.'); };
  const inside = (o, u) => { for (const x of ups(o)) if (x === u) return true; return false; };
  for (const o of things) { // what of it can really be seen
    let r = { x: o.x, y: o.y, w: o.w, h: o.h }; for (const u of ups(o)) if (u.clip || u.scroll) r = meet(r, u); o.seen = r; o.gone = r.w < 1 || r.h < 1; o.turned = Math.abs(o.r || 0) > .5 || [...ups(o)].some(u => Math.abs(u.r || 0) > .5);
    if (o.t != null) { const w = Math.min(o.tw, o.w), h = Math.min(o.th, o.h); o.words = { x: o.x + (o.ax === 'Left' ? 0 : o.ax === 'Right' ? o.w - w : (o.w - w) / 2), y: o.y + (o.ay === 'Top' ? 0 : o.ay === 'Bottom' ? o.h - h : (o.h - h) / 2), w, h }; }
  }
  const say = (weight, kind, o, what, fix) => found.push({ weight, kind, where: where(o), what, fix }), live = things.filter(o => !o.gone && o.w > 0 && o.h > 0), texts = live.filter(o => o.t != null && o.words.w > 1);

  for (const o of texts) {
    if (!o.fits && !o.cut) say(10, 'cut', o, `“${o.t}” is cut off: the words need more room than ${px(o.w)} x ${px(o.h)}`, 'make the box bigger, the words shorter, or TextTruncate AtEnd for a name');
    if (o.ts && !o.best && o.ts < 11.5) say(6, 'tiny', o, `the letters are ${px(o.ts)} pixels high on this screen`, '14 or more, 13 only for quiet capitals');
    if (/^(Label|Button|TextLabel|TextButton|TextBox|Text)$/.test(o.t)) say(9, 'left', o, `still says “${o.t}”`, 'give it its real words, or Text empty');
    if (/^(SourceSans|Legacy|Arial|LegacyArial)/.test(o.font || '')) say(5, 'font', o, `uses the default font ${o.font}`, 'take the font of this game’s look');
    if (/\p{Extended_Pictographic}/u.test(o.t)) say(7, 'emoji', o, 'has an emoji', 'a picture you made yourself (ui guide, section 5)');
    if (!o.edge) { // letters against what lies behind them
      let back = o.bt < .25 ? o : null, soft = false; for (const u of ups(o)) { if (back) break; if (u.pic || u.grad && u.bt > .05) { soft = true; break; } if (u.bt < .25) back = u; }
      const lies = live.filter(p => p !== o && p.up === o.up && p.z < o.z && p.bt < .25 && p.b && meet(p, o.words).w > o.words.w * .8 && meet(p, o.words).h > o.words.h * .6).sort((a, b) => b.z - a.z)[0]; if (lies && back !== o) back = lies;
      if (back && !soft && back.b && o.tc) { const c = contrast(o.tc, back.b), need = o.ts >= 24 ? 3 : 4.5; if (c < need * .85) say(c < 2 ? 9 : 6, 'pale', o, `“${o.t}” is hard to read: contrast ${px(c)} to 1 on ${back.n}`, `${need} to 1 or more: lighter words or a darker surface`); }
    }
  }
  for (const o of live) {
    const s = screenOf(o); if (!s) continue; const all = o.w * o.h > .6 * s.w * s.h, r = o.turned || all ? null : o.t != null && o.bt > .9 ? o.words : o.seen, out = r && Math.max(s.x - r.x, s.y - (s.top || 0) - r.y, r.x + r.w - s.x - s.w, r.y + r.h - s.y - s.h);
    const holds = o.t != null || o.press || o.pic || o.view; if (holds && out > 3 && out < Math.max(s.w, s.h)) say(8, 'off', o, `goes ${px(out)} pixels over the edge of the screen`, 'anchor it to that edge, or make the group smaller with UIScale');
    if (o.press && !o.turned && !all) { const low = Math.min(o.w, o.h); if (low < (phone ? 40 : 28)) say(phone ? 7 : 4, 'touch', o, `is ${px(o.w)} x ${px(o.h)}, too small for a finger`, '44 or more on a phone'); }
    if (o.view === false) say(9, 'empty', o, 'is a 3D picture with nothing in it', 'put the model in and set CurrentCamera'); if (o.pic === false && o.bt > .9 && !(kids.get(o.i) || []).length && !o.press) say(7, 'empty', o, 'is an empty picture', 'give it a picture, or take it away');
    if (o.bt < .9 && o.b && o.b.join() === '163,162,165') say(7, 'grey', o, 'has Roblox’s default grey', 'a colour of your palette'); if (o.line > 0 && o.bt < .9) say(5, 'line', o, 'has the old default border', 'BorderSizePixel 0, and a UIStroke if it needs an edge');
    if (o.scroll) { let x = 0, y = 0; for (const k of kids.get(o.i) || []) { x = Math.max(x, k.x + k.w - o.x + o.scroll[4]); y = Math.max(y, k.y + k.h - o.y + o.scroll[5]); } if (y > o.scroll[1] + 3 && y > o.scroll[3] + 3) say(9, 'reach', o, `its last ${px(y - o.scroll[1])} pixels can never be scrolled to`, 'AutomaticCanvasSize Y and CanvasSize 0'); }
  }
  // words over words, and buttons over buttons
  const clash = (list, rect, weight, kind, tell) => { for (let i = 0; i < list.length && i < 500; i++) for (let j = i + 1; j < list.length && j < 500; j++) { const a = list[i], b = list[j]; if (a.turned || b.turned || a.t != null && a.t === b.t && kind === 'over' || inside(a, b) || inside(b, a)) continue; const m = meet(rect(a), rect(b)); if (m.w > 3 && m.h > 3 && m.w * m.h > .08 * Math.min(rect(a).w * rect(a).h, rect(b).w * rect(b).h)) { if (covered(a, b)) continue; say(weight, kind, a, tell(a, b), 'move one of them, or give them places in one layout'); } } };
  const group = o => { const p = [o]; for (const u of ups(o)) p.unshift(u); return p; }; // a window over the game screen is meant to cover it
  const covered = (a, b) => { const sa = screenOf(a), sb = screenOf(b); if (sa !== sb) return true; const p = group(a), q = group(b); let k = 0; while (p[k] && p[k] === q[k]) k++; const top = [p[k], q[k]].filter(Boolean).sort((x, y) => y.z - x.z || things.indexOf(y) - things.indexOf(x))[0]; const low = top === p[k] ? b : a; return group(top === p[k] ? a : b).slice(k).concat((kids.get(top?.i) || [])).some(u => u.bt < .3 && meet(u, low.words || low).w > (low.words || low).w * .6); };
  clash(texts, o => meet(o.words, o.seen), 9, 'over', (a, b) => `“${a.t}” lies over “${b.t}” (${b.n})`);
  clash(live.filter(o => o.press && o.w * o.h < .6 * (screenOf(o)?.w * screenOf(o)?.h)), o => o.seen, 8, 'both', (a, b) => `covers a part of the button ${b.n}, so a press can go to the wrong one`);
  // order: equal things in equal steps, and edges that nearly meet
  for (const [up, all] of kids) {
    const list = all.filter(o => !o.gone && !o.turned && o.w > 6 && o.h > 6), lay = by.get(up)?.lay; if (list.length < 2) continue; const box = by.get(up) || home.get(up);
    if (!lay) {
      for (const [at, size, side] of [['x', 'w', 'y'], ['y', 'h', 'x']]) {
        const rows = new Map(); for (const o of list) { const k = Math.round(o[side] / 2) + '/' + Math.round(o.w / 3) + '/' + Math.round(o.h / 3); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(o); }
        for (const row of rows.values()) { if (row.length < 3) continue; row.sort((a, b) => a[at] - b[at]); const gaps = row.slice(1).map((o, i) => o[at] - row[i][at] - row[i][size]); const mid = [...gaps].sort((a, b) => a - b)[gaps.length >> 1], same = gaps.filter(g => g < mid * 1.8 + 2); if (Math.min(...gaps) >= 0 && Math.max(...same) - Math.min(...same) > 1.6) say(5, 'gaps', row[0], `and the ${row.length - 1} like it have different gaps: ${gaps.slice(0, 6).map(px).join(', ')}`, 'one UIListLayout or UIGridLayout, or equal numbers'); }
      }
      const near = [], solid = o => o.bt < .9 || o.press || o.pic || o.view, line = { left: o => solid(o) ? o.x : o.t != null && o.ax === 'Left' ? o.words.x : null, right: o => solid(o) ? o.x + o.w : o.t != null && o.ax === 'Right' ? o.words.x + o.words.w : null, top: o => solid(o) ? o.y : null, bottom: o => solid(o) ? o.y + o.h : null }; // only edges somebody can see
      for (const edge in line) for (let i = 0; i < list.length && i < 60; i++) for (let j = i + 1; j < list.length && j < 60; j++) { const a = list[i], b = list[j], p = line[edge](a), q = line[edge](b), d = Math.abs(p - q), m = meet(a, b); if (p != null && q != null && d > 1.2 && d < 3.3 && !(m.w > 0 && m.h > 0)) near.push([d, edge, a, b]); }
      for (const [d, edge, a, b] of near.slice(0, 3)) say(3, 'nearly', a, `and ${b.n} nearly share their ${edge} edge, but are ${px(d)} pixels apart`, 'put both on one line');
    }
  }
  const sizes = [...new Set(texts.filter(o => o.ts).map(o => Math.round(o.best ? o.words.h : o.ts)))].sort((a, b) => b - a), steps = sizes.filter((v, i) => !i || sizes[i - 1] / v > 1.13 || sizes[i - 1] - v > 3), fonts = [...new Set(texts.map(o => o.font).filter(Boolean))], over = [];
  if (sizes.length > 8 && steps.length > 5 || sizes.length > 11) over.push(`${sizes.length} different letter sizes (${sizes.slice(0, 12).join(', ')}). Three to five steps are enough, clearly apart.`);
  if (sizes.length > 1 && texts.length > 5 && sizes[0] / sizes.at(-1) < 1.6) over.push('All letters are nearly the same size, so nothing leads the eye. Make the one thing at least twice as big.'); if (fonts.length > 2) over.push(`${fonts.length} fonts (${fonts.slice(0, 5).join(', ')}). One, or one for titles and one for the rest.`);
  if (texts.filter(o => o.best).length > 4) over.push('TextScaled on many labels gives each one its own size. Use fixed TextSize and one UIScale for the group.');
  if (live.length > 12 && !live.some(o => o.pic || o.view)) over.push('There is no picture at all, only boxes and words.');
  // the same mistake in every card is one mistake
  const groups = new Map(); for (const f of found) { const parts = f.where.replace(/\d+/g, '#').split('.'), k = f.kind + (['touch', 'tiny', 'grey', 'line', 'font'].includes(f.kind) ? '' : parts.at(-1)) + '/' + parts.length + parts[0]; const g = groups.get(k); if (g) g.times++; else groups.set(k, { ...f, times: 1 }); }
  const list = [...groups.values()].sort((a, b) => b.weight - a.weight || b.times - a.times);
  return { screens: screens.map(s => ({ name: s.n, size: `${px(s.w)} x ${px(s.h)}`, things: things.filter(o => screenOf(o) === s).length })), letter_sizes: sizes, fonts, problems: list.length ? list.slice(0, SHOW).map(f => `${f.where}${f.times > 1 ? ` (and ${f.times - 1} more like it)` : ''}: ${f.what}. Fix: ${f.fix}.`) : 'None found.', ...(list.length > SHOW && { more: list.length - SHOW }), ...(over.length && { whole_screen: over }), ...(more && { note: `Only the first ${MOST} things were measured.` }) };
}

module.exports = ({ ask, peer }) => async ({ screen }) => {
  const dm = peer('Client') ? 'Client' : 'Edit', r = await ask(dm, 'execute_luau', { code: READ(screen), timeout: 20 }, 30), raw = r.returned?.[0]; let got; try { got = JSON.parse(raw); } catch { throw Error('The screen couldn’t be measured. Look at it with screen_capture instead.'); }
  const list = x => Array.isArray(x) ? x : Object.values(x || {}); got.screens = list(got.screens); got.things = list(got.things);
  if (!got.screens.length || !got.things.length) throw Error(`There is ${screen ? `no visible screen called ${screen}` : 'no visible screen'} ${dm === 'Edit' ? 'in StarterGui. Screens that a LocalScript builds only exist while playing: start_stop_play first, open the window, then measure' : 'right now. Open the window first, then measure'}.`);
  const s = got.screens[0], out = measure(got, s.h < 500); return { measured: dm === 'Edit' ? 'the objects in StarterGui' : 'the running game', ...out, next: 'These are only the measurable mistakes. Look at it with screen_capture too: is there one thing that leads, a picture, and the look of this game?' };
};
module.exports.measure = measure; module.exports.READ = READ;
