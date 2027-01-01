--!strict
-- Turns poses into a KeyframeSequence for an R15 or R6 character. Angles are in degrees
local Motion = {}

type Tree = { [string]: { string } }
local CHILDREN: { [string]: Tree } = {
	R15 = {
		HumanoidRootPart = { "LowerTorso" },
		LowerTorso = { "UpperTorso", "LeftUpperLeg", "RightUpperLeg" },
		UpperTorso = { "Head", "LeftUpperArm", "RightUpperArm" },
		LeftUpperLeg = { "LeftLowerLeg" }, LeftLowerLeg = { "LeftFoot" },
		RightUpperLeg = { "RightLowerLeg" }, RightLowerLeg = { "RightFoot" },
		LeftUpperArm = { "LeftLowerArm" }, LeftLowerArm = { "LeftHand" },
		RightUpperArm = { "RightLowerArm" }, RightLowerArm = { "RightHand" },
	},
	R6 = { HumanoidRootPart = { "Torso" }, Torso = { "Head", "Left Arm", "Right Arm", "Left Leg", "Right Leg" } },
}
local JOINTS: { [string]: { [string]: boolean } } = {}
for rig, tree in CHILDREN do
	JOINTS[rig] = {}
	for _, kids in tree do
		for _, name in kids do
			JOINTS[rig][name] = true
		end
	end
end
-- The joints of an R6 character are turned, so the same pose has to be turned with them
local FACING = CFrame.new(0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 1, 0)
local LEFT, RIGHT = CFrame.new(0, 0, 0, 0, 0, -1, 0, 1, 0, 1, 0, 0), CFrame.new(0, 0, 0, 0, 0, 1, 0, 1, 0, -1, 0, 0)
local TURNED: { [string]: CFrame } = { Torso = FACING, Head = FACING, ["Left Arm"] = LEFT, ["Left Leg"] = LEFT, ["Right Arm"] = RIGHT, ["Right Leg"] = RIGHT }

type Poses = { [string]: { number } }
type Key = { time: number, poses: Poses, easing: string? }

-- Ready-made moves: how long one loop is, whether it repeats, and the pose at any point from 0 to 1
local function wave(p: number, shift: number?): number
	return math.sin((p + (shift or 0)) * math.pi * 2)
end
local function stride(leg: number, arm: number, knee: number, elbow: number, lean: number, bounce: number): (number) -> Poses
	return function(p)
		local a = wave(p)
		return {
			LowerTorso = { -lean, a * 4, 0, 0, math.abs(wave(p, .125)) * bounce, 0 }, UpperTorso = { 0, -a * 8, 0 }, Head = { lean * .6, a * 4, 0 },
			LeftUpperLeg = { a * leg, 0, 0 }, RightUpperLeg = { -a * leg, 0, 0 },
			LeftLowerLeg = { -knee * (.35 + math.max(0, wave(p, .3)) * .65), 0, 0 }, RightLowerLeg = { -knee * (.35 + math.max(0, wave(p, .8)) * .65), 0, 0 },
			LeftUpperArm = { -a * arm, 0, -5 }, RightUpperArm = { a * arm, 0, 5 },
			LeftLowerArm = { elbow, 0, 0 }, RightLowerArm = { elbow, 0, 0 },
		}
	end
