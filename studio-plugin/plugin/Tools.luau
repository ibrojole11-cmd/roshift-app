--!strict
-- Everything the AI can do inside Studio. The server checks what it sends first, then calls Tools.run
-- subagent, store_image, http_get and skill live on the server, because they don't need Studio
local AnimationClipProvider = game:GetService("AnimationClipProvider")
local AssetService = game:GetService("AssetService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local ContentProvider = game:GetService("ContentProvider")
local GenerationService = game:GetService("GenerationService")
local InsertService = game:GetService("InsertService")
local LogService = game:GetService("LogService")
local MarketplaceService = game:GetService("MarketplaceService")
local MaterialService = game:GetService("MaterialService")
local PathfindingService = game:GetService("PathfindingService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ScriptEditorService = game:GetService("ScriptEditorService")
local Selection = game:GetService("Selection")
local ServerStorage = game:GetService("ServerStorage")
local SoundService = game:GetService("SoundService")
local StarterGui = game:GetService("StarterGui")
local StudioTestService = game:GetService("StudioTestService")
local UserInputService = game:GetService("UserInputService")
local Link = require(script.Parent.Link)
local Motion = require(script.Parent.Motion)
local Util = require(script.Parent.Util)
local Vfx = require(script.Parent.Vfx)

type Args = { [string]: any }
local Tools = {}
Tools.plugin = nil :: Plugin?
local tool: { [string]: (Args, string, () -> ()) -> any } = {}
Tools.progress = nil :: ((string?) -> ())? -- what the little window says while something big comes in
local function say(text: string?)
	if Tools.progress then
		Tools.progress(text)
	end
end

-- These change the place, so each one becomes a single undo step
local CHANGES = { multi_edit = true, generate_animation = true, generate_mesh = true, generate_material = true, generate_procedural_model = true, generate_avatar = true, insert_asset = true, add_sounds = true, execute_luau = true, edit_instances = true, import_assets = true, import_model = true, import_ui = true, import_rig = true, import_kit = true, import_vfx = true }

local LATE = { import_model = true, import_rig = true, import_vfx = true, add_sounds = true, generate_mesh = true } -- these call begin themselves, right before the place changes

-- Every step is named after the answer it belongs to, like "Roshift mk3f9a 12 edit_instances". So only Roshift's own steps are undone, and never yours by accident
local stepped = 0
local function ours(name: any): string? -- which answer made this step. nil when it isn't from Roshift
	if type(name) ~= "string" then
		return nil
	end
	return string.match(name, "^Roshift (%S+) %d+ ") or if string.find(name, "^Roshift") then "" else nil
end

function Tools.run(name: string, args: Args, call: string, reply: string?): any
	local job = tool[name]
	if not job then
		error(`This plugin has no tool called {name}. Get the newest plugin from your dashboard.`, 0)
	end
	stepped += 1
	local number = stepped
	local step: string? = nil
	local function begin() -- from here on it changes the place. Big jobs upload first and begin late, so what you do meanwhile never gets mixed into the step
		if step or not (CHANGES[name] and Util.dataModel() == "Edit") then
			return
		end
		for _ = 1, 50 do -- only one step at a time can be written down, so wait for the other one
			step = ChangeHistoryService:TryBeginRecording(`Roshift {reply or "-"} {number} {name}`, "Roshift: " .. string.gsub(name, "_", " "))
			if step then
				break
			end
			task.wait(.1)
		end
	end
	if not LATE[name] then
		begin()
	end
	local ok, result = pcall(job, args, call, begin)
	if LATE[name] then
		say(nil)
	end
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
-- The AI sometimes copies a piece of script with the wrong spaces or with line numbers. If there is only one place it can mean, use that
local function trim(line: string): string
	return (string.match(line, "^%s*(.-)%s*$")) :: string
end
local function unnumbered(text: string): string -- script_read shows line numbers, which aren't part of the script
	local lines = string.split(text, "\n")
	for i, line in lines do
		local rest = string.match(line, "^%s*%d+\t(.*)$")
		if not rest then
			return text
		end
		lines[i] = rest :: string
	end
	return table.concat(lines, "\n")
end
local function looseReplace(text: string, old: string, new: string): (string?, string?)
	local lines, want = string.split(text, "\n"), string.split(old, "\n")
	while #want > 0 and trim(want[1]) == "" do
		table.remove(want, 1)
	end
	while #want > 0 and trim(want[#want]) == "" do
		table.remove(want)
	end
	if #want == 0 then
		return nil, nil
	end
	local found, times, near = 0, 0, nil :: string?
	for at = 1, #lines do
		if trim(lines[at]) == trim(want[1]) then
			local same = at + #want - 1 <= #lines
			for i = 2, #want do
				if trim(lines[at + i - 1] or "") ~= trim(want[i]) then
					same = false
					near = near or `Line {at} of the script is its first line, but line {at + i - 1} is different there: {string.sub(lines[at + i - 1] or "(the end of the script)", 1, 160)}`
					break
				end
			end
			if same then
				found, times = at, times + 1
			end
		end
	end
	if times ~= 1 then
		return nil, if times > 1 then `It's there {times} times if spaces don't count. Copy it exactly, with more lines around it.` else near
	end
	-- the new lines get the same indent as the ones they replace
	local put, unit = string.split(string.gsub(new, "\r", ""), "\n"), 0
	while #put > 1 and trim(put[1]) == "" do
		table.remove(put, 1)
	end
	while #put > 1 and trim(put[#put]) == "" do
		table.remove(put)
	end
	for _, list in { want, put } do
		for _, line in list do
			local spaces = #(string.match(line, "^ *") :: string)
			if spaces > 1 and trim(line) ~= "" and (unit == 0 or spaces < unit) then
				unit = spaces
			end
		end
	end
	local function depth(line: string): number
		local space = string.match(line, "^[ \t]*") :: string
		local _, tabs = string.gsub(space, "\t", "")
		return tabs + (#space - tabs) // (if unit > 0 then unit else 4)
	end
	local real = string.match(lines[found], "^[ \t]*") :: string
	local step = if string.find(real, " ", 1, true) and not string.find(real, "\t", 1, true) then string.rep(" ", if depth(want[1]) > 0 then math.max(1, #real // depth(want[1])) else 4) else "\t"
	local zero = depth(want[1])
	for i, line in put do
		local more = depth(line) - zero
		put[i] = if trim(line) == "" then "" elseif more >= 0 then real .. string.rep(step, more) .. trim(line) else string.sub(real, 1, math.max(0, #real + more * #step)) .. trim(line)
	end
	local out = table.move(lines, 1, found - 1, 1, {})
	if new ~= "" then
		table.move(put, 1, #put, #out + 1, out)
	end
	table.move(lines, found + #want, #lines, #out + 1, out)
	return table.concat(out, "\n"), nil
end
function tool.multi_edit(args)
	local inst, made = Util.find(args.path), false
	if inst and not Util.isScript(inst) then
		error(`{args.path} is a {inst.ClassName}, not a script.`, 0)
	end
	local text, loose = if inst then source(inst) else "", 0
	for i, edit in args.edits do -- all of them have to fit before anything is written
		if edit.old_string == nil or edit.old_string == "" then
			if text ~= "" and inst then
				error(`Edit {i}: old_string is empty, which only works for a new or empty script.`, 0)
			end
			text = edit.new_string
		else
			local _, seen = plainReplace(text, edit.old_string, "", true)
			if seen == 0 then
				local fixed, near = looseReplace(text, unnumbered(edit.old_string), unnumbered(edit.new_string))
				if not fixed then
					error(`Edit {i}: old_string isn't in the script. {if near then near .. " " else ""}Read the script again with script_read and copy the lines exactly. Nothing was changed.`, 0)
				end
				text, loose = fixed :: string, loose + 1
				continue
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
	return { path = Util.path(inst), created = made, edits = #args.edits, total_lines = #string.split(text, "\n"), note = if loose > 0 then `{loose} of them had different spaces than the script, and went in the one place that fits.` else nil }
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
			error(`Change {i} ({tostring(spec.action)}): {string.gsub(Util.why(result), "%.$", "")}. Nothing was changed.`, 0)
		end
		table.insert(out, { action = spec.action, path = result })
	end
	return { changes = out }
end

function tool.undo_redo(args) -- replies: everything from the last answers of this chat. marks: the names of all answers in this chat. Without them, the last steps
	local redo = args.action == "redo"
	local able = if redo then ChangeHistoryService.GetCanRedo else ChangeHistoryService.GetCanUndo
	local most = if args.replies then 300 else args.steps or 1
	local done: { string }, stopped = {}, nil :: string?
	local seen, count = {} :: { [string]: boolean }, 0
	while #done < most do
		local can, name = (able :: any)(ChangeHistoryService)
		if not can then
			stopped = if redo then "There is nothing more to redo." else "There is nothing more to undo."
			break
		end
		local from = ours(name)
		if not from and not args.also_theirs then
			stopped = `The next step, "{name}", isn't from Roshift. The person probably made it themselves, so it was left alone. Ask before you undo it, then use also_theirs.`
			break
		elseif args.replies and from then
			if not table.find(args.marks, from) then
				stopped = if #done == 0 then "The last step is from another chat with Roshift. It was left alone. Ask before you undo it, then use steps." else nil
				break
			elseif from ~= args.mark and not seen[from] then
				if count == args.replies then
					break -- everything from those answers is done
				end
				seen[from], count = true, count + 1
			end
		end
		if redo then
			ChangeHistoryService:Redo()
		else
			ChangeHistoryService:Undo()
		end
		local after, left = (able :: any)(ChangeHistoryService)
		if after and left == name and string.find(tostring(name), "^Roshift %S+ %d+ ") then
			stopped = "Studio didn't go back any further."
			break
		end
		table.insert(done, if from then (string.gsub(string.gsub(name, "^Roshift%s*%S*%s*%d*%s*", ""), "_", " ")) else tostring(name))
	end
	if #done == 0 and not stopped then
		stopped = "Those answers didn't change anything that can be undone here."
	end
	return { done = if redo then "redo" else "undo", steps = #done, changes = done, stopped = stopped }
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

local function camera(): any -- may pictures be taken, and can they be taken right now? Says in words why not
	local found, service = pcall(game.GetService, game, "StudioCaptureService" :: any)
	if not found or not service then
		error("This version of Roblox Studio can't give pictures to plugins yet. Update Studio and try again.", 0)
	end
	local capturer = service :: any
	if not capturer:RequestScreenshotPermissionAsync() then
		error("Screenshots aren't allowed yet. Studio asks for permission the first time: press Allow, or turn it on in Studio Settings.", 0)
	end
	local limit = os.clock() + 3
	while true do
		local ok, can = pcall(function()
			return capturer:CanCaptureScreenshot()
		end)
		if not ok or can then -- an older Studio doesn't have this question yet, so it's simply tried
			return capturer
		elseif os.clock() > limit then
			error(if Util.dataModel() == "Edit"
				then "Studio can't take a picture of the place right now. Its 3D view has to be the tab in front, not a script, and no playtest may be running over it."
				else "Studio can't take a picture of the playtest right now. The window of the game has to be in front.", 0)
		end
		task.wait(.2)
	end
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
local function bounds(inst: Instance): (CFrame, Vector3) -- the box around a thing, or around everything in a folder
	if inst:IsA("BasePart") then
		return inst.CFrame, inst.Size
	elseif inst:IsA("Model") and inst ~= workspace then
		return inst:GetBoundingBox()
	end
	local low: Vector3, high: Vector3 = Vector3.new(math.huge, math.huge, math.huge), Vector3.new(-math.huge, -math.huge, -math.huge)
	for _, part in inst:GetDescendants() do
		if part:IsA("BasePart") and not part:IsA("Terrain") then
			local c, h = part.CFrame, part.Size / 2
			local reach: Vector3 = Vector3.new(
				math.abs(c.RightVector.X) * h.X + math.abs(c.UpVector.X) * h.Y + math.abs(c.LookVector.X) * h.Z,
				math.abs(c.RightVector.Y) * h.X + math.abs(c.UpVector.Y) * h.Y + math.abs(c.LookVector.Y) * h.Z,
				math.abs(c.RightVector.Z) * h.X + math.abs(c.UpVector.Z) * h.Y + math.abs(c.LookVector.Z) * h.Z
			)
			low, high = low:Min(c.Position - reach) :: Vector3, high:Max(c.Position + reach) :: Vector3
		end
	end
	if low.X > high.X then
		error(`{Util.path(inst)} has no parts to look at.`, 0)
	end
	return CFrame.new((low + high) / 2), high - low
end
local ANGLES: { [string]: Vector3 } = { -- which side the camera stands on. The front of a model looks to -z
	corner = Vector3.new(.8, .5, -1), ["back corner"] = Vector3.new(-.8, .5, 1), front = Vector3.new(0, .08, -1), back = Vector3.new(0, .08, 1),
	left = Vector3.new(-1, .08, 0), right = Vector3.new(1, .08, 0), top = Vector3.new(0, 1, -.01), low = Vector3.new(.7, .06, -1),
}
local function aim(args: Args): (() -> (), string?) -- moves the camera for a picture and gives back a way to undo it
	if not args.camera_position and not args.target and not args.look_at then
		return function() end, nil
	end
	local camera, note = workspace.CurrentCamera, nil :: string?
	local kind, frame = camera.CameraType, camera.CFrame
	local view: CFrame
	if args.target and not args.camera_position then
		local inst = Util.need(args.target)
		local box, size = bounds(inst)
		local side = ANGLES[args.angle or "corner"]
		if not side then
			error("angle must be corner, back corner, front, back, left, right, top or low.", 0)
		end
		local turn = if inst:IsA("PVInstance") and inst ~= workspace then inst:GetPivot().Rotation else CFrame.identity
		local _, yaw = turn:ToOrientation()
		local way = CFrame.Angles(0, yaw, 0):VectorToWorldSpace(side.Unit)
		local sight: Vector2 = camera.ViewportSize
		local half = math.rad(camera.FieldOfView) / 2
		half = math.min(half, math.atan(math.tan(half) * math.max(.2, sight.X / math.max(1, sight.Y))))
		local from = box.Position + way * math.max(2, size.Magnitude / 2 / math.sin(half) * 1.02)
		view = CFrame.lookAt(from, box.Position)
		local skip = RaycastParams.new()
		skip.FilterType, skip.FilterDescendantsInstances = Enum.RaycastFilterType.Exclude, { inst }
		local hit = workspace:Raycast(box.Position, from - box.Position, skip)
		if hit then
			note = `{Util.path(hit.Instance)} is between the camera and it. Try another angle.`
		end
	else
		local from = if args.camera_position then Util.vec(args.camera_position) else frame.Position
		view = CFrame.lookAt(from, if args.look_at then Util.vec(args.look_at) elseif args.target then bounds(Util.need(args.target)).Position else from + frame.LookVector)
	end
	camera.CameraType = Enum.CameraType.Scriptable
	camera.CFrame = view
	task.wait(.3) -- lets the new view load
	return function()
		camera.CameraType, camera.CFrame = kind, frame
	end, note
end
local function picture(args: Args): Args
	return { Format = Enum.StudioCaptureScreenshotFormat.PNG, UICaptureMode = if args.hide_ui then Enum.UICaptureMode.None else Enum.UICaptureMode.All }
end
function tool.screen_capture(args)
	local back, note = aim(args)
	local ok, shot
	for round = 1, 2 do -- one that failed by chance gets a second try
		ok, shot = pcall(function()
			return shrink(finish(camera():CaptureScreenshot(picture(args))), args.width or 1280)
		end)
		if ok or string.find(tostring(shot), "allowed yet", 1, true) then
			break
		end
		task.wait(.4)
	end
	back()
	if not ok then
		error(shot, 0)
	end
	return { png = Util.base64(shot:GetBuffer()), width = shot.Resolution.X, height = shot.Resolution.Y, data_model = Util.dataModel(), note = note }
end
local function record(args: Args, call: string, go: (() -> ())?): Args -- plugins can't read Roblox's own video files, so this sends the frames and the server joins them. go: what has to start when the camera is ready
	local fps, seconds = math.clamp(args.fps or 5, 1, 10), math.clamp(args.seconds or 4, .5, 15)
	local service = camera() -- asked once, before anything moves
	local back = aim(args)
	local busy, sent, lost, trouble = 0, 0, 0, nil :: string?
	local started = os.clock()
	local function take(at: number) -- each picture is made small and sent off while the next ones are taken, so they don't pile up
		local good, shot = pcall(service.CaptureScreenshot, service, picture(args))
		if not good then
			lost += 1
			trouble = Util.why(shot)
			return
		end
		busy += 1
		task.spawn(function()
			local ok, why = pcall(function()
				local small = shrink(finish(shot), args.width or 640)
				Link.post("/plugin/part", { call = call, at = at, png = Util.base64(small:GetBuffer()) })
			end)
			busy -= 1
			if ok then
				sent += 1
			else
				lost += 1
				trouble = Util.why(why)
			end
		end)
	end
	local ok, why = pcall(function()
		if go then
			go()
		end
		for i = 0, math.floor(fps * seconds) - 1 do
			local late = started + i / fps - os.clock()
			if late > 0 then
				task.wait(late)
			elseif late < -1.5 / fps then
				continue -- this computer is slower than that, so some pictures are left out and the time stays right
			end
			if sent == 0 and lost >= 3 then
				break -- it won't get better
			end
			if busy < 6 then
				take(os.clock() - started)
			end
		end
	end)
	local took, limit = os.clock() - started, os.clock() + 20
	while busy > 0 and os.clock() < limit do -- the camera stays until the last picture is really taken
		task.wait()
	end
	back()
	if not ok then
		error(why, 0)
	elseif sent == 0 then
		error(`Nothing could be recorded. {trouble or "Studio gave no picture back. Make sure its window is open and not minimized."}`, 0)
	end
	return { frames = sent, seconds = took, lost = if lost > 0 then lost else nil }
end
function tool.screen_record(args, call)
	return record(args, call)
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
local function publish(object: any, kind: Enum.AssetType, name: string): (string?, string?) -- the address, or why not
	local ok, content = pcall(function()
		return AssetService:CreatePlatformContentAsync(object, kind, { Name = name, Description = "Made with Roshift" })
	end)
	if ok and content then
		return content.Uri :: string, nil
	end
	if type(content) == "table" and (content :: any).Reason == "SettingOff" then
		return nil, "Uploading is off in Studio. Turn on Studio Settings > Allow Local Plugins To Create Assets, then try again."
	end
	-- the older way, for Studio versions that don't have the new method yet
	local good, result, id = pcall(function(): ...any
		return AssetService:CreateAssetAsync(object, kind, { Name = name, Description = "Made with Roshift" })
	end)
	if good and result == Enum.CreateAssetResult.Success then
		return "rbxassetid://" .. tostring(id), nil
	end
	return nil, `Roblox didn't accept the upload: {Util.why(if type(content) == "table" then content elseif good then tostring(result) else result)}`
end
function Tools.publish(object: any, kind: Enum.AssetType, name: string): string
	local why = ""
	for try = 1, 4 do
		local uri, problem = publish(object, kind, name)
		if uri then
			return uri
		end
		why = problem or ""
		local busy = string.lower(why)
		if not (string.find(busy, "ratelimit") or string.find(busy, "rate limit") or string.find(busy, "too many") or string.find(busy, "429") or string.find(busy, "timed out") or string.find(busy, "timeout") or string.find(busy, "try again later")) then
			break
		end
		if try < 4 then
			say("Roblox wants a short break")
			task.wait(try * 4)
		end
	end
	error(why, 0)
end

local SHAPES = { block = "Part", ball = "Part", cylinder = "Part", wedge = "WedgePart", corner = "CornerWedgePart" }
local MOST_PARTS = 4000
local function places(spec: Args, i: number): { CFrame } -- where a part and its copies go
	local first, list = Util.cframe({ position = spec.position, rotation = spec.rotation }), {}
	local again = spec["repeat"] :: Args?
	if again and (tonumber(again.count) or 1) < 2 then
		again = nil
	end
	if again then
		local step, turn = if again.step then Util.vec(again.step) else Vector3.zero, math.rad(again.turn or 0)
		if step == Vector3.zero and turn == 0 then
			error(`Part {i}: repeat needs step or turn, or the copies are all in the same spot.`, 0)
		end
		for n = 0, math.clamp(math.floor(again.count or 1), 1, 200) - 1 do
			table.insert(list, CFrame.Angles(0, turn * n, 0) * CFrame.new(step * n) * first)
		end
	else
		table.insert(list, first)
	end
	for axis in string.gmatch(spec.mirror or "", "[xz]") do
		if spec.shape == "corner" then
			error(`Part {i}: corner shapes can't be mirrored. Send the other side as its own part.`, 0)
		end
		for _, at in table.clone(list) do
			local x, y, z, a, b, c, d, e, f, g, h, k = at:GetComponents()
			-- every other shape looks the same with its own left and right swapped, so this is a true mirror image
			local other = if axis == "x" then CFrame.new(-x, y, z, a, -b, -c, -d, e, f, -g, h, k) else CFrame.new(x, y, -z, -a, b, c, -d, e, f, g, -h, -k)
			local up, look, right = other.UpVector:Dot(at.UpVector), other.LookVector:Dot(at.LookVector), other.RightVector:Dot(at.RightVector)
			local same = if spec.shape == "wedge" then up > .9999 and look > .9999 else math.min(math.abs(up), math.abs(look), math.abs(right)) > .9999
			if not same or (other.Position - at.Position).Magnitude > .01 then -- one right on the middle line is its own mirror image
				table.insert(list, other)
			end
		end
	end
	return list
end
local function build(name: string, parts: { Args }): Model
	local model = Instance.new("Model")
	model.Name = name
	local biggest: BasePart?, volume, total = nil, 0, 0
	local groups: { [string]: Model } = {}
	for i, spec in parts do
		local class = SHAPES[spec.shape or "block"]
		if not class then
			error(`Part {i}: shape must be block, ball, cylinder, wedge or corner.`, 0)
		end
		local home = model
		if spec.group and spec.group ~= "" then
			home = groups[spec.group]
			if not home then
				home = Instance.new("Model")
				home.Name, home.Parent = spec.group, model
				groups[spec.group] = home
			end
		end
		local all = places(spec, i)
		total += #all
		if total > MOST_PARTS then
			error(`That is more than {MOST_PARTS} parts. Build it in pieces, or use fewer copies.`, 0)
		end
		for n, at in all do
			local part = Instance.new(class :: any) :: BasePart
			if spec.shape == "ball" or spec.shape == "cylinder" then
				(part :: Part).Shape = if spec.shape == "ball" then Enum.PartType.Ball else Enum.PartType.Cylinder
			end
			part.Name = (spec.name or "Part") .. (if n > 1 then " " .. n else "")
			part.Anchored = spec.anchored ~= false
			part.CanCollide = spec.can_collide ~= false
			part.TopSurface, part.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
			part.Size = Util.vec(spec.size)
			part.CFrame = at
			if spec.color then
				part.Color = Util.color(spec.color)
			end
			if spec.material then
				part.Material = Util.unpack(spec.material, Enum.Material.Plastic)
			end
			part.Transparency, part.Reflectance = spec.transparency or 0, spec.reflectance or 0
			if spec.light then
				local light = Instance.new(if spec.light.kind == "spot" then "SpotLight" else "PointLight") :: any
				light.Color = if spec.light.color then Util.color(spec.light.color) else part.Color
				light.Brightness, light.Range = spec.light.brightness or 1, spec.light.range or 12
				light.Parent = part
			end
			part.Parent = home
			local size = part.Size.X * part.Size.Y * part.Size.Z
			if size > volume then
				biggest, volume = part, size
			end
		end
	end
	if biggest then -- position means the middle of the ground under it, so that is where its pivot goes
		biggest.PivotOffset = biggest.CFrame:Inverse()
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

---- looking for building mistakes. Each note says what is wrong and where, so the AI can fix it ----
local function few(list: { Instance }): string
	local names = {}
	for i = 1, math.min(#list, 6) do
		table.insert(names, Util.path(list[i]))
	end
	return table.concat(names, ", ") .. (if #list > 6 then ` and {#list - 6} more` else "")
end
local AXIS = { Vector3.new(1, 0, 0), Vector3.new(0, 1, 0), Vector3.new(0, 0, 1) }
local function sameSpot(a: BasePart, b: BasePart): boolean -- two faces in one spot that look the same way flicker
	if a.Transparency >= 1 or b.Transparency >= 1 or (a.Color == b.Color and a.Material == b.Material) then
		return false
	end
	local rel, ha, hb = a.CFrame:ToObjectSpace(b.CFrame), a.Size / 2, b.Size / 2
	local x, y, z = rel.XVector, rel.YVector, rel.ZVector
	local axes = { "X", "Y", "Z" }
	local size: { number }, at = {}, {}
	for i, axis in axes do
		local p, q, r = math.abs((x :: any)[axis]), math.abs((y :: any)[axis]), math.abs((z :: any)[axis])
		if math.max(p, q, r) < .9999 then
			return false -- not in line with each other
		end
		size[i], at[i] = p * hb.X + q * hb.Y + r * hb.Z, (rel.Position :: any)[axis]
	end
	for i, axis in axes do
		for _, side in { 1, -1 } do
			if math.abs(at[i] + side * size[i] - side * (ha :: any)[axis]) < .004 then
				local out = a.CFrame:VectorToWorldSpace(AXIS[i] * side)
				local covers = out.Y > -.9 -- the underside is never seen
				for j, other in axes do
					if j ~= i then
						local wide = math.min((ha :: any)[other], at[j] + size[j]) - math.max(-(ha :: any)[other], at[j] - size[j])
						covers = covers and wide > .08
					end
				end
				if covers then
					return true
				end
			end
		end
	end
	return false
end
local function review(root: Instance, whole: boolean): { string }
	local parts: { BasePart }, notes = {}, {}
	for _, inst in { root, table.unpack(root:GetDescendants()) } do
		if inst:IsA("BasePart") and not inst:IsA("Terrain") then
			table.insert(parts, inst)
		end
	end
	if #parts == 0 then
		return { "It has no parts." }
	elseif #parts > 2500 then
		return { `It has {#parts} parts, too many to check at once. Check the models inside it one by one.` }
	end
	local near = OverlapParams.new()
	near.FilterType, near.FilterDescendantsInstances = Enum.RaycastFilterType.Include, { root }
	near.MaxParts = 0
	local index: { [Instance]: number }, team, touching, flicker = {}, {}, {}, {} :: { string }
	local low = math.huge
	local bottoms = {}
	for i, part in parts do
		index[part], team[i] = i, i
		local c, h = part.CFrame, part.Size / 2
		bottoms[i] = c.Position.Y - math.abs(c.RightVector.Y) * h.X - math.abs(c.UpVector.Y) * h.Y - math.abs(c.LookVector.Y) * h.Z
		low = math.min(low, bottoms[i])
	end
	local function top(i: number): number
		while team[i] ~= i do
			team[i] = team[team[i]]
			i = team[i]
		end
		return i
	end
	local flickers = 0
	for i, part in parts do
		for _, other in workspace:GetPartBoundsInBox(part.CFrame, part.Size + Vector3.one * .12, near) do
			local j = index[other]
			if j and j ~= i then
				touching[i] = true
				team[top(i)] = top(j)
				if j > i and part.ClassName == "Part" and other.ClassName == "Part" and (part :: Part).Shape == Enum.PartType.Block and (other :: Part).Shape == Enum.PartType.Block and sameSpot(part, other) then
					flickers += 1
					if flickers <= 5 then
						table.insert(flicker, `{Util.path(part)} with {Util.path(other)}`)
					end
				end
			end
		end
	end
	local size: { [number]: number }, main = {}, 1
	for i in parts do
		local t = top(i)
		size[t] = (size[t] or 0) + 1
		if size[t] > (size[main] or 0) then
			main = t
		end
	end
	local floor: { [number]: boolean } = {}
	for i in parts do
		if bottoms[i] < low + .3 then
			floor[top(i)] = true
		end
	end
	local floating, falling, plain, colors, count = {}, {}, {}, {}, 0
	for i, part in parts do
		if top(i) ~= main and not floor[top(i)] then
			table.insert(floating, part)
		end
		if not part.Anchored and #part:GetConnectedParts(true) <= 1 then
			table.insert(falling, part)
		end
		if part.Color == Color3.fromRGB(163, 162, 165) and part.Material == Enum.Material.Plastic and part.Transparency < 1 then
			table.insert(plain, part)
		end
		local key = part.Color:ToHex()
		if not colors[key] then
			colors[key] = true
			count += 1
		end
	end
	if #floating > 0 then
		table.insert(notes, `Floating, touching nothing else: {few(floating :: any)}. Move them so they touch what holds them.`)
	end
	if flickers > 0 then
		table.insert(notes, `Will flicker, because two faces are in the same spot: {table.concat(flicker, "; ")}{if flickers > 5 then ` and {flickers - 5} more` else ""}. Move one out by 0.05, or make it a little bigger or smaller.`)
	end
	if #falling > 0 then
		table.insert(notes, `Will fall over when the game starts, not anchored or welded: {few(falling :: any)}.`)
	end
	if #plain > 0 then
		table.insert(notes, `Still plain grey plastic: {few(plain :: any)}. Give them a colour and a material.`)
	end
	if whole and #parts >= 6 and count < 3 then
		table.insert(notes, `Only {count} colour{if count == 1 then "" else "s"}. Three to five that fit together look better: a main one, a darker one for the base and edges, and a bright one for small details.`)
	end
	if whole and #parts < 15 then
		table.insert(notes, `Only {#parts} parts, which looks simple. If it isn't meant to be tiny, add edges, trims, frames, handles, bolts and other small things people would expect.`)
	end
	return notes
end
function tool.check_model(args)
	local root = Util.need(args.path)
	local _, size = bounds(root)
	local parts = 0
	for _, inst in { root, table.unpack(root:GetDescendants()) } do
		if inst:IsA("BasePart") then
			parts += 1
		end
	end
	local notes = review(root, false)
	return { path = Util.path(root), parts = parts, size = Util.pack(size), problems = notes, ok = #notes == 0 }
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
	local path, count = put(model, args), 0
	for _, inst in model:GetDescendants() do
		if inst:IsA("BasePart") then
			count += 1
		end
	end
	local ok, notes = pcall(review, model, args.parts ~= nil)
	return { path = path, parts = count, size = Util.pack(model:GetExtentsSize()), notes = if ok and #notes > 0 then notes else nil }
end
function tool.generate_mesh(args, _, begin)
	local inputs: Args = { TextPrompt = args.prompt, GenerateTextures = args.textures ~= false, MaxTriangles = args.max_triangles }
	if args.size then
		inputs.Size = Util.vec(args.size)
	end
	local model = GenerationService:GenerateModelAsync(inputs, { PredefinedSchema = "Body1" }) :: any
	model.Name = args.name or "Mesh"
	begin()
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

-- Plays an animation in the place you build in, on a character that is only there while it plays
local function dummy(kind: string): (Model, BasePart, Animator)
	local rig = Players:CreateHumanoidModelFromDescriptionAsync(Instance.new("HumanoidDescription"), if kind == "R6" then Enum.HumanoidRigType.R6 else Enum.HumanoidRigType.R15)
	rig.Name, rig.Archivable = "Roshift Preview", false
	for _, part in rig:GetDescendants() do
		if part:IsA("BasePart") then
			part.Color = Color3.fromHex(if part.Name == "Head" or string.find(part.Name, "Hand") or string.find(part.Name, "LowerArm") or string.find(part.Name, " Arm") then "#f0c39a" elseif string.find(part.Name, "Leg") or part.Name == "LowerTorso" then "#454c5e" elseif string.find(part.Name, "Foot") then "#f4f5f7" else "#3f7df0")
		end
	end
	local root = rig:FindFirstChild("HumanoidRootPart") :: BasePart
	root.Anchored = true
	local humanoid = rig:FindFirstChildOfClass("Humanoid") :: Humanoid
	local animator = humanoid:FindFirstChildOfClass("Animator") or Instance.new("Animator")
	animator.Parent = humanoid
	return rig, root, animator :: Animator
end
local playing = 0
local function preview(clip: KeyframeSequence, seconds: number, kind: string): number
	playing += 1
	local mine = playing
	local rig, _, animator = dummy(kind)
	local eye = workspace.CurrentCamera.CFrame
	local flat = eye.LookVector * Vector3.new(1, 0, 1)
	flat = if flat.Magnitude > .05 then flat.Unit else Vector3.new(0, 0, -1)
	local spot = eye.Position + flat * 14
	local down = workspace:Raycast(spot + Vector3.new(0, 20, 0), Vector3.new(0, -300, 0))
	local ground = if down then down.Position else Vector3.new(spot.X, math.max(0, eye.Position.Y - 8), spot.Z)
	rig.Parent = workspace.CurrentCamera -- nothing in here is saved with the place
	rig:PivotTo(CFrame.lookAt(ground + Vector3.new(0, 3, 0), ground + Vector3.new(0, 3, 0) - flat) * CFrame.Angles(0, math.rad(35), 0))
	local try = Instance.new("Animation")
	try.AnimationId = AnimationClipProvider:RegisterAnimationClip(clip) -- an id that only works here, so it plays before it is uploaded
	local track = animator:LoadAnimation(try)
	track.Looped = true
	track:Play(0)
	task.spawn(function()
		local since = os.clock()
		while mine == playing and rig.Parent and os.clock() - since < seconds do
			animator:StepAnimations(task.wait())
		end
		track:Stop(0)
		rig:Destroy()
	end)
	return seconds
end

local function animation(args: Args): (KeyframeSequence, Args)
	local clip, info = Motion.build(args)
	local kind = Motion.rig(args)
	local home = Util.folder("Roshift Animations", ServerStorage)
	local old = home:FindFirstChild(clip.Name)
	if old and args.replace then
		old:Destroy()
	end
	clip.Parent = home
	local out: Args = { path = Util.path(clip), rig = kind, keyframes = info.keyframes, seconds = info.seconds, looped = clip.Loop, priority = clip.Priority.Name }
	if args.play then
		local ok, why = pcall(preview, clip, 25, kind)
		out.preview = if ok then "It plays in Studio now, on a character in front of the camera, for 25 seconds. Look at it with screen_record." else "It couldn't be played in Studio: " .. Util.why(why)
	end
	if args.publish then
		local ok, id = pcall(Tools.publish, clip, Enum.AssetType.Animation, clip.Name)
		if ok then
			id = "rbxassetid://" .. (string.match(id, "%d+") or id)
			out.animation_id = id
			local folder = Util.folder("Animations", ReplicatedStorage)
			local ready = folder:FindFirstChild(clip.Name) or Instance.new("Animation")
			if ready:IsA("Animation") then
				ready.Name, ready.AnimationId, ready.Parent = clip.Name, id, folder
				out.animation = Util.path(ready)
			end
		elseif args.replace then -- it is in the place already, so say what is left to do
			out.not_uploaded = Util.why(id)
		else
			error(id, 0)
		end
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
	local kind = if args.rig == "R6" then "R6" else "R15"
	local rig = Players:CreateHumanoidModelFromDescriptionAsync(look, if kind == "R6" then Enum.HumanoidRigType.R6 else Enum.HumanoidRigType.R15)
	rig.Name = args.name or "Avatar"
	return { path = put(rig, args), rig = kind }
end

---------------------------------------------------------------- assets
-- Sounds from the Creator Store, the same ones as in Studio's Toolbox under Audio
local function look(search: Args, limit: number): ({ Args }, string?)
	local ask, out, seen = Instance.new("AudioSearchParams"), {}, {}
	ask.SearchKeyword = search.query
	ask.AudioSubType = if search.kind == "music" then Enum.AudioSubType.Music else Enum.AudioSubType.SoundEffect -- without this Roblox only looks for music
	if search.shortest then
		ask.MinDuration = math.floor(search.shortest)
	end
	if search.longest then
		ask.MaxDuration = math.max(1, math.ceil(search.longest))
	end
	local pages: any, why: any = nil, nil
	for try = 1, 3 do -- Roblox only allows a few searches at a time
		local ok, got = pcall(AssetService.SearchAudioAsync, AssetService, ask)
		if ok then
			pages, why = got, nil
			break
		end
		why = Util.why(got)
		if not string.find(why, "429") then
			break
		end
		task.wait(try * 2)
	end
	if not pages then
		return out, if string.find(why, "got null") then "Roblox filtered these words. Use other words." elseif string.find(why, "429") then "Roblox wants a break from searching. Try this one again in a minute." else why
	end
	for _ = 1, 3 do
		for _, item in pages:GetCurrentPage() :: { any } do
			local id = tonumber(item.Id)
			if id and not seen[id] and #out < limit then
				seen[id] = true
				table.insert(out, { id = id, name = item.Title, by = item.Artist, seconds = item.Duration, about = if type(item.Tags) == "table" and #item.Tags > 0 then table.concat(item.Tags, ", ", 1, math.min(#item.Tags, 6)) else nil })
			end
		end
		if #out >= limit or pages.IsFinished or not pcall(pages.AdvanceToNextPageAsync, pages) then
			break
		end
	end
	return out, if #out == 0 then "Nothing found. Use one or two plain words." else nil
end
function tool.find_sounds(args)
	local found = {}
	for i, search in args.searches do
		if i > 1 then
			task.wait(0.4)
		end
		local sounds, note = look(search, math.clamp(args.limit or 8, 1, 20))
		table.insert(found, { query = search.query, kind = search.kind or "effect", sounds = if #sounds > 0 then sounds else nil, note = note })
	end
	return { found = found }
end

local function group(name: string): SoundGroup
	local have = SoundService:FindFirstChild(name)
	if have and have:IsA("SoundGroup") then
		return have
	end
	local made = Instance.new("SoundGroup")
	made.Name = name
	made.Parent = SoundService
	return made
end
function tool.add_sounds(args, _, begin)
	local added, failed, ready = {}, {}, {}
	local waiting = 0
	for i, want in args.sounds do -- all at the same time, each one is really loaded first
		waiting += 1
		task.spawn(function()
			local ok, why = pcall(function()
				local about: any = nil
				local known = pcall(function()
					about = MarketplaceService:GetProductInfoAsync(want.id, Enum.InfoType.Asset)
				end)
				if known and about.AssetTypeId ~= Enum.AssetType.Audio.Value then
					error("This id isn't a sound.", 0)
				end
				local sound = Instance.new("Sound")
				sound.SoundId = "rbxassetid://" .. want.id
				local state = Enum.AssetFetchStatus.None
				ContentProvider:PreloadAsync({ sound }, function(_, status)
					state = status
				end)
				local till = os.clock() + 8
				while sound.TimeLength == 0 and state ~= Enum.AssetFetchStatus.Failure and os.clock() < till do
					task.wait(0.1)
				end
				if sound.TimeLength == 0 then
					sound:Destroy()
					error("It doesn't play in this game. Pick another one from the search.", 0)
				end
				ready[i] = { sound = sound, title = known and about.Name or nil }
			end)
			if not ok then
				failed[i] = Util.why(why)
			end
			waiting -= 1
		end)
	end
	local till = os.clock() + 45
	while waiting > 0 and os.clock() < till do
		task.wait(0.1)
	end
	local bad = {}
	begin()
	for i, want in args.sounds do
		local got = ready[i]
		local ok, why = false, failed[i] or "Roblox didn't answer in time. Try this one again."
		if got then
			ok, why = pcall(function()
				local sound: Sound = got.sound
				local parent = if want.parent then Util.need(want.parent) else SoundService
				sound.Name = want.name
				sound.Volume = want.volume or 0.5
				sound.Looped = want.looped == true
				if want.speed then
					sound.PlaybackSpeed = want.speed
				end
				if want.distance then
					sound.RollOffMode = Enum.RollOffMode.InverseTapered
					sound.RollOffMaxDistance = want.distance
				end
				if want.group then
					sound.SoundGroup = group(want.group)
				end
				local old = parent:FindFirstChild(want.name)
				if old and old:IsA("Sound") then -- sent again means: use this one instead
					old.Parent = nil
				end
				sound.Parent = parent
				table.insert(added, { path = Util.path(sound), title = got.title, seconds = math.round(sound.TimeLength * 100) / 100, sound_id = sound.SoundId })
			end)
		end
		if not ok then
			table.insert(bad, { name = want.name, id = want.id, error = Util.why(why) })
		end
	end
	if #added == 0 then
		error(`None of the sounds worked. {bad[1].name}: {bad[1].error}`, 0)
	end
	return { added = added, failed = if #bad > 0 then bad else nil }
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
		Util.breathe()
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

local function meshOf(item: Args): any -- the shape that the server holds, as something Studio can change
	local mesh = AssetService:CreateEditableMesh()
	if not mesh then
		error("Studio is out of memory for meshes. Restart Studio and try again.", 0)
	end
	local whole: any = nil -- a small shape comes in one go. A model has many of them, and Studio may only ask so often in a minute
	if item.vertices + item.triangles <= 9000 then
		local all = Link.post("/plugin/blob", { blob = item.blob, list = "all" }).data
		whole = if type(all) == "table" and all.v then all else nil
	end
	local function each(list: string, count: number, visit: ({ number }) -> ())
		if whole and whole[list] and #whole[list] >= count then
			for i = 1, count do
				visit(whole[list][i])
				if i % 64 == 0 then
					Util.breathe()
				end
			end
			return
		end
		local at = 0
		while at < count do
			local rows = Link.post("/plugin/blob", { blob = item.blob, list = list, from = at, count = 8000 }).data
			if #rows == 0 then
				error("The model didn't arrive in one piece. Send it again.", 0)
			end
			for _, row in rows do
				visit(row)
				at += 1
				if at % 64 == 0 then
					Util.breathe()
				end
			end
		end
	end
	local ids, faces, normals = {}, {}, {}
	each("v", item.vertices, function(v)
		table.insert(ids, mesh:AddVertex(Vector3.new(v[1], v[2], v[3])))
	end)
	each("f", item.triangles, function(f)
		table.insert(faces, mesh:AddTriangle(ids[f[1]], ids[f[2]], ids[f[3]]))
	end)
	if (item.normals or 0) > 0 then -- keeps sharp edges sharp and round shapes smooth. Without it the shape is still right
		pcall(function()
			each("n", item.normals, function(n)
				local made: number = (mesh :: any):AddNormal(Vector3.new(n[1], n[2], n[3]))
				table.insert(normals, made)
			end)
			local i = 0
			each("fn", item.triangles, function(f)
				i += 1;
				(mesh :: any):SetFaceNormals(faces[i], { normals[f[1]], normals[f[2]], normals[f[3]] })
			end)
		end)
	end
	if (item.spots or 0) > 0 then -- where each corner lies on the picture
		local spots, i = {}, 0
		each("uv", item.spots, function(uv)
			table.insert(spots, (mesh :: any):AddUV(Vector2.new(uv[1], uv[2])))
		end)
		each("fuv", item.triangles, function(f)
			i += 1;
			(mesh :: any):SetFaceUVs(faces[i], { spots[f[1]], spots[f[2]], spots[f[3]] })
		end)
	end
	if item.bones then -- skin that bends. Every point follows up to four bones
		local made: { number } = {}
		for i, bone in item.bones do
			made[i] = (mesh :: any):AddBone({ Name = bone.name, ParentId = made[bone.up], CFrame = bone.at, Virtual = false })
		end
		local i = 0
		each("w", item.vertices, function(row)
			i += 1
			local who, much = {}, {}
			for k = 1, #row, 2 do
				table.insert(who, made[item.slots[row[k]]])
				table.insert(much, row[k + 1])
			end
			(mesh :: any):SetVertexBones(ids[i], who);
			(mesh :: any):SetVertexBoneWeights(ids[i], much)
		end)
	end
	return mesh
end
function tool.upload_mesh(args) -- only uploads it. import_vfx builds with the address
	local ok, uri = pcall(function()
		return Tools.publish(meshOf(args), Enum.AssetType.Mesh, args.name)
	end)
	return if ok then { uri = uri } else { error = Util.why(uri) }
end
local function meshFrom(item: Args, here: string?): (MeshPart, string?) -- here: why it can't be uploaded, if that is already known
	local mesh = meshOf(item)
	local ok, uri = false, here :: any
	if not here then
		ok, uri = pcall(Tools.publish, mesh, Enum.AssetType.Mesh, item.name)
	end
	-- big things like houses get exact collisions, so doors and rooms are really open
	local big = item.size and math.max(item.size[1], item.size[3]) >= 9 and item.size[2] >= 7
	local options = { CollisionFidelity = if big then Enum.CollisionFidelity.PreciseConvexDecomposition else Enum.CollisionFidelity.Default }
	local part: MeshPart
	if ok then
		for round = 1, 5 do -- what was uploaded a second ago isn't always there yet
			local there, made = pcall(AssetService.CreateMeshPartAsync, AssetService, Content.fromUri(uri), options)
			if there then
				part = made
				break
			elseif round == 5 then -- it's safe in the account, only slow to show up
				error(`{item.name} was uploaded, but Roblox doesn't give it back yet: {Util.why(made)} Send the model again in a minute.`, 0)
			end
			task.wait(round)
		end
		pcall(function() -- Studio only has room for so many of them
			mesh:Destroy()
		end)
	else
		part = AssetService:CreateMeshPartAsync(Content.fromObject(mesh), options)
	end
	return part, if ok then nil else Util.why(uri)
end
local GONE = "Only here until Studio closes, because it couldn't be uploaded: "
local MAPS = { color = "ColorMap", normal = "NormalMap", rough = "RoughnessMap", metal = "MetalnessMap", glow = "EmissiveMask" }
local function skin(spec: Args, name: string, stuck: string?): ((MeshPart) -> (), { [string]: string }, string?) -- the pictures of one material, ready to go on every piece that has it
	local content, uris = {} :: { [string]: Content }, {}
	for map, blob in spec.maps do
		if blob.uri then
			content[map], uris[map] = Content.fromUri(blob.uri), blob.uri
			continue
		end
		local image = pixels(blob)
		local ok, uri = false, stuck :: any
		if not stuck then
			ok, uri = pcall(Tools.publish, image, Enum.AssetType.Image, string.sub(`{name} {map}`, 1, 50))
		end
		if ok then
			content[map], uris[map] = Content.fromUri(uri), uri
			pcall(function()
				image:Destroy()
			end)
		else
			stuck = stuck or Util.why(uri)
			content[map] = Content.fromObject(image)
		end
	end
	if not (content.normal or content.rough or content.metal or content.glow or spec.alpha) then -- one clean picture
		return function(part)
			(part :: any).TextureContent = content.color
			part.Material = Enum.Material.SmoothPlastic
		end, uris, stuck
	end
	local maps: { [string]: any } = {}
	for map, key in MAPS :: { [string]: string } do
		maps[key] = content[map]
	end
	local surface = (AssetService :: any):CreateSurfaceAppearanceAsync(maps)
	surface.Name = string.sub(name, 1, 50)
	if content.glow then
		pcall(function()
			surface.EmissiveStrength = spec.glow or 2
		end)
	end
	if spec.alpha then -- holes, like in a fence
		surface.AlphaMode = Enum.AlphaMode.Transparency
	end
	return function(part)
		surface:Clone().Parent = part
	end, uris, stuck
end
local function skinsFor(args: Args): ({ [string]: (MeshPart) -> () }, { [string]: any }, { string }, string?)
	local skins, saved, plain, stuck = {}, {}, {}, nil :: string?
	local names, done = {}, 0
	for name in args.textures or {} do
		table.insert(names, name)
	end
	table.sort(names)
	Util.pool(names, 2, function(name)
		local spec = args.textures[name]
		local ok, put_, uris, why = pcall(skin, spec, `{args.name} {name}`, stuck)
		if ok then
			skins[name], saved[name], stuck = put_, uris, stuck or why
		else -- the model still comes, in its colours
			table.insert(plain, `The texture {name} couldn't be made, so it has one colour: {Util.why(put_)}`)
		end
		done += 1
		say(`{args.name}: texture {done} of {#names}`)
	end)
	return skins, saved, plain, stuck
end
local function clothe(part: MeshPart, item: Args, skins: { [string]: (MeshPart) -> () })
	part.Name = item.name
	part.Size, part.CFrame = Util.vec(item.size):Max(Vector3.one * .001), CFrame.new(Util.vec(item.position))
	part.Color = Util.color(item.color)
	part.Material = Util.unpack(item.material, Enum.Material.SmoothPlastic)
	part.Transparency = item.transparency or 0
	if item.texture and skins[item.texture] then
		skins[item.texture](part)
	end
end
local function turned(at: { number }, turn: { { number } }?): CFrame
	if not turn then
		return CFrame.new(at[1], at[2], at[3])
	end
	local a, b, c = turn[1], turn[2], turn[3]
	return CFrame.new(at[1], at[2], at[3], a[1], a[2], a[3], b[1], b[2], b[3], c[1], c[2], c[3])
end
function tool.import_model(args, _, begin) -- a model from Blender: one mesh for each colour, and a model inside for each piece that moves
	local parent = if args.parent then Util.need(args.parent) else workspace
	local old = parent:FindFirstChild(args.name)
	if old and not (old:IsA("Model") and old:GetAttribute("Source") == "Blender") then
		old = nil -- something else with that name stays
	end
	local model, pieces, stuck = Instance.new("Model"), {} :: { [string]: Model }, nil :: string?
	model.Name = args.name
	model:SetAttribute("Source", "Blender")
	local skins, saved, plain
	skins, saved, plain, stuck = skinsFor(args)
	local came, done = {} :: { MeshPart }, 0
	Util.pool(args.meshes, 3, function(item: Args, i)
		local label = if item.part ~= "" then item.part else args.name
		local part, why = meshFrom({ name = string.sub(`{label} {item.name}`, 1, 50), blob = item.blob, vertices = item.vertices, triangles = item.triangles, normals = item.normals, spots = item.spots }, stuck)
		stuck = stuck or why
		clothe(part, item, skins)
		part.Anchored = true
		came[i] = part
		done += 1
		say(`{args.name}: {done} of {#args.meshes}`)
	end)
	for i, item in args.meshes do -- put together in the order they were made
		local part = came[i]
		local home = model
		if item.part ~= "" then
			home = pieces[item.part]
			if not home then
				home = Instance.new("Model")
				home.Name, home.Parent = item.part, model
				pieces[item.part] = home
			end
		end
		part.Parent = home
	end
	local names = {}
	for name, piece in pieces do -- each piece turns around its own middle until a script says otherwise
		local box = piece:GetBoundingBox()
		piece.WorldPivot = box
		table.insert(names, name)
	end
	for _, item in args.pivots or {} do -- unless Blender already knows where it turns
		local piece = pieces[item.part]
		if piece then
			piece.WorldPivot = CFrame.new(Util.vec(item.position))
			piece:SetAttribute("Axis", Util.vec(item.axis))
		end
	end
	local first = model:FindFirstChildWhichIsA("BasePart", true)
	for _, item in args.lights or {} do -- a light hangs on a point of the piece it belongs to
		local home = if item.part ~= "" and pieces[item.part] then pieces[item.part]:FindFirstChildWhichIsA("BasePart") else first
		if home then
			local spot, light = Instance.new("Attachment"), Instance.new("PointLight")
			spot.Name, spot.Parent = item.name, home
			spot.WorldPosition = Util.vec(item.position)
			light.Color, light.Range, light.Brightness, light.Shadows = Color3.new(item.color[1], item.color[2], item.color[3]), item.range, item.brightness, item.shadows == true
			light.Parent = spot
		end
	end
	for _, item in args.points or {} do -- named places, like Muzzle or Seat
		local home = if item.part ~= "" and pieces[item.part] then pieces[item.part]:FindFirstChildWhichIsA("BasePart") else first
		if home then
			local spot = Instance.new("Attachment")
			spot.Name, spot.Parent = item.name, home
			spot.CFrame = (home :: BasePart).CFrame:Inverse() * turned(item.position, item.turn)
		end
	end
	model.WorldPivot = CFrame.identity -- the middle of its bottom
	local at = if args.position then CFrame.new(Util.vec(args.position)) elseif old then (old :: Model):GetPivot() else CFrame.identity
	model:PivotTo(at)
	begin()
	if old then
		for name, value in old:GetAttributes() do
			model:SetAttribute(name, value)
		end
		for _, child in old:GetChildren() do -- scripts and prompts you added to the old one
			if not child:IsA("PVInstance") then
				child.Parent = model
			end
		end
		old.Parent = nil
	end
	model.Parent = parent
	local zero = at * Util.vec(args.zero or { 0, 0, 0 })
	if stuck then
		table.insert(plain, GONE .. (stuck :: string))
	end
	return { path = Util.path(model), meshes = #args.meshes, pieces = names, replaced = old ~= nil, lights = #(args.lights or {}), blender_zero = { zero.X, zero.Y, zero.Z }, textures = saved, notes = if #plain > 0 then plain else nil }
end

---- models with bones ----
local function folder(path: string): Instance -- like ReplicatedStorage.Rigs. Makes what isn't there yet
	local at: Instance? = nil
	for name in string.gmatch(path, "[^%.]+") do
		if not at then
			at = game:GetService(name :: any)
		else
			local kid: Instance? = at:FindFirstChild(name)
			if not kid then
				kid = Instance.new("Folder");
				(kid :: Instance).Name = name;
				(kid :: Instance).Parent = at
			end
			at = kid
		end
	end
	return at :: Instance
end
-- Solid pieces hang on Motor6Ds, skin has Bones. Both have the name of the bone, and with no animation the model looks as it was made
function tool.import_rig(args, _, begin)
	if args.parent then
		Util.need(args.parent) -- said before anything is uploaded
	end
	local body = args.body or "prop"
	local skins, saved, plain, stuck = skinsFor(args)
	local model = Instance.new("Model")
	model.Name = args.name
	model:SetAttribute("Source", "Blender")
	model:SetAttribute("Rig", args.kind)
	local low, high = Util.vec(args.low), Util.vec(args.high)
	local size = high - low

	local root = Instance.new("Part")
	root.Transparency, root.CanCollide, root.CanTouch, root.CanQuery = 1, false, false, false
	root.Name, root.Size, root.CFrame = "RootPart", Vector3.one * .2, CFrame.identity
	if body == "character" then
		root.Name = "HumanoidRootPart"
		root.Size = Vector3.new(math.clamp(size.X * .45, .5, 12), math.max(.5, size.Y * .45), math.clamp(size.Z * .45, .5, 12))
		root.CFrame = CFrame.new((low.X + high.X) / 2, low.Y + size.Y * .6, (low.Z + high.Z) / 2)
		root.CanCollide = true
	end
	root.Parent = model
	model.PrimaryPart = root

	local rest, up = {} :: { [string]: CFrame }, {} :: { [string]: string } -- where each bone is in the model, and what it hangs on
	for _, bone in args.bones do
		rest[bone.name], up[bone.name] = turned(bone.at, bone.turn), bone.parent
	end
	local holds: { [string]: BasePart } = {} -- the solid part of each bone
	local function add(item: Args, bones: { any }?, slots: { number }?): MeshPart
		local part, why = meshFrom({ name = string.sub(`{args.name} {item.bone ~= "" and item.bone .. " " or ""}{item.name}`, 1, 50), blob = item.blob, vertices = item.vertices, triangles = item.triangles, normals = item.normals, spots = item.spots, bones = bones, slots = slots }, stuck)
		stuck = stuck or why
		clothe(part, item, skins)
		part.CanCollide, part.CanTouch, part.CanQuery, part.Massless = body == "prop", body == "prop", body ~= "viewmodel", body ~= "prop"
		if body == "viewmodel" then
			part.CastShadow = false
		end
		return part
	end
	local function weld(part: BasePart, to: BasePart)
		local joint = Instance.new("Weld")
		joint.Name, joint.Part0, joint.Part1 = "Hold", to, part
		joint.C0 = to.CFrame:Inverse() * part.CFrame
		joint.Parent = part
	end
	local solid, soft = {}, {}
	local done = 0
	local function one() -- one more is in
		done += 1
		say(`{args.name}: {done} of {#args.meshes}`)
	end
	for _, item in args.meshes do
		table.insert(if item.bone ~= "" then solid else soft, item)
	end
	local came = {} :: { MeshPart }
	Util.pool(solid, 3, function(item: Args, i)
		came[i] = add(item)
		one()
	end)
	for i, item in solid do
		local part = came[i]
		local first = holds[item.bone]
		if first then
			weld(part, first)
		else
			holds[item.bone] = part
			part:SetAttribute("Bone", item.bone)
		end
		part.Parent = model
	end
	if #solid > 0 then
		for name in table.clone(holds) do -- a bone without a mesh that carries one still needs something to hang on
			local at = up[name]
			while at and at ~= "" and not holds[at] do
				local part = Instance.new("Part")
				part.Name, part.Size, part.CFrame, part.Transparency = at, Vector3.one * .1, rest[at], 1
				part.CanCollide, part.CanTouch, part.CanQuery, part.Massless = false, false, false, true
				part:SetAttribute("Bone", at)
				part.Parent, holds[at] = model, part
				at = up[at]
			end
		end
	end
	for name, part in holds do
		local to = holds[up[name]] or root
		local motor = Instance.new("Motor6D")
		motor.Name, motor.Part0, motor.Part1 = name, to, part
		motor.C0, motor.C1 = to.CFrame:Inverse() * rest[name], part.CFrame:Inverse() * rest[name]
		motor.Parent = to
	end
	local bends, skinned = {} :: { [string]: Bone }, 0
	for _, item in soft do
		local used, list, slots = {} :: { [string]: boolean }, {}, {} :: { [number]: number }
		for _, i in item.uses do
			local name = args.bones[i].name
			while name and name ~= "" and not used[name] do
				used[name] = true
				name = up[name]
			end
		end
		local here, index = CFrame.new(Util.vec(item.position)):Inverse(), {} :: { [string]: number }
		for i, bone in args.bones do
			if used[bone.name] then
				table.insert(list, { name = bone.name, up = index[bone.parent], at = here * rest[bone.name] })
				index[bone.name], slots[i] = #list, #list
			end
		end
		local ok, part = pcall(add, item, list, slots)
		if not ok then -- better stiff than not there at all
			table.insert(plain, `{item.name} came without bones, so it can't bend: {Util.why(part)}`)
			part = add(item)
		else
			skinned += 1
			for _, bone in list do -- Studio makes these by itself for an uploaded mesh. Not for one that couldn't be uploaded
				local found = (part :: MeshPart):FindFirstChild(bone.name, true) :: any
				if not found then
					found = Instance.new("Bone")
					found.Name = bone.name
					found.Parent = if bone.up then (part :: MeshPart):FindFirstChild(list[bone.up].name, true) else part
				end
				found.CFrame = if bone.up then list[bone.up].at:Inverse() * bone.at else bone.at
				bends[bone.name] = bends[bone.name] or found
			end
		end
		part.Parent = model
		weld(part, root)
		one()
	end
	for _, item in args.points or {} do
		local at = turned(item.position, item.turn)
		local part = holds[item.bone]
		local spot = Instance.new(if part or not bends[item.bone] then "Attachment" else "Bone") :: Attachment
		spot.Name = item.name
		spot.CFrame = if part then part.CFrame:Inverse() * at elseif bends[item.bone] then rest[item.bone]:Inverse() * at else root.CFrame:Inverse() * at
		spot.Parent = part or bends[item.bone] or root
	end
	for _, part in model:GetDescendants() do
		if part:IsA("BasePart") then
			part.Anchored = part == root and body ~= "character"
		end
	end
	if body == "character" then
		local human = Instance.new("Humanoid")
		human.RigType, human.RequiresNeck, human.BreakJointsOnDeath = Enum.HumanoidRigType.R15, false, false
		human.AutomaticScalingEnabled = false
		human.HipHeight = root.CFrame.Position.Y - root.Size.Y / 2 - low.Y
		human.Parent = model
		model:AddTag("RoshiftRig")
	end
	local floor = CFrame.new((low.X + high.X) / 2, low.Y, (low.Z + high.Z) / 2)
	root.PivotOffset = root.CFrame:Inverse() * (if body == "viewmodel" then CFrame.identity else floor)
	begin()
	local parent = if args.parent then Util.need(args.parent) else folder(args.folder or "Workspace")
	local old = parent:FindFirstChild(args.name)
	if old and not (old:IsA("Model") and old:GetAttribute("Source") == "Blender") then
		old = nil
	end
	local at = if args.position then CFrame.new(Util.vec(args.position)) elseif old then (old :: Model):GetPivot() else CFrame.identity
	model:PivotTo(at)
	if old then
		for name, value in old:GetAttributes() do
			if model:GetAttribute(name) == nil then
				model:SetAttribute(name, value)
			end
		end
		for _, child in old:GetChildren() do
			if not child:IsA("PVInstance") and not child:IsA("Humanoid") then
				child.Parent = model
			end
		end
		old.Parent = nil
	end
	model.Parent = parent
	if stuck then
		table.insert(plain, GONE .. (stuck :: string))
	end
	local joints = 0
	for _ in holds do
		joints += 1
	end
	return { path = Util.path(model), body = body, meshes = #args.meshes, skinned_meshes = skinned, motors = joints, bones = #args.bones, points = #(args.points or {}), replaced = old ~= nil, textures = saved, notes = if #plain > 0 then plain else nil }
end

-- The animations of a rig as ModuleScripts, and what plays them. What the person changed stays as it is
function tool.import_kit(args)
	local made, kept, same = {}, {}, 0
	local function sum(text: string): number
		local n = 5381
		for i = 1, #text do
			n = (n * 33 + string.byte(text, i)) % 4294967296
		end
		return n
	end
	for _, item in args.items do
		local parent = folder(item.folder)
		local there = parent:FindFirstChild(item.name)
		if there and there.ClassName ~= item.class then
			table.insert(kept, `{Util.path(there)}: something else with that name is there`)
			continue
		end
		local inst: any = there or Instance.new(item.class)
		inst.Name = item.name
		if item.props and not there then
			Util.set(inst, item.props)
		end
		if item.source then
			local now, mark = if there then inst.Source else nil, inst:GetAttribute("Kit")
			if now == item.source then
				same += 1
				continue
			elseif there and mark ~= sum(now :: string) and not args.replace then
				table.insert(kept, `{Util.path(inst)}: it was changed by hand, so it stays. replace puts the new one there`)
				continue
			end
			inst.Source = item.source
			inst:SetAttribute("Kit", sum(item.source))
		elseif there then
			same += 1
			continue
		end
		inst.Parent = parent
		table.insert(made, Util.path(inst))
	end
	return { made = if #made > 40 then { table.unpack(made, 1, 40) } else made, count = #made, unchanged = same, kept = if #kept > 0 then kept else nil }
end

Vfx.add(tool, { say = say, folder = folder, kit = tool.import_kit, aim = aim, record = record, dummy = dummy, plugin = function()
	return Tools.plugin
end })

local FIT = [[
-- Keeps the design the right size on every screen. It was made for WIDTHxHEIGHT
local camera = workspace.CurrentCamera
local scale = script.Parent:WaitForChild("Design"):WaitForChild("Fit") :: UIScale
local function fit()
	local size = camera.ViewportSize
	scale.Scale = math.max(0.1, math.min(size.X / WIDTH, size.Y / HEIGHT))
end
camera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
fit()
]]
function tool.import_ui(args) -- a frame from Figma, as real Roblox UI
	local uris: { string }, notes, failed = {}, {}, 0
	local blocked: string? = nil
	for i, blob in args.images do
		local ok, uri = false, blocked :: any
		if not blocked then
			ok, uri = pcall(function()
				return Tools.publish(pixels(blob), Enum.AssetType.Image, blob.name)
			end)
		end
		if ok then
			uris[i] = uri
		else
			uris[i] = ""
			failed += 1
			blocked = blocked or Util.why(uri)
		end
	end
	if failed > 0 then
		table.insert(notes, `{failed} of {#args.images} pictures weren't uploaded and are empty: {blocked}`)
	end
	local missing: Args = {}
	local function make(spec: Args): Instance?
		local there, inst = pcall(Instance.new :: any, spec.c)
		if not there then -- an older Studio doesn't have shadows yet
			if not missing[spec.c] then
				missing[spec.c] = true
				table.insert(notes, `This Studio has no {spec.c} yet, so those were left out. Update Studio to get them.`)
			end
			return nil
		end
		inst.Name = spec.n
		for name, value in spec.p do
			local ok, why = pcall(Util.set, inst, { [name] = value })
			if not ok and #notes < 12 then -- one thing that can't be set isn't worth losing the whole screen for
				table.insert(notes, `{spec.n}: {Util.why(why)}`)
			end
		end
		if spec.i then
			(inst :: any).Image = uris[spec.i]
		end
		for _, kid in spec.k do
			local made = make(kid)
			if made then
				made.Parent = inst
			end
		end
		return inst
	end
	local gui = Instance.new("ScreenGui")
	gui.Name = args.name
	gui.ResetOnSpawn = false
	gui.IgnoreGuiInset = true
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui:SetAttribute("Figma", args.from)
	local root = make(args.tree) :: any
	root.Name = "Design"
	root.AnchorPoint = Vector2.new(0.5, 0.5)
	root.Position = UDim2.fromScale(0.5, 0.5)
	root.Parent = gui
	local wide, high = math.max(args.width, 1280), math.max(args.height, 720) -- a small window isn't blown up to the whole screen
	local fit = Instance.new("UIScale")
	fit.Name = "Fit"
	local camera = workspace.CurrentCamera
	if camera then
		fit.Scale = math.max(0.1, math.min(camera.ViewportSize.X / wide, camera.ViewportSize.Y / high))
	end
	fit.Parent = root
	local code = Instance.new("LocalScript")
	code.Name = "FitScreen"
	code.Parent = gui
	ScriptEditorService:UpdateSourceAsync(code, function()
		return (string.gsub(string.gsub(FIT, "WIDTH", tostring(wide)), "HEIGHT", tostring(high)))
	end)
	for _, old in StarterGui:GetChildren() do -- the same frame again takes the place of the old one
		if old:GetAttribute("Figma") == args.from and old.Name == args.name then
			old:Destroy()
			table.insert(notes, "It took the place of the one that was there. Undo brings that back.")
		end
	end
	gui.Parent = StarterGui
	Selection:Set({ gui })
	return { path = Util.path(gui), notes = notes }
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
				local why
				inst, why = meshFrom(item)
				note = if why then GONE .. why else nil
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
