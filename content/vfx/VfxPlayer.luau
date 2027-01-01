--!strict
-- Plays the effects that were made with Roshift.
-- local VFX = require(game.ReplicatedStorage.VFX.VfxPlayer)
-- VFX.play("Name of the effect", position)                        on the server everybody sees it, in a LocalScript only that player
-- VFX.play("Name", part, { follow = true })                       stays on a part, like an aura or the trail of a sword
-- local playing = VFX.play("Name", position, { to = target })     flies to target, if the effect was made to fly
-- playing.stop()                                                  ends an effect that goes on, with its fade out
local CollectionService = game:GetService("CollectionService")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Players = game:GetService("Players")

export type Options = {
	follow: boolean?, -- move with the part that was given
	scale: number?, -- 2 is twice as big
	speed: number?, -- 2 is twice as fast
	to: Vector3?, -- where it flies to
	target: Instance?, -- what a highlight shines around
	parent: Instance?,
	shake: boolean?, -- false: the camera stays still
	preview: boolean?, -- only for Roshift's plugin
}
export type Playing = { model: Model, stop: (now: boolean?) -> (), ended: boolean, length: number }
type Key = { any }
type Item = {
	inst: any, layer: string, class: string, start: number, length: number?, loops: boolean, hit: boolean, late: boolean,
	node: any, far: any, base: CFrame, farBase: Vector3, rides: boolean, around: CFrame, curves: { [string]: { Key } },
	burst: number?, every: number, times: number, sent: number, flicker: number, wander: number, seed: number, on: boolean,
	throw: Vector3?, spin: Vector3, gravity: number, floor: number?, land: number, was: { [string]: any }, skin: any, seen: number,
}

local VFX = {}
local STYLES: { [string]: { any } } = {
	["in"] = { Enum.EasingStyle.Cubic, Enum.EasingDirection.In },
	out = { Enum.EasingStyle.Cubic, Enum.EasingDirection.Out },
	inout = { Enum.EasingStyle.Cubic, Enum.EasingDirection.InOut },
	back = { Enum.EasingStyle.Back, Enum.EasingDirection.Out },
	bounce = { Enum.EasingStyle.Bounce, Enum.EasingDirection.Out },
	elastic = { Enum.EasingStyle.Elastic, Enum.EasingDirection.Out },
}
local function ease(name: string?, t: number): number
	if name == "hold" then
		return 0
	end
	local style = STYLES[name or "linear"]
	return if style then TweenService:GetValue(t, style[1], style[2]) else t
end
local function value(v: any): any -- what the Timeline holds, as a number, a Vector3 or a Color3
	if type(v) == "table" then
		return Vector3.new(v[1], v[2], v[3])
	elseif type(v) == "string" then
		return Color3.fromHex(v)
	end
	return v
