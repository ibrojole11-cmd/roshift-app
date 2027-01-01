--!strict
-- Plays an ability: the move of a character, and its effects at the exact moments of that move.
-- In a Script:
--   local Ability = require(game.ReplicatedStorage.Abilities.AbilityPlayer)
--   local cast = Ability.play("Name of the ability", character)
--   if cast.wait("Hit") then ... end        waits for that moment. false when the move was stopped before
--   cast.stop()                             ends it early
-- Every player sees it. In a LocalScript only that player sees the effects.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

type Effect = { effect: string, at: number, on: string, offset: Vector3, turn: Vector3, follow: string, stop: number? }
export type Spec = { animation: string, length: number, moments: { [string]: number }, effects: { Effect } }
export type Cast = { track: AnimationTrack, length: number, wait: (moment: string) -> boolean, stop: () -> (), playing: () -> boolean }
type Clock = () -> (number, boolean) -- the second of the move, and whether it still plays
local Ability = {}

local function spec(name: string): Spec
	local module = (script.Parent :: Instance):FindFirstChild(name)
	assert(module and module:IsA("ModuleScript") and module ~= script, `There is no ability called {name} in ReplicatedStorage.Abilities`)
	return (require :: any)(module)
end
local function animator(character: Model): Animator
	local holder: Instance? = character:FindFirstChildOfClass("Humanoid") or character:FindFirstChildOfClass("AnimationController")
	assert(holder, `{character.Name} has no Humanoid, so it can't be animated`)
	local found = holder:FindFirstChildOfClass("Animator") or Instance.new("Animator")
	found.Parent = holder
	return found :: Animator
end
local function feet(character: Model): CFrame -- the ground under the character, turned like the character
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then
		return character:GetPivot()
	end
	local human = character:FindFirstChildOfClass("Humanoid")
	return root.CFrame * CFrame.new(0, -root.Size.Y / 2 - (if human then human.HipHeight else 2), 0)
end
local function place(character: Model, e: Effect): CFrame
	local move = CFrame.new(e.offset) * CFrame.Angles(math.rad(e.turn.X), math.rad(e.turn.Y), math.rad(e.turn.Z))
	local ground, part = feet(character), character:FindFirstChild(e.on)
	if e.on == "ground" or not part or not part:IsA("BasePart") then
		return ground * move
	elseif e.follow == "turn" then
		return part.CFrame * move
	end
	return CFrame.new(part.CFrame.Position) * ground.Rotation * move
end

-- Starts and ends the effects by the clock of the move. Roshift's plugin uses this too, so what it films is what the game shows
function Ability.show(ability: Spec, character: Model, clock: Clock, vfx: any, given: { [string]: any }?): () -> ()
	local options: { [string]: any } = given or {}
	local waiting, running = table.clone(ability.effects), {} :: { any }
	local beat: RBXScriptConnection
	local function done()
		beat:Disconnect()
		for _, now in running do
			if now.at then
				now.at:Destroy()
			end
		end
	end
	local function step()
		local t, plays = clock()
		local gone = not character.Parent
		for i = #waiting, 1, -1 do
			local e = waiting[i]
			if t >= e.at and not gone then
				table.remove(waiting, i)
				local o: { [string]: any } = table.clone(options)
				local where: any, at = place(character, e), nil :: Attachment?
				if e.follow ~= "stay" then
					at = Instance.new("Attachment") -- what the effect holds on to
					at.Name = "Ability";
					at.Parent = workspace.Terrain
					at.WorldCFrame = where
					where, o.follow = at, true
				end
				o.target, o.models = character, nil
				local ok, playing = pcall(vfx.play, if options.models then options.models[e.effect] else e.effect, where, o)
				if ok then
					table.insert(running, { e = e, at = at, playing = playing })
				else
					warn(`{e.effect} couldn't be played: {playing}`)
					if at then
						at:Destroy()
					end
				end
			end
		end
		for i = #running, 1, -1 do
			local now = running[i]
			if now.at and not gone then
				now.at.WorldCFrame = place(character, now.e)
			end
			if now.playing.ended then
				if now.at then
					now.at:Destroy()
				end
				table.remove(running, i)
			elseif not now.told and (not plays or gone or t >= (now.e.stop or math.huge)) then
				now.told = true
				if now.e.stop then -- one that goes on fades out. The others end by themselves and aren't cut off
					now.playing.stop()
				end
			end
		end
		if (not plays or gone) and #running == 0 then
			done()
		end
	end
	beat = RunService.Heartbeat:Connect(step)
	step()
	return done
