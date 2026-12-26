--!strict
-- Everything the AI can do inside Studio. The server checks what it sends first, then calls Tools.run
-- subagent, store_image, http_get and skill live on the server, because they don't need Studio
local AssetService = game:GetService("AssetService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local GenerationService = game:GetService("GenerationService")
local InsertService = game:GetService("InsertService")
local LogService = game:GetService("LogService")
local MaterialService = game:GetService("MaterialService")
local PathfindingService = game:GetService("PathfindingService")
local Players = game:GetService("Players")
local ScriptEditorService = game:GetService("ScriptEditorService")
local Selection = game:GetService("Selection")
local ServerStorage = game:GetService("ServerStorage")
local StudioTestService = game:GetService("StudioTestService")
local UserInputService = game:GetService("UserInputService")
local Link = require(script.Parent.Link)
local Motion = require(script.Parent.Motion)
local Util = require(script.Parent.Util)

type Args = { [string]: any }
local Tools = {}
Tools.plugin = nil :: Plugin?
local tool: { [string]: (Args, string) -> any } = {}

-- These change the place, so each one becomes a single undo step
local CHANGES = { multi_edit = true, generate_animation = true, generate_mesh = true, generate_material = true, generate_procedural_model = true, generate_avatar = true, insert_asset = true, execute_luau = true, edit_instances = true, import_assets = true }

function Tools.run(name: string, args: Args, call: string): any
	local job = tool[name]
	if not job then
		error(`This plugin has no tool called {name}. Get the newest plugin from your dashboard.`, 0)
	end
	local step = if CHANGES[name] and Util.dataModel() == "Edit" then ChangeHistoryService:TryBeginRecording("Roshift " .. name, "Roshift: " .. string.gsub(name, "_", " ")) else nil
	local ok, result = pcall(job, args, call)
	if step then
		-- a failed tool puts everything back the way it was
		ChangeHistoryService:FinishRecording(step, if ok then Enum.FinishRecordingOperation.Commit else Enum.FinishRecordingOperation.Cancel)
	end
	if not ok then
		error(result, 0)
	end
	return result
end

---------------------------------------------------------------- scripts
local function source(inst: Instance): string
	return ScriptEditorService:GetEditorSource(inst :: LuaSourceContainer)
end
local function needScript(path: any): Instance
	local inst = Util.need(path)
	if not Util.isScript(inst) then
		error(`{path} is a {inst.ClassName}, not a script.`, 0)
	end
	return inst
end
local function eachScript(under: any, visit: (Instance) -> boolean?)
	for _, place in if under then { Util.need(under) } else Util.places() do
		if Util.isScript(place) and visit(place) then
			return
		end
		for _, inst in place:GetDescendants() do
			if Util.isScript(inst) and visit(inst) then
				return
			end
		end
	end
end

function tool.script_read(args)
	local inst = needScript(args.path)
	local lines = string.split(source(inst), "\n")
	local from = math.max(1, args.start_line or 1)
	local to = math.min(#lines, args.end_line or from + 1999)
	local out = table.create(math.max(0, to - from + 1))
	for i = from, to do
		table.insert(out, `{i}\t{lines[i]}`)
	end
	return { path = Util.path(inst), class = inst.ClassName, total_lines = #lines, source = table.concat(out, "\n") }
end

local function plainReplace(text: string, old: string, new: string, all: boolean): (string, number)
	local out, at, count = {}, 1, 0
	while true do
		local from, to = string.find(text, old, at, true)
		if not from or (count == 1 and not all) then
			break
		end
		table.insert(out, string.sub(text, at, from - 1))
		table.insert(out, new)
		at, count = (to :: number) + 1, count + 1
	end
	table.insert(out, string.sub(text, at))
	return table.concat(out), count
end
function tool.multi_edit(args)
	local inst, made = Util.find(args.path), false
	if inst and not Util.isScript(inst) then
		error(`{args.path} is a {inst.ClassName}, not a script.`, 0)
	end
	local text = if inst then source(inst) else ""
	for i, edit in args.edits do -- all of them have to fit before anything is written
		if edit.old_string == nil or edit.old_string == "" then
			if text ~= "" and inst then
				error(`Edit {i}: old_string is empty, which only works for a new or empty script.`, 0)
			end
			text = edit.new_string
		else
			local _, seen = plainReplace(text, edit.old_string, "", true)
			if seen == 0 then
				error(`Edit {i}: old_string isn't in the script. Nothing was changed.`, 0)
			elseif seen > 1 and not edit.replace_all then
				error(`Edit {i}: old_string is in the script {seen} times. Add more lines around it, or set replace_all. Nothing was changed.`, 0)
			end
			text = plainReplace(text, edit.old_string, edit.new_string, edit.replace_all == true)
		end
	end
	if not inst then
		local parentPath, name = string.match(args.path, "^(.*)%.([%a_][%w_]*)$")
		if not name then
			parentPath, name = string.match(args.path, '^(.*)%["(.-)"%]$')
		end
		if not name then
			error("A new script needs a path like game.ServerScriptService.MyScript", 0)
		end
		local class = args.class_name or "Script"
		if class ~= "Script" and class ~= "LocalScript" and class ~= "ModuleScript" then
			error("class_name must be Script, LocalScript or ModuleScript", 0)
		end
		local parent = Util.need(parentPath)
		local new = Instance.new(class :: any) :: Instance
		new.Name = name :: string
		new.Parent = parent
		inst, made = new, true
	end
	ScriptEditorService:UpdateSourceAsync(inst :: LuaSourceContainer, function()
		return text
	end)
	return { path = Util.path(inst), created = made, edits = #args.edits, total_lines = #string.split(text, "\n") }
end

local function closeness(name: string, query: string): number -- 0 is no match, higher is closer
	local a, b = string.lower(name), string.lower(query)
	if a == b then
		return 100
	end
	local at = string.find(a, b, 1, true)
	if at then
		return 80 - at / 10 - (#a - #b) / 10
	end
	local i = 1
	for j = 1, #a do
		if string.sub(a, j, j) == string.sub(b, i, i) then
			i += 1
		end
	end
	return if i > #b then 40 - (#a - #b) / 2 else 0
end
function tool.script_search(args)
	local found: { any } = {}
	eachScript(nil, function(inst)
		local score = closeness(inst.Name, args.query)
		if score > 0 then
			table.insert(found, { score = score, path = Util.path(inst), class = inst.ClassName })
		end
		return nil
	end)
	table.sort(found, function(a, b)
		return (a.score :: number) > (b.score :: number)
	end)
	local out = {}
	for i = 1, math.min(10, #found) do
		out[i] = { path = found[i].path, class = found[i].class }
	end
	return { scripts = out, total = #found }
end

function tool.script_grep(args)
	local out: { any }, more = {}, false
	local query = if args.ignore_case then string.lower(args.query) else args.query
	eachScript(args.path, function(inst)
		local where: string? = nil
		for n, line in string.split(source(inst), "\n") do
			if string.find(if args.ignore_case then string.lower(line) else line, query, 1, not args.pattern) then
				if #out >= 50 then
					more = true
					return true
				end
				where = where or Util.path(inst)
				table.insert(out, { path = where, line = n, text = string.sub(line, 1, 300) })
			end
		end
		return nil
	end)
	return { matches = out, more = more }
end

---------------------------------------------------------------- looking around
function tool.search_game_tree(args)
	local out: { any }, total = {}, 0
	local limit, deepest = math.min(args.limit or 200, 1000), args.max_depth or (if args.keywords or args.class_name then 50 else 3)
	local words = if args.keywords then string.split(string.lower(tostring(args.keywords)), " ") else {}
	local function visit(inst: Instance, path: string, depth: number)
		local name, fits = string.lower(inst.Name), true
		if args.class_name then
			fits = inst:IsA(args.class_name)
		end
		for _, word in words do
			fits = fits and string.find(name, word, 1, true) ~= nil
		end
		local kids = inst:GetChildren()
		if fits then
			total += 1
			if #out < limit then
				table.insert(out, { path = path, class = inst.ClassName, children = #kids })
			end
		end
		if depth >= deepest then
			return
		end
		local seen: { [string]: number } = {}
		for _, kid in kids do
			local n = (seen[kid.Name] or 0) + 1
			seen[kid.Name] = n
			local step = if string.match(kid.Name, "^[%a_][%w_]*$") then "." .. kid.Name else '["' .. string.gsub(kid.Name, '["\\]', "\\%0") .. '"]'
			visit(kid, path .. step .. (if n > 1 then `[{n}]` else ""), depth + 1)
		end
	end
	for _, place in if args.path and args.path ~= "game" then { Util.need(args.path) } else Util.places() do
		visit(place, Util.path(place), 0)
	end
	return { instances = out, total = total, more = total > #out }
end

local HIDE = { Parent = true, Name = true, ClassName = true, Source = true, UniqueId = true, HistoryId = true, RobloxLocked = true, Capabilities = true, Sandboxed = true }
function tool.inspect_instance(args)
	local inst = Util.need(args.path)
	local props: { [string]: any } = {}
	for _, prop in game:GetService("ReflectionService"):GetPropertiesOfClass(inst.ClassName) :: { any } do
		if not HIDE[prop.Name] then
			local ok, value = pcall(function()
				return (inst :: any)[prop.Name]
			end)
			if ok and value ~= nil then
				props[prop.Name] = Util.pack(value)
			end
		end
	end
	local children: { any }, classes: { [string]: number } = {}, {}
	for i, kid in inst:GetChildren() do
		if i <= 50 then
			table.insert(children, { path = Util.path(kid), class = kid.ClassName })
		end
	end
	local all = inst:GetDescendants()
	for _, kid in all do
		classes[kid.ClassName] = (classes[kid.ClassName] or 0) + 1
	end
	local model = if inst:IsA("Model") then { size = Util.pack(inst:GetExtentsSize()), pivot = Util.pack(inst:GetPivot()) } else nil
	return { path = Util.path(inst), class = inst.ClassName, name = inst.Name, properties = props, attributes = Util.pack(inst:GetAttributes()), tags = inst:GetTags(), children = children, child_count = #inst:GetChildren(), descendants = #all, descendant_classes = classes, model = model }
end

function tool.get_studio_state(_args)
	local kind, selected, camera = Util.dataModel(), {}, workspace.CurrentCamera
	if kind == "Edit" then
		for i, inst in Selection:Get() do
			if i <= 50 then
				table.insert(selected, Util.path(inst))
			end
		end
	end
	return { data_model = kind, playing = kind ~= "Edit" or not StudioTestService.EditModeActive, place = game.Name, place_id = game.PlaceId, selection = selected, camera = if camera then { frame = Util.pack(camera.CFrame), viewport = Util.pack(camera.ViewportSize) } else nil }
end

function tool.get_console_output(args)
	local out: { any }, history = {}, LogService:GetLogHistory()
	local levels = { [Enum.MessageType.MessageOutput] = "output", [Enum.MessageType.MessageInfo] = "info", [Enum.MessageType.MessageWarning] = "warning", [Enum.MessageType.MessageError] = "error" }
	local limit = math.min(args.limit or 100, 500)
	for i = #history, 1, -1 do -- newest first while picking, oldest first in the answer
		local entry = history[i] :: any
		local level = levels[entry.messageType] or "output"
		if (not args.level or args.level == level) and (not args.since or entry.timestamp >= args.since) then
			table.insert(out, 1, { level = level, text = string.sub(entry.message, 1, 2000), time = entry.timestamp })
			if #out >= limit then
				break
			end
		end
	end
	return { messages = out, data_model = Util.dataModel() }
end

---------------------------------------------------------------- changing things
function tool.execute_luau(args)
	local printed: { string } = {}
	local function keep(...: any)
		local parts = {}
		for i = 1, select("#", ...) do
			local value = select(i, ...)
			table.insert(parts, if type(value) == "table" then Util.json(Util.pack(value)) else tostring(value))
		end
		if #printed < 500 then
			table.insert(printed, table.concat(parts, " "))
		end
	end
	local works, chunk, bad = pcall(loadstring, args.code, "=Roshift")
	local job: (() -> ...any)? = nil
	if works and chunk then
		local env = getfenv(chunk) :: any
		env.print, env.warn = keep, keep
		job = chunk
	elseif works and bad and not string.find(bad, "not available", 1, true) then
		error(bad, 0)
	else -- loadstring is off in most playtests, so the code runs from a throwaway module instead
		local module = Instance.new("ModuleScript")
		module.Name = "RoshiftCode";
		(module :: any).Source = "return function(print, warn)\n" .. args.code .. "\nend"
		job = function()
			local run = (require :: any)(module)
			return run(keep, keep)
		end
	end
	local result: any, done = nil, false
	local thread = task.spawn(function()
		result = table.pack(pcall(job :: () -> ...any))
		done = true
	end)
	local limit = os.clock() + math.min(args.timeout or 30, 300)
	while not done do
		if os.clock() > limit then
			task.cancel(thread)
			error(`Stopped after {args.timeout or 30} seconds. Printed so far:\n{table.concat(printed, "\n")}`, 0)
		end
		task.wait()
	end
	if not result[1] then
		error(`{Util.why(result[2])}{if #printed > 0 then "\nPrinted before the error:\n" .. table.concat(printed, "\n") else ""}`, 0)
	end
	local values = {}
	for i = 2, result.n do
		values[i - 1] = Util.pack(result[i])
	end
	return { returned = values, printed = table.concat(printed, "\n") }
end

local function dress(inst: Instance, spec: Args)
	if spec.name then
		inst.Name = spec.name
	end
	if spec.properties then
		Util.set(inst, spec.properties)
	end
	for name, value in spec.attributes or {} do
		inst:SetAttribute(name, value)
	end
	for _, tag in spec.tags or {} do
		inst:AddTag(tag)
	end
end
function tool.edit_instances(args)
	local out = {}
	for i, spec in args.changes do
		local ok, result = pcall(function(): any
			local action = spec.action
			if action == "create" then
				local parent = Util.need(spec.parent)
				local inst = Instance.new(spec.class_name)
				dress(inst, spec)
				inst.Parent = parent
				return Util.path(inst)
			end
			local inst = Util.need(spec.path)
			if inst.Parent == game then
				if action ~= "set" then
					error(`{spec.path} is a service, so it can't be moved or deleted.`, 0)
				end
			end
			if action == "delete" then
				local path = Util.path(inst)
				inst:Destroy()
				return path
			elseif action == "clone" then
				local copy = inst:Clone()
				dress(copy, spec)
				copy.Parent = if spec.parent then Util.need(spec.parent) else inst.Parent
				return Util.path(copy)
			end
			dress(inst, spec)
			if spec.parent then
				inst.Parent = Util.need(spec.parent)
			end
			return Util.path(inst)
		end)
		if not ok then -- Tools.run undoes the changes before this one
			error(`Change {i} ({tostring(spec.action)}): {Util.why(result)} Nothing was changed.`, 0)
		end
		table.insert(out, { action = spec.action, path = result })
	end
	return { changes = out }
end

function tool.undo_redo(args)
	for _ = 1, args.steps or 1 do
		if args.action == "redo" then
			ChangeHistoryService:Redo()
		else
			ChangeHistoryService:Undo()
		end
	end
	return { done = args.action or "undo", steps = args.steps or 1 }
end

---------------------------------------------------------------- playtests
function tool.start_play(args) -- the server waits for the playtest to answer
	if not StudioTestService.EditModeActive then
		return { already = true }
	end
	local problem: any = nil
	task.spawn(function()
		local ok, why = pcall(function(): any
			if args.mode == "run" then
				return StudioTestService:ExecuteRunModeAsync({ from = "Roshift" })
			end
			return StudioTestService:ExecutePlayModeAsync({ from = "Roshift" })
		end)
		if not ok then
			problem = why
		end
	end)
	task.wait(.3) -- it only comes back this quickly when it couldn't start
	if problem then
		error(Util.why(problem), 0)
	end
	return { started = true }
end
function tool.stop_play(_args)
	if Util.dataModel() == "Server" then
		task.delay(.2, function() -- answer first, because this side is about to close
			StudioTestService:EndTest("stopped")
		end)
	elseif Tools.plugin then
		Tools.plugin:SetSetting("stop", true)
	end
	return { stopping = true }
end

local function capture(options: Args): any
	local StudioCaptureService = game:GetService("StudioCaptureService")
	if not StudioCaptureService:RequestScreenshotPermissionAsync() then
		error("Screenshots aren't allowed yet. Studio asks for permission the first time: press Allow, or turn it on in Studio Settings.", 0)
	end
	return StudioCaptureService:CaptureScreenshot(options)
end
local function finish(shot: any): any
	local limit = os.clock() + 15
	while shot.BufferStatus ~= Enum.StudioCaptureBufferStatus.Ready do
		if shot.BufferStatus == Enum.StudioCaptureBufferStatus.Error then
			error("The screenshot failed: " .. table.concat(shot:GetErrors() :: any, ", "), 0)
		elseif os.clock() > limit then
			error("The screenshot took too long. Make sure the Studio window is open and not minimized.", 0)
		end
		task.wait()
	end
	return shot
end
local function shrink(shot: any, width: number): any
	local size = shot.Resolution
	if size.X <= width then
		return shot
	end
	return finish(shot:ScaleAsync(Enum.ResamplerMode.Default, Vector2.new(width, math.max(1, math.round(size.Y * width / size.X)))))
end
local function aim(args: Args): () -> () -- moves the camera for a picture and gives back a way to undo it
	if not args.camera_position then
		return function() end
	end
	local camera = workspace.CurrentCamera
	local kind, frame = camera.CameraType, camera.CFrame
	local from = Util.vec(args.camera_position)
	local at = if args.look_at then Util.vec(args.look_at) else from + frame.LookVector
	camera.CameraType = Enum.CameraType.Scriptable
	camera.CFrame = CFrame.lookAt(from, at)
	task.wait(.3) -- lets the new view load
	return function()
		camera.CameraType, camera.CFrame = kind, frame
	end
end
local function picture(args: Args): Args
	return { Format = Enum.StudioCaptureScreenshotFormat.PNG, UICaptureMode = if args.hide_ui then Enum.UICaptureMode.None else Enum.UICaptureMode.All }
end
function tool.screen_capture(args)
	local back = aim(args)
	local ok, shot = pcall(function()
		return shrink(finish(capture(picture(args))), args.width or 1280)
	end)
	back()
	if not ok then
		error(shot, 0)
	end
	return { png = Util.base64(shot:GetBuffer()), width = shot.Resolution.X, height = shot.Resolution.Y, data_model = Util.dataModel() }
end
function tool.screen_record(args, call) -- plugins can't read Roblox's own video files, so this sends the frames and the server joins them
	local fps, seconds = math.clamp(args.fps or 5, 1, 10), math.clamp(args.seconds or 4, .5, 15)
	local back, shots, started = aim(args), {}, os.clock()
	local ok, why = pcall(function()
		for i = 0, math.floor(fps * seconds) - 1 do
			local late = started + i / fps - os.clock()
			if late > 0 then
				task.wait(late)
			end
			table.insert(shots, { at = os.clock() - started, shot = capture(picture(args)) })
		end
	end)
	back()
	if not ok then
		error(why, 0)
	end
	local sent = 0
	for _, frame in shots do
		local good, shot = pcall(function()
			return shrink(finish(frame.shot), args.width or 640)
		end)
		if good then
			Link.post("/plugin/part", { call = call, at = frame.at, png = Util.base64(shot:GetBuffer()) })
			sent += 1
		end
	end
	if sent == 0 then
		error("No frames could be recorded.", 0)
	end
	return { frames = sent, seconds = os.clock() - started }
end

---------------------------------------------------------------- playing the game
local function me(): (Model, Humanoid, BasePart)
	local player = Players.LocalPlayer
	local limit = os.clock() + 10
	while true do
		local character = player and player.Character
		local human = character and character:FindFirstChildOfClass("Humanoid")
		local root = character and character:FindFirstChild("HumanoidRootPart")
		if character and human and root and human.Health > 0 then
			return character, human, root :: BasePart
		elseif os.clock() > limit then
			error("The player has no living character right now.", 0)
		end
		task.wait(.1)
	end
end
function tool.character_navigation(args)
	local _, human, root = me()
	local goal: Vector3
	if args.target then
		local inst = Util.need(args.target)
		if not inst:IsA("PVInstance") then
			error(`{args.target} has no position.`, 0)
		end
		goal = (inst :: PVInstance):GetPivot().Position
	else
		goal = Util.vec(args.position)
	end
	local speed, limit = human.WalkSpeed, os.clock() + math.min(args.timeout or 30, 120)
	human.WalkSpeed = speed * math.clamp(args.speed or 1, .1, 10)
	local function flat(a: Vector3, b: Vector3): number
		return ((a - b) * Vector3.new(1, 0, 1)).Magnitude
	end
	local function walk(to: Vector3, near: number): boolean
		local best, stuck = math.huge, os.clock()
		while flat(root.Position, to) > near do
			human:MoveTo(to) -- again and again, because a single MoveTo gives up after 8 seconds
			task.wait(.1)
			local left = flat(root.Position, to)
			if left < best - .5 then
				best, stuck = left, os.clock()
			elseif os.clock() - stuck > 2.5 then
				return false
			elseif os.clock() - stuck > 1 then
				human.Jump = true -- a small step or gap is the usual reason
			end
			if os.clock() > limit or human.Health <= 0 then
				return false
			end
		end
		return true
	end
	local path = PathfindingService:CreatePath({ AgentCanJump = true, AgentCanClimb = true })
	local ok = pcall(path.ComputeAsync, path, root.Position, goal)
	local planned = ok and path.Status == Enum.PathStatus.Success
	if planned then
		for _, point in path:GetWaypoints() do
			if point.Action == Enum.PathWaypointAction.Jump then
				human.Jump = true
			end
			if not walk(point.Position, 2.5) then
				break
			end
		end
	end
	local reached = walk(goal, 4)
	human:MoveTo(root.Position)
	human.WalkSpeed = speed
	return { reached = reached, used_path = planned, position = Util.pack(root.Position), distance_left = Util.pack((root.Position - goal).Magnitude), health = human.Health }
end

local SHORT = { shift = "LeftShift", ctrl = "LeftControl", control = "LeftControl", alt = "LeftAlt", enter = "Return", esc = "Escape", spacebar = "Space", [" "] = "Space", ["0"] = "Zero", ["1"] = "One", ["2"] = "Two", ["3"] = "Three", ["4"] = "Four", ["5"] = "Five", ["6"] = "Six", ["7"] = "Seven", ["8"] = "Eight", ["9"] = "Nine" }
local function key(name: any): Enum.KeyCode
	local want = string.lower(SHORT[string.lower(tostring(name))] or tostring(name))
	for _, item in Enum.KeyCode:GetEnumItems() do
		if string.lower(item.Name) == want then
			return item
		end
	end
	error(`There is no key called {tostring(name)}. Use names like W, Space, LeftShift or E.`, 0)
end
local function pause(seconds: any)
	task.wait(math.clamp(tonumber(seconds) or .05, 0, 30))
end
function tool.user_keyboard_input(args)
	local input = UserInputService:CreateVirtualInput() :: VirtualInput
	if args.target then
		local box = Util.need(args.target)
		if not box:IsA("TextBox") then
			error(`{args.target} isn't a TextBox.`, 0)
		end
		(box :: TextBox):CaptureFocus()
		task.wait()
	end
	local held: { [Enum.KeyCode]: boolean } = {}
	local ok, why = pcall(function()
		for _, action in args.actions do
			if action.type == "wait" then
				pause(action.seconds)
			elseif action.type == "text" then
				input:SendTextInput(action.text)
				task.wait()
			elseif action.type == "down" then
				local code = key(action.key)
				input:SendKey(true, code, false)
				held[code] = true
			elseif action.type == "up" then
				local code = key(action.key)
				input:SendKey(false, code, false)
				held[code] = nil
			else
				local code = key(action.key)
				input:SendKey(true, code, false)
				held[code] = true
				pause(action.seconds or .08)
				input:SendKey(false, code, false)
				held[code] = nil
				task.wait()
			end
		end
	end)
	for code in held do -- never leaves a key stuck
		pcall(input.SendKey, input, false, code, false)
	end
	if not ok then
		error(why, 0)
	end
	return { sent = #args.actions }
end

local BUTTONS = { left = Enum.UserInputType.MouseButton1, right = Enum.UserInputType.MouseButton2, middle = Enum.UserInputType.MouseButton3 }
function tool.user_mouse_input(args)
	local input, spot = UserInputService:CreateVirtualInput() :: VirtualInput, Vector2.zero
	local view = workspace.CurrentCamera.ViewportSize
	local function place(action: Args)
		if action.target then
			local inst = Util.need(action.target)
			if inst:IsA("GuiObject") then
				input.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets -- the same place AbsolutePosition is measured from
				spot = inst.AbsolutePosition + inst.AbsoluteSize / 2
			elseif inst:IsA("PVInstance") then
				local at, seen = workspace.CurrentCamera:WorldToViewportPoint((inst :: PVInstance):GetPivot().Position)
				if not seen then
					error(`{action.target} isn't on screen. Turn the camera or walk closer first.`, 0)
				end
				input.ScreenInsets = Enum.ScreenInsets.None
				spot = Vector2.new(at.X, at.Y)
			else
				error(`{action.target} can't be clicked.`, 0)
			end
		elseif action.x and action.y then -- 0 to 1 across the screen, so it fits a screenshot of any size
			input.ScreenInsets = Enum.ScreenInsets.None
			spot = Vector2.new(math.clamp(action.x :: number, 0, 1) * view.X, math.clamp(action.y :: number, 0, 1) * view.Y)
		end
	end
	local held: { [string]: boolean } = {}
	local ok, why = pcall(function()
		for _, action in args.actions do
			local button = action.button or "left"
			local kind = BUTTONS[button]
			if action.type == "wait" then
				pause(action.seconds)
				continue
			end
			place(action)
			if action.type == "look" then -- turns the camera while the mouse is locked, like in first person
				input:SendMouseDelta(Vector2.new(action.dx or 0, action.dy or 0))
			elseif action.type == "scroll" then
				input:SendPointerAction(spot, { Wheel = action.amount or 1 })
			else
				input:SendMousePosition(spot)
				task.wait()
				if action.type == "down" or action.type == "click" then
					input:SendMouseButton(spot, kind, true)
					held[button] = true
				end
				if action.type == "click" then
					pause(action.seconds or .06)
				end
				if action.type == "up" or action.type == "click" then
					input:SendMouseButton(spot, kind, false)
					held[button] = nil
				end
			end
			task.wait()
		end
	end)
	for button in held do
		pcall(input.SendMouseButton, input, spot, BUTTONS[button], false, 0)
	end
	if not ok then
		error(why, 0)
	end
	return { sent = #args.actions, position = Util.pack(spot) }
end

---------------------------------------------------------------- making things
-- Uploads to the Studio user's own Roblox account. Studio only allows it while its setting is on
function Tools.publish(object: any, kind: Enum.AssetType, name: string): string
	local ok, content = pcall(function()
		return AssetService:CreatePlatformContentAsync(object, kind, { Name = name, Description = "Made with Roshift" })
	end)
	if ok and content then
		return content.Uri :: string
	end
	if type(content) == "table" and (content :: any).Reason == "SettingOff" then
		error("Uploading is off in Studio. Turn on Studio Settings > Allow Local Plugins To Create Assets, then try again.", 0)
	end
	-- the older way, for Studio versions that don't have the new method yet
	local good, result, id = pcall(function(): ...any
		return AssetService:CreateAssetAsync(object, kind, { Name = name, Description = "Made with Roshift" })
	end)
	if good and result == Enum.CreateAssetResult.Success then
		return "rbxassetid://" .. tostring(id)
	end
	error(`Roblox didn't accept the upload: {Util.why(if type(content) == "table" then content elseif good then tostring(result) else result)}`, 0)
end

local SHAPES = { block = "Part", ball = "Part", cylinder = "Part", wedge = "WedgePart", corner = "CornerWedgePart" }
local function build(name: string, parts: { Args }): Model
	local model = Instance.new("Model")
	model.Name = name
	local biggest: BasePart?, volume = nil, 0
	for i, spec in parts do
		local class = SHAPES[spec.shape or "block"]
		if not class then
			error(`Part {i}: shape must be block, ball, cylinder, wedge or corner.`, 0)
		end
		local part = Instance.new(class :: any) :: BasePart
		if spec.shape == "ball" or spec.shape == "cylinder" then
			(part :: Part).Shape = if spec.shape == "ball" then Enum.PartType.Ball else Enum.PartType.Cylinder
		end
		part.Name = spec.name or "Part"
		part.Anchored = spec.anchored ~= false
		part.TopSurface, part.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
		part.Size = Util.vec(spec.size)
		part.CFrame = Util.cframe({ position = spec.position, rotation = spec.rotation })
		if spec.color then
			part.Color = Util.color(spec.color)
		end
		if spec.material then
			part.Material = Util.unpack(spec.material, Enum.Material.Plastic)
		end
		part.Transparency = spec.transparency or 0
		part.Parent = model
		local size = part.Size.X * part.Size.Y * part.Size.Z
		if size > volume then
			biggest, volume = part, size
		end
	end
	model.PrimaryPart = biggest
	return model
end
local function put(inst: Instance, args: Args): string
	if args.position and inst:IsA("PVInstance") then
		(inst :: PVInstance):PivotTo(CFrame.new(Util.vec(args.position)))
	end
	inst.Parent = if args.parent then Util.need(args.parent) else workspace
	return Util.path(inst)
end
function tool.generate_procedural_model(args)
	local model: Model
	if args.parts then
		model = build(args.name or "Model", args.parts)
	else
		model = GenerationService:GenerateModelAsync({ TextPrompt = args.prompt }, { SchemaDefinition = { Groups = args.groups or { "Body" } } }) :: any
		model.Name = args.name or "Model"
	end
	for name, value in args.attributes or {} do
		model:SetAttribute(name, value)
	end
	return { path = put(model, args), parts = #model:GetDescendants(), size = Util.pack(model:GetExtentsSize()) }
end
function tool.generate_mesh(args)
	local inputs: Args = { TextPrompt = args.prompt, GenerateTextures = args.textures ~= false, MaxTriangles = args.max_triangles }
	if args.size then
		inputs.Size = Util.vec(args.size)
	end
	local model = GenerationService:GenerateModelAsync(inputs, { PredefinedSchema = "Body1" }) :: any
	model.Name = args.name or "Mesh"
	return { path = put(model, args), size = Util.pack(model:GetExtentsSize()) }
end

local STUFF = { { "Wood", "wood", "plank", "bark", "log" }, { "Brick", "brick" }, { "Grass", "grass", "lawn" }, { "Sand", "sand", "beach" }, { "Snow", "snow" }, { "Ice", "ice", "frozen" }, { "Metal", "metal", "steel", "iron" }, { "CorrodedMetal", "rust" }, { "Marble", "marble" }, { "Granite", "granite" }, { "Slate", "slate", "rock", "stone", "cliff" }, { "Cobblestone", "cobble" }, { "Concrete", "concrete", "cement" }, { "Asphalt", "asphalt", "road" }, { "Fabric", "fabric", "cloth", "carpet" }, { "Mud", "mud" }, { "Ground", "dirt", "soil", "ground" }, { "Glass", "glass" }, { "Neon", "neon", "glow" }, { "CrackedLava", "lava", "magma" } }
function tool.generate_material(args)
	local base = args.base_material
	if not base then
		local words = string.lower(args.prompt or "")
		for _, row in STUFF do
			for i = 2, #row do
				if not base and string.find(words, row[i], 1, true) then
					base = row[1]
				end
			end
		end
	end
	local variant = Instance.new("MaterialVariant")
	variant.Name = args.name or "Roshift Material"
	variant.BaseMaterial = Util.unpack(base or "Plastic", Enum.Material.Plastic)
	variant.StudsPerTile = args.studs_per_tile or 10
	for map, id in { ColorMap = args.color_map, NormalMap = args.normal_map, RoughnessMap = args.roughness_map, MetalnessMap = args.metalness_map } :: any do
		(variant :: any)[map] = if tonumber(id) then "rbxassetid://" .. tostring(id) else id
	end
	variant.Parent = MaterialService
	for _, path in args.apply_to or {} do
		local inst = Util.need(path)
		for _, part in { inst, table.unpack(inst:GetDescendants()) } do
			if part:IsA("BasePart") then
				part.Material, part.MaterialVariant = variant.BaseMaterial, variant.Name
			end
		end
	end
	return { path = Util.path(variant), base_material = variant.BaseMaterial.Name, material_variant = variant.Name }
end

local function animation(args: Args): (KeyframeSequence, Args)
	local clip, info = Motion.build(args)
	clip.Parent = Util.folder("Roshift Animations", ServerStorage)
	local out: Args = { path = Util.path(clip), keyframes = info.keyframes, seconds = info.seconds, looped = clip.Loop }
	if args.publish then
		out.animation_id = Tools.publish(clip, Enum.AssetType.Animation, clip.Name)
	else
		out.note = "Saved in the place. It needs publish = true before a published game can play it."
	end
	return clip, out
end
function tool.generate_animation(args)
	local _, out = animation(args)
	return out
end

local COLORS = { red = "#c4281c", blue = "#0d69ac", green = "#4b974b", black = "#1b2a35", white = "#f2f3f3", yellow = "#f5cd30", orange = "#da8541", purple = "#6b327c", pink = "#e8bac8", grey = "#a3a2a5", gray = "#a3a2a5", brown = "#694028", gold = "#efb838" }
function tool.generate_avatar(args)
	local look: HumanoidDescription
	if args.username or args.user_id then
		look = Players:GetHumanoidDescriptionFromUserIdAsync(args.user_id or Players:GetUserIdFromNameAsync(args.username))
	else
		look = Instance.new("HumanoidDescription")
		local tint = args.color
		for word in string.gmatch(string.lower(args.prompt or ""), "%a+") do
			tint = tint or COLORS[word]
		end
		local shade = Util.color(tint or "#d3b8a0")
		for _, part in { "Head", "Torso", "LeftArm", "RightArm", "LeftLeg", "RightLeg" } do
			(look :: any)[part .. "Color"] = shade
		end
	end
	if args.description then -- any HumanoidDescription property: Shirt, Pants, HatAccessory, HeightScale, HeadColor
		for name, value in args.description do
			local any = look :: any
			any[name] = Util.unpack(value, any[name])
		end
	end
	local rig = Players:CreateHumanoidModelFromDescriptionAsync(look, Enum.HumanoidRigType.R15)
	rig.Name = args.name or "Avatar"
	return { path = put(rig, args), rig = "R15" }
end

---------------------------------------------------------------- assets
function tool.search_asset(args)
	local kind, page, out = args.type or "model", args.page or 0, {}
	local limit = math.min(args.limit or 20, 30)
	if kind == "audio" then
		local search = Instance.new("AudioSearchParams")
		search.SearchKeyword = args.query
		for i, item in AssetService:SearchAudioAsync(search):GetCurrentPage() :: { any } do
			if i <= limit then
				table.insert(out, { id = item.Id, name = item.Title, creator = item.Artist, seconds = item.Duration })
			end
		end
	else
		local found: any = if kind == "image" then InsertService:GetFreeDecalsAsync(args.query, page) else InsertService:GetFreeModelsAsync(args.query, page)
		for i, item in found[1].Results do
			if i <= limit then
				table.insert(out, { id = item.AssetId, name = item.Name, creator = item.CreatorName })
			end
		end
	end
	return { assets = out, type = kind, page = page }
end

local function scriptsIn(root: Instance, allow: boolean): { string }
	local names = {}
	for _, inst in root:GetDescendants() do
		if inst:IsA("BaseScript") then
			if not allow then
				inst.Enabled = false
			end
			table.insert(names, inst:GetFullName())
		end
	end
	return names
end
local function fetch(id: number, kind: string, name: string?): Instance
	local uri = "rbxassetid://" .. id
	local inst: any
	if kind == "image" then
		inst = Instance.new("Decal")
		inst.ColorMapContent = Content.fromUri(uri)
	elseif kind == "audio" then
		inst = Instance.new("Sound")
		inst.SoundId = uri
	elseif kind == "animation" then
		inst = Instance.new("Animation")
		inst.AnimationId = uri
	elseif kind == "mesh" then
		inst = AssetService:CreateMeshPartAsync(Content.fromUri(uri))
	elseif kind == "video" then
		inst = Instance.new("VideoFrame")
		inst.Video = uri
	else
		local ok, model = pcall(AssetService.LoadAssetAsync, AssetService, id)
		if not ok then
			ok, model = pcall(InsertService.LoadAsset, InsertService, id)
		end
		if not ok then
			error(`Roblox didn't let this asset load: {Util.why(model)} For models made by other people, turn on Allow Loading Third Party Assets in Experience Settings.`, 0)
		end
		local kids = (model :: Instance):GetChildren()
		if #kids == 1 then -- skip the extra Model Roblox wraps around it
			inst = kids[1]
			inst.Parent = nil
		else
			inst = model
		end
	end
	inst.Name = name or (if inst.Name == "" then "Asset" else inst.Name)
	return inst
end
function tool.insert_asset(args)
	local inst = fetch(args.asset_id, args.type or "model", args.name)
	-- free models can hide harmful scripts, so they start switched off
	local scripts = scriptsIn(inst, args.allow_scripts == true)
	local path = put(inst, args)
	Selection:Set({ inst })
	return { path = path, class = inst.ClassName, scripts = scripts, scripts_enabled = args.allow_scripts == true }
end

local function pixels(blob: Args): EditableImage -- comes in strips, so one answer never gets too big
	local size = Vector2.new(blob.width, blob.height)
	local image = AssetService:CreateEditableImage({ Size = size })
	if not image then
		error("Studio is out of memory for pictures. Restart Studio and try again.", 0)
	end
	local row = 0
	while row < blob.height do
		local rows = math.min(128, blob.height - row)
		local strip = Link.post("/plugin/blob", { blob = blob.blob, row = row, rows = rows })
		image:WritePixelsBuffer(Vector2.new(0, row), Vector2.new(blob.width, rows), Util.unbase64(strip.data))
		row += rows
	end
	return image
end
function tool.upload_image(args)
	local out: { [string]: any } = {}
	for _, blob in args.images do
		local ok, uri = pcall(function()
			return Tools.publish(pixels(blob), Enum.AssetType.Image, blob.name)
		end)
		out[blob.from] = if ok then uri else { error = Util.why(uri) }
	end
	return { images = out }
end

local function meshFrom(item: Args): (MeshPart, string?)
	local mesh = AssetService:CreateEditableMesh()
	if not mesh then
		error("Studio is out of memory for meshes. Restart Studio and try again.", 0)
	end
	local at, ids = 0, {}
	while at < item.vertices do
		for _, v in Link.post("/plugin/blob", { blob = item.blob, list = "v", from = at, count = 8000 }).data do
			table.insert(ids, mesh:AddVertex(Vector3.new(v[1], v[2], v[3])))
			at += 1
		end
	end
	at = 0
	while at < item.triangles do
		for _, f in Link.post("/plugin/blob", { blob = item.blob, list = "f", from = at, count = 8000 }).data do
			mesh:AddTriangle(ids[f[1]], ids[f[2]], ids[f[3]])
			at += 1
		end
	end
	local ok, uri = pcall(Tools.publish, mesh, Enum.AssetType.Mesh, item.name)
	local part = AssetService:CreateMeshPartAsync(if ok then Content.fromUri(uri) else Content.fromObject(mesh))
	return part, if ok then nil else `Only here until Studio closes, because it couldn't be uploaded: {Util.why(uri)}`
end
function tool.import_assets(args)
	local folder, out = Util.folder(args.folder or "Roshift Import", workspace), {}
	for _, item in args.items do
		local ok, result = pcall(function(): Args
			local note: string? = nil
			local inst: Instance
			if item.type == "animation" and not item.asset_id then
				local _, made = animation(item)
				return made
			elseif item.type == "parts" then
				inst = build(item.name or "Model", item.parts)
			elseif item.type == "mesh" and item.blob then
				inst, note = meshFrom(item)
				inst.Name = item.name;
				(inst :: BasePart).Anchored = true
			elseif item.type == "image" and item.blob then
				inst = Instance.new("Decal")
				inst.Name = item.name;
				(inst :: any).ColorMapContent = Content.fromUri(Tools.publish(pixels(item), Enum.AssetType.Image, item.name))
			else
				inst = fetch(item.asset_id, item.type, item.name)
				if #scriptsIn(inst, false) > 0 then
					note = "It came with scripts, which are switched off."
				end
			end
			inst:SetAttribute("Source", item.source or "Roshift")
			if item.position and inst:IsA("PVInstance") then
				(inst :: PVInstance):PivotTo(CFrame.new(Util.vec(item.position)))
			end
			inst.Parent = folder
			return { path = Util.path(inst), note = note }
		end)
		table.insert(out, if ok then { name = item.name, ok = true, path = result.path, note = result.note, animation_id = result.animation_id } else { name = item.name, ok = false, error = Util.why(result) } :: any)
	end
	return { items = out }
end

return Tools
