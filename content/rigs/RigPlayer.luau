--!strict
-- Plays the animations that were made in Blender on models with bones: viewmodels, creatures, doors, machines.
-- local rig = RigPlayer.new(model)  rig:Play("walk")  rig:Play("attack", { from = "Chest" })  rig:Start()
-- Every clip is a ModuleScript in ReplicatedStorage.Rigs.Clips.<name of the model>.
local RunService = game:GetService("RunService")

export type Marker = { name: string, time: number }
export type Clip = { name: string, seconds: number, looped: boolean, priority: string, speed: number?, markers: { Marker }, tracks: { [string]: { number } } }
type Curve = { times: { number }, frames: { CFrame } }
type Ready = { clip: Clip, curves: { [string]: Curve } }
export type Options = {
	fade: number?, -- seconds to blend in and out. Default 0.15
	speed: number?, -- 1 is as it was made
	weight: number?, -- 0 to 1, how much of it you see
	from: string?, -- only this bone and everything on it, so the legs can go on walking
	looped: boolean?,
	hold: boolean?, -- stay in the last pose until Stop
	restart: boolean?, -- start again when it already plays. Default true for clips that don't loop
}
export type Track = {
	name: string, clip: Clip, time: number, speed: number, weight: number, looped: boolean, playing: boolean,
	now: number, goal: number, fade: number, hold: boolean, rank: number, order: number, ready: Ready, only: { [string]: boolean }?, ends: { () -> () },
}

local RANK: { [string]: number } = { Core = 0, Idle = 1, Movement = 2, Action = 3, Action2 = 4, Action3 = 5, Action4 = 6 }
local RigPlayer = {}
RigPlayer.__index = RigPlayer

local ready: { [Clip]: Ready } = {}
local function prepare(clip: Clip): Ready -- numbers into CFrames, once for every clip
	local had = ready[clip]
	if had then
		return had
	end
	local curves: { [string]: Curve } = {}
	for bone, list in clip.tracks do
		local times, frames = {}, {}
		for i = 1, #list, 7 do
			table.insert(times, list[i])
			table.insert(frames, CFrame.new(list[i + 4], list[i + 5], list[i + 6]) * CFrame.Angles(math.rad(list[i + 1]), math.rad(list[i + 2]), math.rad(list[i + 3])))
		end
		curves[bone] = { times = times, frames = frames }
	end
	local made = { clip = clip, curves = curves }
	ready[clip] = made
	return made
end
local function sample(curve: Curve, t: number): CFrame
	local times, frames = curve.times, curve.frames
	local low, high = 1, #times
	if t <= times[1] then
		return frames[1]
	elseif t >= times[high] then
		return frames[high]
	end
	while high - low > 1 do
		local mid = (low + high) // 2
		if times[mid] <= t then
			low = mid
		else
			high = mid
		end
	end
	return frames[low]:Lerp(frames[high], (t - times[low]) / (times[high] - times[low]))
end

-- All clips of a model, by name in small letters. "Rifle reload" can also be found as "reload"
function RigPlayer.clips(name: string): { [string]: Clip }
	local found: { [string]: Clip } = {}
	local rigs = game:GetService("ReplicatedStorage"):FindFirstChild("Rigs")
	local home = rigs and rigs:FindFirstChild("Clips")
	local folder = home and home:FindFirstChild(name)
	if folder then
		for _, module in folder:GetChildren() do
			if module:IsA("ModuleScript") then
				local clip = (require :: any)(module) :: Clip
				local full = string.lower(clip.name)
				found[full] = clip
				local short = string.match(full, "^" .. string.gsub(string.lower(name), "%p", "%%%0") .. "%s+(.+)$")
				if short and not found[short] then
					found[short] = clip
				end
			end
		end
	end
	return found
end

function RigPlayer.new(model: Model, clips: { [string]: Clip }?)
	local self = setmetatable({}, RigPlayer)
	self.Model = model
	self.Clips = clips or RigPlayer.clips(model.Name)
	self.Joints = {} :: { [string]: { Instance } }
	self.Under = {} :: { [string]: { string } }
	self.Tracks = {} :: { Track }
	self.Extra = {} :: { [string]: CFrame } -- turns of your own on top, like a head that looks at someone
	self.Instant = false -- for things you put in front of the camera in the same frame: solid pieces move right away, and not with the next physics step
	self.homes = {} :: { [Instance]: CFrame }
	self.OnMarker = nil :: ((clip: string, marker: string) -> ())?
	self.moved = {} :: { [string]: boolean }
	self.count = 0
	self.link = nil :: RBXScriptConnection?
	for _, item in model:GetDescendants() do
		if item:IsA("Motor6D") or item:IsA("Bone") then
			local list = self.Joints[item.Name]
			if not list then
				list = {}
				self.Joints[item.Name] = list
			end
			table.insert(list, item)
			local up: string? = nil
			if item:IsA("Motor6D") then
				up = item.Part0 and item.Part0:GetAttribute("Bone") :: any
			elseif item.Parent and item.Parent:IsA("Bone") then
				up = item.Parent.Name
			end
			if up then
				local kids = self.Under[up] or {}
				self.Under[up] = kids
				if not table.find(kids, item.Name) then
					table.insert(kids, item.Name)
				end
			end
		end
	end
	return self
end
export type Rig = typeof(RigPlayer.new(Instance.new("Model")))

function RigPlayer.Has(self: Rig, name: string): boolean
	return self.Clips[string.lower(name)] ~= nil
