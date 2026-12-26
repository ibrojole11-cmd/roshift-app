--!strict
-- Turns poses into a KeyframeSequence for an R15 character. Angles are in degrees
local Motion = {}

local CHILDREN = {
	HumanoidRootPart = { "LowerTorso" },
	LowerTorso = { "UpperTorso", "LeftUpperLeg", "RightUpperLeg" },
	UpperTorso = { "Head", "LeftUpperArm", "RightUpperArm" },
	LeftUpperLeg = { "LeftLowerLeg" }, LeftLowerLeg = { "LeftFoot" },
	RightUpperLeg = { "RightLowerLeg" }, RightLowerLeg = { "RightFoot" },
	LeftUpperArm = { "LeftLowerArm" }, LeftLowerArm = { "LeftHand" },
	RightUpperArm = { "RightLowerArm" }, RightLowerArm = { "RightHand" },
} :: { [string]: { string } }
local JOINTS: { [string]: boolean } = {}
for _, kids in CHILDREN do
	for _, name in kids do
		JOINTS[name] = true
	end
end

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
local function limb(name: string, poses: Poses, easing: any): Pose
	local pose = Instance.new("Pose")
	pose.Name, pose.CFrame = name, frame(poses[name])
	pose.EasingStyle, pose.EasingDirection = easing, Enum.PoseEasingDirection.InOut
	for _, kid in CHILDREN[name] or {} do
		pose:AddSubPose(limb(kid, poses, easing))
	end
	return pose
end

function Motion.build(args: { [string]: any }): (KeyframeSequence, { keyframes: number, seconds: number })
	local keys: { Key }, loop = args.keyframes, args.looped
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
			error("There's no ready-made move for that. Send keyframes instead: a list of { time, poses }, where poses maps R15 parts like LeftUpperArm to { x, y, z } degrees.", 0)
		end
		local m, steps = move :: Move, 12
		local seconds = math.clamp(args.seconds or m.seconds, .1, 10)
		keys = {}
		for i = 0, steps do
			keys[i + 1] = { time = seconds * i / steps, poses = m.at(i / steps), easing = "Linear" }
		end
		if loop == nil then
			loop = m.loop
		end
	end
	local clip, last = Instance.new("KeyframeSequence"), 0
	clip.Name, clip.Loop, clip.Priority = args.name or "Animation", loop == true, Enum.AnimationPriority.Action
	for i, key in keys do
		for joint in key.poses do
			if not JOINTS[joint] then
				error(`Keyframe {i}: {joint} isn't an R15 part. Use names like UpperTorso, LeftUpperArm or RightLowerLeg.`, 0)
			end
		end
		local ok, easing = pcall(function()
			return (Enum.PoseEasingStyle :: any)[key.easing or "Cubic"]
		end)
		local keyframe = Instance.new("Keyframe")
		keyframe.Time = key.time
		keyframe:AddPose(limb("HumanoidRootPart", key.poses, if ok then easing else Enum.PoseEasingStyle.Cubic))
		clip:AddKeyframe(keyframe)
		last = math.max(last, key.time)
	end
	return clip, { keyframes = #keys, seconds = last }
end

return Motion
