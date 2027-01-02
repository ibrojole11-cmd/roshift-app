--!strict
-- Builds the effects of vfx-gen out of real instances, plays them and saves them as a file.
-- What the person moved or changed by hand stays: an edit only touches what the new design really changes
local AssetService = game:GetService("AssetService")
local CollectionService = game:GetService("CollectionService")
local ContentProvider = game:GetService("ContentProvider")
local Selection = game:GetService("Selection")
local Util = require(script.Parent.Util)

type Args = { [string]: any }
type Help = { say: (string?) -> (), folder: (string) -> Instance, kit: (Args, string, () -> ()) -> any, aim: (Args) -> (() -> (), string?), record: (Args, string, (() -> ())?) -> Args, dummy: (string) -> (Model, BasePart, Animator), plugin: () -> Plugin? }
local TAG = "RoshiftVfx"
local STAGES: { [string]: string } = { anticipation = "1 Build-up", main = "2 Main", shockwave = "3 Shockwave", secondary = "4 Secondary", fade = "5 Fade", ambient = "Always" }
local FACTS = { start = "Start", length = "Length", loop = "Loop", hit = "AfterHit", late = "AtStop", burst = "Burst", every = "Every", times = "Times", flicker = "Flicker", wander = "Wander", around = "Around" }
local Vfx = {}

local function ghost(part: BasePart) -- it's only light and dust: nothing bumps into it and no ray stops at it
	part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery, part.CastShadow = true, false, false, false, false
	part.Locked = false
end
local function blank(name: string, size: Vector3): Part
	local part = Instance.new("Part")
	part.Name, part.Size, part.Transparency = name, size, 1
	ghost(part)
	return part
end
local function turned(item: Args): CFrame
	local p, r = item.at, item.turn or { 0, 0, 0 }
	return CFrame.new(p[1], p[2], p[3]) * CFrame.Angles(math.rad(r[1]), math.rad(r[2]), math.rad(r[3]))
end
local function tries<T>(what: () -> T): T -- what was uploaded a second ago isn't always there yet
	local ok, result
	for round = 1, 5 do
		ok, result = pcall(what)
		if ok then
			return result
		end
		task.wait(round)
	end
	error(Util.why(result), 0)
end
local meshes: { [string]: MeshPart } = {}
local function meshPart(uri: string): MeshPart
	if not meshes[uri] then
		meshes[uri] = tries(function()
			return AssetService:CreateMeshPartAsync(Content.fromUri(uri), { CollisionFidelity = Enum.CollisionFidelity.Box })
		end)
	end
	return meshes[uri]:Clone()
end
local skins: { [string]: SurfaceAppearance } = {}
local function skinOf(item: Args): SurfaceAppearance -- made once, then copied
	local key = `{item.texture} {item.white or ""}`
	if skins[key] then
		return skins[key]:Clone()
	end
	local maps: { [string]: any } = { ColorMap = Content.fromUri(item.texture) }
	if item.white then
		maps.EmissiveMask = Content.fromUri(item.white)
	end
	local skin = tries(function()
		return (AssetService :: any):CreateSurfaceAppearanceAsync(maps)
	end)
	skin.Name = "Picture"
	skin.AlphaMode = Enum.AlphaMode.Transparency
	skins[key] = skin
	return skin:Clone()
end
local function paint(part: MeshPart, item: Args)
	local old = part:FindFirstChildOfClass("SurfaceAppearance")
	local skin = skinOf(item)
	if item.glow then
		skin.EmissiveStrength = item.glow
	end
	if old then
		skin.Color = old.Color
		old:Destroy()
	end
	skin.Parent = part
end

local function find(model: Instance): { [string]: Instance } -- by the name the design gives it, so it's found even after somebody renamed it
	local list: { [string]: Instance } = {}
	for _, inst in model:GetDescendants() do
		local name = inst:GetAttribute("Item")
		if name then
			list[name :: string] = inst
		end
	end
	return list
