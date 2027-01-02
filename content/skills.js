// Guides the skill tool gives the AI. The examples in models, maps and blender are run by the tests, so keep them working
module.exports = {
  games: `# From an idea to a finished game

One sentence like "make a zombie game" is a whole game to plan. Work out what the person sees in their head, then build the smallest version that is complete and polished, not the biggest that is half done.

1. The idea in one line: who are you, what do you do every 10 seconds, what do you want in 5 minutes? That is the loop: act, get something, get better, a new place or a harder one.
2. The first 30 seconds: you stand in a good looking place, see where to go, do the fun thing at once and get a reward. No walls of text.
3. Every system has five parts: the thing in the world, the server logic, what the player sees and hears, the UI, and what happens when it goes wrong (death, leaving, no money, pressing twice).
4. Order: map in rough shape and light, the core loop working with simple art, a playtest, then real art, then UI and effects, then balance and one more playtest.

What people expect to be in it, also when they don't say so
- Obby: 15 or more jumps with a new idea every few, checkpoints that save, kill parts, moving and vanishing platforms, a stage number, a finish with a reward, a theme for each part, a fall that costs little time.
- Tycoon: a plot for each player, droppers, conveyor and collector, buy buttons that show name and price and only appear when it's their turn, a building that grows and looks better, money in the HUD, saving, one upgrade path to a rebirth.
- Simulator: a thing to click or collect, a backpack or a multiplier, a place to sell, a shop with 5 or more steps that cost about 2.2 to 3 times more each, pets or tools, 3 areas behind a price, numbers that float up.
- Round game: lobby, a countdown on every screen, at least 2 maps, spawn points, a win rule, spectating after death, a result screen, coins, then the next round by itself. It has to work with 1 player and with players leaving.
- Fighting or waves: read the skills enemies, combat and feel. 2 or 3 kinds of enemy that need different answers, waves that grow, health bars, a break with a shop.
- Horror: dark with a reason to walk on, a flashlight, sounds you can't place, a monster with rules the player can learn, goals such as keys and fuses, a safe place, a chase, an ending. What you don't see is scarier.
- Tower defence: one clear path, 4 or more towers with a range ring and upgrades, waves with a preview, money for each kill, base health, faster speed.
- Racing: a closed track with walls, checkpoints in order, laps, a countdown, places, a reset key, boosts. Read vehicles.
- Town or roleplay: houses you can walk into, doors, jobs, cars, shops, day and night, seats, benches, street lamps, things to interact with in every building.
- Showcase: one strong view from the spawn, light first, sound and small movement everywhere, a path that leads to 3 good camera spots.

A good task list for "make a monster arena": read the guides and look at the place; shape the arena and its landmark; walls, props and paths; light and mood; the monsters, model and moves; how they hunt and attack; waves and breaks; the sword and its hits; health, coins and wave on screen; sounds, sparks and shake; playtest a whole round and fix it; look at it from the spawn and make the weakest thing better.

Balance to start with: a player walks 16 studs a second and has 100 health. The first reward comes within 15 seconds, the first upgrade within 60, something new every 3 to 5 minutes. Put all numbers in one settings module.`,

  style: `# One style, and a scene that looks designed

Pick one style, say it in a sentence, and keep to it: "chunky cartoon island, warm light, SmoothPlastic, rounded edges" or "wet neon city at night". Most places look bad because the styles are mixed.
- Cartoon: big simple shapes, thick trims, edges a bit too fat, SmoothPlastic, strong colours, few textures.
- Realistic: real materials, small bevels and seams, dull colours, wear at the edges and dirt low down, light that comes from somewhere.
- Low poly: Blender shapes with flat sides, no textures, 2 or 3 tones of each colour.

Colours: 60% one calm main colour, 30% a second, 10% an accent that only marks what matters (doors, coins, buttons, danger). The ground is calmer and darker than what stands on it. Never pure white, black, red or green.
- Meadow village: #6f9a4b grass, #e6d9bf walls, #8a4436 roofs, #5b3d28 wood, accent #ffc94d
- Lava cave: #2a2326 rock, #4a3a3a lighter rock, #ff6a2b lava, #ffb347 glow, accent #58c7d6
- Snow: #e8eff5 snow, #9fb4c7 shade, #4c6272 rock, #2f5b46 pines, accent #ff9a4c
- Desert ruins: #d9b277 sand, #b98a55 stone, #7a5638 shade, #3f8f8a tiles, accent #e2685a
- Neon city: #14161f walls, #262a38 trims, #3b4a66 windows, #ff3d8b and #35d0ff signs, accent #ffe14d
- Haunted forest: #20262a ground, #2f3b36 trees, #4d5a57 fog, #7c6f8a stone, accent #b6ff6a
- Space station: #d5dae0 panels, #5a6472 frames, #23272f floor, #35d0ff light, accent #ff8a3c
- Candy: #ffd1e3, #b7e4ff, #fff3c9, #a86fd1, accent #ff5a7a

A scene that works
- Three layers from the spawn: something close at the side as a frame, the place you play in the middle, and big shapes far away. One landmark at least 3 times taller than what is near it.
- The eye goes to the brightest and most colourful spot. Put the way forward there.
- Every edge gets something: where walls meet the ground (base, plants, stones), where walls meet the roof (beam), where the map ends (cliff, forest, water, wall). A straight line where two flat colours meet looks unfinished.
- Things in groups with a story: a cart with a broken wheel and spilled apples says more than ten barrels in a row.
- Sizes vary: big, medium and small next to each other. No row with equal gaps, unless people built it that way.
- Something moves: flags, water, leaves, dust, a sign that swings, a lamp that flickers.
- How full: something to look at every 8 to 12 studs along a path, an open spot every 40 to 60.

Judge it like a stranger. Take a screenshot at player height from the spawn, one from above and one of the main spot, and give 1 to 5 points for each:
1. Shape: do you know at once what it is, and is the outline interesting?
2. Colour: does it fit one palette, and does the important thing stand out?
3. Light: is there a clear bright side, shade, and warm against cool?
4. Detail: are there big, middle and small things, and no bare walls or empty ground?
5. Sense: right sizes, nothing floats, flickers or blocks the way?
Everything under 4 gets fixed, the lowest first. Say what is wrong in words before you change it. Look again after.`,

  feel: `# Game feel: why it is fun to press the button

Everything the player does gets an answer within a tenth of a second, in at least three ways: something moves, something sounds, something changes on the screen.
- Pick up: it flies to you or pops, a sound that goes up a little with each one in a row, sparkles, the counter jumps, "+10" floats up.
- Hit: white flash, a short stop, sparks, number, a small shake, a push back. A bigger hit has more of all of them.
- Get hurt: red edge on the screen, shake, a low sound. Near death: a heartbeat and less colour.
- Jump and land: stretch and squash, dust on landing, a sound that fits the ground.
- Buy or level up: a short pause, light, confetti, a happy sound, and the new thing shown big.
- Doors, chests and buttons: a small move back first, then fast, then settle. Back or Quad, .15 to .4 seconds. Never a jump from one place to another.
- Camera: FieldOfView up to 80 while running, 70 normal, a gentle tween. Shake is small and rare.
- Music quiet (.2 to .35) under effects (.5). Every sound a bit different in pitch. Background sound for each area.
Effects run on the client. The server only sends what happened, with UnreliableRemoteEvent for the small ones. Make the sounds with make_sound or find them with find_sounds (skill sounds), and never make up an id.
Too much is also bad: if everything shakes, nothing matters.

A module to start from. Make it once as game.ReplicatedStorage.Juice and use it everywhere:
\`\`\`lua
--!strict
-- ReplicatedStorage.Juice: small effects for every LocalScript
local Debris = game:GetService("Debris")
local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")

local Juice = {}
local power, stopAt, length = 0, 0, 1

RunService:BindToRenderStep("JuiceShake", Enum.RenderPriority.Camera.Value + 1, function()
	local left = stopAt - os.clock()
	if left <= 0 then
		return
	end
	local strength, now = power * (left / length) ^ 2, os.clock() * 22
	local camera = workspace.CurrentCamera
	camera.CFrame *= CFrame.new(math.noise(now, 0) * strength, math.noise(0, now) * strength, 0) * CFrame.Angles(0, 0, math.noise(now, now) * strength * .06)
end)

function Juice.shake(strength: number, seconds: number) -- .3 for a hit, 1 for an explosion near you
	power, length, stopAt = strength, seconds, os.clock() + seconds
end

function Juice.pop(object: GuiObject) -- a button or a number that just changed
	local scale = object:FindFirstChildOfClass("UIScale") or Instance.new("UIScale")
	scale.Scale, scale.Parent = 1.18, object
	TweenService:Create(scale, TweenInfo.new(.28, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = 1 }):Play()
end

function Juice.flash(model: Model, color: Color3?) -- hit
	local light = Instance.new("Highlight")
	light.FillColor, light.FillTransparency, light.OutlineTransparency = color or Color3.new(1, 1, 1), .15, 1
	light.DepthMode = Enum.HighlightDepthMode.Occluded
	light.Adornee, light.Parent = model, model
	TweenService:Create(light, TweenInfo.new(.16), { FillTransparency = 1 }):Play()
	Debris:AddItem(light, .2)
end

local function anchor(position: Vector3, seconds: number): Attachment
	local spot = Instance.new("Attachment")
	spot.Parent = workspace.Terrain
	spot.WorldPosition = position
	Debris:AddItem(spot, seconds)
	return spot
end

function Juice.burst(position: Vector3, color: Color3, count: number?) -- coins, sparks, landing dust
	local spray = Instance.new("ParticleEmitter")
	spray.Enabled, spray.Color, spray.LightEmission = false, ColorSequence.new(color), .6
	spray.Lifetime, spray.Speed, spray.Drag = NumberRange.new(.35, .7), NumberRange.new(10, 22), 4
	spray.SpreadAngle, spray.Acceleration = Vector2.new(180, 180), Vector3.new(0, -40, 0)
	spray.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, .5), NumberSequenceKeypoint.new(1, 0) })
	spray.Parent = anchor(position, 1.5)
	spray:Emit(count or 16)
end

function Juice.number(position: Vector3, text: string, color: Color3) -- damage or +10 that floats up
	local board = Instance.new("BillboardGui")
	board.Size, board.AlwaysOnTop, board.LightInfluence = UDim2.fromScale(4, 1.6), true, 0
	board.StudsOffset = Vector3.new(math.random(-10, 10) / 10, 1, 0)
	local label = Instance.new("TextLabel")
	label.Size, label.BackgroundTransparency, label.TextScaled = UDim2.fromScale(1, 1), 1, true
	label.Font, label.Text, label.TextColor3 = Enum.Font.BuilderSansExtraBold, text, color
	local line = Instance.new("UIStroke")
	line.Thickness, line.Parent = 2, label
	label.Parent = board
	board.Parent = anchor(position, .9)
	TweenService:Create(board, TweenInfo.new(.8, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { StudsOffset = board.StudsOffset + Vector3.new(0, 3, 0) }):Play()
	TweenService:Create(label, TweenInfo.new(.3, Enum.EasingStyle.Linear, Enum.EasingDirection.Out, 0, false, .5), { TextTransparency = 1 }):Play()
	TweenService:Create(line, TweenInfo.new(.3, Enum.EasingStyle.Linear, Enum.EasingDirection.Out, 0, false, .5), { Transparency = 1 }):Play()
end

function Juice.sound(id: number, volume: number?, spread: number?) -- never exactly the same twice
	local sound = Instance.new("Sound")
	sound.SoundId, sound.Volume = \`rbxassetid://{id}\`, volume or .5
	sound.PlaybackSpeed = 1 + (math.random() - .5) * (spread or .15)
	sound.Parent = SoundService
	sound.Ended:Once(function()
		sound:Destroy()
	end)
	sound:Play()
end

return Juice
\`\`\``,

  enemies: `# Monsters, enemies and waves

- A model with a Humanoid, a HumanoidRootPart (its PrimaryPart) and the tag Enemy. Everything welded with WeldConstraints or Motor6Ds, only the root counts for moving, nothing anchored, CanCollide off for details. HipHeight fits the legs.
- One script for all of them with a tag, not a script in each one.
- A monster has something to learn: you can see it get ready (.3 to .6 seconds, a pose, a sound, glowing eyes), there is a moment to hit it, and a way to get away. Slower than the player, unless it can be tricked.
- Kinds that need different answers: a slow strong one, a fast weak one, one that keeps away and throws, and a boss with 2 or 3 attacks that changes at half health.
- Make it look like a character: big head or hands, a clear outline, glowing eyes, one colour nobody else has. Idle, walk, get ready, attack, hurt and die each need a move and a sound. Clients listen to the State attribute and play them.
- Spawn at the edge or behind something, with a small effect, never right on top of a player. 20 to 30 alive at the same time is a good most.

\`\`\`lua
--!strict
-- ServerScriptService.Enemies: every model with the tag Enemy hunts the players
local CollectionService = game:GetService("CollectionService")
local PathfindingService = game:GetService("PathfindingService")
local Players = game:GetService("Players")

local SEE, REACH, WINDUP, COOLDOWN = 70, 6, .4, 1.1 -- studs, studs, seconds, seconds

local function flat(offset: Vector3): number
	return Vector3.new(offset.X, 0, offset.Z).Magnitude
end

local function nearest(from: Vector3): Model?
	local best: Model? = nil
	local distance = SEE
	for _, player in Players:GetPlayers() do
		local character = player.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")
		if character and humanoid and humanoid.Health > 0 then
			local away = (character:GetPivot().Position - from).Magnitude
			if away < distance then
				best, distance = character, away
			end
		end
	end
	return best
end

local function step(enemy: Model, humanoid: Humanoid, goal: Vector3) -- one piece of the way, straight if nothing is in between
	local from = enemy:GetPivot().Position
	local params = RaycastParams.new()
	params.FilterDescendantsInstances = { enemy }
	params.FilterType = Enum.RaycastFilterType.Exclude
	local hit = workspace:Raycast(from, goal - from, params)
	local body = hit and hit.Instance:FindFirstAncestorOfClass("Model")
	if not hit or body and body:FindFirstChildOfClass("Humanoid") then
		humanoid:MoveTo(goal)
		return
	end
	local path = PathfindingService:CreatePath({ AgentRadius = 2, AgentHeight = 5, AgentCanJump = true })
	local worked = pcall(function()
		path:ComputeAsync(from, goal)
	end)
	if not worked or path.Status ~= Enum.PathStatus.Success then
		humanoid:MoveTo(goal)
		return
	end
	for _, point in path:GetWaypoints() do
		if flat(point.Position - from) > 4 then
			if point.Action == Enum.PathWaypointAction.Jump then
				humanoid.Jump = true
			end
			humanoid:MoveTo(point.Position)
			return
		end
	end
end

local function hunt(enemy: Instance)
	if not enemy:IsA("Model") then
		return
	end
	local humanoid = enemy:WaitForChild("Humanoid", 5)
	local root = enemy:WaitForChild("HumanoidRootPart", 5)
	if not humanoid or not humanoid:IsA("Humanoid") or not root or not root:IsA("BasePart") then
		return
	end
	root:SetNetworkOwner(nil) -- the server moves it, so it doesn't stutter near players
	local home = root.Position
	humanoid.Died:Once(function()
		enemy:SetAttribute("State", "Dead")
		task.delay(3, enemy.Destroy, enemy)
	end)
	task.wait(math.random() * .3) -- so they don't all think in the same frame
	while humanoid.Health > 0 and enemy.Parent do
		local target = nearest(root.Position)
		if not target then
			enemy:SetAttribute("State", if flat(home - root.Position) > 5 then "Return" else "Idle")
			step(enemy, humanoid, home)
			task.wait(.5)
		elseif (target:GetPivot().Position - root.Position).Magnitude <= REACH then
			enemy:SetAttribute("State", "Attack") -- clients play the animation and the sound for this
			humanoid:MoveTo(root.Position)
			task.wait(WINDUP) -- the time to step away
			local victim = target:FindFirstChildOfClass("Humanoid")
			if victim and humanoid.Health > 0 and (target:GetPivot().Position - root.Position).Magnitude <= REACH + 1 then
				victim:TakeDamage(enemy:GetAttribute("Damage") :: number? or 12)
			end
			enemy:SetAttribute("State", "Rest")
			task.wait(COOLDOWN)
		else
			enemy:SetAttribute("State", "Chase")
			step(enemy, humanoid, target:GetPivot().Position)
			task.wait(.25)
		end
	end
end

CollectionService:GetInstanceAddedSignal("Enemy"):Connect(hunt)
for _, enemy in CollectionService:GetTagged("Enemy") do
	task.spawn(hunt, enemy)
end
\`\`\`
Waves. It needs a model called Enemy in ServerStorage and a few invisible parts with the tag EnemySpawn:
\`\`\`lua
--!strict
-- ServerScriptService.Waves: spawns stronger groups, waits until they are beaten, gives a break
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")

local BREAK, LAST = 10, 10
local kind = ServerStorage:WaitForChild("Enemy") :: Model

local function spawnOne(wave: number, done: () -> ())
	local spots = CollectionService:GetTagged("EnemySpawn")
	local spot = spots[math.random(#spots)] :: BasePart
	local enemy = kind:Clone()
	local humanoid = enemy:FindFirstChildOfClass("Humanoid") :: Humanoid
	humanoid.MaxHealth = 60 + wave * 15
	humanoid.Health = humanoid.MaxHealth
	humanoid.WalkSpeed = math.min(9 + wave * .5, 15) -- always slower than a player
	enemy:SetAttribute("Damage", 8 + wave)
	enemy:PivotTo(spot.CFrame * CFrame.new(math.random(-6, 6), 4, math.random(-6, 6)))
	local counted = false
	local function gone()
		if not counted then
			counted = true
			done()
		end
	end
	humanoid.Died:Once(gone)
	enemy.Destroying:Once(gone) -- also when it falls out of the world
	enemy.Parent = workspace
	enemy:AddTag("Enemy")
end

while true do
	while #Players:GetPlayers() == 0 do
		task.wait(1)
	end
	for wave = 1, LAST do
		for left = BREAK, 1, -1 do
			workspace:SetAttribute("Status", \`Wave {wave} in {left}\`) -- the HUD shows this
			task.wait(1)
		end
		local alive = 3 + wave * 2
		for _ = 1, alive do
			spawnOne(wave, function()
				alive -= 1
			end)
			task.wait(.5)
		end
		repeat
			workspace:SetAttribute("Status", \`Wave {wave}: {alive} left\`)
			task.wait(.25)
		until alive <= 0
	end
	workspace:SetAttribute("Status", "You made it!")
	task.wait(12)
end
\`\`\`
Test: stand still and get hit, walk away in time, hide behind a wall, die during a wave, beat a whole wave.`,

  models: String.raw`# Building good models from parts

Plan first, in your head:
1. What is it, and what 3 things make people recognise it at once? Those get the most care.
2. Real size against a player: 5 studs tall, 4 wide. Door 4 by 7.5. Table 3 high, chair seat 2 high, counter 3.5. Car 14 long, 7 wide, 5.5 high. Street lamp 14 to 18. Tree 16 to 30. Sword 5 to 6 long. Chest 4 by 2.5 by 2.5.
3. Palette: main, second, accent, plus a darker main for edges and undersides. Slightly soft colours look better than pure ones: #c4452f instead of #ff0000, #2b2e33 instead of black, #ece7dc instead of white.
4. Material for each: Wood, WoodPlanks, Brick, Cobblestone, Slate, Concrete, Metal, DiamondPlate, CorrodedMetal, Fabric, Leather, Glass, Neon, Marble, Grass, Sand, SmoothPlastic. Clean cartoon style: SmoothPlastic nearly everywhere, and good colours. Don't mix that with realistic materials.

Then three passes:
- Big: the main body in 3 to 8 shapes, never only one. Give it a base, a middle and a top.
- Middle: things that stick out or go in by .1 to .5 studs: frames, trims, legs, roofs that hang over, panels, posts at corners.
- Small: handles, hinges, bolts, planks with gaps, labels, lamps, plants, a few things lying around. Turn can_collide off for these.
A small prop is 10 to 30 parts, a vehicle or a machine 40 to 120, a house 80 to 250. Use mirror and repeat to get there with a short list.

Tricks that make the difference
- Taper: big at the bottom, smaller on top. Add a wider base plate and a top cap .2 to .4 bigger than the body.
- Never put two faces in exactly the same spot, they flicker. Let one stick out .05 or more, or go into the other.
- Everything has to touch something. Let pieces go .05 to .2 into each other.
- Turn some things a little, 2 to 8 degrees: crates, books, rocks, leaves. Vary sizes by 10%.
- Windows: frame, glass (transparency .4, reflectance .1) set in by .2, a sill that sticks out, bars across.
- Glow: a small Neon part and a light in the same colour.
- Axes: x right, y up, z back, and the front looks to -z. A cylinder is long along x: size [height, width, width] with rotation [0, 0, 90] stands it up. A wedge is low at the front (-z) and high at the back. rotation [0, 180, 0] turns it around.
- A gable roof: two slabs with mirror z, tilted. For a run r (half the depth plus the overhang) and a rise h, the slab is sqrt(r*r + h*h) deep and turned atan(h / r) degrees around x, minus for the front half (-z).
- Things that move later (doors, wheels, lids, turrets) get a group of their own.

How parts are written. Only the writing: plan your own thing with its own sizes and colours.
` + '```json' + String.raw`
[{"name": "Plank", "size": [0.9, 2.3, 0.14], "position": [-3.15, 1.7, -1.9], "color": "#8d5d37", "material": "Wood", "can_collide": false, "repeat": {"count": 7, "step": [1.05, 0, 0]}},
 {"name": "Slope", "size": [1.1, 0.2, 3.1], "position": [0, 8.2, -1.35], "rotation": [-22, 0, 0], "color": "#c4452f", "material": "Fabric", "mirror": "z"},
 {"name": "Ring", "shape": "cylinder", "size": [0.2, 2.1, 2.1], "position": [5.6, 0.6, -0.6], "rotation": [0, 0, 90], "color": "#3a3d42", "material": "Metal", "repeat": {"count": 2, "step": [0, 1.4, 0]}},
 {"name": "Glow", "size": [0.4, 0.55, 0.4], "position": [3, 6.6, -1.95], "color": "#ffcf7a", "material": "Neon", "can_collide": false, "mirror": "x", "light": {"color": "#ffcf7a", "brightness": 1.2, "range": 14}}]
` + '```' + String.raw`
Before you write them, list the thing from big to small: what carries it, what closes it, what it is used for, what holds it together (beams, rings, hinges), what lies on it, what lights it. 15 to 40 entries is normal for a prop people look at.

After building: read the notes, screen_capture with target from corner and front, fix what looks wrong, look again. Ask yourself: could this be on a Roblox game's thumbnail? If not, what is missing: shape, detail, colour or light?
For rounded shapes (cars, creatures, guns, fancy furniture) use Blender instead: read the skill blender.`,

  blender_house: String.raw`# A building in Blender, from your own plan

You design every building yourself: its outline, rooms, style and colours come from the game and what the person asked. Never the same one twice.
First write the plan for yourself: the footprint with sizes, what each room is for, how a player walks through it, where doors, stairs and windows are, what breaks the outline, 3 main colours. Then build in this order, in three or four calls: walls and floors, roof and frame, openings, inside and lights, textures.

Sizes that fit a player: a floor 11 to 12 high, a door 4.6 wide and 8 to 9 high, a window 3 to 4 wide with its sill 3.5 above the floor, a table 2.9 and a bench 1.5 above it, stairs 1.2 deep and 1 high with 9 free above them.
What makes it look good
- A strong outline: the upper floor hangs over, the roof is steep and hangs over by 1.5 to 2.5, something breaks it (a wing, a dormer, a chimney, a tower).
- Three strong textures at most (wall, roof, wood) and quiet ones next to them. Light walls, dark wood, a warm roof.
- Every opening has a frame, a sill and bars. Every floor shows its beams. Every corner has a post.
- The inside counts as much as the outside: every room has a light, a thing to use and a few small things. Doors are an rs.part so a script can open them.
Other styles, same way: modern (flat boxes that slide over each other, big glass, concrete, wood, dark metal), suburban (painted boards, shingles, porch, garage), haunted (crooked, wear .7, holes, boards over windows), castle (stone, battlements, towers), desert (plaster, flat roof, wooden poles), cartoon (fat round edges with bevel .4, two or three bright colours, quality='basic').
Check it: look_blender from hero and back, then inside each room with from at eye height, like from [-9, -7, 6.5] to [9, 1, 3.5]. Look for pieces that stick through a wall or the roof, gaps at the corners, dark rooms and doors that are blocked. A building may have up to about 60000 triangles.
Then blender_to_studio. blender_zero in its answer is where Blender's 0, 0, 0 ended up in the game. Blender's x, y, z is -x, z, y in Roblox from there. Put a script on the door, and check_model at the end.
Ways of working that hold for any building:
` + '```python' + String.raw`
def beam(a, b, w=.7, d=.5, mat=timber):   # a timber from a to b: w high, d deep. Works along x and along y
    a, b = Vector(a), Vector(b); m, v = (a + b) / 2, b - a; n = v.length
    if abs(v.y) < .01: return rs.box('Beam', (n, d, w), m, mat, .07, (0, -math.degrees(math.atan2(v.z, v.x)), 0))
    return rs.box('Beam', (d, n, w), m, mat, .07, (math.degrees(math.atan2(v.z, v.y)), 0, 0))
def opening(wall, at, w, h, thick, along='x'):   # a hole that really goes through, with a frame, a sill and a pane on the wall's face
    S = lambda across, deep, high: (across, deep, high) if along == 'x' else (deep, across, high); move = lambda u, z: (at[0] + u, at[1], at[2] + z) if along == 'x' else (at[0], at[1] + u, at[2] + z)
    rs.cut(wall, rs.box('hole', S(w, thick * 4, h), at, None, 0))
    for s in (-1, 1): rs.box('Frame', S(.38, thick + .5, h + .4), move(s * w / 2, 0), timber)
    rs.box('Head', S(w + 1.1, thick + .7, .5), move(0, h / 2), timber); rs.box('Sill', S(w + 1.3, thick + 1.1, .4), move(0, -h / 2), timber); rs.box('Pane', S(w, .12, h), at, glass, 0)
def slope(top, out, rise, rows, length):   # a roof side as rows that lie over each other, from the eave up. The edge shows real layers
    lean = math.degrees(math.atan(rise / out))
    for i in range(rows):
        d = out - out / rows * (i + .5); rs.box('Roof Row', (length + random.uniform(-.3, .3), out / rows / math.cos(math.radians(lean)) * 1.22, .6), (0, -d, top - d * rise / out), roofing, .1, (lean - 3.5, 0, 0))
# gables: rs.plate with the outline of the end wall. stairs: rs.row of steps, and rs.cut a hole in the floor above. a door: an rs.part with its frame round the hole
` + '```',

  blender: String.raw`# Building in Blender with run_blender

1 unit is 1 stud. y is back, z is up, and the front looks to -y, towards you. So x above 0 is the model's own left side and x below 0 its own right: RightDoor, RightWing and RightArm stand at x below 0. Build on the ground: the lowest point at z 0, the middle at x 0, y 0. at is always the middle of a piece. rot is in degrees.

Use 4 to 8 materials. Each has its own colour, and the ones that should look real get a texture you draw yourself, see Textures below.
rs.start(name)  starts a model, or starts it again from nothing
rs.mat(name, color, rough=.55, metal=0, glow=0, alpha=1, roblox='SmoothPlastic')  roblox is the Roblox material: SmoothPlastic, Metal, Wood, WoodPlanks, Glass, Neon, Rubber, Fabric, Leather, Brick, Slate, Rock, Grass, Marble
rs.paint(mat, draw, color, color2, tile=4, deep=.04, hollow=.6, wear=.2, grain=False)  draws your own texture on everything made of mat, see the skill textures. rs.plain(mat) takes it off
rs.box(name, (x, y, z), at, mat, bevel=.06, rot=(0, 0, 0), taper=1)  taper .8 makes the top smaller
rs.cyl(name, r, h, at, mat, r2=None, sides=24, bevel=.04, rot)  stands up. r2 is the top radius. rot (0, 90, 0) lays it along x, (90, 0, 0) along y
rs.lathe(name, [(radius, height), ...], at, mat, sides=32, rot, bevel=0, smooth=35)  from bottom to top: barrels, bottles, pillars, domes, wheels, pots
rs.ball(name, size or (x, y, z), at, mat, rot, detail=3)
rs.tube(name, [(x, y, z), ...], r, mat, sides=10, closed=False, curve=True, r2=None)  pipes, handles, branches, horns, cables
rs.plate(name, [(x, y), ...], h, at, mat, bevel=.04, rot)  a flat outline with thickness: blades, gears, signs, wings, car sides. rot (90, 0, 0) stands it up, seen from the front. rot (90, 0, 90) stands it up along y, seen from the right side, with the outline's x going to the back
rs.cut(piece, tool, ...)  takes the tools' shape out of piece: windows, wheel arches, holes, grooves
rs.copy(o, at, rot, name)   rs.mirror(o, 'X')   rs.row(o, count, (x, y, z))   rs.ring(o, count, 'Z', middle)   rs.move(o, (x, y, z))   rs.turn(o, angle, axis, at)  turns finished pieces around a line: at is a point on it, axis X, Y, Z or a direction. For fins that lean out, a tilted roof, an open lid
rs.rough(o, amount=.2, size=1.5, seed=0, detail=2)  uneven: rocks, bark, bushes, ground
rs.part(name, piece, ...)  keeps pieces apart in Roblox under that name, so scripts can move them: wheels, doors, turrets, lids
rs.light(name, at, color='#ffb866', range=16, brightness=1.5, shadows=False)  a real light that comes along to Roblox: one at every lantern, fire, candle group and screen

Shapes that make it look professional
rs.loft(name, [((x, y, z), (width, height), round, turn), ...], mat, sides=24, bevel=0)  a smooth skin over slices: stocks, grips, receivers, limbs, boats, car bodies, bottles. round 0 is a box, 1 is round
rs.sweep(name, [(x, y, z), ...], [(out, up), ...], mat, closed=False)  pushes an outline along a path with clean corners: mouldings, skirtings, picture and window frames, rims, gutters, bumpers
rs.fuse(name, piece, ..., detail=.06)  melts pieces that overlap into one skin without seams: bodies, creatures, hands, statues, melted or soft things. rs.retopo(o, faces=1500) makes it lighter and even
rs.warp(o, bend=0, twist=0, taper=0, axis='Z', to='X')  bends, twists or tapers a finished piece: horns, claws, banners, bent planks, twisted columns
rs.scatter(o, count, over, size=(.8, 1.25), tilt=8, flat=.5, seed=1, sink=0)  copies at random on a surface: rocks, grass, leaves, rubble, rivets
rs.along(name, a, b, [(t, width, height), ...], mat, round=1)  a skin around the line from a to b: limbs, fingers, necks, handles. t 0 is a and 1 is b
rs.point(name, at, rot, on)  a named spot for scripts: Muzzle, Seat, Exhaust. rs.pivot(part, at, axis)  where a part turns. rs.joints()  where the joints of first-person arms are, so you can build your own around them. See the skill rigs
All of them take and give back pieces, and mirror, row, ring, copy, move and rough also take lists. bpy, bmesh, Vector, Matrix, math and random work too. Your names are still there in the next call.

How to get a good one
1. Big shapes first in one call, with look on. Compare it with the real thing: silhouette, sizes against the grey player.
2. Next call: the middle shapes. Next: details. Don't start again with rs.start unless the big shapes are wrong. Send blender_to_studio at the end.
3. Bevel nearly everything: .03 to .06 small things, .1 to .2 furniture, .3 to .5 car bodies. Soft edges catch the light, that is what makes it look made and not blocky.
4. Break big flat faces up: panel lines (thin dark boxes sunk in), trims, bolts in a row, vents, a second colour.
5. Pieces go a little into each other. Nothing may float: the notes tell you which do.
6. Cut windows and wheel arches with rs.cut, then put dark pieces or glass inside.
7. Look at every picture as if somebody else made it. Say what is wrong, fix that, look again. Two or three rounds.
Look inside something, or at one corner, with look_blender from and to, two places in studs.
Triangles: a prop under 5000, a vehicle or creature under 20000, a building under 60000. Fewer sides on small round things (8 to 14).

Textures
- You draw each one yourself with rs.paint(mat, draw, color, color2, tile, deep): the skill textures shows how. There is no library.
- First the shape, then the textures: a texture never saves a bad shape. texture_blender does it to a finished model, with a close-up of every one.
- They lay themselves around every piece: flat on walls, around pillars and barrels, and with grain=True along the long side of boards and beams. turn=90 turns them across. They come along with blender_to_studio. For parts, floors and walls made in Studio: texture_to_studio, then the Material and MaterialVariant of the part.
- Two or three strong ones in a model are enough: walls, roof, wood. Trims, glass, lamps and small metal stay plain or nearly plain. The same kind of thing in two places: two materials with another seed and a slightly different colour.
- bake_blender for what is seen close: weapons, props, vehicles, characters. One light mesh with worn edges, dust and dirt where they belong, and with code your own markings painted on. Not for houses.

Recipes
- Car: chassis, lower body, hood, cabin with taper .8, rs.cut wheel arches (cylinders along x), glass box just inside the cabin with cut windows, bumpers, grille with a row of bars, lights, mirrors, door lines and handles, exhaust. Wheels: tire, rim, 5 spokes with rs.ring around X, each wheel an rs.part.
- Sword: rs.plate blade with a pointed outline and bevel, a thinner dark groove, guard, grip with rs.tube rings around it, pommel ball. Standing up, 5 to 6 high.
- Gun: 3 to 4 studs, front to -y. Receiver with rs.loft (round .3), lower part with rs.plate from a real side outline, rs.cut for the port and slots, handguard with rs.loft, barrel and muzzle brake with rs.lathe, a mounting rail on top from a strip and a row of teeth, sight with a glass lens, grip as a loft that leans back, trigger guard with rs.tube, stock as a loft, small round pins with a slot. Magazine, Bolt and Trigger each an rs.part with rs.pivot. Draw a fine matt metal for the receiver, a darker smoother one for the barrel, a pebbled plastic for the grip. Then bake_blender. For first person read the skill rigs.
- Tree: trunk rs.tube with r2, 3 to 5 branches, crowns of rs.ball detail 2 with rs.rough .35, two greens.
- Rock: rs.ball detail 2, flat egg shape, rs.rough .4, a smaller second one next to it. Sink it a little.
- Creature: balls and tubes that overlap, melted with rs.fuse into one skin, belly in a lighter colour, eyes, horns and claws as hard pieces. Then bones and your own walk: the skill rigs.
- A whole house or building: read the skill blender_house.
- Furniture: frame, legs with taper, cushions with bevel .25, buttons, feet.

Ways of working, in code. Pieces of the craft, to use in your own design:
` + '```python' + String.raw`
body = rs.box('Body', (6, 14, 1.5), (0, 0, 2.4), paint, bevel=.3)                       # a soft block, then cut into it
rs.cut(body, *[rs.cyl('arch', 1.75, 9, (0, y, 1.4), rot=(0, 90, 0), sides=28, bevel=0) for y in (-4.7, 4.7)])
shell = rs.loft('Shell', [((0, -3, 1), (2, .6), .4), ((0, 0, 1.2), (3, 1.4), .6), ((0, 3, 1), (1.6, .7), .5)], paint, bevel=.03)   # a shape that swells and thins
rs.mirror([rs.cyl('Ring', .5, .2, (2.4, -7.1, 2.8), metal, rot=(90, 0, 0)), rs.cyl('Glass', .4, .3, (2.4, -7.12, 2.8), lamp, rot=(90, 0, 0))])   # both sides at once
rs.row(rs.box('Bar', (.12, .14, .85), (-1.5, -7.2, 2.75), metal, bevel=.03), 9, (.375, 0, 0))   # a row of the same
def screw(at, r=.05):      # small things you need often: your own function, once for this model
    head = rs.cyl('Screw', r, .03, at, metal, sides=16, bevel=.006); rs.cut(head, rs.box('slot', (r * 2.4, r * .3, .03), (at[0], at[1], at[2] + .015), None, 0)); return head
` + '```' + String.raw``,

  textures: String.raw`# Drawing textures: how to make any surface yourself

There is no library. You draw every texture with a small function, for this game and this object. That is how artists make materials too: shapes, then wear, then colour and shine that follow from both. Learn to take a surface apart, and you can make all of them.

## First think, in this order
1. What made it? That decides the shapes.
   - broken or stacked (stone, rubble, ice, dried mud): d.spots, d.stones, d.planes, d.cracks
   - built (bricks, boards, tiles, panels, plates): d.blocks, d.rect, d.line, d.poly, d.dot for bolts
   - grown (wood, agate, bark, horn, scales, fur, grass, leaves): d.rings, d.comb, d.stamp, d.ridge
   - made of yarn (cloth, rope, baskets, carbon fibre): d.weave
   - poured, pressed or sprayed (plaster, concrete, plastic, rubber, paint, skin): d.grain and d.noise, very soft
   - drawn (signs, banners, circuits, runes, hazard lines, symbols): d.poly, d.line, d.text, d.blocks
2. What happened to it since? Water runs down (d.drip), dirt and moss stay low (d.hollow, 1 - h), edges and tops get rubbed (d.crest), paint breaks off in islands, rust starts in wounds, sun bleaches. Pick one or two stories, not all.
3. What colours are in it? Look at a real one in your mind: 3 to 5, never one. Shadows a little colder or redder, tops warmer or greyer. d.ramp with the height or the noise you already have.
4. How does it shine? Roughness is half of the realism: polished .15 to .3, painted or varnished .3 to .5, skin, leather, plastic .45 to .65, wood, stone .7 to .85, cloth, soil, rust, moss .9 and up. It never is one number: touched places are smoother, dirty ones rougher.
5. Metal is 1 on bare metal and 0 on everything else. Rust, paint and dirt on metal are 0. Bare metal is bright: steel #b8babd, iron #a19d98, gold #ffd68a, copper #f7bfa4, aluminium #e6e7e8.

## Three sizes of detail, always
Big: 2 to 4 soft patches over the tile, so it isn't one colour from far away. Middle: the bricks, boards, stones, folds. Fine: grain you only see from close. Every one of them in height, in colour and in shine. Most weak textures miss one of the three, or have them all equally strong: middle strongest, big about half of it, fine weakest.

## rs.paint(mat, draw, color, color2, tile=4, deep=.04, hollow=.6, wear=.2, quality='high', turn=0, seed=1, size=None, grain=False, roblox=None, worn=None)
draw(d, a, b) gives back (height, colour, roughness, metal), then glow and holes if it has them (holes: 0 is open). a and b are color and color2. Everything goes from 0 to 1. d.x goes right, d.y up, both 0 to 1 over the tile. Everything of d already repeats; with your own formulas use whole numbers of waves.
tile: studs one picture covers. Count: a brick .9 by .3, a board .6 to 1 wide, cobbles .5, a stone in a wall 1 to 1.5. So 8 bricks side by side means tile 7. Small props .5 to 2, floors 6 to 12.
deep: real depth of the bumps in studs: cloth .01, paint .02, wood .04, bricks .08, rough stone .15.
hollow: how dark low places get: 1 stone, .5 wood, .3 plaster and leather, .1 skin and plastic. wear: dirt in the low places and rubbed tops, added at the end. grain=True: it runs along the long side of each piece, for wood and brushed metal, drawn along x. worn: what shows when bake_blender rubs an edge: steel, raw (fresh wood), pale or none.
texture_blender does the same to a finished model: send code with def draw(d, a, b) for each material.

## What d can do
Uneven: noise(cells, detail=4, keep=.5, tall=1) clouds. grain(rough, low=2, high=None, tall=1) like nature: rough 1.7 soft patches, 1.1 stone, .35 fine sand; low is how many of the biggest lumps fit, tall 20 pulls it long along x and .07 along y. ridge(cells, detail) sharp crests. bend(amount, cells) gives (x, y) that wobble, for at=.
Shapes: spots(cx, cy, loose, at) gives near, edge, who, shade (take them apart, or write cell.edge): edge is 0 on the line between two cells. blocks(rows, cols, gap, shift=.5, at, uneven) gives inside, shade, fx, fy, row. stones(count, size, flat, sharp, rare, long) gives height, shade, rim, for chips, gravel and flakes. planes(cells) broken flat faces. rings(lines, wild, knots) gives lines, knots. weave(n, over, twist, fuzz) gives height, top, shade. stamp(count, shape, size) one small shape many times, shape(along, across, shade). cracks(cells, width, much). scratches(count, length, bend, way, spread). dot(x, y, r), rect(x, y, w, h, round=), line(x1, y1, x2, y2, width), poly([(x, y), ...]), text(words, x, y, height, turn).
Changing: warp(a, amount, cells), at(a, dx, dy) moves it, eat(a, by, amount) crumbles edges, comb(a, way, length) pulls it into strands, soft(a, size), even(a) back to 0 to 1, drip(a, length) runs down, hollow(h, size) low places, crest(h, size) edges.
Colour: ramp(t, c1, c2, ...), mix(c1, c2, t), shade(c, k), tone(c, colourful, light), rgb('#hex').
Layers: lay(under, over, t, thick) puts one whole surface on another, each a (height, colour, roughness, metal). thick .3 stands up (moss, snow), 0 thin (dust), -.2 cut in (chipped paint). Masks come from step(a, b, x): close numbers hard edge, far ones soft.
Maths: step, sin, cos, abs, sqrt, floor, low (smaller of two), high (bigger), where.

## One from start to finish, with the thinking
Painted steel that stands outside. Made: sprayed, so nearly flat. Since: chips in islands, rust in them, water carries rust down.
` + '```python' + String.raw`
def painted_steel(d, a, b):
    big, mid, fine = d.grain(1.7, 2), d.grain(1.1, 8), d.grain(.35, 70)       # the three sizes
    where = d.grain(1.6, 5) * .65 + d.grain(1.2, 20) * .35                    # big islands with torn edges: two sizes added
    bare = d.step(.74, .755, where); near = d.step(.66, .74, where)           # a hard edge, and a stained rim around it
    paint = (.62 + (fine - .5) * .03, d.shade(d.mix(a, b, big * .5), .9 + (mid - .5) * .25 + fine * .06), .42 + big * .22 + (fine - .5) * .1, 0)
    flake, r, rim = d.stones(30, .9, .7, .6, .3); k = d.even(mid * .5 + d.grain(.9, 20) * .5 + fine * .3)
    rust = (.35 + k * .4 + flake * .2, d.ramp(k, '#2a1710', '#5a2c16', '#8d4a21', '#b56a30', '#7a4222'), .9 - k * .1, 0)
    h, c, rough, metal = d.lay(paint, rust, bare, -.2)                         # the paint is gone there, so it lies deeper
    run = d.low(1, d.drip(bare, .16) * 3.4) * (.35 + d.grain(.9, 14, None, .07) * .8)   # down from every chip, in thin lines
    c = d.mix(c, d.shade(d.mix(c, d.rgb('#7a4018'), .6), .8), d.low(.75, run + near * .5) * (1 - bare))
    return h, c, d.low(1, rough + run * .25), metal
rs.paint('Hull', painted_steel, '#3f6f86', '#2f5263', tile=5, deep=.03, hollow=.5)
` + '```' + String.raw`

## Short ways to other families
- Stones in mortar: near, edge, who, r = d.spots(5, 7, .75, d.bend(.03, 9, 4)). inside = d.step(0, .22, edge - .05 - noise * .07). Height = inside * (.55 + r * .18 + planes + grain). Colour from a ramp of r, so each stone is its own. Then d.lay stones on mortar, and moss where low and damp.
- Boards: inside, r, fx, fy, row = d.blocks(6, 1, .007, 'any'). lines, knots = d.rings(26, 1.1, 5), moved for each board with d.at(lines, 0, r * .9) so no two are the same. Splits: grain with tall=30, only its top. Nails: dots, metal .9.
- Cloth: height, top, shade = d.weave(60). Folds and big patches much softer than the yarn. Edges fade to grey, roughness .95.
- Leather and skin: cells so small you hardly see them (spots 120 to 200), low contrast, more in shine than in colour, deep .01. Creases with ridge. If you see every cell it looks like dry mud.
- Grass, fur, feathers: several layers of d.stamp or d.comb, lower ones dark, tips light, every blade another shade.
- Scales, shingles, roof tiles: blocks with shift .5, height falls along fy so each row lies over the next, shadow under its edge.
- Liquid, lava, energy: warp a noise with itself two or three times. Lava: dark crust from spots, glow only in the cracks, as the fifth value, with real dark between.
- Modern panels, sci-fi, aircraft: blocks with a thin gap, a few smaller rects and lines, bolts in rows at the edges, each plate a slightly other grey and shine, streaks back from bolts and seams.
- Signs and symbols: d.text and d.poly with the same chips and grain as what they are painted on.

## Look, then fix
texture_blender shows each one close: a tile in the sun, nine tiles together, and colour, bumps, shine, height alone. look_blender with textures shows them again. Its fix list is measured, so follow it. Then ask: would I know what it is without its name? Is there one spot I see nine times? Is everything equally sharp and busy? Is it too colourful (real ones are greyer than you think)? Change one thing, look again. Two or three rounds for the main ones.

## Painting the whole model: bake_blender with code
Tiles can't know where they are on the object. After the model has its textures, bake_blender makes one picture for it and puts wear on its real edges. With code you paint on that picture yourself, and every dot knows its place: stripes, numbers and markings, a pale belly, eyes, burnt exhausts, mud at the bottom, blood, a worn grip.
` + '```python' + String.raw`
def draw(m):
    col = m.mix(m.color, '#d9c9a0', m.text('A-07', (0, -1.5, 1.5), .9) * (m.noise(.25) > .22) * .9)          # a worn number on its front
    col = m.mix(col, '#e6b32e', m.band((m.x + m.z) * 2.2 % 1, 0, .5) * m.band(m.z, 2.9, 3.2) * m.on('Paint'))  # hazard lines on one band
    mud = m.step(.5, .9, m.noise(.8) * .7 + (1 - m.up) * .9 - .35)                                            # more the lower it is
    return m.mix(col, '#4a3a28', mud * .8), m.rough + mud * .3, m.metal * (1 - mud)
` + '```' + String.raw`
m has x, y, z in studs, up (0 at the bottom, 1 at the top), nx, ny, nz (where it looks), edge, inside (corners and gaps), color, rough, metal, on('Material'), noise(studs, detail, long=(1, 1, 1)), spots(studs), dot((x, y, z), r), line((x, y, z), (x, y, z), width), band(value, from, to), side('front'), text(words, (x, y, z), height, 'front'), and mix, shade, tone, ramp, rgb, step, low, high, where, sin, cos, abs, sqrt. Give back colour, or (colour, roughness, metal), or those and a height in studs for bumps.
size 1024 is right for most. 2048 makes 4 pictures of 1024, twice as sharp, for something that fills the screen. Order: shape, textures, check_blender with fix, bake_blender, look, then rig or send. Not for houses: they keep repeating tiles.

## Styles
Realistic: all of the above, quality high. Cartoon and low poly: quality='basic' and draw less: two or three flat tones, big clear shapes, soft borders, no fine grain, colours more alive. Hand-painted fantasy: big shapes, a light top edge and dark low edge painted into the colour, then bake_blender with style stylized. One game uses one of them.
Use up to 6 different ones in a model. Two or three strong ones, the rest calm, so the eye can rest. Neighbours differ in brightness. In Roblox each picture is at most 1024, and high quality uses three.`,
  maps: String.raw`# Maps and places

Read the skill style too: it has palettes, how to fill a scene and how to judge it.

Order: plan, ground, big landmarks, paths, buildings, medium props, small props, light, then a walk through it.
- Plan on paper: a spawn with a clear view of the goal, one landmark you can see from everywhere, 3 to 5 areas that each have their own colour, and a path that loops. Players walk 16 studs a second: 5 to 10 seconds between things to do is good.
- Size: lobby 150 to 250 studs across, a round map 200 to 400, open world in pieces with StreamingEnabled.
- Don't leave flat empty ground. Give it height, edges with cliffs, trees or walls, and groups of things: 1 big, 2 or 3 medium, 5 small. Leave calm space in between.
- No thing exactly like the one beside it: turn and scale copies a little (90 to 115%).
- Make one good tree, rock, lamp, bench and fence first, look at them, then place copies with execute_luau. Keep them in folders: Workspace.Map.Trees and so on. Put a big base under edges so nobody falls, and invisible walls at the border.
- Terrain looks best for nature: smooth hills, paths of another material, water. Parts look best for cities, rooms and obbies. Terrain:FillBlock(cframe, size, material), FillBall(position, radius, material), FillCylinder(cframe, height, radius, material). Grass blades: workspace.Terrain.Decoration can only be set by hand in Studio.
- Change terrain colours to fit the palette: workspace.Terrain:SetMaterialColor(Enum.Material.Grass, Color3.fromRGB(96, 142, 70)).

Hills with a flat middle to build on, a path and rock where it is steep. Run it with execute_luau and change the numbers:
` + '```lua' + String.raw`
local terrain, size, step, seed = workspace.Terrain, 320, 4, 7
local cells, tall = size / step, 24
local function height(x, z)
	local far = math.clamp((math.sqrt(x * x + z * z) - 60) / 80, 0, 1) -- flat inside 60 studs
	local hills = math.noise(x / 90, z / 90, seed) * 26 + math.noise(x / 30, z / 30, seed + 5) * 6
	return 12 + math.max(0, hills + 10) * far * far * (3 - 2 * far)
end
local materials, occupancy = table.create(cells), table.create(cells)
for i = 1, cells do
	materials[i], occupancy[i] = table.create(tall), table.create(tall)
	for j = 1, tall do
		materials[i][j], occupancy[i][j] = table.create(cells), table.create(cells)
	end
	for k = 1, cells do
		local x, z = (i - .5) * step - size / 2, (k - .5) * step - size / 2
		local h = height(x, z)
		local slope = math.abs(height(x + 4, z) - h) + math.abs(height(x, z + 4) - h)
		local path = math.abs(x - math.sin(z / 40) * 12) < 6
		local top = if path then Enum.Material.Ground elseif slope > 5 then Enum.Material.Rock else Enum.Material.Grass
		for j = 1, tall do
			local fill = math.clamp((h - (j - 1) * step) / step, 0, 1)
			occupancy[i][j][k] = fill
			materials[i][j][k] = if fill == 0 then Enum.Material.Air elseif h - j * step > 6 then Enum.Material.Rock else top
		end
	end
end
local region = Region3.new(Vector3.new(-size / 2, -12, -size / 2), Vector3.new(size / 2, -12 + tall * step, size / 2)):ExpandToGrid(step)
terrain:WriteVoxels(region, step, materials, occupancy)
return "The flat middle is at y 0"
` + '```' + String.raw`

Placing props on the ground: cast a ray down for each one, skip steep or taken spots, turn it at random, sink it .2 studs.
` + '```lua' + String.raw`
local random, made = Random.new(3), 0
local folder = workspace:FindFirstChild("Trees") or Instance.new("Folder")
folder.Name, folder.Parent = "Trees", workspace
local tree = workspace.Tree -- the good one you made first
for _ = 1, 400 do
	if made >= 60 then break end
	local x, z = random:NextNumber(-150, 150), random:NextNumber(-150, 150)
	local hit = workspace:Raycast(Vector3.new(x, 200, z), Vector3.new(0, -400, 0))
	if hit and hit.Instance:IsA("Terrain") and hit.Material == Enum.Material.Grass and hit.Normal.Y > .85 and Vector2.new(x, z).Magnitude > 70 then
		local copy = tree:Clone()
		copy:ScaleTo(random:NextNumber(.85, 1.2))
		copy:PivotTo(CFrame.new(hit.Position - Vector3.yAxis * .2) * CFrame.Angles(0, random:NextNumber(0, math.pi * 2), 0))
		copy.Parent = folder
		made += 1
	end
end
return made
` + '```' + String.raw`
Buildings: read the skill building. Light: read the skill lighting, it does half of the work. At the end look from the spawn at player height, from above, and at each area.`,

  building: String.raw`# Houses, rooms and obbies

Sizes in studs: door 4 by 7.5, wall 12 high inside and .8 thick, hallway 8 wide, small room 20 by 16, window 4 by 4 with its bottom 3 above the floor, stair step 1 high and 1.6 deep, rail 3.2 high. Roblox rooms need to be about 1.4 times bigger than real ones, because the camera sits behind the player.
Jumps: 7.2 studs up at most, about 5 is comfortable. Across 10 to 12 at most, 7 to 9 is comfortable.

A house that looks good
- Footprint of two boxes, not one: an L shape, a porch or a bay. Second floor hangs over .5.
- Bottom to top: stone base 1.2 high that sticks out .3, walls, corner posts, beam between floors, roof that hangs over 1 to 1.5 with a darker edge board, chimney.
- Walls are built around the openings: left piece, right piece, piece above the door, and pieces under and above windows. Don't put a window on top of a solid wall.
- Every window and door has a frame that sticks out .15, a sill, and glass set in .2. Shutters or a flower box on some.
- Roof: slabs with an overhang, tilted 30 to 45 degrees, rows of thin planks or shingles, a ridge on top. Close the triangles at the sides with wedges.
- Inside: floor boards, skirting, ceiling lamp with a light, 5 to 10 pieces of furniture, a rug, pictures. Different floor for each room.
- Lights warm (#ffd9a0) inside, range 14 to 20.

Obby: platforms 6 to 10 wide at the start and smaller later, checkpoints every 5 to 8 jumps, a new idea in every stage, one colour theme for each stage. Kill parts are Neon red and handled by one script with CollectionService tags.

Write the plan before the parts: the footprint, each room and its use, the way a player walks through, the doors and windows, what breaks the outline, and three colours. Then in three calls: base, floors and walls, then roof and frames, then the inside and the lights. Use mirror and repeat for posts, planks, shingles and bars, and a group for everything that moves, like a door with its band and knob. 90 to 150 parts is normal for a small house with a room somebody lives in. Look from the front, the back, above and inside. Every building is a new one: its own outline, size, colours and story.

Anchor everything that stands still. One Model for each thing, named, with its pivot at the bottom middle. Then check_model and screen_capture with target from the outside, and from inside with camera_position and look_at.`,

  lighting: String.raw`# Light and mood

Light changes how good a place looks more than anything else. Set it once the big shapes are there, with execute_luau, and compare screenshots before and after.
- Lighting: Brightness 2 to 3, EnvironmentDiffuseScale 1, EnvironmentSpecularScale 1, GlobalShadows true, ShadowSoftness .2, ExposureCompensation 0 to .3. OutdoorAmbient is a bluish grey, Ambient a bit darker.
- LightingStyle Realistic gives real shadows from lamps, Soft suits cartoon games. Set it in a pcall.
- One each of Atmosphere, ColorCorrectionEffect, BloomEffect and SunRaysEffect in Lighting. Look for them first so you don't make two. A little is enough.

Moods
- Bright day: ClockTime 14, sun at an angle with GeographicLatitude 35. Atmosphere Density .28, Haze 1, Color (199, 214, 230). Saturation .12, Contrast .08.
- Golden evening: ClockTime 17.6, OutdoorAmbient (120, 96, 100), Atmosphere Density .35, Haze 2, Glare .3, Color (255, 205, 160), Decay (120, 80, 90). TintColor (255, 244, 230).
- Night: ClockTime 0, Brightness 1.5, OutdoorAmbient (52, 60, 92), Ambient (30, 34, 52). Warm lamps against the blue. Atmosphere Density .35.
- Horror: ClockTime 0, OutdoorAmbient (18, 20, 26), Atmosphere Density .55, Haze 3, Color (70, 78, 82). Saturation -.35, Contrast .2. Few lamps, some that flicker.
- Neon city: night, wet dark ground (Reflectance .1), pink and blue Neon with lights in the same colour, Bloom Intensity .6, Size 24, Threshold 1.3.

Lamps: each has a Neon part you can see, and a PointLight or SpotLight of the same colour, Range 12 to 24, Brightness .8 to 2. Shadows on only for the few important ones. Two colours of light in a scene, warm and cool, look better than one.
Also: soft particles (dust, fireflies, mist), a skybox that fits, sound in the background.

` + '```lua' + String.raw`
local Lighting = game:GetService("Lighting")
local function one(class, values)
	local thing = Lighting:FindFirstChildOfClass(class) or Instance.new(class)
	for key, value in values do
		thing[key] = value
	end
	thing.Parent = Lighting
end
Lighting.ClockTime, Lighting.GeographicLatitude, Lighting.Brightness = 17.6, 35, 2.4
Lighting.OutdoorAmbient, Lighting.Ambient = Color3.fromRGB(120, 96, 100), Color3.fromRGB(70, 62, 70)
Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 1, 1
pcall(function()
	Lighting.LightingStyle = Enum.LightingStyle.Realistic
end)
one("Atmosphere", { Density = .35, Offset = .1, Haze = 2, Glare = .3, Color = Color3.fromRGB(255, 205, 160), Decay = Color3.fromRGB(120, 80, 90) })
one("ColorCorrectionEffect", { Saturation = .1, Contrast = .08, TintColor = Color3.fromRGB(255, 244, 230) })
one("BloomEffect", { Intensity = .4, Size = 24, Threshold = 1.6 })
one("SunRaysEffect", { Intensity = .06, Spread = .8 })
` + '```',

  scripting: `# Scripts that hold up in a real game

## Think first, in this order
Write this down for yourself in ten short lines before the first script. Most broken systems were never planned, only typed.
1. What the player does, sees and gets, as one sentence from start to end.
2. The data: what values exist, which one script owns each of them, which are saved, which everyone may see. Two owners of one value is the start of every strange bug.
3. The states and what moves between them: Waiting, Running, Ended. Or Idle, Winding, Active, Cooldown. If you can't name the states you don't understand the system yet.
4. The messages: each remote with its direction, what is in it, and what the server checks. The client sends what it WANTS ("buy", "Sword"), never what it gets.
5. What goes wrong: somebody leaves in the middle, dies, presses twice, two at the same moment, a call to Roblox fails, a cheater sends nonsense, it runs for five hours.
Then build in this order: settings, data, server rules, remotes, client input, screen, feedback. Try each layer before the next one.

## Where things go
- ServerScriptService: Scripts and server modules. ReplicatedStorage: shared modules, settings, RemoteEvents. StarterPlayerScripts and StarterGui: LocalScripts. ServerStorage: what only the server may see.
- One module for settings, one module for each system, one Script that starts them. Small game: two or three scripts are enough, don't build a framework for a door.
- Many things that act the same (coins, doors, traps): one script and a CollectionService tag. Listen to GetInstanceAddedSignal and also go through GetTagged once.
- Make remotes in Edit with edit_instances, in ReplicatedStorage.Remotes, so both sides can count on them.

## A system with states
Anything with phases (a round, a door, a boss, a trade, a charged attack) is a small machine, not a pile of booleans. One function changes the state, and it is the only one that does:
\`\`\`lua
--!strict
type State = "Waiting" | "Running" | "Ended"
local NEXT: { [State]: { State } } = { Waiting = { "Running" }, Running = { "Ended" }, Ended = { "Waiting" } }
local state: State = "Waiting"
local turn = 0 -- goes up with every change, so an old timer knows that it is late

local function go(to: State)
	if not table.find(NEXT[state], to) then
		warn(\`can't go from {state} to {to}\`)
		return
	end
	state, turn = to, turn + 1
	workspace:SetAttribute("State", to) -- every client can see it, without a remote
end
local function after(seconds: number, to: State)
	local mine = turn
	task.delay(seconds, function()
		if turn == mine then -- something else happened in between? Then this timer is over
			go(to)
		end
	end)
end
\`\`\`

## Things that clean up after themselves
Whatever a system makes for a player, a round or a character goes into one list, and one call takes all of it away. That is what keeps a server fast after five hours.
\`\`\`lua
type Bin = { add: <T>(thing: T) -> T, empty: () -> () }
local function bin(): Bin
	local things: { any } = {}
	return {
		add = function(thing)
			table.insert(things, thing)
			return thing
		end,
		empty = function()
			for i = #things, 1, -1 do
				local thing = things[i]
				things[i] = nil
				if typeof(thing) == "RBXScriptConnection" then thing:Disconnect()
				elseif typeof(thing) == "Instance" then thing:Destroy()
				elseif type(thing) == "thread" then pcall(task.cancel, thing)
				elseif type(thing) == "function" then thing() end
			end
		end,
	}
end
\`\`\`
One bin for each player, emptied in PlayerRemoving. One for each character, emptied when it dies or a new one comes.

## Players come and go
\`\`\`lua
local function join(player: Player)
	-- load, make leaderstats, listen to CharacterAdded, and use player.Character if it is already there
end
Players.PlayerAdded:Connect(join)
for _, player in Players:GetPlayers() do -- the ones who were faster than this script
	task.spawn(join, player)
end
\`\`\`
- After everything that waits (a data store, a path, task.wait) the world has changed. Ask again: is the player still here (player.Parent), is the character still alive, is it still the same round?
- Tables with players as keys get cleared in PlayerRemoving.

## What the server believes
Check in this order and return at the first no: 1 type (type(x) == "string", and for numbers also x == x and a sensible range), 2 does the thing exist in your own settings, 3 may this player do it now (state, alive, owns it, near enough, cooldown over), 4 can they pay. Take the money before you give the thing, and do both without a wait in between, or two fast clicks get it twice.
\`\`\`lua
local last: { [Player]: number } = {}
local function soon(player: Player, seconds: number): boolean -- true: too fast, do nothing
	local now = os.clock()
	if now - (last[player] or -math.huge) < seconds then return true end
	last[player] = now
	return false
end
\`\`\`
The client shows its own guess at once (sound, button down, swing) and puts it right when the server says no.

## Time and speed
- Use task.wait, task.spawn, task.delay. Never a loop without a wait. Movement and timers use dt or os.clock(), never a count of frames.
- Listen instead of looking again and again: GetAttributeChangedSignal, GetPropertyChangedSignal, Changed, Touched, tags. A loop that only looks is the last way out.
- Once per frame only what has to be smooth, and only on the client. Nothing that waits belongs in there, and no Instance.new: make things once and use them again.
- Remotes: send changes, not everything, at most about 10 to 20 a second. Positions that may get lost go through an UnreliableRemoteEvent.
- Sounds, particles, tweens and camera on the client. The server only says that it happened.
- Calls to Roblox (data, web, texts, paths, purchases) fail sometimes: pcall, try again two or three times with a longer pause each time, and decide what the player gets if it still fails. Never save data that failed to load.

## Code somebody else can read
- --!strict at the top, types for what functions take and give, and for your data. Numbers and names at the top or in the settings module.
- A function does one thing, under about 40 lines. Return early instead of five ifs inside each other. Used twice: a function. Used by two scripts: a module.
- FindFirstChild with a nil check on the server, WaitForChild on the client for things that arrive later. Parent last. Sleep nothing away: a task.wait(1) "so it works" hides a bug, find out what you are waiting for.
- warn() with a clear text when the game itself is built wrong. Never swallow an error in an empty pcall.
- Maths that can be checked (damage, prices, levels, chances) goes into plain functions in a module, without the game in them. Then test them with execute_luau in a second.

## More than two systems
One starter script and a folder of modules, each with setup and start:
\`\`\`lua
--!strict
-- ServerScriptService.Main: loads every module in Services, sets all of them up, then starts them
local services: { [string]: any } = {}
for _, module in (script.Parent :: any).Services:GetChildren() do
	if module:IsA("ModuleScript") then
		services[module.Name] = (require :: any)(module)
	end
end
for _, service in services do -- setup first: nothing may use another service yet
	if service.setup then service.setup(services) end
end
for _, service in services do
	if service.start then task.spawn(service.start) end
end
\`\`\`
Two modules that need each other: pass one in through setup, or move what they share to a third.

## Finding a bug
Don't change things until it works. 1 Make it happen again. 2 Read the first error, not the last one. 3 Say what you think is wrong and how you would see it. 4 Look: print the values right before the line, on the side where it runs. 5 Fix the cause, in the one place where the wrong value is made. 6 Try the same thing again, and look for the same mistake elsewhere.

## Before you say it works
Read it once as a strict stranger: can a cheater use it, can this be nil, what if they leave on this line, what if it runs twice, does it ever stop, who cleans up? Then playtest: read the Output of Server and Client, do it the right way, then the wrong ways: no money, pressing twice, dying in the middle, two players, joining late.`,

  combat: String.raw`# Fighting: swords, guns, abilities

Monsters that hunt you and waves are in the skill enemies, hit effects in the skill feel.

It has to feel good and be fair.
- Client: press the button, play the animation, sound and a small camera kick right away. Send "I attacked" with a direction only.
- Server: is the player alive, is the tool really held, is the cooldown over? Then find who was hit and do the damage. Never take a damage number or a victim from the client without checking distance and line of sight.
- Swords: during the swing, workspace:GetPartBoundsInBox(root.CFrame * CFrame.new(0, 0, -3.5), Vector3.new(6, 6, 6), params), each Humanoid once for each swing. Leave out the attacker.
- Guns: workspace:Raycast from the server with a direction from the client, turned into a unit vector. Check that it is not NaN and that the start is near the player's head. Show the bullet on the client.
- Damage: humanoid:TakeDamage(amount). Remember who did it in an attribute, for the score. Respect teams and ForceField.
- Combo: 3 or 4 swings, each .35 to .5 seconds, the last one stronger with a knockback. Reset after 1 second.
- Feeling: hit stop of .05 seconds on the animation, white flash with a Highlight for .1 seconds, a hit sound with a random pitch of .9 to 1.1, sparks, damage number that floats up, knockback with a short LinearVelocity or ApplyImpulse.
- Enemies: PathfindingService with a new path every .3 to .5 seconds, not every frame. States: idle, chase, attack, back home. Tell the attack .4 seconds before it hits.
- Numbers to start with: 100 health, sword 20 to 25, rifle 12 at 8 shots a second, cooldowns you can see on the screen.
Test with two sides: hit, miss, hit while dead, hit through a wall, press as fast as you can.`,

  machines: `# Machines you drive, fly, sail or ride

One way of building carries every machine: car, truck, kart, boat, plane, helicopter, hoverboard, mech, drone, train. Only the forces are different. First decide how it should feel (heavy or light, easy or hard, top speed, how long to get there), then pick the numbers.

## The body is the same for all
1. Root: one invisible block that carries the mass, PrimaryPart, CanCollide on, low and about as long as the body, nose along -z. Everything else is Massless, CanCollide off and welded to it. Floors that people walk on keep CanCollide.
2. A VehicleSeat for the driver, welded, facing -z. Seats for passengers.
3. Moving pieces are their own group or rs.part: wheels, propeller, rudder, doors. They only show what happens, the Root does the moving.
4. Unanchor after all welds are there. One forgotten anchored part and nothing moves. Low and wide mass keeps it upright.
Sizes: a player is 5 high and needs a seat 2 wide. Real sizes feel small, take about 1.4 times. Look up the real thing's length, width and height, and keep how they compare.

## Who does what
The server makes it, watches Occupant, checks who sits down, calls Root:SetNetworkOwner(player), and takes it back with SetNetworkOwnershipAuto() when they leave. The driver's LocalScript reads ThrottleFloat and SteerFloat and moves it in RunService.PreSimulation, so it answers at once. The server owns fuel, damage, money, jobs and laps, and looks at the real position now and then: much faster than the top speed for 2 seconds means cheating. All numbers sit in one shared settings module, one table for each machine.

## What moves it
One frame for every kind: read input, change speed slowly towards what the input wants, work out the forces, set the movers, move the pieces that only show it.
\`\`\`lua
speed += (S.TOP * throttle - speed) * (1 - math.exp(-S.PULL * dt)) -- the same on a slow and a fast computer. PULL .3 feels like a truck, 1.5 like a kart
\`\`\`
- On wheels: a ray down from each corner. If it hits, a spring pushes up: force = (rest - length) * stiffness - speed up and down * damping. Start with stiffness = mass * gravity / 4 / .5, damping = stiffness * .12, rest 2.5. Then drive along the look direction, grip against sliding sideways (.8 holds, .3 drifts), and a turn that gets smaller with speed. Put the wheels where the rays hit, spin them by speed, turn the front ones.
- On wheels with constraints: a CylindricalConstraint with a motor and a SpringConstraint for each wheel, the front ones on a HingeConstraint in Servo mode. Real, but harder to tune.
- In the air: on the Root an Attachment, a LinearVelocity (MaxForce about mass * 250) and an AlignOrientation (OneAttachment, MaxTorque about mass * 4000, Responsiveness 10). With wings: lift = math.clamp((speed - slow) / (carries - slow), 0, 1), and what is missing pulls it down and drops the nose. Climbing costs speed, diving gives some, leaning to the side makes it turn. It can't lift off below its take-off speed. Hovering: leaning gives speed in that direction, throttle goes up and down, letting go stands still.
- On water: push each of four corners up by how deep it is under the water line, slow it a lot sideways and a little forwards, and steer only when it moves. Add a slow rocking.
- On rails: no physics. Keep one number, how far along the track, and set the place from it. Waggons use the same number minus their distance.
- Legs and mechs: a Humanoid or one body like above, and the legs step to where a ray finds the ground when they are too far behind (skill rigs).
Both movers off while nobody drives it and it stands.

## What makes it feel good
- The camera follows softly, further back with speed, FieldOfView 70 to about 86, and shakes a little at the top.
- The body leans: back when it speeds up, forward when it brakes, outwards in turns.
- Engine PlaybackSpeed by speed, wind by speed, and a sound for every contact: tyres, water, landing, a crash.
- Something to see at each moment: dust, spray, skid marks, heat, trails in hard turns, brake lights.
- On the screen only what the driver needs: speed, and for the kind the height, fuel or lap. One clear word when something goes wrong, and what to do.
- Phone: thumbstick for going and turning, big buttons on the right for the rest. Gamepad: triggers for throttle and brake.

## Room to use it
Speed times 45 seconds is how far apart two goals should be. Streets at least 3 machines wide, curves wider with speed. Fast machines need StreamingEnabled, haze, big simple shapes far away and a soft edge that turns them round. Stay inside 50000 studs from the middle, physics gets shaky further out.

## Goes wrong
Steering feels late: the server still owns the physics. It drives sideways: the nose isn't -z. It tips over: mass too high. It flies off at a bump: damping too low, or the force isn't limited. It keeps going with nobody in it: movers left on. It lies on its side: turn it back after 3 seconds. Old ones fill the map: one for each player, gone when they leave.

Test: start, full speed, both turns, brake, a bump or a ramp, crash, get out while it moves, a passenger, a phone, and read the Output.`,

  animation: String.raw`# Animations that feel alive, R15 and R6

Work like an animator: connect_blender, then animate_blender. Look at the nine moments, read the notes, change the weakest pose with update, look again. Two or three rounds is normal. Never stop while there is a note about a dead, frozen or stiff body. Then animation_to_studio uploads it, puts it into Studio and plays it there.

## What the tool does by itself, and what you have to do
life (default 0.7) adds what every real body does: loose parts swing after and settle, the arms react when the body speeds up, stops or lands, the chest breathes, the head and weight drift a little, hips and chest work along in steps and punches, and a jump flies in a real arc where a tucked body turns faster. 0.4 for robots and calm people, 1 for loose, tired or funny ones, 0 only for machines.
It can't invent the story. You make strong poses, the wind-up, the timing and the weight. Without those it still looks dead.

## The body, in numbers
Angles are degrees on each joint, [x, y, z]. All zeros is standing with the arms down. Forward is -z, the character's right is +x.
- LowerTorso moves everything. x below 0 leans forward, y turns (above 0 to its left, so the right shoulder comes forward), z tips sideways (above 0 to its left). Numbers 4 to 6 move it in studs: right, up, back.
- UpperTorso and Head: the same signs, added to the part below. Turn the Head the other way by as much as hips and chest together, so the eyes stay on the target.
- UpperArm: x above 0 swings forward (90 straight ahead, 170 overhead), below 0 back. z outward: above 0 for the right arm, below 0 for the left. The arm turns with the chest: when hips and chest are turned 45 to the left, a right punch needs z 45 to go straight ahead.
- LowerArm: x above 0 bends the elbow, 0 to 140. LowerLeg: x below 0 bends the knee, 0 to -130. UpperLeg: x above 0 lifts the thigh. Foot: x below 0 points the toes down.
- Feet on the ground: always reach, never angles. [x, 0, z] is the middle of the sole. Six numbers also tip it: -30 lifts the heel and it stays on its toe, 15 lifts the toe and it stays on the heel. The same reach in two keyframes means the foot stands still.
- Standing straight, the legs are completely stretched. Lower the LowerTorso before a step: 0.1 for feet 0.6 studs away, 0.2 for 0.8, 0.3 for 1.0, 0.5 for 1.25, 0.7 for 1.4.
- A foot in the air is 0.2 to 0.5 studs high at its lowest point. Behind the body it hangs with the toes down, -60 to -85.

## R6
Look first which body it is for: Humanoid.RigType of the NPC or the character. If nothing tells you, ask. An R15 animation does nothing on R6, and the other way round. Send rig R6 and everything here stays the same: same numbers, same recipes, reach too. The tool puts it on the six blocks by itself: feet that stand keep standing, and legs slide up into the body when it goes down. The notes and pictures then show the real R6 body.
- You may also write Torso, Head, Left Arm, Right Arm, Left Leg and Right Leg. Torso is hips and chest in one.
- No elbows, knees or waist, so the outline has to tell it: lean and turn the whole body 1.3 times further, swing arms and legs wider, keep the arms clear of the chest (z 10 to 20).
- Don't sink more than 0.8 studs. For a low pose put the feet 1 to 1.4 studs apart instead.
- Guns, on both bodies: an arm straight out in front (x 90) aims forward.

## Eight things that make it alive
1. Strong poses. 3 to 6 poses tell the story, pushed further than feels normal: a curve through the spine, hips and chest turned against each other. Someone must know what it is from one still picture.
2. Get ready first. Before anything fast, the body goes the other way for 0.12 to 0.3 s: down before a jump, back before a punch. No wind-up, no power.
3. The body leads, the limbs follow. Order: feet push, hips turn 15 to 40 degrees, chest 15 to 35, then shoulder, elbow, hand. An arm that moves alone is a doll.
4. Weight. The LowerTorso goes down when a foot takes the weight, 0.2 to 0.3 in a run and 0.5 to 0.8 within 0.12 s after a landing, and comes up slowly in 0.3 to 0.5 s. The side with the free leg drops a little.
5. Uneven speed. Slow into the wind-up, very fast through the main moment (0.06 to 0.12 s, ease speed_up on the keyframe before it), then slow_down. Everything at one speed looks like a machine.
6. Go past it. After a hit the body goes on 3 to 8 degrees further for 0.1 s and only then comes back. follow_through: 0.3 for punches and flips, 0.5 normal, 0.8 for loose or heavy. Keep the strongest pose 0.05 to 0.1 s, never completely still.
7. Not mirrored. One arm 6 to 15 degrees different and a bit later. Feet not next to each other.
8. The eyes. The head looks where it goes: first in a turn, last in a hit reaction, and it finds the ground again before a landing.

## Real numbers, measured on people
- Walk: 1.0 to 1.1 s for both steps. Hips turn 7 degrees with the leg that is in front, the chest 10 to 15 the other way. Upper arms -25 to 25, elbows 10 to 45. Hips lowest when both feet are down, highest when the free foot passes.
- Run: 0.6 to 0.75 s for both steps. Lean 14 to 22 in total. Elbows stay bent 75 to 120. Upper arms -45 to 30. The free knee folds to 100 to 115. Hips lowest when the foot is under the body, highest while both feet are in the air, about 0.4 studs apart.
- Sprint: 0.55 to 0.65 s, elbows 95 to 140, longer steps, more lean at the start.
- Punch: 0.18 to 0.25 s of wind-up, 0.1 to 0.12 to the hit. The hips turn 60 to 90 in total, the other hand stays at the chin.
- Heavy sword: hips 60 to 90, the chest folds forward 30 to 40, body 0.3 to 0.5 lower at the hit.
- Backflip: arms back and crouch 0.4 s, take-off 0.14, in the air 0.55 to 0.7, landing 0.14 down, 0.5 up. The arms throw the body up, the head goes back last. Thighs 110 to 135, knees -120.
- Standing: weight on one leg, elbows 15 to 30, knees never straight.

## Timing
Idle 3 to 5 s. Light attack 0.45 to 0.7, heavy 0.8 to 1.2. Dodge or roll 0.6 to 0.9. Jump take-off 0.2 to 0.3. Hit reaction 0.3 to 0.4, with the head first. Reload 1.2 to 2. Emotes 1.5 to 4.
Time in the air fits the height: 0.5 studs 0.45 s, 1 stud 0.64 s, 2 studs 0.9 s.
For a walk or run the tool gives ground_speed. Play it with track:AdjustSpeed(humanoid.WalkSpeed / ground_speed), and the feet don't slide.

## How you write one
First the story in a line for each moment: time, what the body does, where the weight is, what the hands do. Then the keyframes. This is only the writing, half a step of somebody tired:
` + '```json' + String.raw`
[{"time": 0, "poses": {"LowerTorso": [-4, 7, 0, 0, -0.2, 0], "UpperTorso": [-6, -12, 2], "Head": [-4, 5, 0], "LeftUpperArm": [18, 0, -7], "LeftLowerArm": [22, 0, 0], "RightUpperArm": [-16, 0, 8]}, "reach": {"RightFoot": [0.4, 0, -0.7, 18, 0, 0], "LeftFoot": [-0.4, 0, 0.6, -28, 0, 0]}},
 {"time": 0.3, "ease": "slow_down", "poses": {"LowerTorso": [-5, 0, -4, 0.06, -0.1, 0]}, "reach": {"RightFoot": [0.4, 0, 0], "LeftFoot": [-0.36, 0.2, 0.05, -20, 0, 0]}}]
` + '```' + String.raw`
What the moments are, for you to fill with your own poses:
- Walk, run: foot lands, body sinks on it, the other foot passes under the body, push off. With mirror you write one step. The foot on the ground travels straight back at one speed.
- A strike: guard, wind-up (hips and chest turn away, weight on the back foot), hit (hips first, then chest, then the arm, weight on the front foot, a step forward), past it, back to guard. Hips and chest together turn 60 to 90 degrees between wind-up and hit.
- A jump or flip: arms back and crouch, push with the arms up, curl in the air, open before the ground, land deep, stand up. LowerTorso x goes 0 to 360 for a backflip and to -360 forwards, its y follows the height. Use reach in the last keyframe on the ground and the first after the flight, angles in the air.
- Idle: the weight goes from one leg to the other, both feet stay with the same reach, one arm a little further out. Breathing comes by itself.
- Cast, throw, wave, sit: what starts it, the one picture everybody must read, how it settles.
Then push it: the same move for an old wizard and for a young thief has other times, other spines, other hands.

## In the game
- Priority: Idle, then Movement, then Action for attacks and emotes. A higher one covers a lower one. body upper for attacks and reloads that also work while running.
- animation_to_studio makes ReplicatedStorage.Animations.<name>, an Animation with the id. Play it from a LocalScript for the player's own character, from a Script for NPCs:
local animator = humanoid:WaitForChild("Animator") :: Animator
local track = animator:LoadAnimation(ReplicatedStorage.Animations.Slash)
track:GetMarkerReachedSignal("Hit"):Connect(function() -- damage, sound and effects at the exact moment
end)
track:Play(0.1)
- Load each one once for a character and keep the track. Play with a fade of 0.05 for attacks, 0.1 to 0.2 for the rest. Damage is still decided on the server.
- With visual effects: don't play them beside the track with guessed waits. make_ability joins the animation and effects from vfx_gen at exact moments.
- To replace the normal walk, run, jump or idle, change the AnimationId values in the character's Animate script when it spawns.
- An uploaded animation only plays in games of the same owner. For a group game, the person has to upload it for the group.
- If uploading is off, tell the person: Studio Settings, Allow Local Plugins To Create Assets.
- Without Blender: generate_animation with keyframes and no easing, so it flows. There is no reach, so lower the LowerTorso and bend knees yourself, and check it with screen_record from the front and the side.`,

  rigs: String.raw`# Bones: characters, animals, machines and first-person weapons

You make everything yourself: the model, its bones, every movement and the scripts. Nothing finished comes with Roshift: no arms, no walk, no reload. The tools only do the hard sums: weights, feet that stay down, hands that really hold.
The order is always the same:
1. Model it in Blender (skill blender). 2. check_blender with fix. 3. Textures, and bake_blender when it is seen close, before the bones. 4. rig_blender, and look at the bent picture. 5. animate_rig or animate_fps, and look. 6. rig_to_studio. 7. The scripts that play it.
For a normal Roblox player or NPC with its own body you need none of this: animate_blender and animation_to_studio.

## Model it so it can bend
- Stand it in a calm pose: legs straight down and apart, arms 30 to 45 degrees away from the body, mouth a little open, tail straight back. Front to -y, feet on z 0. What touches gets glued together.
- One skin: let the big shapes overlap and melt them with rs.fuse(name, pieces, detail=.08). Muscles, cheeks and brows are more balls in the same fuse. Then rs.retopo(o, 3000) when it is too heavy.
- Eyes, teeth, claws, horns and armour stay hard pieces of their own. They follow the nearest bone as one solid thing.
- Joints need stuff to bend: make legs and arms a little thicker at knee and elbow, and never a single long tube with nothing in between.

## rig_blender
- kind auto is nearly always right. humanoid: people and two-legged monsters. r15 or r6: a Roblox body with its own shape, so Roblox animations fit. creature: four legs, wings, tail, snake, fish. arms: first-person arms you built around rs.joints(). mechanical: everything made with rs.part. custom: your own bones.
- Look at the bent picture first: does the skin tear, does a belly get pulled by a leg, does a hard piece bend? A joint in the wrong place: call it again with joints and only the wrong ones, like {"LeftKnee": [1.1, .2, 2.4]}. Names and places are in the answer.
- A shape it can't know (a crane, a spider with ten legs, a plant, a mouth, a cloth): kind custom with bones. Each has name, parent, at, tip. Chains for everything that should swing: 4 to 6 bones for a tail, 3 for an ear or strap. rigid true for what must not bend.
- Machines: every moving piece is an rs.part, and rs.pivot(part, at, axis) says where and around which line it turns. parents hangs one on another: a barrel on a turret, the turret on the body.

## Machines: doors, cranes, turrets, cars, planes
Plan them before you build. Write down each thing that moves, what it hangs on, and the line it turns around.
- Each moving piece is an rs.part of its own, built where it stands at rest. rs.pivot(name, at, axis): at is a point on the hinge line, axis is "X", "Y", "Z" or a direction like (1, .2, 0). A flap on a swept wing turns around the wing's slanted back edge, not around X: give the real direction.
- Build one side only, the left at x above 0. rs.mirror on the pieces of LeftFlap gives a RightFlap with its own hinge and points, and the same number in keys then moves both the mirrored way.
- parents hangs them in chains: wheel on strut, strut on leg, leg on body. Moving the leg then takes all of it along.
- In keys, one number turns a piece around its own line: {"LeftFlap": 30}. Six numbers also slide it: [0, 0, 0, right, up, back].
- Live control in the game (steering, flaps that follow the stick, a turret that aims) needs no clip: rig.Extra[bone] = CFrame.fromAxisAngle(axis, angle) every frame. rig_to_studio gives the axis of each piece. Clips are for what always runs the same: gear up, canopy open, loading.
- Wheels and propellers: a loop from 0 to 360 runs evenly all the way around.

## animate_rig: your own movement
A movement is made of up to three things, together in one call:
- keys: poses in time. bones in degrees, reach for the end of a leg or arm in studs from where it stands. Only write what changes.
- steps: a walk. You decide the numbers, the tool keeps the feet on the ground and bends the legs. seconds is one round. legs says for each foot when in the round (0 to 1) it touches down. down is the part it stays there, stride how far the body goes in that time, lift how high the foot comes, roll how far heel and toe tip.
- waves: a wave that runs through a row of bones. bones, turn or move at its strongest, times for each round, lag for each next bone (.08 to .2), grow (1.1 gets wider to the end), start. For tails, fins, wings, snakes, breathing, and the up and down of a walk (times 2, move [0, .1, 0] on the root).
How to find the numbers
- Look at how the real thing moves, or what this character is like: heavy, sneaky, tired, proud. Say it in one sentence, then choose.
- Two legs: starts 0 and .5. Walk down .6, run down .35. Four legs walking: one foot after another, hind left 0, front left .25, hind right .5, front right .75, down .6 to .65. Trot: the two across together, 0 and .5, down .45. Gallop: both hind close together, then both front, 0, .1, .5, .6, down .3. Six or eight legs: two groups, 0 and .5, with .04 between neighbours.
- stride about .8 times the leg's length for a walk, 1.1 for a run. lift .15 to .3 of the leg. Round: a cat-sized one .5 s, a person 1 s, a giant 1.6 s and more.
- The body is half of a walk. Root down when feet land and up in between (wave, times 2), hips turn with the legs and the chest against them (times 1), the head holds still against the body, tail and ears follow late.
- An attack is keys: what strikes goes back first for .2 to .3 s while the body sinks, out in .06 to .12 s, a bit too far, held .08 s, home in .3 s. The feet push: reach one forward at the hit. marker Hit at the strongest pose.
- Flying: wings as a wave with lag to the tip, the body goes up when the wings go down. Swimming: a wave from chest to tail with grow 1.15.
- markers: Hit, Open, Fire. Steps are there already. Scripts wait for them, never for a guessed number.
` + '```json' + String.raw`
{"model": "Lizard", "name": "walk", "seconds": 0.9, "steps": {"legs": {"RearLeftFoot": 0, "FrontLeftFoot": 0.25, "RearRightFoot": 0.5, "FrontRightFoot": 0.75}, "down": 0.62, "stride": 1.1, "lift": 0.25},
 "waves": [{"bones": ["Hips"], "turn": [0, 5, 2]}, {"bones": ["Hips"], "move": [0, 0.05, 0], "times": 2, "start": 0.1}, {"bones": ["Chest"], "turn": [0, -7, 0]}, {"bones": ["Tail1", "Tail2", "Tail3", "Tail4"], "turn": [0, 9, 0], "lag": 0.12, "grow": 1.15}]}
` + '```' + String.raw`
Names differ for each rig: rig_blender tells them. Then look at the picture: does a foot slide, does the back stay stiff, does the weight move? Change one thing at a time.

## First-person arms, built by you
rs.start('Arms'), then j = rs.joints() gives the places of every joint of the right arm: j['RightHand'] is (from, to, radius). The names are UpperArm, LowerArm, Hand, and Index, Middle, Ring, Little, Thumb with 1 to 3, all with Right in front. Build your own arms around those lines, then rs.mirror every piece. long and thick make other hands: a robot, a child, a monster.
- First decide who it is: soldier with worn gloves, knight in plate, robot, bare skin with a watch, mage with wrapped hands. That gives the layers: skin or glove, cuff, sleeve, straps, plates, a watch.
- A hand is one skin: palm from slices that get wide at the knuckles and thin at the wrist, a ball for the root of the thumb, every finger from 3 pieces that reach into each other, a ball on each knuckle, all melted with rs.fuse at detail .014 to .018. Smoothing takes some away: make fingers 2.4 to 2.7 times the radius wide, gloves thicker.
- Sleeves: a tube with folds (slices that swell and shrink, closer together at the elbow and the cuff), open and thicker at its end. Forearm widest just below the elbow.
- Hard things (knuckle guards, plates, buckles, a watch) stay pieces of their own: each then follows one bone.
` + '```python' + String.raw`
a, b, r = j['RightLowerArm']
sleeve = rs.along('Sleeve', a, b, [(-.05, .36, .38), (.2, .38, .4), (.3, .34, .35), (.45, .37, .37), (.62, .3, .31), (.8, .27, .28)], cloth, sides=28)
fingers = []
for f in ('Index', 'Middle', 'Ring', 'Little', 'Thumb'):
    for i in (1, 2, 3):
        p, q, r = j[f'Right{f}{i}']; d = r * 2.5
        fingers.append(rs.along(f + str(i), p, q, [(-.12, d), (.5, d * .93), (.95, d * (.98 if i < 3 else .7)), (1.1, d * (.8 if i < 3 else .3))], glove))
` + '```' + String.raw`
Then textures of your own, rig_blender {"model": "Arms"}, and look at both bent hands: fingers closed without holes, wrist without a fold.

## The weapon or tool in the hands
3 to 4 studs long for a rifle, barrel to -y. Points: rs.point("RightGrip", at) in the middle of the handle, LeftGrip where the other hand goes, Sight behind and in line with the sight, Muzzle at the end, Eject at the port. What moves is an rs.part with its rs.pivot: Magazine, Bolt or Slide, Trigger, a pump, a lid, a lever. Each place a hand must grab gets a point on that part: rs.point("MagGrip", at, on="Magazine"). It doesn't have to be a gun: a sword, a torch, a fishing rod, a drill, a spell book.

## animate_fps: your own clips, hands that really hold
The tool closes the hands around the weapon and lets them travel. What happens, and when, is yours. Each clip:
- weapon: keys with move [right, up, back] in studs and turn [x, y, z] in degrees, seen from the eyes. x above 0 lifts the muzzle, y turns it left, z tips its top to the left. All zero is how it is held.
- parts: keys for Magazine, Bolt and the rest: move, and turn as one number around its own line.
- left, right: where a hand goes. {"from": .1, "to": .35, "hold": "MagGrip"} travels in that time to that point and stays on it, also when the part moves. hold "hold" is back to its normal grip, "away" is out of the picture, at [right, up, back] is free in front of the eyes, with turn. fingers 0 to 1, or for each finger, closes a free hand.
- markers, looped, seconds. snap 0 to 1 is how hard it follows: .3 heavy, .5 normal, .8 light. Without a weapon the same works for bare hands: punch, climb, cast, wave.
Think it through like a person who does it:
- What does each hand do, second by second? A hand needs .2 to .35 s to get somewhere, and the part moves only while the hand is on it. Write this list first, then the clip.
- Weight: the weapon dips when a hand lets go, jumps a little when something clicks in (.03 to .06 studs up within .05 s, back in .15 s), and tips so the player sees what the hand does (z -15 to -30, x 8 to 15).
- Recoil is back and up in .03 to .05 s and home in .15 to .25. Idle moves less than .015 studs. A walk is a small eight: sideways once, down twice. Running pulls it across the chest.
- No two weapons the same: a pistol is quick and close, a machine gun slow and low, a bow pulls, a potion gets shaken.
- Seen for a second time it may not bore: give it one small thing of its own, like a tap on the magazine or a look at the side.
It measures how far each hand is off. More than .05: move the point, not the animation. hold moves the whole thing in the picture: it fills the right lower third and the middle stays free.

## In Studio
rig_to_studio puts the model where it belongs and the animations in ReplicatedStorage.Rigs, next to RigPlayer, which moves the bones. Animations need no upload.
Creatures (body character) stand, walk and run by themselves, as fast as they really move: only call humanoid:MoveTo or a path. An attack, on the server:
local RigPlayer = require(ReplicatedStorage.Rigs.RigPlayer)
local hit = RigPlayer.act(wolf, "attack", "Hit") -- everybody sees it. hit is how many seconds until the bite
task.wait(hit) -- now look who is really in front of it, then TakeDamage
model:SetAttribute("Clip", "sit") keeps one animation going, nil goes back. Hunting and waves are in the skill enemies.
Props, in a LocalScript: local rig = RigPlayer.new(door) rig:Start() rig:Play("open", { hold = true }) and later rig:Stop("open", .4).
All of RigPlayer: new(model, clips), Has(name), Play(name, { fade, speed, weight, from, looped, hold, restart }), Stop(name, fade), Step(dt) or Start(), Destroy(), OnMarker = function(clip, marker), Extra[bone] = CFrame for a head that looks at someone, clips(name of the model).

## First person: write the scripts yourself
The heart of it, in a LocalScript. Build aiming, sway, recoil, shooting, reloading and the screen around it, each in its own ModuleScript, and the server decides hits and ammo (skill combat).
` + '```lua' + String.raw`
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Rigs = ReplicatedStorage:WaitForChild("Rigs")
local RigPlayer = require(Rigs:WaitForChild("RigPlayer"))

local camera = workspace.CurrentCamera
local arms, gun = Rigs:WaitForChild("Arms"):Clone(), Rigs:WaitForChild("Rifle"):Clone()
-- the arms have one animation for each weapon, called "Rifle reload". The weapon's own clips find them by "reload"
local players = { RigPlayer.new(arms, RigPlayer.clips("Arms")), RigPlayer.new(gun, RigPlayer.clips("Rifle")) }
for _, model in { arms, gun } do
	for _, part in model:GetDescendants() do
		if part:IsA("BasePart") then
			part.CanCollide, part.CanQuery, part.CanTouch, part.CastShadow = false, false, false, false
		end
	end
	model.Parent = camera
end
for _, rig in players do
	rig.Instant = true -- it sits in front of the camera, so it may not be a frame late
end

local function play(name: string, options: any?) -- both always play the same
	for _, rig in players do
		rig:Play("Rifle " .. name, options)
	end
end
play("equip")
play("idle")

RunService:BindToRenderStep("FirstPerson", Enum.RenderPriority.Camera.Value + 1, function(dt)
	for _, rig in players do
		rig:Step(dt)
	end
	arms.PrimaryPart.CFrame = camera.CFrame
	gun.PrimaryPart.CFrame = camera.CFrame
end)
` + '```' + String.raw`
- Aiming: move both by the same CFrame, so that the attachment Sight of the weapon sits in the middle of the camera. Blend with 1 - math.exp(-14 * dt), and lower FieldOfView.
- Sway and bob are springs on top of camera.CFrame: a few degrees against the mouse, a small eight while walking. Recoil is a push back and up that comes home, and the camera itself kicks less than the weapon.
- rig.OnMarker of the weapon tells when the magazine is out and in: count the ammo up there.
- On death and unequip: rig:Destroy() for both, destroy the models, and RunService:UnbindFromRenderStep.

## A creature, from shape to walking
Draw it in your head first: what it eats and how it moves gives its shape. A hunter has a deep chest, a thin waist and long hind legs. A grazer a round belly and straight legs. A digger short thick front legs.
- Balls and tubes that overlap: chest, waist, hips, belly, neck, skull, snout, jaw, then shoulders, thighs, elbows, knees and paws on both sides. All into one rs.fuse with detail .06 to .08. Hind legs bend the other way at the hock.
- Ears, horns, claws, teeth and eyes are hard pieces afterwards: rs.warp(rs.cyl(...), bend=70, taper=.9) for a horn, rs.mirror for the other side.
- Two or three of your own textures: fur or scales, a paler belly, horn.
Then check_blender, rig_blender {"kind": "creature"}, your own idle, walk, run and attack with animate_rig, and rig_to_studio {"body": "character"}. Name them like that: its script finds idle, walk, run and the rest by name.`,

  sounds: String.raw`# Sounds and voices

A game without sound feels unfinished. Every click, coin, hit, step, door and win needs one, and every place has a quiet bed of its own under it.

## Good sound effects
- Describe what is heard, not what is seen: the thing, its material, how hard, how close, how it ends. "Small gold coin pickup, bright metallic ding, clean, short, no reverb" beats "coin".
- Say what must not be there: no music, no voice, no reverb. Dry sounds fit everywhere, and the game adds the room.
- Length: clicks and coins 0.5 seconds, hits 0.5 to 1, doors 1 to 2, explosions 2 to 3, ambience 10 to 20 with loop.
- Often repeated sounds (steps, hits, shots) need 3 different ones. Pick one at random and change PlaybackSpeed between 0.92 and 1.08, so it never sounds like a machine.
- Big moments are layers: a low thump, a sharp crack and a tail, played at the same time.
- Making several? Send all the make_ calls in one message, each with a short clear name like "Coin Pickup". They are made side by side and shown in one card.
- A family fits together: use the same words for all sounds of one game, like "soft wooden toy" or "dark metallic".

## Music
- make_music for the lobby, a fight, a shop or a win. One track for each mood, and all of them in the same style, so the game sounds like one game.
- Write the style, the mood, the instruments, the speed and the key: "Cheerful cartoon lobby music, ukulele, soft marimba and light claps, 110 BPM, C major, steady all the way through". Never the name of an artist, a band or a song.
- For music that repeats, ask for "steady, no intro, no fade out, ends like it starts", and set looped in sound_to_studio. A win or lose jingle is 3 to 8 seconds and has a clear end.
- Only instruments under a game. Singing takes the attention away from it.
- It costs more credits than a sound. Not sure about the style? Ask with ask_question first. Make one, and only then the next ones.

## Voices
- list_voices first, and give each character one voice for the whole game.
- Short lines, under 12 words. Write how people talk, with commas and ... for a breath. Numbers as words.
- stability 0.3 to 0.5 for characters with feeling, 0.6 to 0.8 for narrators. eleven_v3 for acting, with notes like [whispers].
- Always show the words on the screen as well.

## In Roblox
- sound_to_studio with parent a part: it comes from there and gets quieter with distance. In game.SoundService: the same everywhere, for UI and music.
- Volume: UI 0.3 to 0.5, effects 0.5 to 0.8, ambience 0.1 to 0.25, music 0.15 to 0.3. Put them into SoundGroups called Music, Effects and Voice, so players can turn each one down.
- distance (RollOffMaxDistance): small things 40, fights 100, explosions 300. RollOffMode InverseTapered.
- Play effects on the client that caused them at once, and on the others through the server. For many of the same, clone the Sound, Play it, and Destroy it on Ended.
- Turn the music down to a third while someone speaks, with a tween of 0.3 seconds.
- Never make up an id.

## Sounds from Roblox
No ElevenLabs, or the person wants Roblox sounds: find_sounds searches the free sounds of the Creator Store, add_sounds puts them into the game. Sounds are the only thing you take from there. Models, animations and effects you make yourself.
- First write the whole list of what the game needs: each click, hit, step, door, win, and one ambience for each place. Then search it all in one or two calls.
- Search like somebody who names files: thing plus action. "sword swing", "wood door open", "coin pickup", "wind loop". One or two words. Nothing fits? A plainer word, or the material: "metal hit".
- Say how long it may be: clicks longest 1, hits 2, doors 3. Ambience shortest 20 and looped. Music is kind music, shortest 60.
- You can't hear them. Names with "loop", "short", "single", "one shot", "no reverb" tell the most. A 12 second "explosion" is a collection of many, so take a short one.
- One maker for one family: steps from the same series fit together. Take 3 different ones for steps, hits and shots.
- add_sounds says if each one really loads and how long it is. In failed: take the next from the list.
- Change them so they belong to this game: speed .8 is heavier, 1.2 is smaller and lighter. A low one and a sharp one together make a big hit.`,

  ui: `# Screens that look like a top Roblox game

Four guides belong together: this one (how to design, build and judge), looks (what each style is made of: cartoon, serious shooter, sci-fi, horror, fantasy and more), screens (what belongs on each screen) and complex_ui for anything with many parts, like drag and drop, trees, trading, filters or maps. Nothing here is a finished screen to copy. It is how good UI is made: you design every screen yourself, for this game, with its own things on it. Two games you make must never end up with the same shop.

## 1. Which way to build it
Choose for each screen, and say in one sentence which one you took and why:
- **A LocalScript builds it.** For everything that comes from data or changes while you play: shops, inventories, quests, leaderboards, upgrades, health and money, messages, damage numbers, names over heads. One LocalScript per screen in StarterPlayerScripts, and one ModuleScript you write for this game with its colours, fonts and helpers, so ten screens stay one style. You only see it in a playtest.
- **Ready UI objects in StarterGui.** For screens that stay the same and that the person wants to see, move and restyle by hand: title screen, settings, credits, controls, a Figma design. Real Frames, TextLabels and TextButtons with clear names, and one small LocalScript in the ScreenGui that only connects them. screen_capture shows it at once.
- **Both, best for most windows somebody edits by hand.** The window and one finished card are objects, the card is called Template with Visible off. The LocalScript clones it for every item.
Does the game already have screens? Do it their way and take their colours, font and corners. Did the person say "let me edit it"? Objects. Does the number of things come from a table? Script.
Both ways get exactly the same care. Objects in StarterGui also need shadow, edge, body, light, pictures and answers to touch.
Not every screen is a flat window: a price over an item or a name over a head is a BillboardGui, a scoreboard on a wall is a SurfaceGui, "press E" is a ProximityPrompt. The best screen is sometimes none: show it in the world.

## 2. Design it before the first Frame
First think like the player, not like a builder of boxes:
- What are they doing in this second, where do their eyes rest, and how long do they look here? In a fight it is a tenth of a second: big numbers at the edge, nothing to read. In a menu it is a minute: room for pictures and words.
- Which question does each thing answer? "Am I winning, how long still, can I shoot, what do I do next?" Something that answers no question goes away.
- What form fits what it tells? A number you compare: a number, always in the same place. A part of something: a bar. Who is ahead: faces in order with their score. The state of a body: a figure whose parts change colour. A choice by name: a list of words. A choice by looks: cards with pictures. Not everything is a bar in a box.

Then write these seven lines for yourself. If one is empty, you aren't ready to build:
0. **The look**, from the guide looks, with its five dials. Decide from the game you see in Studio: realistic materials, guns or night mean serious, bright plastic and pets mean toy. Its rules win over the general ones below.
1. **Style**, in three words from this game, like "sunny, chunky, toy" or "cold, quiet, military". Everything below follows from them.
2. **Colours**: panel, darker well inside it, line, text, soft text, one accent, and one colour for each meaning: go or buy, info, money, stop. The same meaning has the same colour on every screen. 60% panel, 30% well, 10% accents.
3. **The one thing** this screen is for. It gets the most space, the brightest colour and the only glow. The second thing is half as loud, the rest is quiet.
4. **What is on it.** Write the list, then take away a third.
5. **The picture**: which 3D item, character or scene makes you want to look? A screen of only boxes and words always looks cheap.
6. **One idea of its own** that fits the game: a wooden sign that hangs from two ropes, a header like a shop's striped awning, slots like ice blocks, one thin red line down the left of every group, a health bar like a potion tube. One is enough, built from simple shapes.

## 3. Depth, in the way of the look
There are two kinds, and each is cheap when it is done halfway:
- **Solid** (toy, fantasy, cosy): every surface is a thing with layers, see below.
- **On the world** (serious, horror, sci-fi, much of sport): depth comes from the 3D scene behind, a dark fade under the words, large against small, and white against grey. No shadows or inner light here. Flat is right, a grey box in front of nothing isn't.

The layers of a solid surface, from back to front:
1. **Shadow**: UIShadow in a very dark version of the panel colour, never black. Window: BlurRadius 24, Offset down 10, Transparency .5. Card or button: 10, 4 and .6.
2. **Edge**: UIStroke on the outside, a dark shade of the same colour.
3. **Body**: the colour with a soft UIGradient, Rotation 90, white to #d5d9ea. A gradient multiplies, so white changes nothing.
4. **Light from above**: a second UIShadow with Inset on, white, Transparency .6 to .8, Offset down 2 to 3, BlurRadius 1. It makes things look solid.
5. **Well**: what is inside a window lies in a darker area, so cards stand out on it.
6. **Thickness** for buttons and menu tiles in cartoon style: a base in the colour 40% darker, and a face on top that is 6 pixels shorter. The face moves down when pressed.
Darker steps stay rich: with Color3:ToHSV() make S a little higher while V goes down. Mixing with black gives mud.
A corner inside a corner is smaller: outer radius minus the gap between them.

## 4. Order, sizes and gaps
- Only these gaps: 4, 8, 12, 16, 24, 32. Space around a group is at least twice the space inside it.
- **Few lines.** Draw the left and right edge of every group in your mind. A good screen has two or three of these lines for everything, a cheap one has ten. Same for heights: rows in one list are equal to the pixel.
- **Three voices**: one loud, one normal, one quiet, and clear steps between them: size 2 to 1, and white against grey. Two sizes that nearly match look like a mistake.
- Label and value are a pair: small and quiet above or left, big and bright below or right. Numbers in a column end at the same right edge, in a box of fixed width, so nothing shakes when they change.
- Empty space is part of the design. On a game screen 80% stays free, and a menu over a beautiful place may use a third of the screen.
- Title 32 to 40, name 20 to 24, normal 16 to 18, small 14 to 15. Never under 14, except quiet capitals in the serious look. Words on a button are about 40% of its height, so a big Play button also has big letters.
- Names left, numbers right. Only titles, buttons and short labels in the middle.
- Cards are mostly picture: the picture takes half or more, then name, one small line, and the button over the full width.
- Something should break the box: a coin half outside its pill, a header icon that sticks out over the window's corner, a small count over a button. That gives life. Once per group, and never over a word.
- Money with commas in a shop (12,480), short on the game screen (12.4K).
- Text on bright colours or over the 3D world: UIStroke 2 to 3 in a dark shade of that colour. Small numbers on a bar: 1. Thin fonts: none. Text needs 4.5 to 1 against what is behind it.
- Text over the world without an outline: put a dark fade behind the whole group, a Frame in black with a UIGradient in Transparency, never a box that is just big enough. Judge it with the brightest floor and sky of the map behind it, not the darkest.
- A gradient in strong colours, a badge like BEST DEAL and a moving shine are for the one special thing. On everything they are noise.
- A tag in a corner never covers the thing in the picture: move the thing a little to the other side or make it smaller. A thing that gets bigger under the mouse still has to fit in its card.

## 5. Pictures: make them yourself
The biggest difference between cheap and expensive. Never emoji, never a letter as icon, never a made-up image id, never a plain circle as a coin.
- **Show the real thing.** The pet, sword or egg from the game, cloned into a ViewportFrame. Without a model for it, build a small one from 4 to 20 parts first: coin, gem, chest, star, heart, potion, egg. Chunky and simple, 2 to 4 clear colours, a lighter part where the light falls. Keep them in ReplicatedStorage.Items by name, so every screen uses the same ones.
- A ViewportFrame has no shadows and dull light, so give it Ambient (172, 172, 184), LightColor (140, 138, 130), LightDirection (.5, -1, .9), FieldOfView 25, and look a little from the side and from above. The thing fills 80 to 90% of its frame.
- **Glow behind it** (toy, fantasy and anime only): a Frame in the rarity colour with a UIGradient of Type Radial, Transparency from .1 in the middle to 1 at the edge. It is cut off straight at the frame, so keep it square and let it end before the corners.
- A long thing in a square slot (rifle, sword, rod) is turned 30 to 45 degrees so it fills the square. Dark things on a dark slot need brighter light and a light edge from behind.
- People: Players:GetUserThumbnailAsync. Everything else you make yourself.
- Up to about 30 at once. In long lists only make the ones you can see. Take scripts and sounds out of the clone.

How to fit any model exactly, also turned parts (view is the ViewportFrame, model the clone in it):
\`\`\`lua
local low, high = Vector3.one * math.huge, -Vector3.one * math.huge
for _, part in model:GetDescendants() do
	if part:IsA("BasePart") then
		local at, half = part.CFrame, part.Size / 2
		local x, y, z = at.RightVector * half.X, at.UpVector * half.Y, at.LookVector * half.Z
		local reach = Vector3.new(math.abs(x.X) + math.abs(y.X) + math.abs(z.X), math.abs(x.Y) + math.abs(y.Y) + math.abs(z.Y), math.abs(x.Z) + math.abs(y.Z) + math.abs(z.Z))
		low, high = low:Min(at.Position - reach), high:Max(at.Position + reach)
	end
end
local middle, size = (low + high) / 2, high - low
local camera = Instance.new("Camera")
camera.FieldOfView = 25
local away = math.max(size.X + size.Z * .3, size.Y + size.Z * .25) / .44 -- .44: how much of the frame it fills
camera.CFrame = CFrame.lookAt(middle + Vector3.new(-.42, .3, -1).Unit * away, middle)
camera.Parent = view
view.CurrentCamera = camera
\`\`\`

## 6. Buttons and states
- Five looks: normal, hover or selected (a bit lighter, 2 pixels up), pressed (face goes down, darker), off (grey-blue, still readable), busy ("..."). AutoButtonColor off, you make them yourself.
- Off still answers: "You need 1,520 more coins". Never silence.
- A price button has the coin picture and the number. Not enough money: grey, same place, same size. Already yours: blue "Equip". In use: quiet "Equipped".
- Connect Activated, it works for mouse, finger and gamepad. MouseEnter and SelectionGained both mean hover. After a tap on a phone nothing may stay lit.
- Every list also has a look for: empty (a friendly line and where to get the first one), loading, and a name that is too long (TextTruncate).

## 7. Movement
Press .05 seconds, hover .12, a window opens in .2 from Scale .9 with EasingStyle.Back and closes in .12. Pictures in cards pop up one after another, .03 apart. Numbers count up. A new item jumps once. Nothing takes longer than .4, nothing moves forever except one quiet thing. Bounce only in toy, cosy and anime, never in horror or in a fight. With GuiService.ReducedMotionEnabled, set it at once.
Things under a UIListLayout or UIGridLayout can't be moved: move a Frame inside them. Never tween Thickness of a UIStroke on text.

## 8. Every screen size
- Design for 1280 x 720, then put a UIScale on each group: math.clamp(screen height / 720, .62, 1.5) for the game screen, .8 to 1.5 for windows. When the window doesn't fit, make it smaller and let it scroll, not the text. Listen to AbsoluteSize of the ScreenGui.
- Anchor groups to the edge they belong to, with AnchorPoint at the same place.
- On a phone (height under 500) a window takes nearly the whole screen and the game screen hides while it is open.
- Touch targets 44 pixels or more after scaling, 8 between them. Nothing important bottom left (thumbstick) or bottom right (jump). Leave ScreenInsets on CoreUISafeInsets.
- Gamepad: the first button is selected on opening, ButtonB closes. Never colour alone: add a word or a shape.
- Messages go low in the middle, above the hotbar, never over a window's title or tabs.

## 9. Built by a LocalScript: how
- First write the module for this game: a table with colours, fonts, corner and edge, and a function for each thing you need more than once: surface (section 3), text, picture (section 5), button that gives back a way to change words, colour and off, window with open and close. Write them for this style, don't bring the same ones to every game.
- Then the screen: one function per piece (header, offer, card, row), data in a table, no numbers repeated.
- Set every property first and Parent last. ResetOnSpawn off, ZIndexBehavior Sibling. Build once, afterwards only change texts, colours and sizes. Nothing in a loop each frame.
- The screen only shows and asks. The server decides about money and items.

## 10. Ready UI objects in StarterGui: how
- Make the whole tree in one execute_luau in Edit, with two or three local helpers of your own, and parent the ScreenGui last. Small changes afterwards with edit_instances. Never one object per call.
- A clear tree with names a person understands: ScreenGui Title > Logo, Buttons (UIListLayout) > Play > Face > Words. Groups are Frames with BackgroundTransparency 1, and each has a UIScale called Fit.
- Use AnchorPoint and layouts so that somebody can move a group and everything in it follows. A card that repeats is one Template with Visible off.
- Put the 3D picture in now too: ViewportFrame with the model and its Camera. Studio doesn't save which camera it uses, so the script sets CurrentCamera again.
- The LocalScript inside finds things with WaitForChild, sets Fit and the cameras, gives each button its looks and its job. It makes nothing new and sets no colours that are already there.
- screen_capture right after building. You see exactly what the player gets, so go on until it is good.

## 11. What Roblox does differently than you think
- UICorner doesn't clip children. ClipsDescendants cuts straight, so keep things away from round corners.
- UIGradient doesn't work on ScrollingFrame and TextBox. Put a Frame behind them. On a TextLabel it colours the letters.
- UIStroke on a TextButton goes around the letters. For the edge set ApplyStrokeMode Border, or leave its Text empty and use a TextLabel inside.
- Setting CornerRadius sets all four corners, so set it first and single corners after it.
- Several UIShadows or UIStrokes on one object are fine, each with its own ZIndex. Under 100 shadows on the screen.
- A UIStroke of 3 outside needs room: 4 pixels or more of UIPadding in a list that clips.
- A progress bar below 5% looks broken with round ends: hide the fill at 0 and give it a smallest width.

## 12. From Figma
figma_to_studio brings the frame in, with its layers below Design. screen_capture it, compare with the picture from read_figma, fix what is off, then connect the buttons in a LocalScript. Texts that change in the game are set by script.

## 13. Judge it like a stranger
Look with screen_capture, in a playtest for a LocalScript, wide and in a phone shape, with the window open. Measure it with check_screen too, and fix all it finds: cut-off words, weak contrast, uneven gaps and edges that nearly line up are hard to see in a picture. Then look for these signs of cheap UI and remove every one:
a surface that fits neither kind of section 3, grey or default colours, what the look forbids (last table of looks), a default font, a word or circle where a picture belongs, everything the same size, big empty areas, buttons with tiny letters, text cut off or over something else, different gaps, more than one thing that shouts, the same look for can buy and can't buy.
Then give 1 to 5 points for each, and rebuild the lowest until all are 4 or more:
1. Order: half close your eyes. Is the one important thing what you still see?
2. Reading: every word readable, nothing cut off?
3. Depth and care: layers, equal gaps, the same corners everywhere?
4. Picture and idea: is there something you want to look at, and something only this game has?
5. Look: does it keep to its look's rules in every corner, and belong to this game's other screens?
6. Answers: do hover, press, success and "not enough" each show something?
The first version is never the last. Would it look normal next to the biggest games on Roblox? If not, say to yourself what is weaker, and fix that.`,

  looks: `# Looks: what each style of screen is made of

Read ui first. A look is a set of rules, and mixing two is what makes a screen feel wrong: round candy buttons in a serious shooter, thin grey lines in a pet game. Pick one look for the whole game, from its world, its camera and its speed. Then keep to its rules on every screen, also the small ones.

Every look is set by five dials. Decide them before the first Frame:
| Dial | One end | Other end |
|---|---|---|
| Solid | thick bodies with shadow and light | see-through dark glass, or only words on the world |
| Edge | 4 pixels, dark, round 20 | a hairline, straight corners |
| Size jump | everything big and friendly | one huge word, all else small |
| Colour | each thing its own bright colour | black, white, grey and one accent |
| Movement | bounce and pop | short and straight, or a slow fade |
And one **mark of its own** that comes back on every screen: an accent line at the left of each group, one cut corner, a tape strip, an awning. It is what people remember.

## Serious: shooter, military, extraction, realistic, survival, racing
Looks expensive because of what is left out. The world is the picture, and the words lie right on it.
- **Surface**: no window. Black at .35 to .5 see-through behind groups that must be read, nothing at all behind big words. No shadow, no gradient on panels, no inner light, corners 0 to 2.
- **Edge**: none around the panel. One line of 3 pixels in the accent, along the left side of a group. Inside, rows are split by hairlines: 1 pixel, white, .85 see-through.
- **Colour**: white for what counts, grey #a5a7a8 for what explains, black, and one accent, mostly a dull red #b01218, amber #d98b1f or a cold green. The accent is under 5% of the screen: the lines, a small tag, one button, the XP bar. Gold only for first place. Never blue and purple panels, never rainbow rarity over whole cards.
- **Letters**: one family, Roboto or BuilderSans, bold, and RobotoCondensed or Oswald when space is short. No UIStroke. Over a bright world put the dark behind them, not around them. Labels are small, in CAPITALS and grey; the value is twice as big, white, right below or right of it. Roblox can't space letters apart, so don't fake it with spaces.
- **Size jump**: the first menu word is 2 to 2.5 times the next ones. Say 60 to 24, not 30 to 24.
- **One line**: logo, menu, match info and player strip all start at the same x, 76 to 84 from the left at 1280 wide. That one line is half of the look.
- **Bars** are 3 to 4 high, straight ends, white on white at .8 see-through. The accent only for XP.
- **Tags**: accent box, 18 high, white capitals of 11 to 12, corner 0. Main button the same way, 24 to 30 high. Other buttons white at .85 see-through.
- **Pictures**: the real weapon or item from the side, in a dark box #17181c, large, a little cut off at one end or close to it. Muted light, no glow, no rays.
- **The world behind**: a real place of the game with one strong light from the side, a camera that drifts slowly, a character that does something. ColorCorrectionEffect with Saturation -.25 and Brightness -.05, DepthOfFieldEffect to soften what is far. The character and the floor around it must be clearly lit, with a light from the side or behind that draws its outline: dark and moody, never black on black. Then a full black Frame whose UIGradient goes from .25 see-through at the side with words to 1 at half the width, so it doesn't swallow the scene.
- **Lines fit their words**: an underline is exactly as long as its word. Put it in a Frame with AutomaticSize X around the TextLabel, never a guessed number. The same for a dot or "+1" behind a word, and a unit behind a number (24 / 90, 82 BPM): a UIListLayout with 6 between them, on one bottom line.
- **Movement**: .1 to .15, Quad Out, no bounce. Hover: the word turns from grey to white and its underline grows from the left. Pressed: 2 pixels right. Things fade in from the accent line outward.
- **Small labels** may be 11 to 12 here when they are capitals, bold and not needed in a fight. On a phone 14 again.

## Arcade shooter and sport
Loud, fast, clean. Dark navy or black base, white, one strong colour for you and one for the other team. Big slanted blocks: a Frame with Rotation can't hold text well, so keep text straight and put a tilted bar behind it. Oswald or BuilderSansExtraBold in capitals, numbers of 48 and more. Corners 0 or one cut corner made with a small rotated square in the colour behind it. Kills and points slam in from 1.3 to 1 in .12. Glow only on what was just won.

## Toy: simulator, tycoon, obby, pets, party
Everything looks like a thing you could hold.
- All layers of the ui guide, section 3, thick: edge 3 to 4 in a dark shade of the body, lighter top, lower lip of 5 to 6 on buttons, corners 14 to 20.
- FredokaOne or LuckiestGuy for titles with a dark UIStroke of 3, BuilderSansBold for the rest. Each kind of button has its own colour.
- 3D pictures as large as they can be, over the edge of their card. Soft glow in the rarity colour behind them.
- A pattern in the window body, very faint: stars, paws or dots of the game, at .94 see-through. One header shape of its own: awning, ribbon, cloud, wooden plank.
- Opens with Back easing, .2. Numbers jump, coins fly to their counter.

## Sci-fi and tech
Dark blue glass at .15 to .3 see-through, hairlines in a colder blue, one bright accent that means "on". Michroma for titles, Jura or RobotoMono for data. Two opposite corners cut or rounded, the others 2. Small true details only: a real distance, a real temperature, a real name. Never fake code or random numbers. Lines draw themselves in .25, text appears letter by letter in under .3. Glow is a UIShadow in the accent without Offset, on the chosen thing alone.

## Horror
Almost nothing. Words on black, SpecialElite or Merriweather, colour of old paper #d9d2c5, a dull red used once. No panels: items lie on the dark, notes are real paper with a slight tilt. Health isn't a bar: edges get darker, breath gets louder, colour goes away. Fades of .5 to 1.2. Nothing bounces, nothing glows, no green "buy".

## Fantasy and RPG
Heavy things: wood, leather, parchment, iron, each in two or three flat shades with a dark edge and a thin gold line 4 pixels inside it. Merriweather or Fondamento for names, a plain font for numbers. Corners 4 to 6 with a small gold square turned 45 degrees on each. Items in dark square slots, rarity as the slot's edge. Warm light from above, slow and calm. Gold is for lines and money, not for areas.

## Anime and fighting
Black, white and one burning colour. Big words behind and in front of the character, Bangers or Oswald, tilted 4 to 8 degrees. Ability slots are squares turned 45 degrees or circles, cooldown as a Conical UIGradient with the seconds on it. A combo number that grows and shakes with every hit, and fades after 2 seconds. White flash of .05 on a big hit.

## Cosy, roleplay, farm
Cream, soft brown text, two pastel accents, no black anywhere. Corners 16 to 24, no edge, one wide soft shadow. Nunito or FredokaOne. Lots of air, little on the screen, small drawn things like a leaf or a stitched line. Movement .25, soft, Sine.

## Clean and modern: city, phone, social, editor
White or near black, one accent, an 8 pixel grid, BuilderSans in two weights. Lists instead of cards, lines instead of boxes, corner 10 to 12. Looks like a good phone app. Icons all with the same line width.

## A reference picture from the person
Read it like a designer, not like a copier. Write down: the five dials, the colours with their share of the screen, sizes of the biggest and of the normal text, gaps, where the edges of the groups line up, what each thing does when nothing is happening, and the mark it repeats. Build with those rules, for this game's own content. Never take over a logo, a name, a character or the exact arrangement of somebody else's game.

## Which cheap signs to look for
| Look | It fails when |
|---|---|
| Serious | a box around everything, thick or round edges, a second bright colour, title and rest nearly the same size, a busy middle, text over light without dark behind it |
| Toy | thin edges, grey, flat buttons, tiny pictures, no lower lip |
| Sci-fi | glow on everything, random numbers, five blues |
| Horror | tidy panels, bright buttons, icons with colour |
| Fantasy | brown flat boxes, gold everywhere, a modern thin font |
| Anime | everything straight and calm |
| Cosy | black text, hard edges, full screens |
| Clean | shadows and gradients, more than one accent |`,
  complex_ui: `# Screens with a lot in them

For inventories with drag and drop, skill trees, crafting, trading, market places, editors, maps, loadouts, anything with tabs, filters or a detail side. Read it after ui, looks and screens. Nothing here is a finished screen: it is how to keep a big one clear and free of bugs.

## 1. First the plan, in this order
1. **What does somebody do here, most often?** Write the one path: open, find, compare, decide, done. Count the taps. Three or fewer for the usual thing.
2. **Areas**, two or three, never five: where am I (tabs or a list), what is there (grid, tree, map), what about this one (details and the button). Left to right in that order. Shares of about 20, 50 and 30%.
3. **What is always visible, what comes on a tap.** Show what you need to choose. Numbers, text and rare buttons belong in the details of the chosen one. Hiding the right things is what makes a complex screen feel simple.
4. **Every state it can be in**: empty, loading, one thing, hundreds, nothing found, full, not allowed, no answer from the server. Design each: an empty bag shows a faint picture, one line and a button that helps.
5. **The phone version**: one area at a time. The list fills the screen, details slide up from below, and a back arrow brings you back. Not the computer screen made smaller.

## 2. One state, one way to draw it
Most bugs in big screens come from ten places that each change a bit of it. Keep everything the screen knows in one table, and let one function make the screen fit it.
\`\`\`lua
local state = { tab = "All", search = "", sort = "Rarity", chosen = nil :: string?, items = {} :: { Item }, waiting = false }
local due = false
local function change(what: { [string]: any })
	for key, value in what do state[key] = if value == NONE then nil else value end
	if due then return end
	due = true
	task.defer(function() due = false draw() end) -- ten changes in one moment draw once
end
\`\`\`
- \`NONE\` is an own marker (\`local NONE = {}\`), because nil in a table means "not mentioned".
- draw() works out what should be seen (filter, sort, count) and hands each area its part: drawTabs, drawGrid, drawDetails. Each only sets what is different from last time.
- Clicks never touch the screen themselves. They call change, or ask the server.
- Keep what you made: a table from item id to its card. Draw makes missing cards, updates the others, hides the rest. Never ClearAllChildren and build again: it flickers, loses the scroll place and the selection.
- Connections of a card die with it. Those on services or the character go in a list you disconnect when the screen closes for good.
- Split it into ModuleScripts when it passes about 300 lines: State, Parts (surface, text, button), one per area, and the LocalScript that joins them.

## 3. The server has the last word
- The client sends what it wants ("equip", id) and shows it at once as waiting: the button dims, a second press does nothing. The answer makes it true or puts it back, with a reason in words people understand.
- The server checks everything again: does this player own it, is there room, is the price right, is it not too fast. Send ids and amounts, never whole items or prices.
- Send one full list at the start, afterwards only changes with a number that counts up. A gap in the numbers? Ask for the full list again.
- **Trading and markets**: the server holds both offers. Any change takes both "ready" marks away and blocks Accept for 3 seconds, with what changed flashing. Both confirm twice. On the last yes the server checks both bags again and moves everything in one step without a wait in between, and a player who leaves cancels it.

## 4. Drag and drop
- Everything you can drag must also work by tapping: tap the thing, tap where it goes. That is how gamepads and thumbs do it.
- A drag starts after 8 pixels of movement, or on touch after holding for .18 seconds, so the list can still be scrolled.
- What moves is a **ghost**: a copy of the picture in its own ScreenGui on top (high DisplayOrder, Interactable off), 1.1 times as big, tilted 3 degrees, with a shadow and without the Slot attribute. The slot it came from stays, at half strength. Never move the real card out of its layout.
- While dragging, slots that can take it light up and the others dim. The one below the finger gets the accent edge. On touch the ghost floats 40 above the finger.
- Let go: on a good slot it glides in within .12, on a bad one it flies back in .18 and the slot shakes once. Full stack, swap and split are decided in one function that the server has too.
\`\`\`lua
local function slotAt(point: Vector3): GuiObject? -- InputObject.Position, the same space as AbsolutePosition
	for _, found in playerGui:GetGuiObjectsAtPosition(point.X, point.Y) do
		if found:GetAttribute("Slot") and found:IsA("GuiObject") then return found end
	end
	return nil
end
local function follow(ghost: GuiObject, point: Vector3, layer: ScreenGui)
	ghost.Position = UDim2.fromOffset(point.X - layer.AbsolutePosition.X, point.Y - layer.AbsolutePosition.Y)
end
\`\`\`
- InputBegan on the slot starts it, UserInputService.InputChanged and InputEnded follow and end it, also outside the window. Compare the InputObject on touch: a second finger isn't this drag. When the window closes or the item disappears in the middle of it, the ghost goes too.

## 5. Skill trees and anything with lines
- Places come from data: a column and a row for each node, never typed pixels. Children in the middle below their parent, lines never cross.
- Lines are drawn first, below the nodes (ZIndex), from edge to edge, 3 to 4 thick. Straight: one Frame turned. Curved: a Path2D with two control points.
\`\`\`lua
local function connect(line: Frame, a: Vector2, b: Vector2, thick: number) -- in the tree's own pixels, not AbsolutePosition, so UIScale can't shift it
	local way = b - a
	line.AnchorPoint = Vector2.new(.5, .5)
	line.Position = UDim2.fromOffset((a.X + b.X) / 2, (a.Y + b.Y) / 2)
	line.Size = UDim2.fromOffset(way.Magnitude, thick)
	line.Rotation = math.deg(math.atan2(way.Y, way.X))
end
\`\`\`
- Four states you can tell apart without colour: owned (full and bright), can take (edge and a slow pulse), too expensive (picture visible, price in red), locked (dark outline of the picture, small lock). A line is bright only when both ends are owned, and fills from parent to child when you take one.
- Bigger than the window? Pan by dragging, zoom from .6 to 1.4 at the mouse with one UIScale on the tree, buttons for both, and start at the newest thing you can take. Lit nodes and details stay outside the part that zooms.

## 6. Long lists
- More than about 60 cards: make only the rows you can see, plus one above and below, and use them again while scrolling. CanvasSize comes from the count, so the bar is honest.
\`\`\`lua
local function visible(list: ScrollingFrame, rowHeight: number, rows: number): (number, number)
	local first = math.floor(list.CanvasPosition.Y / rowHeight)
	return math.clamp(first, 1, math.max(rows, 1)), math.min(first + math.ceil(list.AbsoluteWindowSize.Y / rowHeight) + 2, rows)
end
\`\`\`
- Without a layout object then: each row's Position is (row - 1) * rowHeight. Listen to CanvasPosition and AbsoluteWindowSize. Under a UIScale divide both by the scale.
- Searching waits .15 after the last letter, ignores capitals, and says "No swords called that" with a button that clears it. Show how many there are, and which filter is on.
- Sorting keeps the chosen thing chosen and in view. Equal things are sorted by name, so cards don't jump.

## 7. Compare, hover and details
- Against what you wear: now, arrow, new, with the difference in green or red and a sign (+12, -3), all in fixed columns.
- A hover card appears after .25, beside the thing, never under the mouse, and turns to the other side near the edge of the screen: work out its place from the screen size, then clamp. Only one in the whole game, used again. On touch it is a hold, or the details side.
- The details side never jumps: picture, name, numbers and button always at the same height, also when a text is longer.

## 8. Maps, rings and keys
- **Small map**: u = (position - corner) / size of the world, so a point's place is UDim2.fromScale(u.X, u.Z). Update 10 times a second, not each frame. Things outside stick to the edge as small arrows. The player stays upright and the map turns, or the other way round: choose one.
- **Ring menu**: 4 to 8 parts, chosen by direction: math.atan2 from the middle, with a dead circle of 20% of its size. Letting go chooses. The name stands in the middle, the chosen part moves out by 8.
- **Gamepad and keyboard**: set NextSelectionUp, Down, Left and Right where a grid meets a side area, one SelectionGroup per area, own selection picture in the style of the look. Shoulder buttons change tabs. After closing, selection goes back where it was.

## 9. Windows over windows
- One small manager for the game: open, close, and a list of what is open. Top one closes first with X, ButtonB or a tap outside. DisplayOrder by kind: game screen 0, windows 10, questions 20, drag and hover 30, messages 40.
- Asking "Sure?" is only for what can't be undone. Name the thing and the result on the button: "Sell Golden Axe", not "Yes".
- While a window is open the camera and the weapon don't react, and it all comes back when it closes, also after dying.

## 10. Sharp down to the pixel
- Whole numbers for every place and size. Half a pixel makes a thin line grey and blurred. An odd size with AnchorPoint .5 is half a pixel off: use even ones.
- Words never inside a CanvasGroup, and never turned a little: both make letters soft. Fade words with TextTransparency. TextSize with steps, TextScaled only for one huge number.
- Hairlines are 1 pixel in the text colour at .85 to .9 Transparency, not grey. Dividers only where a gap alone isn't clear.
- A picture is uploaded at twice the size it is shown at, and keeps its shape (ScaleType Fit).
- All pictures in one set have the same light, angle, outline and share of the frame (80%).
- Density by look: serious rows 32 to 40 high with 15 to 16 letters, toy rows 64 to 80 with 20 to 24. A complex screen in the toy look needs fewer things at once, not smaller ones.
- Colour means one thing: accent is "you can press this or it is chosen", green is gain, red is loss or danger, rarity only on the stage of a picture.

## 11. Check it with real, ugly data
Put in 0, 1, 7 and 300 things, a name of 30 letters, a price of 1,250,000, and a thing with no picture. Open every tab, drag to a wrong place, press twice fast, close in the middle of a drag, die with it open. Run check_screen in each important state, wide and in a phone shape, and fix all it finds. Then give it the points of the ui guide, section 13.`,
  screens: `# What belongs on each kind of screen

Read the guides ui and looks first: how to style, build and judge. Sizes, tiles and glow here are for the toy look where nothing else is said, other looks keep the order and take their own surfaces. These are plans with sizes for a screen of 1280 x 720, not finished screens. Design each one new for this game, and change the plan when the game needs something else.

## Game screen (HUD)
- **Top left: money.** Pills 160 x 44 in the well colour, 16 apart. The coin or gem, 56 big, sticks out at the left end. Number 26.
- **Left middle: menu**, 2 to 4 tiles of 86 x 90, each in its own colour: a 3D picture of 72 and the word at the bottom, 18. A red count at the corner only when something waits.
- **Top middle: goal or timer**, only while there is one. 44 high, as wide as its words.
- **Right top: quests**, at most 3. Row 250 x 66: picture 50, one line, a bar 18 high with "3.1K / 5K" in it.
- **Bottom middle: hotbar**, 5 slots of 76, 12 apart. Key number top left, amount bottom right, chosen slot with a gold edge of 4 and a little higher. Empty slots are darker wells. Health as a bar over the full width of the hotbar, 12 above it, with a heart at its left end.
- The middle stays empty. Nothing is shown that doesn't matter now: ammo with a gun, a boss bar with a boss. Health may hide when it is full.
- What changes answers: money jumps and counts, lost health leaves a white piece that follows after .3 seconds, under a quarter it turns red.

## Game screen of a shooter or another serious game
Everything hugs the edges, the middle half is free, and the whole HUD is readable without looking away from the aim.
- **Top middle: time**, 26 bold white, on a dark fade or a slim dark shape 90 wide. Below it, for up to 10 players, **a row of faces** in order of score: squares of 42, 8 apart, thin grey edge, the score on a small dark tag over the lower edge. The first has a gold edge and a small crown, you have a white one. With teams: yours left of the time, theirs right, the dead dimmed.
- **Bottom left: you.** Health doesn't have to be a bar: a small figure of plain blocks, 64 x 86, whose hurt part takes the accent, or one number of 36 with a thin line under it. One small thing that lives, like a pulse line, makes it feel real.
- **Bottom right: weapon.** Bullets in the magazine 40, what is left 20 and grey beside it, the name small above. Fire mode as 1 to 3 short strokes. A number that runs low turns into the accent. All of it hides with empty hands.
- **Bottom middle: what you carry**, only filled slots, 44 to 52, black at .5, key number small at the top left, the real item as picture.
- **Right side: keys**, for the first 20 seconds or until each was used twice, then it fades: name in capitals of 13 at the left, key at the right, all ending on one right line, rows of 21. A key is a white box 20 high, corner 3, dark letter of 12. UserInputService:GetStringForKeyCode gives the letter on this person's keyboard, GetImageForKeyCode the gamepad picture, PreferredInput says which to show. On touch: none of it.
- **Aim**: four strokes 2 x 8 with a dark edge of 1, apart as wide as the spread, gone when you aim down the sights. A hit shows four short diagonal strokes for .12, white, a kill in the accent and .25 long.
- **Hurt**: a curved piece around the middle that points to where it came from, .8 long. Kills: rows at the top right, name, weapon, name, yours with the accent line, gone after 5 seconds, at most 4.
- **Scoreboard** while Tab is held: one table, rows of 30, hairlines, numbers in fixed columns to the right, your row lighter.

## Shop
- Window about 900 x 620. Header 72: a picture that sticks out at the corner, the title, tabs (at most 5, the chosen one bright, the others like wells), your money, close.
- First **one featured offer** over the full width, 170 to 180 high: the thing itself very big at the left with a glow, name 36, rarity in its colour, two or three small boxes with what it does, price button bottom right, a gold edge. It is the only thing that shouts.
- Then the cards, 4 in a row, about 190 x 234: stage of half the card in a darker rarity colour with glow and picture, what it gives as a small tag in the corner, name left, rarity below it, price button over the full width. The next row is partly visible, so people scroll.
- Sorted by price, so the next thing you can afford is near the top. Never a wall of one colour: rarity colours the stage, not every pixel of the card.
- States: can buy, not enough, buying, Equip, Equipped. After buying, the picture jumps and the button changes at once.
- Opens at the shop keeper or from the menu. The client sends only the id, in a pcall, and waits for the answer before the next one. Robux looks different from game money and uses Roblox's own window.

## Others
- **Inventory**: slots of 76 to 88 with the picture, rarity as stage, amount bottom right, "new" dot top left, equipped with edge and tick. Tap opens a side panel with the thing big and slowly turning, stats and Equip, arrows up or down against what you wear. On a phone that panel comes from the bottom. Filters above 30 items.
- **Upgrades or abilities**: list left, the chosen one right with a big picture, now > next in fixed columns, the gain in green on the bar, cost, and "You keep 240" below it. One button.
- **Title screen, serious look**: the real map behind it, darkened at the side with the words. All on one left line: match info small at the top, the logo 440 to 480 wide at a quarter of the height, then the menu as **words, not boxes**: Play 58, a thin underline as long as the word, then 4 to 6 more in 24, one every 42. New things get a small accent dot and "+1" next to the word. Bottom left a strip of 72 high: face, name, level with a thin XP line, a hairline, then label and value pairs (money, matches, kills). Right side one panel, 300 to 330 wide, on the black surface with the accent line: what to do today (rows of 40: name, thin bar, reward on the right line), and below it one or two dark cards of 72 with a tag, a word and the real item large. Nothing else. On a phone the panel opens from a word in the menu, and each word is 44 high to touch.
- **Title screen, other looks**: the game itself is the background, with a slow camera on its most beautiful place. Logo top middle or left, as a real logo: two lines in different sizes, a gradient in the letters, a thick dark edge and a soft lighter one around it, slightly tilted, with a thing from the game sitting on it. One huge Play, about 320 x 96. Settings and the rest small beside or below it, much quieter. No panel around everything. Play fades into the game within half a second.
- **Settings**: groups with a title, one row each 56 high: name and a short line left, control right. Switches slide in .12, sliders show their number. It works at once, without Save.
- **Daily reward**: seven cards, day 7 twice as wide with the best picture. Taken days dim with a tick, today glows, later ones locked. One Claim button. The reward flies to its counter.
- **Battle pass**: a long row to scroll, a line of progress through it, free on top, premium below in gold. Starts at the player's level.
- **Level up or unlock**: dim the game, rays and glow behind, the new thing big in the middle, title above, what it gives below. Under 3 seconds, can be skipped. Never during a fight.
- **Dialogue**: box at the bottom with the speaker's head in a ViewportFrame, name on a tag over its edge, 30 to 45 letters a second with MaxVisibleGraphemes, tap shows it all, answers as buttons in a column.
- **Weapons and loadout**: the chosen weapon huge over two thirds, slowly turned by dragging, on the dark with one light from the side. Left the list of names with a thin line under the chosen one, right the stats as thin bars with now against new, below it the parts as small slots with lines to where they sit. One button: Equip.
- **Quests or missions**: rows, not cards: name left, thin bar below it, reward right, all on the same lines. Finished rows get the accent and Claim, and move to the top. Time until new ones small below the title.
- **Leaderboard**: place, picture, name left, score right. Gold, silver and bronze for the first three, your own row always visible in the accent colour.
- **Round end**: win or loss in one big word, your own numbers counting up one after another, what you earned, then Again.
- **Loading**: in ReplicatedFirst, one strong picture or colour, the logo, a thin bar that tells the truth, one tip.

## Scripts behind them
- Values come from leaderstats and attributes the server sets. Show them once at the start, then on Changed or GetAttributeChangedSignal.
- Counting up: a turn number that goes up with every change, so an old count stops when a new one starts.
- Health: listen to CharacterAdded and take player.Character if it is already there.
- An own hotbar: turn Roblox's off with StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false), and equip with Humanoid:EquipTool.
- One window at a time. Opening one closes the other. Close with X, a tap outside and ButtonB.`,

  playtesting: String.raw`# Testing the game

The playtest tool plays the game in one call and shows the person every check with a tick or a cross. Write the checks like a player's first minutes, in order, because they all happen in one round of playing:
- name: what a player notices. steps: what they do. expect: Luau that reads the result and gives back true, or false and the value it saw.
- Server for coins, health, items and wins. Client for screens: read Visible, Text or Enabled in Players.LocalPlayer.PlayerGui.

A coin: steps [{ tool: "character_navigation", args: { target: "game.Workspace.Coins.Coin" } }], expect on the Server:
local n = game.Players:GetPlayers()[1].leaderstats.Coins.Value
return n == 1, "Coins is " .. n

The shop opens: steps [{ tool: "character_navigation", args: { target: "game.Workspace.Shop.Keeper" } }, { tool: "user_keyboard_input", args: { actions: [{ type: "press", key: "E", seconds: 0.6 }] } }], expect on the Client:
local window = game.Players.LocalPlayer.PlayerGui.Shop.Window
return window.Visible, "the window stays closed"

Buying, with money the step gives: steps [{ tool: "execute_luau", args: { code: "game.Players:GetPlayers()[1].leaderstats.Coins.Value = 100" } }, { tool: "user_mouse_input", args: { actions: [{ type: "click", target: "game.Players.LocalPlayer.PlayerGui.Shop.Window.Sword.Buy" }] } }], expect on the Server:
local p = game.Players:GetPlayers()[1]
return p.leaderstats.Coins.Value == 50 and p.Backpack:FindFirstChild("Sword") ~= nil, "Coins is " .. p.leaderstats.Coins.Value

- Give a check more time with within when something takes a while, like a wave that starts after 10 seconds.
- Check the wrong way too: buying without money changes nothing, pressing twice buys once.
- Look at values the scripts really use. A check that is always true is worse than none.
- Hold a key by using down, wait, up in one call.

To find out how something behaves while you search for a bug, play by hand: start_stop_play play, the input tools, screen_capture after each important step, and screen_record in the same turn as the input for motion and timing. Read the errors of Server and Client. Stop first, then fix in Edit, because changes made during a playtest are gone after it.`,

  debugging: String.raw`# Finding a bug

1. Make it happen: start_stop_play, do the thing, then get_console_output with level error for both Server and Client.
2. The error names a script and a line. script_read around that line.
3. No error? Print the values you expect with execute_luau in the right data_model, step by step, until one is wrong.
4. Usual causes:
- attempt to index nil: FindFirstChild gave nothing, or it isn't there yet. WaitForChild on the client, a nil check on the server.
- Infinite yield possible: the name or the place is wrong, or StreamingEnabled hasn't sent it.
- Nothing happens: a LocalScript in ServerScriptService or Workspace, a Script in StarterGui, Enabled off, or the event was fired before anybody listened.
- Only one player sees it: it was done on the client.
- It falls through or flies away: not anchored, welds missing, two parts pushing each other apart.
- Works once: a connection or debounce that is never reset.
- DataStore errors: API access is off in Studio, or too many calls.
5. Fix the cause, not only this one case. Look for the same mistake in other scripts with script_grep.
6. Playtest again with the same steps, and check that it works and nothing else broke.`,

  performance: String.raw`# Keeping it fast

Most players are on phones.
- StreamingEnabled on for big maps. Use WaitForChild or tags for things that stream in.
- Copies of the same MeshPart with the same material are drawn together: make one good tree and clone it. Under about 500 different things in view, and under 500000 triangles.
- CastShadow off and CanCollide, CanTouch, CanQuery off on small details. CollisionFidelity Box or Hull for props.
- Anchor what doesn't move. Few unanchored parts.
- Events instead of loops. No loop over all parts every frame: one loop with tags, at 4 to 10 times a second.
- Reuse bullets, coins and effects instead of making new ones all the time.
- Effects on the client only. Few lights with shadows. ParticleEmitter Rate under 50. Real effects like explosions, magic, lightning and auras come from vfx_gen: read the guide vfx.
- RemoteEvents: send little, not every frame. UnreliableRemoteEvent for positions and effects.
- Remove connections when their thing goes away. Memory that keeps going up means something is never cleaned.`,

  saving: String.raw`# Saving

Save with DataStoreService on the server only. Load in PlayerAdded, save in PlayerRemoving, every 2 to 5 minutes, and in game:BindToClose.
- Use UpdateAsync, wrap every call in pcall, and try again up to 5 times with longer waits (1, 2, 4 seconds).
- If loading failed, never save over the old data: mark the player as not loaded, and tell them.
- One table for each player with a version number. Fill in missing fields from a default table, so new things work for old players.
- Only plain values: numbers, text, true or false, tables. No instances, Vector3 or Color3: save them as numbers.
- Lock the data to one server (a server id and time inside it), so trading or fast rejoins can't copy items.
- BindToClose: save everybody at the same time with task.spawn and wait until all are done, under 25 seconds.
- Purchases: ProcessReceipt must save before it says PurchaseGranted, and must not give the same receipt twice.
In Studio, turn on Enable Studio Access to API Services in the game's settings to test it.`,
  vfx: require('./vfx/guide.js'),
};
