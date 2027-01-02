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

local function frame(v: { number }?): CFrame -- three angles, and a move in studs if there are six numbers
	if not v then
		return CFrame.identity
	end
	return CFrame.new(v[4] or 0, v[5] or 0, v[6] or 0) * CFrame.Angles(math.rad(v[1] or 0), math.rad(v[2] or 0), math.rad(v[3] or 0))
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
	if not keys or #keys == 0 then
		error("Send keyframes: a list of { time, poses }, where poses maps parts like LeftUpperArm, or Left Arm for R6, to { x, y, z } degrees.", 0)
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