end
local function ends(item: Args, a: Attachment, b: Attachment, base: CFrame) -- both ends of a beam or trail
	local from, to = Util.vec(item.at), Util.vec(item.to)
	local way = to - from
	local one, two = CFrame.identity, CFrame.identity
	if item.bend and way.Magnitude > 0 then -- the curve leaves one end upwards and comes down into the other. A beam that stands up bends sideways
		local up = if math.abs(way.Unit.Y) > .9 then Vector3.xAxis else Vector3.yAxis
		local side = way.Unit:Cross(up).Unit
		one, two = CFrame.fromMatrix(Vector3.zero, up, side), CFrame.fromMatrix(Vector3.zero, -up, side)
	elseif way.Magnitude > 0 then
		local x = way.Unit
		local other = if math.abs(x.Y) > .9 then Vector3.zAxis else Vector3.yAxis
		one = CFrame.fromMatrix(Vector3.zero, x, (other - x * x:Dot(other)).Unit)
		two = one
	end
	a.CFrame, b.CFrame = base * (CFrame.new(from) * one), base * (CFrame.new(to) * two)
end
-- puts on everything that's in item. For a change that's only what is different
local function dress(model: Model, inst: any, item: Args)
	for key, name in FACTS :: { [string]: string } do
		if item[key] ~= nil then
			inst:SetAttribute(name, if item[key] == false then nil else item[key])
		end
	end
	if item.layer then
		inst:SetAttribute("Layer", item.layer)
	end
	if item.throw == false then
		for _, name in { "Throw", "Spin", "Gravity", "Floor" } do
			inst:SetAttribute(name, nil)
		end
	elseif item.throw then
		inst:SetAttribute("Throw", Util.vec(item.throw.speed))
		inst:SetAttribute("Spin", Util.vec(item.throw.spin))
		inst:SetAttribute("Gravity", item.throw.gravity)
		inst:SetAttribute("Floor", item.throw.floor)
	end
	local origin = (model.PrimaryPart :: BasePart).CFrame
	local class = inst.ClassName
	if item.at then
		if class == "Beam" or class == "Trail" then
			ends(item, inst.Attachment0, inst.Attachment1, CFrame.identity)
		elseif class == "MeshPart" then
			inst.CFrame = origin * turned(item)
		elseif class ~= "Highlight" then
			local node = inst.Parent
			if node:IsA("Attachment") then
				node.CFrame = turned(item)
			else
				node.CFrame = origin * turned(item)
			end
		end
	end
	if item.size then
		if class == "MeshPart" then
			inst.Size = Util.vec(item.size)
		else
			inst.Parent.Size = Vector3.new(item.size[1], .05, item.size[2])
		end
	end
	if item.from and inst.Parent:IsA("BasePart") then
		inst.Parent.Size = Util.vec(item.from)
	end
	if item.texture then
		if class == "MeshPart" then
			paint(inst, item)
		elseif class == "Decal" then
			inst.ColorMapContent = Content.fromUri(item.texture)
			if item.white then
				inst.EmissiveMaskContent = Content.fromUri(item.white)
				inst.EmissiveStrength = item.glow or 1
			end
		else
			inst.Texture = item.texture
		end
	end
	if item.props then
		Util.set(inst, item.props)
	end
end
local function make(model: Model, item: Args, there: { [string]: Instance })
	local stage = Util.folder(STAGES[item.stage] or "Always", model)
	local origin = (model.PrimaryPart :: BasePart).CFrame
	local function points(): Instance -- what attachments hang on. Riders hang on their own shape
		if item.on then
			local host = there[item.on]
			if not host then
				error(`{item.name} should ride on {item.on}, and that isn't there.`, 0)
			end
			return host
		end
		local part = stage:FindFirstChild("Points")
		if not part then
			local new = blank("Points", Vector3.one * .2)
			new.CFrame = origin
			new.Parent = stage
			part = new
		end
		return part :: Instance
	end
	local function point(name: string): Attachment
		local a = Instance.new("Attachment")
		a.Name = name
		a.Parent = points()
		return a
	end
	local inst: any
	if item.class == "MeshPart" then
		inst = meshPart(item.mesh)
		ghost(inst)
		inst.Parent = stage
	elseif item.class == "Decal" then
		local part = blank(item.name, Vector3.new(item.size[1], .05, item.size[2]))
		part.Parent = stage
		inst = Instance.new("Decal")
		inst.Face = Enum.NormalId.Top
		inst.Parent = part
	elseif item.class == "Highlight" then
		inst = Instance.new("Highlight")
		inst.Parent = stage
		inst.Adornee = model
	elseif item.class == "Beam" or item.class == "Trail" then
		inst = Instance.new(item.class)
		inst.Attachment0, inst.Attachment1 = point(item.name .. " start"), point(item.name .. " end")
		inst.Parent = points()
	else
		inst = Instance.new(item.class)
		if item.class == "ParticleEmitter" then
			inst.Enabled = false -- it's the player that lets them out
		end
		if item.from and not item.on then
			local part = blank(item.name, Util.vec(item.from))
			part.Parent = stage
			inst.Parent = part
		else
			inst.Parent = point(item.name)
		end
	end
	inst.Name = item.name
	inst:SetAttribute("Item", item.name)
	dress(model, inst, item)
	there[item.name] = inst
