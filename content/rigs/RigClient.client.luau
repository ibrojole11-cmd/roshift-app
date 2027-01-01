--!strict
-- Moves every creature and character from Blender, on each player's own screen. That looks smooth and costs the server nothing.
-- They stand, walk and run by themselves, as fast as they really move. The attribute Clip keeps one animation going,
-- and RigPlayer.act(model, "attack") on the server plays a move once.
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local RigPlayer = require(ReplicatedStorage:WaitForChild("Rigs"):WaitForChild("RigPlayer") :: any) :: any

local FAR = 300 -- studs. Further away nobody sees the legs move
type One = { model: Model, root: BasePart, rig: any, base: string?, act: string?, late: number }
local all: { [Instance]: One } = {}

local function add(model: Instance)
	if not model:IsA("Model") or all[model] then
		return
	end
	local root = model:WaitForChild("HumanoidRootPart", 10) or model.PrimaryPart
	if not root or not model:IsDescendantOf(workspace) then
		return
	end
	local rig = RigPlayer.new(model)
	all[model] = { model = model, root = root :: BasePart, rig = rig, act = model:GetAttribute("Act") :: string?, late = 0 }
end
local function drop(model: Instance)
	local one = all[model]
	if one then
		one.rig:Destroy()
		all[model] = nil
	end
end
CollectionService:GetInstanceAddedSignal("RoshiftRig"):Connect(add)
CollectionService:GetInstanceRemovedSignal("RoshiftRig"):Connect(drop)
for _, model in CollectionService:GetTagged("RoshiftRig") do
	task.spawn(add, model)
end

local function first(rig: any, names: { string }): string?
	for _, name in names do
		if rig:Has(name) then
			return name
		end
	end
	return nil
end
local function choose(one: One, speed: number): string?
	local rig, fixed = one.rig, one.model:GetAttribute("Clip")
	if type(fixed) == "string" and fixed ~= "" then
		return fixed
	elseif speed < .4 then
		return first(rig, { "idle", "swim", "fly" })
	end
	local walk, trot, run = rig.Clips.walk, rig.Clips.trot, rig.Clips.run
	local scale = 1
	if run and run.speed and speed > ((trot or walk or run).speed or 0) * 1.45 * scale then
		return "run"
	elseif trot and walk and speed > (walk.speed or 0) * 1.45 * scale then
		return "trot"
	end
	return first(rig, { "walk", "trot", "run", "slither", "swim", "fly" })
end
RunService.PreSimulation:Connect(function(dt)
	local camera = workspace.CurrentCamera
	local eye = if camera then camera.CFrame.Position else Vector3.zero
	for model, one in all do
		local away = (one.root.Position - eye).Magnitude
		one.late += dt
		if away > FAR or (away > FAR / 3 and one.late < .05) then
			continue
		end
		local moves = one.root.AssemblyLinearVelocity * Vector3.new(1, 0, 1)
		local speed = moves.Magnitude
		local name = choose(one, speed)
		if name ~= one.base then
			if one.base then
				one.rig:Stop(one.base, .2)
			end
			one.base = name
			if name then
				one.rig:Play(name, { fade = .2 })
			end
		end
		local track = name and one.rig:Find(name)
		if track and track.clip.speed and speed >= .4 then -- the feet stay where they touch the floor
			track.speed = math.clamp(speed / track.clip.speed, .3, 3)
		end
		local act = model:GetAttribute("Act") :: string?
		if act ~= one.act then
			one.act = act
			local move = act and string.match(act, "^(.*)#%d+$")
			if move then
				one.rig:Play(move, { from = model:GetAttribute("ActFrom") :: any })
			end
		end
		one.rig:Step(one.late)
		one.late = 0
	end
end)