end

local function player(): any
	return (require :: any)(ReplicatedStorage:WaitForChild("VFX"):WaitForChild("VfxPlayer"))
end
local function follow(ability: Spec, character: Model, name: string) -- finds the move this player already sees, and goes along with it
	local human = character:FindFirstChildOfClass("Humanoid") or character:FindFirstChildOfClass("AnimationController")
	local moves = human and human:FindFirstChildOfClass("Animator")
	local track: AnimationTrack?
	local began, last = os.clock(), 0
	while moves and not track and os.clock() - began < 1 do
		for _, one in moves:GetPlayingAnimationTracks() do
			if one.Animation and one.Animation.AnimationId == ability.animation and one.TimePosition < ability.length then
				track = one
			end
		end
		if not track then
			task.wait()
		end
	end
	Ability.show(ability, character, function(): (number, boolean)
		if not track then -- the move isn't there for this player, so the seconds are counted
			local t = os.clock() - began
			return t, t < ability.length
		end
		last = math.max(last, track.TimePosition)
		return if track.IsPlaying then last else if last > ability.length - .1 then ability.length else last, track.IsPlaying
	end, player())
end

local tracks: { [Animator]: { [string]: AnimationTrack } } = setmetatable({}, { __mode = "k" }) :: any
function Ability.play(name: string, character: Model): Cast
	local ability, moves = spec(name), animator(character)
	assert(ability.animation ~= "", `{name} has no animation id yet. Ask Roshift to publish it`)
	local mine = tracks[moves] or {}
	tracks[moves] = mine
	local track = mine[name]
	if not track then
		local animation = Instance.new("Animation")
		animation.AnimationId = ability.animation
		track = moves:LoadAnimation(animation)
		track.Looped, track.Priority = false, Enum.AnimationPriority.Action
		mine[name] = track
	end
	track:Play(.08)
	local began, ended = os.clock(), false
	local over: RBXScriptConnection
	over = track.Stopped:Connect(function()
		ended = true
		over:Disconnect()
	end)
	if RunService:IsServer() then
		(script:WaitForChild("Play") :: any):FireAllClients(character, name)
	else
		task.spawn(follow, ability, character, name)
	end
	local cast = { track = track, length = ability.length } :: any
	cast.playing = function(): boolean
		return not ended
	end
	cast.wait = function(moment: string): boolean
		local at = ability.moments[moment]
		assert(at, `{name} has no moment called {moment}`)
		while not ended and character.Parent do
			if (if track.Length > 0 then track.TimePosition else os.clock() - began) >= at then
				return true
			end
			task.wait()
		end
		return ended and os.clock() - began >= ability.length - .1 and character.Parent ~= nil -- it ended by itself between two looks
	end
	cast.stop = function()
		if not ended then
			track:Stop(.15)
		end
	end
	return cast
end

-- AbilityClient calls this once for every player
function Ability.listen()
	(script:WaitForChild("Play") :: any).OnClientEvent:Connect(function(character: Model?, name: string)
		if character and character:IsDescendantOf(workspace) then -- otherwise it's too far away for this player
			follow(spec(name), character, name)
		end
	end)
	if not game:IsLoaded() then
		game.Loaded:Wait()
	end
	local content = {}
	for _, module in (script.Parent :: Instance):GetChildren() do
		if module:IsA("ModuleScript") and module ~= script then
			local ok, ability = pcall(require :: any, module)
			if ok and type(ability) == "table" and ability.animation ~= "" then
				local animation = Instance.new("Animation")
				animation.AnimationId = ability.animation
				table.insert(content, animation)
			end
		end
	end
	if Players.LocalPlayer and #content > 0 then -- so the first time isn't late
		pcall(function()
			game:GetService("ContentProvider"):PreloadAsync(content)
		end)
	end
end

return Ability