end
local function drop(inst: any) -- with the part or points that were only there for it
	local home, a, b = inst.Parent, nil :: any, nil :: any
	if inst.ClassName == "Beam" or inst.ClassName == "Trail" then
		a, b = inst.Attachment0, inst.Attachment1
	elseif inst.ClassName ~= "MeshPart" and inst.ClassName ~= "Highlight" and home and home.Name ~= "Points" and not home:GetAttribute("Item") and #home:GetChildren() == 1 then
		a = home
	end
	inst:Destroy()
	for _, old in { a, b } do
		old:Destroy()
	end
end

---- the Timeline: the movements of every layer, as text a person can read and change ----
local function lua(value: any): string
	if type(value) == "table" then
		if #value > 0 then
			local list = {}
			for _, v in value do
				table.insert(list, lua(v))
			end
			return "{ " .. table.concat(list, ", ") .. " }"
		end
		local keys, list = {}, {}
		for k in value do
			table.insert(keys, k)
		end
		table.sort(keys)
		for _, k in keys do
			table.insert(list, `{k} = {lua(value[k])}`)
		end
		return "{ " .. table.concat(list, ", ") .. " }"
	elseif type(value) == "string" then
		return string.format("%q", value)
	end
	return tostring(value)
end
local function timeline(model: Model, settings: Args, curves: Args)
	local old = model:FindFirstChild("Timeline") :: ModuleScript?
	local now: any = { curves = {} }
	if old then
		local copy = old:Clone()
		local ok, was = pcall(require :: any, copy)
		now = if ok and type(was) == "table" then was else now
	end
	local all: { [string]: any } = now.curves or {}
	for layer, tracks in curves do
		all[layer] = if tracks == false then nil else tracks
	end
	for key, value in settings do
		now[key] = if value == false and key ~= "loop" then nil else value
	end
	local text = { "-- When and how the layers of this effect move. Times go from 0 to 1 through the layer's own Start and Length", "-- { time, value, how it gets there from the one before }: linear, in, out, inout, back, bounce, elastic, hold", "return {" }
	for _, key in { "length", "loop", "tail", "travel", "shake" } do
		if now[key] ~= nil then
			table.insert(text, `\t{key} = {lua(now[key])},`)
		end
	end
	table.insert(text, "\tcurves = {")
	local names = {}
	for layer in all do
		table.insert(names, layer)
	end
	table.sort(names)
	for _, layer in names do
		table.insert(text, `\t\t[{string.format("%q", layer)}] = \{`)
		local tracks = {}
		for track in all[layer] do
			table.insert(tracks, track)
		end
		table.sort(tracks)
		for _, track in tracks do
			table.insert(text, `\t\t\t{track} = {lua(all[layer][track])},`)
		end
		table.insert(text, "\t\t},")
	end
	table.insert(text, "\t},")
	table.insert(text, "}")
	local script_ = old or Instance.new("ModuleScript")
	script_.Name = "Timeline";
	(script_ :: any).Source = table.concat(text, "\n") .. "\n"
	script_.Parent = model
	model:SetAttribute("Length", now.length)
end

