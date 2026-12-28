// Guides the skill tool gives the AI. The examples in models, maps and blender are run by the tests, so keep them working
module.exports = {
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

Example: a market stall, 4.3 studs deep, 8.6 wide. This is the level of detail to aim for, more is better.
` + '```json' + String.raw`
{"name": "Market Stall", "parts": [
 {"name": "Base", "size": [8.6, 0.4, 4.6], "position": [0, 0.2, 0], "color": "#6b4a30", "material": "WoodPlanks"},
 {"name": "Counter Front", "size": [7.6, 2.6, 0.3], "position": [0, 1.7, -1.7], "color": "#a87345", "material": "Wood"},
 {"name": "Front Plank", "size": [0.9, 2.3, 0.14], "position": [-3.15, 1.72, -1.9], "color": "#8d5d37", "material": "Wood", "can_collide": false, "repeat": {"count": 7, "step": [1.05, 0, 0]}},
 {"name": "Counter Side", "size": [0.3, 2.6, 1.9], "position": [3.65, 1.7, -0.9], "color": "#a87345", "material": "Wood", "mirror": "x"},
 {"name": "Counter Top", "size": [8.2, 0.3, 2.5], "position": [0, 3.1, -1], "color": "#d9b382", "material": "Wood"},
 {"name": "Post", "size": [0.4, 7.4, 0.4], "position": [3.95, 4, 1.95], "color": "#5a3c26", "material": "Wood", "mirror": "xz"},
 {"name": "Beam", "size": [8.6, 0.35, 0.35], "position": [0, 7.6, 1.95], "color": "#5a3c26", "material": "Wood", "mirror": "z"},
 {"name": "Roof Red", "size": [1.1, 0.2, 3.1], "position": [-4.4, 8.2, -1.35], "rotation": [-22, 0, 0], "color": "#c4452f", "material": "Fabric", "mirror": "z", "repeat": {"count": 5, "step": [2.2, 0, 0]}},
 {"name": "Roof White", "size": [1.1, 0.2, 3.1], "position": [-3.3, 8.2, -1.35], "rotation": [-22, 0, 0], "color": "#ece7dc", "material": "Fabric", "mirror": "z", "repeat": {"count": 4, "step": [2.2, 0, 0]}},
 {"name": "Ridge", "size": [10.1, 0.3, 0.45], "position": [0, 8.82, 0], "color": "#5a3c26", "material": "Wood"},
 {"name": "Flap Red", "size": [1.1, 0.7, 0.12], "position": [-4.4, 7.35, -2.8], "color": "#c4452f", "material": "Fabric", "can_collide": false, "mirror": "z", "repeat": {"count": 5, "step": [2.2, 0, 0]}},
 {"name": "Flap White", "size": [1.1, 0.5, 0.12], "position": [-3.3, 7.45, -2.8], "color": "#ece7dc", "material": "Fabric", "can_collide": false, "mirror": "z", "repeat": {"count": 4, "step": [2.2, 0, 0]}},
 {"name": "Crate", "size": [1.9, 0.6, 1.5], "position": [-2.5, 3.5, -1], "rotation": [0, 4, 0], "color": "#8d5d37", "material": "WoodPlanks", "repeat": {"count": 3, "step": [2.5, 0, 0]}},
 {"name": "Apple", "shape": "ball", "size": [0.5, 0.5, 0.5], "position": [-3.1, 3.95, -1.35], "color": "#b8322a", "material": "SmoothPlastic", "can_collide": false, "repeat": {"count": 3, "step": [0.55, 0.02, 0.05]}},
 {"name": "Orange", "shape": "ball", "size": [0.55, 0.55, 0.55], "position": [-0.55, 3.95, -1.2], "color": "#e08a2c", "material": "SmoothPlastic", "can_collide": false, "repeat": {"count": 3, "step": [0.55, 0.02, 0.1]}},
 {"name": "Melon", "shape": "ball", "size": [0.9, 0.9, 0.9], "position": [2.1, 4.1, -1.05], "color": "#4f8a3c", "material": "SmoothPlastic", "can_collide": false, "repeat": {"count": 2, "step": [0.85, 0, 0.1]}},
 {"name": "Lantern Hook", "size": [0.08, 0.7, 0.08], "position": [3, 7.15, -1.95], "color": "#2b2e33", "material": "Metal", "can_collide": false, "mirror": "x"},
 {"name": "Lantern Glow", "size": [0.4, 0.55, 0.4], "position": [3, 6.6, -1.95], "color": "#ffcf7a", "material": "Neon", "can_collide": false, "mirror": "x", "light": {"color": "#ffcf7a", "brightness": 1.2, "range": 14}},
 {"name": "Lantern Cap", "size": [0.56, 0.12, 0.56], "position": [3, 6.92, -1.95], "color": "#2b2e33", "material": "Metal", "can_collide": false, "mirror": "x"},
 {"name": "Barrel", "shape": "cylinder", "size": [2.6, 2, 2], "position": [5.6, 1.3, -0.6], "rotation": [0, 0, 90], "color": "#8d5d37", "material": "Wood"},
 {"name": "Barrel Ring", "shape": "cylinder", "size": [0.2, 2.12, 2.12], "position": [5.6, 0.6, -0.6], "rotation": [0, 0, 90], "color": "#3a3d42", "material": "Metal", "repeat": {"count": 2, "step": [0, 1.4, 0]}}
]}
` + '```' + String.raw`

After building: read the notes, screen_capture with target from corner and front, fix what looks wrong, look again. Ask yourself: could this be on a Roblox game's thumbnail? If not, what is missing: shape, detail, colour or light?
For rounded shapes (cars, creatures, guns, fancy furniture) use Blender instead: read the skill blender.`,

  blender: String.raw`# Building in Blender with run_blender

1 unit is 1 stud. x is right, y is back, z is up, and the front looks to -y. Build on the ground: the lowest point at z 0, the middle at x 0, y 0. at is always the middle of a piece. rot is in degrees.

Every material has its own colour, so colour comes from materials, not pictures. Use 4 to 8 of them.
rs.start(name)  starts a model, or starts it again from nothing
rs.mat(name, color, rough=.55, metal=0, glow=0, alpha=1, roblox='SmoothPlastic')  roblox is the Roblox material: SmoothPlastic, Metal, Wood, WoodPlanks, Glass, Neon, Rubber, Fabric, Leather, Brick, Slate, Rock, Grass, Marble
rs.box(name, (x, y, z), at, mat, bevel=.06, rot=(0, 0, 0), segments=2, taper=1)  taper .8 makes the top smaller
rs.cyl(name, r, h, at, mat, r2=None, sides=24, bevel=.04, rot)  stands up. r2 is the top radius. rot (0, 90, 0) lays it along x, (90, 0, 0) along y
rs.lathe(name, [(radius, height), ...], at, mat, sides=32, rot, bevel=0, smooth=35)  from bottom to top: barrels, bottles, pillars, domes, wheels, pots
rs.ball(name, size or (x, y, z), at, mat, rot, detail=3)
rs.tube(name, [(x, y, z), ...], r, mat, sides=10, closed=False, curve=True, r2=None)  pipes, handles, branches, horns, cables
rs.plate(name, [(x, y), ...], h, at, mat, bevel=.04, rot)  a flat outline with thickness: blades, gears, signs, wings, car sides. rot (90, 0, 0) stands it up, seen from the front. rot (90, 0, 90) stands it up along y, seen from the right side, with the outline's x going to the back
rs.cut(piece, tool, ...)  takes the tools' shape out of piece: windows, wheel arches, holes, grooves
rs.copy(o, at, rot, name)   rs.mirror(o, 'X')   rs.row(o, count, (x, y, z))   rs.ring(o, count, 'Z', middle)   rs.move(o, (x, y, z))
rs.rough(o, amount=.2, size=1.5, seed=0, detail=2)  uneven: rocks, bark, bushes, ground
rs.part(name, piece, ...)  keeps pieces apart in Roblox under that name, so scripts can move them: wheels, doors, turrets, lids
All of them take and give back pieces, and mirror, row, ring, copy, move and rough also take lists. bpy, bmesh, Vector, Matrix, math and random work too. Your names are still there in the next call.

How to get a good one
1. Big shapes first in one call, with look on. Compare it with the real thing: silhouette, sizes against the grey player.
2. Next call: the middle shapes. Next: details. Don't start again with rs.start unless the big shapes are wrong. Send blender_to_studio at the end.
3. Bevel nearly everything: .03 to .06 small things, .1 to .2 furniture, .3 to .5 car bodies. Soft edges catch the light, that is what makes it look made and not blocky.
4. Break big flat faces up: panel lines (thin dark boxes sunk in), trims, bolts in a row, vents, a second colour.
5. Pieces go a little into each other. Nothing may float: the notes tell you which do.
6. Cut windows and wheel arches with rs.cut, then put dark pieces or glass inside.
7. Look at every picture as if somebody else made it. Say what is wrong, fix that, look again. Two or three rounds.
Triangles: a prop under 5000, a vehicle or creature under 20000. Fewer sides on small round things (8 to 14).

Recipes
- Car: chassis, lower body, hood, cabin with taper .8, rs.cut wheel arches (cylinders along x), glass box just inside the cabin with cut windows, bumpers, grille with a row of bars, lights, mirrors, door lines and handles, exhaust. Wheels: tire, rim, 5 spokes with rs.ring around X, each wheel an rs.part.
- Sword: rs.plate blade with a pointed outline and bevel, a thinner dark groove, guard, grip with rs.tube rings around it, pommel ball. Standing up, 5 to 6 high.
- Gun: a body box, barrel along y, sights, grip turned 15 degrees, trigger guard with rs.tube, magazine as an rs.part. Front to -y.
- Tree: trunk rs.tube with r2, 3 to 5 branches, crowns of rs.ball detail 2 with rs.rough .35, two greens.
- Rock: rs.ball detail 2, flat egg shape, rs.rough .4, a smaller second one next to it. Sink it a little.
- Creature: body from 2 or 3 eggs that go into each other, big head, eyes (white, dark, small shine), legs and arms as tubes with r2, tail, belly in a lighter colour. Head, legs and arms each an rs.part.
- House piece, furniture: frame, legs with taper, cushions with bevel .25, buttons, feet.

Example: a small pickup truck
` + '```python' + String.raw`
rs.start('Pickup')
red = rs.mat('Paint', '#b8322a', rough=.35, roblox='SmoothPlastic')
dark = rs.mat('Trim', '#23262b', rough=.7, roblox='SmoothPlastic')
chrome = rs.mat('Chrome', '#c9cdd2', metal=1, rough=.2, roblox='Metal')
rubber = rs.mat('Rubber', '#17181a', rough=.95, roblox='Rubber')
glass = rs.mat('Glass', '#9fc6dd', rough=.05, alpha=.45, roblox='Glass')
lamp = rs.mat('Lamp', '#fff1c9', glow=3, roblox='Neon')
rear = rs.mat('Rear Lamp', '#d8262c', glow=2, roblox='Neon')
arch = lambda y: rs.cyl('arch', 1.75, 9, (0, y, 1.4), rot=(0, 90, 0), sides=28, bevel=0)
rs.box('Frame', (4.6, 14.6, .5), (0, 0, 1.75), mat=dark, bevel=.08)
low = rs.box('Body', (6.2, 14.4, 1.5), (0, .1, 2.45), mat=red, bevel=.3)
rs.cut(low, arch(-4.7), arch(4.7), rs.box('bed', (5.2, 5.6, 1.4), (0, 4.2, 3)))
rs.box('Hood', (5.7, 4.5, .8), (0, -4.8, 3.4), mat=red, bevel=.3, taper=.93)
cab = rs.box('Cab', (5.9, 4.7, 3), (0, -.6, 4.5), mat=red, bevel=.35, taper=.82)
rs.cut(cab, rs.box('front', (4.4, 1.4, 1.35), (0, -2.75, 4.85)), rs.box('back', (3.9, 1.4, 1.1), (0, 1.6, 4.95)), rs.box('sides', (8, 2.9, 1.3), (0, -.55, 4.85)))
rs.box('Windows', (5.05, 3.8, 1.5), (0, -.6, 4.85), mat=glass, taper=.9, bevel=.05)
for y in (1.9, 6.95): rs.box('Bed Wall', (5.6, .3, 1.1), (0, y, 3.4), mat=red, bevel=.08)
rs.mirror(rs.box('Bed Side', (.35, 5.3, 1.1), (2.85, 4.4, 3.4), mat=red, bevel=.1))
rs.mirror(rs.box('Rail', (.42, 5.3, .16), (2.85, 4.4, 4), mat=dark, bevel=.05))
rs.box('Bed Floor', (5.3, 5.2, .15), (0, 4.4, 2.42), mat=dark)
rs.row(rs.box('Bed Rib', (.16, 5.1, .1), (-2.2, 4.4, 2.53), mat=dark, bevel=.03), 9, (.55, 0, 0))
for y in (-7.35, 7.5): rs.box('Bumper', (6.5, .5, .7), (0, y, 1.95), mat=chrome, bevel=.2)
rs.box('Grille', (3.5, .3, .95), (0, -7.05, 2.75), mat=dark, bevel=.05)
rs.row(rs.box('Bar', (.12, .14, .85), (-1.5, -7.24, 2.75), mat=chrome, bevel=.03), 9, (.375, 0, 0))
rs.mirror([rs.cyl('Lamp Ring', .52, .2, (2.4, -7.1, 2.8), mat=chrome, rot=(90, 0, 0)), rs.cyl('Lamp', .4, .3, (2.4, -7.12, 2.8), mat=lamp, rot=(90, 0, 0))])
rs.mirror(rs.box('Rear Lamp', (.45, .2, .9), (2.75, 7.28, 2.8), mat=rear, bevel=.06))
rs.mirror([rs.box('Door Line', (.06, .07, 1.9), (3.1, y, 2.95), mat=dark, bevel=0) for y in (-2.7, 1.3)])
rs.mirror(rs.box('Handle', (.14, .7, .16), (3.14, .7, 3.05), mat=chrome, bevel=.04))
rs.mirror([rs.tube('Mirror Arm', [(2.8, -2.5, 3.9), (3.3, -2.6, 4.1)], .06, dark, sides=8), rs.box('Mirror', (.55, .2, .65), (3.45, -2.6, 4.25), mat=dark, bevel=.08)])
rs.tube('Exhaust', [(1.9, 5, 1.5), (1.9, 7, 1.45), (1.9, 7.9, 1.35)], .16, chrome, sides=12)
for name, x, y in (('Front Left', 2.75, -4.7), ('Front Right', -2.75, -4.7), ('Back Left', 2.75, 4.7), ('Back Right', -2.75, 4.7)):
    out = 1 if x > 0 else -1
    tire = rs.cyl('Tire', 1.4, 1.1, (x, y, 1.4), mat=rubber, rot=(0, 90, 0), bevel=.2, sides=28)
    rim = rs.cyl('Rim', .85, 1.16, (x, y, 1.4), mat=dark, rot=(0, 90, 0), bevel=.05, sides=20)
    spokes = rs.ring(rs.box('Spoke', (.14, .24, .8), (x + out * .58, y, 1.8), mat=chrome, bevel=.04), 5, 'X', (x, y, 1.4))
    hub = rs.cyl('Hub', .24, .2, (x + out * .62, y, 1.4), mat=chrome, rot=(0, 90, 0), sides=12)
    rs.part(name, tire, rim, spokes, hub)
` + '```' + String.raw`

In Studio: everything arrives anchored, one MeshPart for each material, and each rs.part as a model of its own. The front looks to -z and the right side is on the other side of x. Its pivot is the middle of its bottom. Then screen_capture it with target to see it in the game's light, and add lights, sounds, prompts and scripts there.
If the person changed something in Blender by hand, look first and keep it.`,

  maps: String.raw`# Maps and places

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

  scripting: String.raw`# Scripts that hold up in a real game

Where things go
- ServerScriptService: Scripts and server modules. ReplicatedStorage: shared modules, RemoteEvents, things both sides clone. StarterPlayerScripts and StarterGui: LocalScripts. ServerStorage: things only the server may see.
- One module for settings (prices, speeds, times), one module for each system, one Script that starts them. Not ten scripts that all wait for each other.

Rules
- The server owns money, health, items, wins and positions that matter. The client asks, the server checks and does it. Never let a client send an amount, a price or a damage number.
- Check everything from OnServerEvent: type, is it a real thing, near enough, enough money, cooldown over.
- Use task.wait, task.spawn, task.delay, not wait, spawn, delay. Never a loop without a wait.
- WaitForChild on the client for things that arrive later. FindFirstChild with a nil check everywhere else.
- Set Parent last on new instances. Don't make things with Instance.new(class, parent).
- PlayerAdded can come before your code runs: also go through Players:GetPlayers().
- CharacterAdded for each player, and clean up in PlayerRemoving. Disconnect what you connected. Use Debris or task.delay for things that should go away.
- Use CollectionService tags for many things that act the same (coins, kill parts, doors): one script for all of them.
- Attributes for values that belong to a thing. leaderstats folder with IntValues for the player list.
- Sounds, particles, tweens and camera on the client. The server only says that it happened.
- Start the file with --!strict when you can, and give functions types.

` + '```lua' + String.raw`
--!strict
-- ServerScriptService.Shop: buying, checked on the server
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Items = require(ReplicatedStorage.Items) -- { Sword = { Price = 100 } }
local buy = ReplicatedStorage.Remotes.Buy -- a RemoteFunction
local last: { [Player]: number } = {}

buy.OnServerInvoke = function(player: Player, name: unknown): (boolean, string)
	if type(name) ~= "string" or not Items[name] then
		return false, "That item doesn't exist."
	end
	if os.clock() - (last[player] or 0) < .3 then
		return false, "Too fast."
	end
	last[player] = os.clock()
	local stats = player:FindFirstChild("leaderstats")
	local coins = stats and stats:FindFirstChild("Coins") :: IntValue?
	if not coins or coins.Value < Items[name].Price then
		return false, "Not enough coins."
	end
	coins.Value -= Items[name].Price
	player:SetAttribute("Has" .. name, true)
	return true, "Bought!"
end
Players.PlayerRemoving:Connect(function(player)
	last[player] = nil
end)
` + '```' + String.raw`

Before you say it works: playtest it, read the Output of Server and Client, and try the wrong way too (no money, pressing twice, dying in the middle).`,

  combat: String.raw`# Fighting: swords, guns, abilities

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

  vehicles: String.raw`# Vehicles that drive

Build the body in Blender (skill blender) with each wheel as an rs.part, or from parts with a group for each wheel. Then make it drive:
1. Chassis: one invisible block under the body, as wide as the body and 1 high, CanCollide on, about 1.5 above the ground. It is the PrimaryPart. The body gets CanCollide off, Massless on, and a WeldConstraint to the chassis.
2. VehicleSeat on the chassis, welded, facing -z like the front.
3. The simple way that nearly always works, ray suspension: a Script on the server gives the driver network ownership (chassis:SetNetworkOwner(player)). A LocalScript runs in RunService.PreSimulation while you sit in it: for each wheel, cast a ray down from the corner. If it hits, push up with a spring: force = (rest length - length) * stiffness - speed up and down * damping. Add drive force along the look direction, side grip against sliding, and turn with a yaw force. Put the wheel models where the ray hit, spin them by speed, turn the front ones with the steering.
   Start with: stiffness = mass * gravity / 4 / .5, damping = stiffness * .12, rest length 2.5, grip .8.
4. The other way, constraints: each wheel is a cylinder Part with CanCollide, joined to the chassis with a CylindricalConstraint (motor for driving) and a SpringConstraint, and the front ones turned with a HingeConstraint in Servo mode. CustomPhysicalProperties of the wheels: friction 2, density 1.
5. Unanchor everything only after all welds are there. One forgotten anchored part and it stands still.
6. Low centre of mass: heavy chassis, Massless body. If it tips over, put the mass lower or make it wider.
7. Feeling: engine sound with PlaybackSpeed from .8 to 2 by speed, FieldOfView 70 to 85 by speed, smoke from the exhaust, brake lights, skid marks.
8. Flip it back when it lies on its side for 3 seconds. Take it away when the owner leaves.
Test it: sit in it, drive 5 seconds, turn both ways, brake, go up a ramp, read the Output.`,

  animation: String.raw`# R15 animations

Poses are angles on each part: x swings forward and back, y twists, z moves sideways. Elbows and knees bend on x only. Start and end a loop on the same pose.
- Strong poses first (the ones you would draw), then what is between them. Hold the important pose a bit longer.
- Get ready, do it, follow through: a hit pulls back .15 to .25 seconds, hits in .06 to .1, and goes on past the target before it comes back.
- Nothing starts and stops all at once: hips first, then chest, then arm, then hand, each .03 to .06 seconds later. Head keeps looking at the target.
- Run: contact, down, passing and up for each leg, arms opposite to the legs, .5 to .6 seconds. Lean the LowerTorso 10 to 15 degrees forward, move it up and down .15 to .3 studs, turn the UpperTorso against the hips. Walk: 1 second.
- Idle: 2 to 4 seconds, chest up and down 2 degrees, hands a bit later. Never fully still.
- Jump: squash down .1 seconds, stretch up, knees up at the top, land soft.
- Cubic easing for most, Linear for loops that never stop, Constant for robots.
- Priority: Idle, Movement, Action. Loop only what repeats. Play it with humanoid.Animator:LoadAnimation(animation), once for each character, not every time.
Look at it with screen_record from the side and from the front before you say it is done.`,

  ui: String.raw`# Screens and menus

- ScreenGui in StarterGui, ResetOnSpawn off, ScreenInsets DeviceSafeInsets for HUD. Position and Size with Scale, AnchorPoint in the middle or at the edge it belongs to. UIAspectRatioConstraint for squares and cards, UISizeConstraint so it doesn't get huge. A UIScale that follows the screen height keeps text and gaps in proportion.
- Layout with UIListLayout, UIGridLayout and UIPadding, not by hand. The same gaps everywhere: 4, 8, 12, 16, 24.
- Look: one dark or light panel colour, one accent for the main button, UICorner 8 to 14 everywhere the same, UIStroke 1.5 to 3 in a darker version, a soft UIGradient from top to bottom. Cartoon games: thick dark stroke, bright colours, a darker bar under the button.
- Text: one font family (Builder Sans or Fredoka One for cartoon), 3 sizes only: title 28 to 36, normal 18 to 20, small 14. TextScaled only with a UITextSizeConstraint. Check that it can be read on the background.
- Buttons at least 44 pixels on touch. Hover: 1.04 bigger in .12 seconds. Press: .96. A click sound. Greyed out when it can't be used, with the reason.
- Windows open with a short scale from .92 and fade, .18 seconds, Back easing out. Close is faster. Always an X, and B on a controller closes it.
- HUD: only what matters now. Coins top left, main action bottom middle, nothing where the thumbstick and jump button are on phones (bottom left and right).
- Show change: count numbers up, let the coin icon jump, red flash when money is missing.
- Icons: real images with rbxassetid, not emoji in text.
- The client draws, the server decides. Listen to value changes, don't ask every frame.
Check it with screen_capture in a playtest, once wide and once in a phone shape.`,

  playtesting: String.raw`# Testing the game

Start with start_stop_play play and wait for both Server and Client. Move with character_navigation, press keys with user_keyboard_input, click with user_mouse_input. Hold a key by using down, wait, up in one call. Take a screen_capture after each important step, and use screen_record only for motion and timing. Send screen_record in the same turn as the input so both happen together.
Read errors from Server and Client. Check values with execute_luau in the right data_model, not only by looking.
Test what the person asked for from start to end like a player would, then the ways it can break: twice, too fast, without money, dying in the middle, leaving and coming back.
Changes made during a playtest are gone after it. Stop first, then fix in Edit. Always stop at the end.`,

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
- Effects on the client only. Few lights with shadows. ParticleEmitter Rate under 50.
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
};