end
type Move = { words: { string }, seconds: number, loop: boolean, at: (number) -> Poses }
local MOVES: { Move } = {
	{ words = { "sprint", "run", "dash" }, seconds = .55, loop = true, at = stride(58, 62, 85, 88, 14, .25) },
	{ words = { "walk", "stroll", "march" }, seconds = 1, loop = true, at = stride(28, 24, 32, 14, 2, .08) },
	{ words = { "wave", "hello", "greet" }, seconds = 1.6, loop = false, at = function(p)
		local up = math.min(1, math.min(p, 1 - p) * 5)
		return { RightUpperArm = { 0, 0, 150 * up }, RightLowerArm = { 0, 0, (20 + wave(p * 3) * 24) * up }, Head = { 0, 0, -6 * up }, UpperTorso = { 0, 0, -4 * up }, LeftUpperArm = { 0, 0, -4 } }
	end },
	{ words = { "slide" }, seconds = .8, loop = false, at = function(p)
		local k = math.min(1, math.min(p * 5, (1 - p) * 4))
		return { LowerTorso = { 48 * k, 0, 0, 0, -1.5 * k, 0 }, UpperTorso = { -12 * k, 0, 0 }, Head = { -26 * k, 0, 0 }, LeftUpperLeg = { 38 * k, 0, 0 }, LeftLowerLeg = { -10 * k, 0, 0 }, RightUpperLeg = { 66 * k, 0, 0 }, RightLowerLeg = { -82 * k, 0, 0 }, LeftUpperArm = { -46 * k, 0, -24 * k }, RightUpperArm = { -34 * k, 0, 30 * k } }
	end },
	{ words = { "jump", "leap", "hop" }, seconds = .9, loop = false, at = function(p)
		local crouch, air = math.max(0, 1 - math.abs(p - .18) * 7), math.max(0, 1 - math.abs(p - .6) * 3.2)
		return { LowerTorso = { 0, 0, 0, 0, -.9 * crouch, 0 }, UpperTorso = { -18 * crouch, 0, 0 }, LeftUpperLeg = { 45 * crouch + 22 * air, 0, 0 }, RightUpperLeg = { 45 * crouch - 12 * air, 0, 0 }, LeftLowerLeg = { -80 * crouch - 30 * air, 0, 0 }, RightLowerLeg = { -80 * crouch - 18 * air, 0, 0 }, LeftUpperArm = { -40 * crouch + 150 * air, 0, -8 }, RightUpperArm = { -40 * crouch + 150 * air, 0, 8 } }
	end },
	{ words = { "dance", "groove", "celebrate", "cheer" }, seconds = 1.6, loop = true, at = function(p)
		local a, b = wave(p), wave(p * 2)
		return { LowerTorso = { 0, a * 14, a * 6, a * .2, math.abs(b) * .18, 0 }, UpperTorso = { b * 6, -a * 18, -a * 6 }, Head = { b * 8, a * 10, 0 }, LeftUpperArm = { 60 + b * 34, 0, -26 }, RightUpperArm = { 60 - b * 34, 0, 26 }, LeftLowerArm = { 70, 0, 0 }, RightLowerArm = { 70, 0, 0 }, LeftUpperLeg = { math.max(0, a) * 24, 0, -5 }, RightUpperLeg = { math.max(0, -a) * 24, 0, 5 }, LeftLowerLeg = { -math.max(0, a) * 40, 0, 0 }, RightLowerLeg = { -math.max(0, -a) * 40, 0, 0 } }
	end },
	{ words = { "attack", "swing", "slash", "punch", "hit" }, seconds = .6, loop = false, at = function(p)
		local back, hit = math.max(0, 1 - math.abs(p - .25) * 5), math.max(0, 1 - math.abs(p - .55) * 4)
		return { UpperTorso = { -8 * hit, -34 * back + 38 * hit, 0 }, RightUpperArm = { 130 * back + 84 * hit, 0, 26 * back }, RightLowerArm = { 62 * back + 6 * hit, 0, 0 }, LeftUpperArm = { 24 * back - 24 * hit, 0, -10 }, LeftUpperLeg = { 18 * hit, 0, 0 }, RightUpperLeg = { -16 * hit, 0, 0 } }
	end },
	{ words = { "idle", "stand", "breathe" }, seconds = 3, loop = true, at = function(p)
		local a = wave(p)
		return { LowerTorso = { 0, 0, 0, 0, a * .03, 0 }, UpperTorso = { a * 1.6, 0, 0 }, Head = { -a * 1.8, wave(p, .2) * 3, 0 }, LeftUpperArm = { a * 2, 0, -5 - a }, RightUpperArm = { a * 2, 0, 5 + a }, LeftLowerArm = { 8, 0, 0 }, RightLowerArm = { 8, 0, 0 } }
	end },
}

local function frame(v: { number }?): CFrame -- three angles, and a move in studs if there are six numbers
	if not v then
		return CFrame.identity
	end
	return CFrame.new(v[4] or 0, v[5] or 0, v[6] or 0) * CFrame.Angles(math.rad(v[1] or 0), math.rad(v[2] or 0), math.rad(v[3] or 0))