local function patch(model: Model, args: Args)
	local scale = model:GetScale()
	if scale ~= 1 then -- a copy somebody made bigger: change it in its own size
		model:ScaleTo(1)
	end
	local there = find(model)
	for _, name in args.remove do
		if there[name] then
			drop(there[name])
			there[name] = nil :: any
		end
	end
	local first, later = {}, {} -- what rides on a shape comes after the shape
	for _, item in args.add do
		table.insert(if item.on then later else first, item)
	end
	for _, list in { first, later } do
		for _, item in list do
			local old = there[item.name]
			if old then
				drop(old)
			end
			make(model, item, there)
			Util.breathe()
		end
	end
	for _, item in args.change do
		local inst = there[item.name]
		if inst then -- otherwise the person took it out of this copy, and then it stays out
			dress(model, inst, item)
		end
	end
	timeline(model, args.settings, args.curves)
	if scale ~= 1 then
		model:ScaleTo(scale)
	end
end

local function ofId(id: string): (Model?, { Model }) -- the one in ReplicatedStorage, and every copy in the world
	local home, template = Util.find("ReplicatedStorage.VFX"), nil :: Model?
	if home then
		for _, inst in home:GetChildren() do
			if inst:IsA("Model") and inst:GetAttribute("Vfx") == id then
				template = inst
			end
		end
	end
	local copies = {}
	for _, inst in CollectionService:GetTagged(TAG) do
		if inst:IsA("Model") and inst:GetAttribute("Vfx") == id and inst:IsDescendantOf(workspace) then
			table.insert(copies, inst)
		end
	end
	return template, copies
end
local function inFront(): CFrame -- where the person is looking
	local camera = workspace.CurrentCamera.CFrame
	local hit = workspace:Raycast(camera.Position, camera.LookVector * 300)
	if hit then
		return CFrame.new(hit.Position)
	end
	local way, down = camera.LookVector, camera.Position.Y
	if way.Y < -.05 and down > 0 and down / -way.Y < 300 then
		return CFrame.new(camera.Position + way * (down / -way.Y)) -- no floor there, so the height of the baseplate
	end
	return CFrame.new(camera.Position + way * 40)
end

-- Is everything really there? Looks at the finished thing itself, not at what was sent
local function check(model: Model, count: number): ({ string }, number, { any })
	local broken, objects, loads = {}, 0, {}
	for name, inst in find(model) do
		objects += 1
		local any = inst :: any
		if any:IsA("ParticleEmitter") or any:IsA("Beam") or any:IsA("Trail") then
			table.insert(loads, any)
			if any.ClassName ~= "Beam" and any.Texture == "" then
				table.insert(broken, `{name} has no picture`)
			elseif any:IsA("ParticleEmitter") and any.Rate == 0 and not any:GetAttribute("Burst") then
				table.insert(broken, `{name} would never let a particle out`)
			elseif not any:IsA("ParticleEmitter") and not (any.Attachment0 and any.Attachment1) then
				table.insert(broken, `{name} lost one of its ends`)
			end
		elseif any:IsA("MeshPart") then
			table.insert(loads, any)
			if any.Size.Magnitude < .01 then
				table.insert(broken, `{name} has no size`)
			end
		elseif any:IsA("Decal") then
			table.insert(loads, any)
		end
	end
	if objects ~= count then
		table.insert(broken, `{count} objects were expected, {objects} are there`)
	end
	return broken, objects, loads
end