end
local function at(keys: { Key }, t: number): any
	local first, last = keys[1], keys[#keys]
	if t <= first[1] then
		return first[2]
	end
	for i = 2, #keys do
		local a, b = keys[i - 1], keys[i]
		if t < b[1] then
			local k, from, to = ease(b[3], (t - a[1]) / (b[1] - a[1])), a[2], b[2]
			if typeof(from) ~= typeof(to) then -- one size for all sides, and one for each
				from = if type(from) == "number" then Vector3.one * from else from
				to = if type(to) == "number" then Vector3.one * to else to
			end
			if type(from) == "number" then
				return from + (to - from) * k
			end
			return from:Lerp(to, k)
		end
	end
	return last[2]
end
local function degrees(v: Vector3): CFrame
	return CFrame.Angles(math.rad(v.X), math.rad(v.Y), math.rad(v.Z))
end
local function see(list: any, opacity: number): NumberSequence -- the same transparency, seen less
	if typeof(list) == "number" then
		return NumberSequence.new(1 - (1 - list) * opacity)
	end
	local points = {}
	for _, p in (list :: NumberSequence).Keypoints do
		table.insert(points, NumberSequenceKeypoint.new(p.Time, 1 - (1 - p.Value) * opacity))
	end
	return NumberSequence.new(points)
end

local function read(model: Model): ({ Item }, any)
	local timeline = model:FindFirstChild("Timeline")
	local plan = if timeline and timeline:IsA("ModuleScript") then (require :: any)(timeline) else { length = 2, curves = {} }
	local curves: { [string]: { [string]: { Key } } } = {}
	for layer, tracks in plan.curves :: { [string]: any } do
		curves[layer] = {}
		for name, keys in tracks do
			local list = {}
			for _, key in keys do
				table.insert(list, { key[1], value(key[2]), key[3] })
			end
			curves[layer][name] = list
		end
	end
	local zero, items = model:GetPivot(), {}
	local scale = model:GetScale()
	for _, inst in model:GetDescendants() do
		local layer = inst:GetAttribute("Layer")
		if not layer then
			continue
		end
		local any, class = inst :: any, inst.ClassName
		local node, far = any, nil :: any
		if inst:IsA("Beam") or inst:IsA("Trail") then
			node, far = any.Attachment0, any.Attachment1
		elseif not inst:IsA("BasePart") and not inst:IsA("Highlight") then
			node = inst.Parent
		end
		if not node then
			continue -- somebody took a piece out of it. The rest still plays
		end
		local carrier = node.Parent
		local rides = node:IsA("Attachment") and carrier and carrier:GetAttribute("Layer") ~= nil
		local world = if node:IsA("Attachment") then node.WorldCFrame elseif node:IsA("BasePart") then node.CFrame else zero
		local start: any, throw = inst:GetAttribute("Start"), inst:GetAttribute("Throw") :: any
		local base = if rides then node.CFrame else zero:ToObjectSpace(world)
		local floor, gravity, land = inst:GetAttribute("Floor") :: any, ((inst:GetAttribute("Gravity") :: any) or 90) * scale, math.huge
		if throw then
			throw *= scale
			if floor then
				floor *= scale
				local high = base.Y - floor
				land = if high <= 0 and throw.Y <= 0 then 0 else (throw.Y + math.sqrt(math.max(0, throw.Y * throw.Y + 2 * gravity * high))) / gravity
			end
		end
		local was: { [string]: any } = {}
		for _, name in { "Transparency", "Size", "Color", "Color3", "Brightness", "Range", "Width0", "Width1", "EmissiveStrength", "FillTransparency", "OutlineTransparency", "FillColor", "Enabled" } do
			local ok, now = pcall(function()
				return any[name]
			end)
			if ok then
				was[name] = now
			end
		end
		local skin = if inst:IsA("MeshPart") then inst:FindFirstChildOfClass("SurfaceAppearance") :: any else nil
		if skin then
			was.Glow, was.Tint = skin.EmissiveStrength, skin.Color
		end
		if node ~= any and node:IsA("BasePart") then
			was.NodeSize = node.Size
		end
		table.insert(items, {
			inst = any, layer = layer :: any, class = class, start = start or 0, length = inst:GetAttribute("Length") :: any,
			loops = inst:GetAttribute("Loop") == true, hit = inst:GetAttribute("AfterHit") == true, late = inst:GetAttribute("AtStop") == true,
			node = node, far = far, base = base, farBase = if not far then Vector3.zero elseif rides then far.Position else zero:PointToObjectSpace(far.WorldPosition), rides = rides == true,
			around = CFrame.Angles(0, math.rad((inst:GetAttribute("Around") :: any) or 0), 0), curves = curves[layer :: any] or {},
			burst = inst:GetAttribute("Burst") :: any, every = (inst:GetAttribute("Every") :: any) or 0, times = (inst:GetAttribute("Times") :: any) or 1, sent = 0,
			flicker = (inst:GetAttribute("Flicker") :: any) or 0, wander = ((inst:GetAttribute("Wander") :: any) or 0) * scale, seed = #items * 7.31, on = false,
			throw = throw, spin = (inst:GetAttribute("Spin") :: any) or Vector3.zero, gravity = gravity, floor = floor, land = land, was = was, skin = skin, seen = -1,
		})
	end
	return items, plan
end

local function show(item: Item, opacity: number, k: number) -- colours, sizes and light of one thing at this moment
	local inst, was, c = item.inst, item.was, item.curves
	local bright = if c.Bright then at(c.Bright, k) else 1
	local color = if c.Color then at(c.Color, k) else nil
	local fresh = math.abs(opacity - item.seen) > .004
	item.seen = if fresh then opacity else item.seen
	if item.class == "Beam" or item.class == "Trail" then
		if fresh then
			inst.Transparency = see(was.Transparency, opacity)
		end
		if color then
			inst.Color = ColorSequence.new(color)
		end
		if item.class == "Beam" then
			inst.Brightness = was.Brightness * bright
			if c.Width then
				local wide = at(c.Width, k)
				inst.Width0, inst.Width1 = was.Width0 * wide, was.Width1 * wide
			end
		end
	elseif inst:IsA("Light") then
		inst.Brightness = was.Brightness * bright * opacity
		if c.Range then
			inst.Range = was.Range * at(c.Range, k)
		end
		if color then
			inst.Color = color
		end
	elseif item.class == "Decal" then
		inst.Transparency = 1 - (1 - was.Transparency) * opacity
		inst.EmissiveStrength = was.EmissiveStrength * bright
		if color then
			inst.Color3 = color
		end
		if c.Size then
			local size = at(c.Size, k)
			item.node.Size = was.NodeSize * (if type(size) == "number" then Vector3.new(size, 1, size) else Vector3.new(size.X, 1, size.Z))
		end
	elseif item.class == "Highlight" then
		inst.FillTransparency, inst.OutlineTransparency = 1 - (1 - was.FillTransparency) * opacity, 1 - (1 - was.OutlineTransparency) * opacity
		if color then
			inst.FillColor = color
		end
	elseif inst:IsA("BasePart") then
		inst.Transparency = 1 - (1 - was.Transparency) * opacity
		if c.Size then
			inst.Size = was.Size * at(c.Size, k)
		end
		if item.skin then
			item.skin.EmissiveStrength = was.Glow * bright
			if color then
				item.skin.Color = color
			end
		elseif color then
			inst.Color = color
		end
	end
end
local function hide(item: Item)
	item.on, item.seen = false, -1
	if item.class == "ParticleEmitter" or item.class == "Beam" or item.class == "Trail" or item.class == "Highlight" or item.inst:IsA("Light") then
		item.inst.Enabled = false
	else
		item.inst.Transparency = 1
	end
end
local function back(item: Item) -- exactly as it was before it played
	local inst, was = item.inst, item.was
	for _, name in { "Transparency", "Size", "Color", "Color3", "Brightness", "Range", "Width0", "Width1", "EmissiveStrength", "FillTransparency", "OutlineTransparency", "FillColor", "Enabled" } do
		if was[name] ~= nil then
			inst[name] = was[name]
		end
	end
	if item.skin then
		item.skin.EmissiveStrength, item.skin.Color = was.Glow, was.Tint
	end
	if was.NodeSize then
		item.node.Size = was.NodeSize
	end
end

local function shaker(plan: any, origin: () -> Vector3, now: () -> number): (() -> ())? -- the camera trembles less the further away you are
	local s = plan.shake
	if not (s and RunService:IsClient() and RunService:IsRunning()) then
		return nil
	end
	local name = "RoshiftShake" .. tostring(math.random(1, 1e9))
	RunService:BindToRenderStep(name, Enum.RenderPriority.Camera.Value + 1, function()
		local t, camera = (now() - s.start) / s.length, workspace.CurrentCamera
		if t < 0 or t > 1 or not camera then
			return
		end
		local near = math.clamp(1 - (camera.CFrame.Position - origin()).Magnitude / s.range, 0, 1)
		local power, clock = s.power * near * (1 - t) ^ 2, os.clock() * 22
		camera.CFrame *= CFrame.new(math.noise(clock, 1) * power, math.noise(clock, 2) * power, 0) * CFrame.Angles(math.noise(clock, 3) * power * .02, 0, math.noise(clock, 4) * power * .03)
	end)
	return function()
		RunService:UnbindFromRenderStep(name)
	end
end

local function start(model: Model, where: () -> CFrame, options: Options, ended: () -> ()): Playing
	local items, plan = read(model)
	local speed, scale = options.speed or 1, model:GetScale()
	local travel, T, stopped = plan.travel, 0, nil :: number?
	local arrive = if travel then travel.start + travel.time else 0
	local origin, out, done = where(), Vector3.zero, false
	local playing = { model = model, ended = false, length = plan.length, emitted = 0 } :: any
	local target = options.target or (if model:IsA("Model") then model else nil)
	for _, item in items do
		hide(item)
		if item.class == "ParticleEmitter" then
			item.inst.TimeScale = math.clamp(speed, 0, 1) -- Roblox only slows particles down
		elseif item.class == "Highlight" then
			item.inst.Adornee = target
		end
	end
	local unshake = if options.shake == false then nil else shaker(plan, function()
		return origin.Position
	end, function()
		return T
	end)
	local beat: RBXScriptConnection
	local function finish()
		if done then
			return
		end
		done = true
		beat:Disconnect()
		if unshake then
			unshake()
		end
		playing.ended = true
		ended()
	end
	playing.stop = function(now: boolean?)
		if now then
			finish()
		elseif not stopped then
			stopped = T
		end
	end
	local function step(dt: number)
		if done then
			return
		elseif not model.Parent then
			finish()
			return
		end
		T += dt * speed
		origin = where()
		if travel then
			local way = if options.to then origin:PointToObjectSpace(options.to) else Vector3.new(travel.to[1], travel.to[2], travel.to[3]) * scale
			out = way * ease(travel.ease, math.clamp((T - travel.start) / travel.time, 0, 1))
		end
		local left = false -- is there anything still to see?
		for _, item in items do
			local begin = item.start + (if item.hit then arrive else 0) + (if item.late then stopped or math.huge else 0)
			local t = T - begin
			local span = item.length or plan.length
			if t < 0 then
				left = left or not item.late
				continue
			end
			local over = if item.loops then stopped ~= nil and T - stopped > .4 else item.length ~= nil and item.burst == nil and t > span
			local k = if item.loops then (t % span) / span else math.clamp(t / span, 0, 1)
			if item.class == "ParticleEmitter" then
				if item.burst then
					while item.sent < item.times and t >= item.sent * item.every do
						item.sent += 1
						item.inst:Emit(item.burst)
						playing.emitted += item.burst
					end
					left = left or item.sent < item.times
				else
					local on = if item.loops then stopped == nil else not over
					if on ~= item.on then
						item.on, item.inst.Enabled = on, on
					end
					left = left or on
				end
			elseif over then
				if item.on then
					hide(item)
				end
				continue
			else
				left = true
				local opacity = if item.curves.Opacity then math.clamp(at(item.curves.Opacity, k), 0, 1) else 1
				if item.flicker > 0 then
					opacity *= 1 - item.flicker * math.random()
				end
				if item.loops and stopped then
					opacity *= math.clamp(1 - (T - stopped) / .4, 0, 1)
				end
				if not item.on then
					item.on = true
					if item.class ~= "MeshPart" and item.class ~= "Decal" then
						item.inst.Enabled = true
					end
				end
				show(item, opacity, k)
			end
			---- where it is
			local c, place = item.curves, item.base
			if item.class == "Highlight" then
				continue
			elseif item.rides then
				if c.Move then
					item.node.CFrame = item.base + at(c.Move, k) * scale
					if item.far and item.class == "Trail" then
						item.far.Position = item.farBase + at(c.Move, k) * scale
					end
				end
				continue
			end
			local p, turn = place.Position, place.Rotation
			local move = if c.Move then item.around:VectorToWorldSpace(at(c.Move, k)) * scale else Vector3.zero
			p += move
			if item.throw then
				local s = math.min(t, item.land)
				p = Vector3.new(p.X + item.throw.X * s, p.Y + item.throw.Y * s - item.gravity * s * s / 2, p.Z + item.throw.Z * s)
				if item.floor then
					p = Vector3.new(p.X, math.max(item.floor, p.Y), p.Z)
				end
				turn = degrees(item.spin * s) * turn
			end
			if item.wander > 0 then
				p += Vector3.new(math.noise(t * 3, item.seed), math.noise(t * 3, item.seed + 5), math.noise(t * 3, item.seed + 9)) * 2 * item.wander
			end
			if c.Turn then
				turn *= degrees(at(c.Turn, k))
			end
			local orbit = if c.Orbit then degrees(at(c.Orbit, k)) else CFrame.identity
			local shift = if item.hit and travel then (if options.to then origin:PointToObjectSpace(options.to) else Vector3.new(travel.to[1], travel.to[2], travel.to[3]) * scale) else out
			local world = origin * CFrame.new(shift) * orbit * (CFrame.new(p) * turn)
			if item.node:IsA("Attachment") then
				item.node.WorldCFrame = world
			else
				item.node.CFrame = world
			end
			if item.far then
				local q = item.farBase
				if item.class == "Trail" then
					q += move
				elseif c.To then
					q += item.around:VectorToWorldSpace(at(c.To, k)) * scale
				end
				item.far.WorldPosition = (origin * CFrame.new(shift) * orbit):PointToWorldSpace(q)
			end
		end
		if plan.loop then
			if stopped and not left and T - (stopped :: number) > plan.tail then
				finish()
			end
		elseif stopped or (not left and T >= plan.length) then
			finish()
		end
	end
	beat = RunService.Heartbeat:Connect(step)
	step(0)
	playing.restore = function()
		for _, item in items do
			if item.inst.Parent then
				back(item)
				if item.rides then
					item.node.CFrame = item.base
				elseif item.node:IsA("Attachment") then
					item.node.WorldCFrame = where() * item.base
				elseif item.node:IsA("BasePart") then
					item.node.CFrame = where() * item.base
				end
				if item.far then
					if item.rides then
						item.far.Position = item.farBase
					else
						item.far.WorldPosition = where():PointToWorldSpace(item.farBase)
					end
				end
			end
		end
	end
	return playing
end

local function spot(where: any): CFrame
	if typeof(where) == "CFrame" then
		return where
	elseif typeof(where) == "Vector3" then
		return CFrame.new(where)
	elseif typeof(where) == "Instance" then
		if where:IsA("Attachment") then
			return where.WorldCFrame
		elseif where:IsA("PVInstance") then
			return (where :: PVInstance):GetPivot()
		end
	end
	return CFrame.identity
end
local running: { [string]: Playing } = {}
local count = 0
local function fromServer(name: string, where: any, options: Options): Playing
	local remote: any = script:WaitForChild("Play")
	count += 1
	local id, over = `{count}`, false
	local function tell(...: any)
		if options.parent then
			options = table.clone(options)
			options.parent = nil
		end
		remote:FireAllClients(...)
	end
	tell("play", id, name, if typeof(where) == "Instance" and not options.follow then spot(where) else where, options)
	local playing = { model = nil :: any, ended = false, length = 0 } :: any
	playing.stop = function(now: boolean?)
		if not over then
			over, playing.ended = true, true
			remote:FireAllClients("stop", id, now == true)
		end
	end
	return playing
end

function VFX.play(effect: any, where: any, options: Options?): Playing
	local o: Options = options or {}
	if typeof(where) == "Instance" and where:IsA("Model") and not o.target then
		o = table.clone(o)
		o.target = where -- a highlight shines around the character it was given
	end
	if type(effect) == "string" and RunService:IsServer() and RunService:IsRunning() and not o.preview then
		return fromServer(effect, where, o)
	end
	local from: any = if type(effect) == "string" then (script.Parent :: Instance):FindFirstChild(effect) else effect
	assert(from and from:IsA("Model"), `There is no effect called {tostring(effect)} in ReplicatedStorage.VFX`)
	local model = from:Clone() :: Model
	model.Archivable = false
	CollectionService:RemoveTag(model, "RoshiftVfx")
	if o.scale and o.scale > 0 then
		model:ScaleTo(model:GetScale() * o.scale)
	end
	local fixed = spot(where)
	model:PivotTo(fixed)
	model.Parent = o.parent or workspace
	local gone = typeof(where) == "Instance"
	return start(model, function()
		if gone and o.follow and where.Parent then
			fixed = spot(where)
		end
		return fixed
	end, o, function()
		model:Destroy()
	end)
end

-- An effect that stands in the Workspace plays by itself. Its attribute AutoPlay says how: Loop, Once or Off
function VFX.auto(model: Model): () -> ()
	local alive, now = true, nil :: Playing?
	task.spawn(function()
		if model:GetAttribute("AutoPlay") == "Off" then -- then it's only there to be built with, and not to be seen in the game
			for _, item in (read(model)) do
				hide(item)
			end
			return
		end
		while alive and model.Parent do
			local home, over = model:GetPivot(), false
			local playing = start(model, function()
				return home
			end, {}, function()
				over = true
			end)
			now = playing
			while not over and alive do
				task.wait(.1)
			end
			if model:GetAttribute("AutoPlay") ~= "Loop" or not alive then
				break
			end
			task.wait((model:GetAttribute("Gap") :: any) or 1);
			(playing :: any).restore()
		end
	end)
	return function()
		alive = false
		if now and not now.ended then
			now.stop(true)
		end
	end
end

-- VfxClient calls this once for every player
function VFX.listen()
	local remote: any = script:WaitForChild("Play")
	remote.OnClientEvent:Connect(function(what: string, id: string, ...: any)
		if what == "play" then
			local name, where, options = ...
			if (typeof(where) == "Instance" and not where:IsDescendantOf(game)) or where == nil then
				return -- it's too far away for this player
			end
			running[id] = VFX.play(name, where, options)
		elseif running[id] then
			running[id].stop(...)
			running[id] = nil
		end
	end)
	local stops: { [Instance]: () -> () } = {}
	local function add(inst: Instance)
		if inst:IsA("Model") and inst:IsDescendantOf(workspace) and not stops[inst] then
			stops[inst] = VFX.auto(inst)
		end
	end
	CollectionService:GetInstanceAddedSignal("RoshiftVfx"):Connect(add)
	CollectionService:GetInstanceRemovedSignal("RoshiftVfx"):Connect(function(inst)
		if stops[inst] then
			stops[inst]()
			stops[inst] = nil
		end
	end)
	for _, inst in CollectionService:GetTagged("RoshiftVfx") do
		add(inst)
	end
	if not game:IsLoaded() then
		game.Loaded:Wait()
	end
	local player = Players.LocalPlayer
	if player then -- so the first time isn't empty: load the pictures of all effects
		local content = {}
		for _, effect in (script.Parent :: Instance):GetChildren() do
			if effect:IsA("Model") then
				table.insert(content, effect)
			end
		end
		pcall(function()
			game:GetService("ContentProvider"):PreloadAsync(content)
		end)
	end
end

return VFX