end
-- A ready-made move for the six blocks of R6: no elbows, knees or waist, and a leg goes up into the body when it crouches
local function blocks(from: Poses): Poses
	local low, up = from.LowerTorso or {}, from.UpperTorso or {}
	local torso = { (low[1] or 0) + (up[1] or 0), (low[2] or 0) + (up[2] or 0), (low[3] or 0) + (up[3] or 0), low[4] or 0, low[5] or 0, low[6] or 0 }
	local out: Poses = { Torso = torso, Head = from.Head }
	for _, side in { "Left", "Right" } do
		local arm, fore = from[side .. "UpperArm"] or {}, from[side .. "LowerArm"] or {}
		out[side .. " Arm"] = { (arm[1] or 0) + (fore[1] or 0) * .4, arm[2] or 0, (arm[3] or 0) + (fore[3] or 0) * .4 }
		local leg, shin = from[side .. "UpperLeg"] or {}, from[side .. "LowerLeg"] or {}
		local swing = (low[1] or 0) + (leg[1] or 0) + (shin[1] or 0) * .5
		out[side .. " Leg"] = { swing - torso[1], -(up[2] or 0), (leg[3] or 0) - (up[3] or 0), 0, math.max(0, -torso[5]) * math.max(0, math.cos(math.rad(swing))), 0 }
	end
	return out
end
local function limb(name: string, poses: Poses, easing: any, only: boolean?, tree: Tree): Pose
	local pose = Instance.new("Pose")
	local turned = if tree == CHILDREN.R6 then TURNED[name] else nil
	pose.Name, pose.CFrame = name, if turned then turned:Inverse() * frame(poses[name]) * turned else frame(poses[name])
	pose.EasingStyle, pose.EasingDirection = easing, Enum.PoseEasingDirection.InOut
	if only and not poses[name] then -- this part is left to the other animations, so you can swing a sword while you run
		pose.Weight = 0
	end
	for _, kid in tree[name] or {} do
		pose:AddSubPose(limb(kid, poses, easing, only, tree))
	end
	return pose
end