function Vfx.add(tool: { [string]: (Args, string, () -> ()) -> any }, help: Help)
	local function load(loads: { any }): (number, boolean) -- how many Roblox doesn't have ready yet, and whether it's done looking
		local late: { [string]: boolean }, n, over = {}, 0, false
		task.spawn(function()
			pcall(function()
				ContentProvider:PreloadAsync(loads, function(id: string, status: Enum.AssetFetchStatus)
					if status ~= Enum.AssetFetchStatus.Success and not late[id] then
						late[id] = true
						n += 1
					end
				end)
			end)
			over = true
		end)
		local limit = os.clock() + 20
		while not over and os.clock() < limit do
			task.wait(.1)
		end
		return n, over
	end
	function tool.import_vfx(args, _, begin)
		local template, copies = ofId(args.id)
		if not template and not args.whole then
			return { missing = true }
		end
		-- first everything off to the side: shapes, pictures, the finished effect, the check and loading it. Only then the place changes, all at once
		local shapes: { Args } = {}
		for _, list in { args.add, args.change } do
			for _, item in list do
				if item.mesh or item.texture and item.class == "MeshPart" then
					table.insert(shapes, item)
				end
			end
		end
		local ready = 0
		Util.pool(shapes, 4, function(item: Args)
			if item.mesh then
				meshPart(item.mesh):Destroy()
			end
			if item.texture then
				skinOf(item):Destroy()
			end
			ready += 1
			help.say(`{args.name}: shape {ready} of {#shapes}`)
		end)
		help.say(`{args.name}: putting it together`)
		local made: Model
		if args.whole then
			made = Instance.new("Model")
			made.Name = args.name
			local origin = blank("Origin", Vector3.one * .2)
			origin.Parent = made
			made.PrimaryPart = origin
			made:SetAttribute("Vfx", args.id)
			made:SetAttribute("AutoPlay", "Loop")
			made:SetAttribute("Gap", 1.5)
			pcall(function()
				(made :: any).ModelStreamingMode = Enum.ModelStreamingMode.Atomic
			end)
		else
			made = (template :: Model):Clone()
		end
		patch(made, args)
		local broken, objects, loads = check(made, args.count)
		if #broken > 0 then
			error(`Studio found something wrong, so nothing was changed: {table.concat(broken, ". ", 1, math.min(6, #broken))}`, 0)
		end
		local notes = {}
		help.say(`{args.name}: loading the pictures`)
		local n, over = load(loads)
		if n > 0 then
			table.insert(notes, `Roblox is still checking {n} new picture{if n == 1 then "" else "s"} or shape{if n == 1 then "" else "s"}. They show up by themselves, mostly within a few minutes`)
		elseif not over then
			table.insert(notes, "Roblox is still loading the new pictures. They show up by themselves")
		end

		begin()
		template, copies = ofId(args.id) -- again: you may have moved or copied it in the meantime
		local home = help.folder("ReplicatedStorage.VFX")
		local other = home:FindFirstChild(args.name)
		if other and other ~= template then
			error(`ReplicatedStorage.VFX already has something else called {args.name}. Give the effect another name.`, 0)
		end
		local kit = help.kit({ items = {
			{ folder = "ReplicatedStorage.VFX", name = "VfxPlayer", class = "ModuleScript", source = args.player },
			{ folder = "ReplicatedStorage.VFX.VfxPlayer", name = "Play", class = "RemoteEvent" },
			{ folder = "ReplicatedStorage.VFX", name = "VfxClient", class = "Script", source = args.client, props = { RunContext = "Client" } },
		} }, "", begin)
		if args.whole then
			if template then
				template.Parent = nil
			end
			made.Parent = home
		elseif not template then
			error(`{args.name} was taken out of ReplicatedStorage.VFX while the new version was coming in. Use action retry to build it again.`, 0)
		else
			made:Destroy() -- that one was only to check. The real one keeps everything you changed by hand
			made = template :: Model
			patch(made, args)
			for _, copy in copies do
				patch(copy, args)
			end
		end
		local world = help.folder("Workspace.VFX")
		if args.whole and #copies > 0 then -- the new one goes where the old one stood
			for i, old in copies do
				local copy = made:Clone()
				if old:GetScale() ~= 1 then
					copy:ScaleTo(old:GetScale())
				end
				copy:PivotTo(old:GetPivot())
				copy.Name = old.Name
				for _, key in { "AutoPlay", "Gap" } do
					copy:SetAttribute(key, old:GetAttribute(key))
				end
				CollectionService:AddTag(copy, TAG)
				copy.Parent = old.Parent
				old.Parent = nil
				copies[i] = copy
			end
		elseif #copies == 0 then
			local copy = made:Clone()
			copy:PivotTo(if args.position then CFrame.new(Util.vec(args.position)) else inFront())
			CollectionService:AddTag(copy, TAG)
			copy.Parent = world
			copies = { copy }
		end
		if args.move and args.position then
			copies[1]:PivotTo(CFrame.new(Util.vec(args.position)) * copies[1]:GetPivot().Rotation)
		end
		for _, copy in copies do -- here something may be missing, because the person took it out
			local _, there = check(copy, args.count)
			if there == 0 then
				error(`Studio found something wrong, so nothing was changed: {Util.path(copy)} is empty`, 0)
			elseif there < args.count then
				table.insert(notes, `{Util.path(copy)} has {args.count - there} objects less, because they were taken out by hand`)
			end
		end
		if kit.kept then
			for _, text in kit.kept do
				table.insert(notes, text)
			end
		end
		Selection:Set({ copies[1] })
		local placed, instances = {}, #made:GetDescendants()
		for _, copy in copies do
			table.insert(placed, Util.path(copy))
		end
		return { template = Util.path(made), placed = placed, position = Util.pack(copies[1]:GetPivot().Position), objects = objects, instances = instances, notes = notes }
	end

	function tool.play_vfx(args, call) -- the real thing, played with the same script as in the game, in the edit window
		local template, copies = ofId(args.id)
		if not template then
			error(`{args.name} isn't in ReplicatedStorage.VFX any more. Use action retry to build it again.`, 0)
		end
		local code = Util.need("ReplicatedStorage.VFX.VfxPlayer"):Clone()
		local player = (require :: any)(code)
		local copy: Model = copies[1] or template
		local at = if copies[1] then copy:GetPivot() else inFront()
		local clean = copy:Clone() -- before the standing one is hidden
		local hidden: { { any } } = {}
		for _, model in copies do -- the standing one would be in the way
			for _, inst in model:GetDescendants() do
				local any = inst :: any
				if inst:IsA("BasePart") or inst:IsA("Decal") or inst:IsA("Beam") or inst:IsA("Trail") then
					if pcall(function()
						any.LocalTransparencyModifier = 1
					end) then
						table.insert(hidden, { any, "LocalTransparencyModifier", 0 })
					end
				elseif (inst:IsA("Light") or inst:IsA("Highlight")) and any.Enabled then
					table.insert(hidden, { any, "Enabled", true })
					any.Enabled = false
				end
			end
		end
		local scale = copy:GetScale()
		local function world(p: { number }): { number }
			local v = at:PointToWorldSpace(Util.vec(p) * scale)
			return { v.X, v.Y, v.Z }
		end
		local back = help.aim(if args.eye then { camera_position = world(args.eye), look_at = world(args.look) } else { target = Util.path(copy) })
		local playing: any
		local ok, result = pcall(function()
			return help.record({ fps = args.fps, seconds = args.seconds, width = 640, hide_ui = true }, call, function()
				playing = player.play(clean, at, { preview = true, parent = workspace.CurrentCamera, shake = false })
				if args.stop then
					task.delay(args.stop, playing.stop)
				end
			end)
		end)
		if playing and not playing.ended then
			playing.stop(true)
		end
		back()
		for _, was in hidden do
			was[1][was[2]] = was[3]
		end
		if not ok then
			error(result, 0)
		end
		result.emitted = playing.emitted
		return result
	end

	function tool.play_ability(args, call) -- a character does the move on a clean floor far above the place, with the same script as in the game
		local models: { [string]: Model } = {}
		for _, e in args.effects do
			local model = Util.need("ReplicatedStorage.VFX"):FindFirstChild(e.effect)
			if not model or not model:IsA("Model") then
				error(`The effect {e.effect} isn't in ReplicatedStorage.VFX any more. Use vfx_gen with retry to build it again.`, 0)
			end
			models[e.effect] = model
		end
		local clip = Util.need(args.clip) :: KeyframeSequence
		local ability = (require :: any)(Util.need("ReplicatedStorage.Abilities.AbilityPlayer"):Clone())
		local vfx = (require :: any)(Util.need("ReplicatedStorage.VFX.VfxPlayer"):Clone())
		local effects, seen = {}, {}
		for _, e in args.effects do
			local copy = table.clone(e)
			copy.offset, copy.turn = Util.vec(e.offset), Util.vec(e.turn)
			table.insert(effects, copy)
		end
		local stage = Instance.new("Folder")
		stage.Name, stage.Archivable = "Roshift Preview", false
		local ground = CFrame.new(0, 3000, 0)
		local floor = blank("Floor", Vector3.new(512, 1, 512))
		floor.CFrame, floor.Transparency, floor.Color, floor.Material = ground * CFrame.new(0, -.5, 0), 0, Color3.fromHex("#34373f"), Enum.Material.SmoothPlastic
		floor.Parent = stage
		local beat: RBXScriptConnection?
		local back: (() -> ())?
		local over: (() -> ())?
		local ok, result = pcall(function()
			local rig, root, animator = help.dummy("R15")
			rig.Parent = stage
			stage.Parent = workspace.CurrentCamera -- nothing in here is saved with the place
			local human = rig:FindFirstChildOfClass("Humanoid") :: Humanoid
			root.CFrame = ground * CFrame.new(0, root.Size.Y / 2 + human.HipHeight, 0)
			local move = Instance.new("Animation")
			move.AnimationId = game:GetService("AnimationClipProvider"):RegisterAnimationClip(clip)
			local track = animator:LoadAnimation(move)
			track.Looped = false
			local function world(p: { number }): { number }
				local v = ground:PointToWorldSpace(Util.vec(p))
				return { v.X, v.Y, v.Z }
			end
			local look, eye = Util.vec(args.look), Util.vec(args.eye) -- Roshift's own preview sees a smaller angle than Studio's camera, so this one stands closer
			local near = look + (eye - look) * (.476 / math.tan(math.rad(workspace.CurrentCamera.FieldOfView) / 2))
			back = help.aim({ camera_position = world({ near.X, near.Y, near.Z }), look_at = world(args.look) })
			return help.record({ fps = args.fps, seconds = args.seconds, width = 860, hide_ui = true }, call, function()
				local t = 0
				track:Play(0)
				beat = game:GetService("RunService").Heartbeat:Connect(function(dt)
					t += dt
					if t < args.length then
						animator:StepAnimations(dt)
					elseif track.IsPlaying then
						track:Stop(.2)
					else
						animator:StepAnimations(dt)
					end
				end)
				over = ability.show({ animation = "", length = args.length, moments = {}, effects = effects }, rig, function()
					return math.min(t, args.length), t < args.length
				end, { play = function(model: Model, where: any, options: any)
					seen[model.Name] = true
					return vfx.play(model, where, options)
				end }, { models = models, preview = true, parent = stage, shake = false })
			end)
		end)
		if beat then
			beat:Disconnect()
		end
		if over then
			over()
		end
		if back then
			back()
		end
		stage:Destroy()
		if not ok then
			error(result, 0)
		end
		local missed = {}
		for name in models do
			if not seen[name] then
				table.insert(missed, name)
			end
		end
		result.missed = missed
		return result
	end

	function tool.export_vfx(args)
		local template = ofId(args.id)
		if not template then
			error(`{args.name} isn't in ReplicatedStorage.VFX any more. Use action retry to build it again.`, 0)
		end
		local plugin: any = help.plugin()
		local home = template.Parent :: Instance
		local box = Instance.new("Folder") -- the effect with what plays it, so the file works on its own
		box.Name = "VFX"
		for _, name in { "VfxPlayer", "VfxClient" } do
			local inst = home:FindFirstChild(name)
			if inst then
				inst:Clone().Parent = box
			end
		end
		template:Clone().Parent = box
		box.Parent = game:GetService("ServerStorage")
		local was = Selection:Get()
		Selection:Set({ box })
		local ok, saved = pcall(function()
			return plugin:PromptSaveSelectionAsync(args.name)
		end)
		if not ok then -- older Studio versions
			ok, saved = pcall(function()
				return plugin:PromptSaveSelection(args.name)
			end)
		end
		box:Destroy()
		Selection:Set(was)
		if not ok then
			error(`Studio couldn't open the save window: {Util.why(saved)}`, 0)
		end
		return { saved = saved == true }
	end
end

return Vfx