end
function RigPlayer.Find(self: Rig, name: string): Track?
	local clip = self.Clips[string.lower(name)]
	for _, track in self.Tracks do
		if track.clip == clip and track.goal > 0 then
			return track
		end
	end
	return nil
end

function RigPlayer.Play(self: Rig, name: string, options: Options?): Track?
	local clip, o = self.Clips[string.lower(name)], (options or {}) :: Options
	if not clip then
		return nil
	end
	local looped = if o.looped ~= nil then o.looped else clip.looped
	local track = self:Find(name)
	if track then
		if if o.restart ~= nil then o.restart else not looped then
			track.time = 0
		end
		track.speed, track.weight, track.goal = o.speed or 1, o.weight or 1, o.weight or 1
		track.ends = {}
		return track
	end
	local only: { [string]: boolean }? = nil
	if o.from then
		local names: { [string]: boolean }, list = {}, { o.from }
		while #list > 0 do
			local at = table.remove(list) :: string
			if not names[at] then
				names[at] = true
				for _, kid in self.Under[at] or {} do
					table.insert(list, kid)
				end
			end
		end
		only = names
	end
	self.count += 1
	local fade = o.fade or .15
	local made: Track = {
		name = clip.name, clip = clip, time = 0, speed = o.speed or 1, weight = o.weight or 1, looped = looped, playing = true,
		now = if fade <= 0 then o.weight or 1 else 0, goal = o.weight or 1, fade = fade, hold = o.hold == true, rank = RANK[clip.priority] or 3, order = self.count, ready = prepare(clip), only = only, ends = {},
	}
	table.insert(self.Tracks, made)
	table.sort(self.Tracks, function(a: Track, b: Track)
		return if a.rank == b.rank then a.order < b.order else a.rank < b.rank
	end)
	return made
end

function RigPlayer.Stop(self: Rig, name: string?, fade: number?) -- without a name everything stops
	local clip = name and self.Clips[string.lower(name)]
	for _, track in self.Tracks do
		if not name or track.clip == clip then
			track.goal = 0
			track.fade = fade or track.fade
		end
	end
end

function RigPlayer.Step(self: Rig, dt: number)
	local said: { { string } }, done: { () -> () } = {}, {}
	for i = #self.Tracks, 1, -1 do
		local track = self.Tracks[i]
		local clip, before = track.clip, track.time
		if track.playing then
			track.time += dt * track.speed
			for _, marker in clip.markers do
				local at = marker.time
				if (at > before or (at == 0 and before == 0)) and at <= track.time or (track.looped and at + clip.seconds > before and at + clip.seconds <= track.time) then
					table.insert(said, { clip.name, marker.name })
				end
			end
			if track.time >= clip.seconds then
				if track.looped then
					track.time %= math.max(clip.seconds, 1e-3)
				else
					track.time, track.playing = clip.seconds, false
					if not track.hold then
						track.goal = 0
					end
					for _, call in track.ends do
						table.insert(done, call)
					end
				end
			end
		end
		local step = if track.fade <= 0 then 1 else dt / track.fade
		track.now = if track.now < track.goal then math.min(track.goal, track.now + step) else math.max(track.goal, track.now - step)
		if track.now <= 0 and track.goal <= 0 then
			table.remove(self.Tracks, i)
		end
	end
	local pose: { [string]: CFrame } = {}
	for _, track in self.Tracks do -- the more important ones come last and lie on top
		local k = track.now * track.now * (3 - 2 * track.now)
		for bone, curve in track.ready.curves do
			if self.Joints[bone] and (not track.only or track.only[bone]) then
				local at = sample(curve, track.time)
				pose[bone] = if k >= .999 then at else (pose[bone] or CFrame.identity):Lerp(at, k)
			end
		end
	end
	for bone, more in self.Extra do
		pose[bone] = (pose[bone] or CFrame.identity) * more
	end
	for bone in self.moved do
		if not pose[bone] then
			pose[bone] = CFrame.identity
			self.moved[bone] = nil
		end
	end
	for bone, at in pose do
		for _, joint in self.Joints[bone] or {} do
			if self.Instant and joint:IsA("Motor6D") then
				local home = self.homes[joint] or joint.C0
				self.homes[joint] = home
				joint.C0 = home * at
			else
				(joint :: any).Transform = at
			end
		end
		self.moved[bone] = true
	end
	for _, s in said do
		if self.OnMarker then
			task.spawn(self.OnMarker :: any, s[1], s[2])
		end
	end
	for _, call in done do
		task.spawn(call)
	end
end

function RigPlayer.Start(self: Rig) -- keeps going by itself. Leave it out when you call Step yourself
	if not self.link then
		self.link = RunService.PreSimulation:Connect(function(dt)
			if self.Model.Parent then
				self:Step(dt)
			end
		end)
	end
end
function RigPlayer.Destroy(self: Rig)
	if self.link then
		self.link:Disconnect()
		self.link = nil
	end
	table.clear(self.Tracks)
end

-- For scripts on the server: shows a move on every screen, and says after how many seconds a moment in it comes.
-- local hit = RigPlayer.act(wolf, "attack", "Hit")  task.wait(hit)  then look who stands in front of it
function RigPlayer.act(model: Model, name: string, marker: string?): number
	local clip = RigPlayer.clips(model.Name)[string.lower(name)]
	model:SetAttribute("Act", `{name}#{(tonumber(string.match(tostring(model:GetAttribute("Act")), "#(%d+)$")) or 0) % 1000 + 1}`)
	if not clip then
		return 0
	end
	for _, m in clip.markers do
		if m.name == marker then
			return m.time
		end
	end
	return if marker then clip.seconds / 2 else clip.seconds
end

return RigPlayer