-- One flowing move through all the poses. With easing for each keyframe a body would stop at every one of them
local function flow(keys: { Key }, loop: boolean): { Key }
	table.sort(keys, function(a: Key, b: Key)
		return a.time < b.time
	end)
	local last = keys[#keys].time
	if #keys < 2 or last <= 0 then
		return keys
	end
	local parts: { [string]: boolean } = {}
	for _, key in keys do
		for name in key.poses do
			parts[name] = true
		end
	end
	local rate = if last > 4 then 30 else 60
	local count = math.max(2, math.round(last * rate))
	local out: { Key } = {}
	for i = 0, count do
		out[i + 1] = { time = last * i / count, poses = {}, easing = "Linear" }
	end
	for name in parts do
		local first = keys[1].poses[name] or {}
		local at: { { any } } = {}
		for i, key in keys do -- a part that isn't in a keyframe just moves on. It starts and ends in its resting pose
			local pose = key.poses[name] or if i == 1 then first elseif i == #keys then if loop then first else {} else nil
			if pose then
				table.insert(at, { key.time, pose })
			end
		end
		for axis = 1, 6 do
			local t: { number }, v: { number }, slope: { number } = {}, {}, {}
			for i, p in at do
				t[i], v[i] = p[1], p[2][axis] or 0
			end
			local n = #t
			local round = loop and math.abs(v[1] - v[n]) < .01
			for i = 1, n do -- flat at the highest and lowest poses, so nothing goes further than you asked for
				local before = if i > 1 then (v[i] - v[i - 1]) / (t[i] - t[i - 1]) elseif round then (v[n] - v[n - 1]) / (t[n] - t[n - 1]) else 0
				local after = if i < n then (v[i + 1] - v[i]) / (t[i + 1] - t[i]) elseif round then (v[2] - v[1]) / (t[2] - t[1]) else 0
				slope[i] = if before * after <= 0 then 0 else 2 * before * after / (before + after)
			end
			local k = 1
			for _, key in out do
				while k < n - 1 and key.time > t[k + 1] do
					k += 1
				end
				local long = t[k + 1] - t[k]
				local x = math.clamp((key.time - t[k]) / long, 0, 1)
				local pose: { number } = key.poses[name] or {}
				pose[axis] = (2 * x ^ 3 - 3 * x ^ 2 + 1) * v[k] + (x ^ 3 - 2 * x ^ 2 + x) * long * slope[k] + (3 * x ^ 2 - 2 * x ^ 3) * v[k + 1] + (x ^ 3 - x ^ 2) * long * slope[k + 1]
				key.poses[name] = pose
			end
		end
	end
	return out
end

-- R6 when it is asked for, or when the parts of the keyframes are those of R6
function Motion.rig(args: { [string]: any }): string
	if args.rig == nil then
		for _, key in args.keyframes or {} do
			for part in key.poses or {} do
				if TURNED[part] and part ~= "Head" then
					return "R6"
				end
			end
		end
	end
	return if args.rig == "R6" then "R6" else "R15"
end
function Motion.build(args: { [string]: any }): (KeyframeSequence, { keyframes: number, seconds: number })
	local keys: { Key }, loop = args.keyframes, args.looped
	local rig: string = Motion.rig(args)
	if not keys then
		local words, move = string.lower((args.prompt or "") .. " " .. (args.name or "")), nil :: Move?
		for _, m in MOVES do
			for _, word in m.words do
				if not move and string.find(words, word, 1, true) then
					move = m
				end
			end
		end
		if not move then
			error("There's no ready-made move for that. Send keyframes instead: a list of { time, poses }, where poses maps parts like LeftUpperArm, or Left Arm for R6, to { x, y, z } degrees.", 0)
		end
		local m, steps = move :: Move, 12
		local seconds = math.clamp(args.seconds or m.seconds, .1, 10)
		keys = {}
		for i = 0, steps do
			keys[i + 1] = { time = seconds * i / steps, poses = if rig == "R6" then blocks(m.at(i / steps)) else m.at(i / steps), easing = "Linear" }
		end
		if loop == nil then
			loop = m.loop
		end
	end
	local clip, last, sent = Instance.new("KeyframeSequence"), 0, #keys
	local known, priority = pcall(function()
		return (Enum.AnimationPriority :: any)[args.priority or if loop then "Movement" else "Action"]
	end)
	clip.Name, clip.Loop, clip.Priority = args.name or "Animation", loop == true, if known then priority else Enum.AnimationPriority.Action
	local smooth = true
	for i, key in keys do
		for joint in key.poses do
			if not JOINTS[rig][joint] then
				error(`Keyframe {i}: {joint} isn't an {rig} part. Use {if rig == "R6" then "Torso, Head, Left Arm, Right Arm, Left Leg and Right Leg" else "names like UpperTorso, LeftUpperArm or RightLowerLeg"}.`, 0)
			end
		end
		smooth = smooth and (key.easing == nil or key.easing == "Smooth")
	end
	if smooth then
		keys = flow(keys, loop == true)
	end
	local frames: { Keyframe } = {}
	for i, key in keys do
		local ok, easing = pcall(function()
			return (Enum.PoseEasingStyle :: any)[key.easing or "Cubic"]
		end)
		local keyframe = Instance.new("Keyframe")
		keyframe.Time = key.time
		keyframe:AddPose(limb("HumanoidRootPart", key.poses, if ok then easing else Enum.PoseEasingStyle.Cubic, args.only == true, CHILDREN[rig]))
		clip:AddKeyframe(keyframe)
		frames[i] = keyframe
		last = math.max(last, key.time)
	end
	for _, m in args.markers or {} do -- moments a script can wait for, like Hit or Footstep
		local near = frames[1]
		for _, keyframe in frames do
			if math.abs(keyframe.Time - m.time) < math.abs(near.Time - m.time) then
				near = keyframe
			end
		end
		local marker = Instance.new("KeyframeMarker")
		marker.Name, marker.Value = m.name, m.value or ""
		near:AddMarker(marker)
	end
	return clip, { keyframes = sent, seconds = last }
end

return Motion
