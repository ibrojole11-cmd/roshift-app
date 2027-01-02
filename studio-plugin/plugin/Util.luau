--!strict
-- Small helpers every tool uses: finding instances by path, and turning Roblox values into JSON and back
local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")

local Util = {}

function Util.dataModel(): string
	if RunService:IsEdit() then
		return "Edit"
	end
	return if RunService:IsServer() then "Server" else "Client"
end

-- Services worth searching. Players is only useful while a playtest runs
local PLACES = {
	"Workspace", "Players", "Lighting", "MaterialService", "ReplicatedFirst", "ReplicatedStorage", "ServerScriptService",
	"ServerStorage", "StarterGui", "StarterPack", "StarterPlayer", "Teams", "SoundService", "TextChatService",
}
function Util.places(): { Instance }
	local list: { Instance } = {}
	for _, name in PLACES do
		local ok, service = pcall(game.GetService, game, name)
		if ok and service then
			table.insert(list, service)
		end
	end
	return list
end

---- paths: game.Workspace.House["Front.Door"][2] ----
local function piece(inst: Instance): string
	local name = inst.Name
	local text = if string.match(name, "^[%a_][%w_]*$") then "." .. name else '["' .. string.gsub(string.gsub(name, "\\", "\\\\"), '"', '\\"') .. '"]'
	local parent = inst.Parent
	if parent and parent ~= game and parent:FindFirstChild(name) ~= inst then
		local n = 0
		for _, child in parent:GetChildren() do
			if child.Name == name then
				n += 1
				if child == inst then
					return text .. "[" .. n .. "]"
				end
			end
		end
	end
	return text
end
function Util.path(inst: Instance?): string
	if not inst then
		return "nil"
	elseif inst == game then
		return "game"
	end
	local text, at: Instance? = "", inst
	while at and at ~= game do
		text = piece(at) .. text
		at = at.Parent
	end
	return (if at == game then "game" else "nil") .. text
end

local function split(path: string): { string | number }
	local parts: { string | number }, i = {}, 1
	while i <= #path do
		local char = string.sub(path, i, i)
		if char == "." then
			i += 1
		elseif char == "[" then
			local quote = string.sub(path, i + 1, i + 1)
			if quote == '"' or quote == "'" then
				local text, j = "", i + 2
				while j <= #path do
					local c = string.sub(path, j, j)
					if c == "\\" then
						text ..= string.sub(path, j + 1, j + 1)
						j += 2
					elseif c == quote then
						break
					else
						text ..= c
						j += 1
					end
				end
				table.insert(parts, text)
				i = j + 2
			else
				local close = string.find(path, "]", i, true) or #path + 1
				local n = tonumber(string.sub(path, i + 1, close - 1))
				if not n then
					error(`That path has a bad [ ] in it: {path}`, 0)
				end
				table.insert(parts, n)
				i = close + 1
			end
		else
			local stop = string.find(path, "[%.%[]", i) or #path + 1
			table.insert(parts, string.sub(path, i, stop - 1))
			i = stop
		end
	end
	return parts
end

function Util.find(path: any): Instance?
	if type(path) ~= "string" or path == "" then
		return nil
	end
	local parts = split(path)
	if parts[1] == "game" then
		table.remove(parts, 1)
	end
	local at: Instance = game
	for i, part in parts do
		if type(part) == "number" then
			local last = parts[i - 1]
			local n, found = 0, nil :: Instance?
			for _, child in (at.Parent :: Instance):GetChildren() do
				if child.Name == last then
					n += 1
					if n == part then
						found = child
						break
					end
				end
			end
			if not found then
				return nil
			end
			at = found
		else
			local nextOne: Instance? = nil
			if at == game then
				local name = if part == "workspace" then "Workspace" else part
				local ok, service = pcall(game.GetService, game, name)
				nextOne = if ok and service then service else game:FindFirstChild(name)
			elseif part == "LocalPlayer" and at.ClassName == "Players" then
				nextOne = (at :: Players).LocalPlayer
			else
				nextOne = at:FindFirstChild(part)
			end
			if not nextOne then
				return nil
			end
			at = nextOne
		end
	end
	return at
end
function Util.need(path: any): Instance
	local inst = Util.find(path)
	if not inst then
		error(`Nothing found at {tostring(path)}. Use search_game_tree to look up the right path.`, 0)
	end
	return inst :: Instance
end
function Util.isScript(inst: Instance): boolean
	return inst:IsA("LuaSourceContainer")
end

---- Roblox value -> something JSON can hold ----
local function round(n: number): number | string
	if n ~= n or n == math.huge or n == -math.huge then
		return tostring(n)
	end
	return math.round(n * 1000) / 1000
end
function Util.pack(value: any, depth: number?): any
	local kind, deep = typeof(value), depth or 0
	if kind == "nil" or kind == "boolean" or kind == "string" then
		return if kind == "string" and not utf8.len(value) then "(binary text, " .. #value .. " bytes)" else value
	elseif kind == "number" then
		return round(value)
	elseif kind == "Instance" then
		return Util.path(value)
	elseif kind == "Vector3" then
		return { round(value.X), round(value.Y), round(value.Z) }
	elseif kind == "Vector2" then
		return { round(value.X), round(value.Y) }
	elseif kind == "Color3" then
		return "#" .. value:ToHex()
	elseif kind == "UDim2" then
		return { round(value.X.Scale), value.X.Offset, round(value.Y.Scale), value.Y.Offset }
	elseif kind == "UDim" then
		return { round(value.Scale), value.Offset }
	elseif kind == "CFrame" then
		local x, y, z = value:ToOrientation()
		return { position = Util.pack(value.Position), rotation = { round(math.deg(x)), round(math.deg(y)), round(math.deg(z)) } }
	elseif kind == "EnumItem" then
		return value.Name
	elseif kind == "table" then
		if deep > 6 then
			return "(too deep)"
		end
		local out: { [any]: any }, count = {}, 0
		local list = #value > 0
		for key, item in value do
			count += 1
			if count > 500 then
				break
			end
			if list and type(key) == "number" then
				out[key] = Util.pack(item, deep + 1)
			elseif not list then
				out[tostring(if typeof(key) == "Instance" then Util.path(key) else key)] = Util.pack(item, deep + 1)
			end
		end
		return out
	elseif kind == "buffer" then
		return `(buffer, {buffer.len(value)} bytes)`
	end
	return tostring(value)
end

---- JSON -> the kind of value a property needs. now is what the property holds at the moment ----
local function color(value: any): Color3
	if type(value) == "string" then
		return Color3.fromHex(value)
	end
	local r, g, b = value[1], value[2], value[3]
	return if r <= 1 and g <= 1 and b <= 1 then Color3.new(r, g, b) else Color3.fromRGB(r, g, b)
end
Util.color = color
function Util.vec(list: any): Vector3
	return Vector3.new(list[1], list[2], list[3])
end
function Util.cframe(value: any): CFrame
	if value.position or value.rotation then
		local p, r = value.position or { 0, 0, 0 }, value.rotation or { 0, 0, 0 }
		return CFrame.new(p[1], p[2], p[3]) * CFrame.fromOrientation(math.rad(r[1]), math.rad(r[2]), math.rad(r[3]))
	elseif #value == 12 then
		return (CFrame.new :: any)(table.unpack(value))
	end
	return CFrame.new(value[1], value[2], value[3])
end
function Util.unpack(value: any, now: any): any
	local kind = typeof(now)
	if kind == "Vector3" then
		return if type(value) == "number" then Vector3.one * value else Vector3.new(value[1], value[2], value[3])
	elseif kind == "Vector2" then
		return Vector2.new(value[1], value[2])
	elseif kind == "Color3" then
		return color(value)
	elseif kind == "BrickColor" then
		return if type(value) == "string" and string.sub(value, 1, 1) ~= "#" then (BrickColor.new :: any)(value) else BrickColor.new(color(value))
	elseif kind == "UDim2" then
		return UDim2.new(value[1], value[2], value[3], value[4])
	elseif kind == "UDim" then
		return UDim.new(value[1], value[2])
	elseif kind == "CFrame" then
		return Util.cframe(value)
	elseif kind == "EnumItem" then
		local name = string.match(tostring(value), "[^%.]+$")
		for _, item in (now.EnumType :: any):GetEnumItems() do
			if item.Name == name then
				return item
			end
		end
		error(`{tostring(value)} isn't one of {tostring(now.EnumType)}`, 0)
	elseif kind == "NumberRange" then
		return if type(value) == "number" then NumberRange.new(value) else NumberRange.new(value[1], value[2])
	elseif kind == "NumberSequence" then
		if type(value) == "table" and type(value[1]) == "table" then -- a list of { where, number }
			local points = {}
			for _, p in value do
				table.insert(points, NumberSequenceKeypoint.new(p[1], p[2], p[3] or 0))
			end
			return NumberSequence.new(points)
		end
		return if type(value) == "number" then NumberSequence.new(value) else NumberSequence.new(value[1], value[2])
	elseif kind == "ColorSequence" then
		if type(value) == "table" and type(value[1]) == "table" and type(value[1][2]) == "string" then -- a list of { where, "#color" }
			local points = {}
			for _, p in value do
				table.insert(points, ColorSequenceKeypoint.new(p[1], color(p[2])))
			end
			return ColorSequence.new(points)
		end
		return if type(value) == "table" and value[2] and type(value[1]) ~= "number" then ColorSequence.new(color(value[1]), color(value[2])) else ColorSequence.new(color(value))
	elseif kind == "Content" then
		return Content.fromUri(value)
	elseif kind == "Font" then
		if type(value) == "string" then
			return Font.new(value)
		end
		return Font.new(value.family, (Enum.FontWeight :: any)[value.weight or "Regular"], (Enum.FontStyle :: any)[value.style or "Normal"])
	elseif kind == "Instance" or (kind == "nil" and type(value) == "string") then
		local inst = Util.find(value)
		return if inst then inst else value
	end
	return value
end
function Util.set(inst: Instance, props: { [string]: any })
	for name, value in props do
		local any = inst :: any
		local ok, now = pcall(function()
			return any[name]
		end)
		if not ok then
			error(`{inst.ClassName} has no property called {name}`, 0)
		end
		local good, why = pcall(function()
			any[name] = Util.unpack(value, now)
		end)
		if not good then
			error(`Couldn't set {name} on {Util.path(inst)}: {tostring(why)}`, 0)
		end
	end
end

---- a folder the plugin owns, made the first time it's needed ----
function Util.folder(name: string, parent: Instance): Instance
	local found = parent:FindFirstChild(name)
	if found then
		return found
	end
	local made = Instance.new("Folder")
	made.Name = name
	made.Parent = parent
	return made
end

---- pictures ----
function Util.base64(data: buffer): string
	return buffer.tostring(game:GetService("EncodingService"):Base64Encode(data))
end
function Util.unbase64(text: string): buffer
	return game:GetService("EncodingService"):Base64Decode(buffer.fromstring(text))
end

-- Big jobs are done in small bites, a few thousandths of a second for each picture on the screen, so Studio never freezes
local till = 0
function Util.breathe()
	if os.clock() > till then
		task.wait()
		till = os.clock() + .006
	end
end
-- Does something for everything in the list, a few at the same time. If one goes wrong, the ones that already started still finish
function Util.pool<T>(list: { T }, most: number, job: (T, number) -> ())
	local at, busy, first = 0, 0, nil :: any
	for _ = 1, math.min(most, #list) do
		busy += 1
		task.spawn(function()
			while at < #list and not first do
				at += 1
				local i = at
				local ok, why = pcall(job, list[i], i)
				if not ok then
					first = first or { why }
				end
			end
			busy -= 1
		end)
	end
	while busy > 0 do
		task.wait()
	end
	if first then
		error(first[1], 0)
	end
end

function Util.json(value: any): string
	return HttpService:JSONEncode(value)
end

-- What went wrong, in words. Newer Roblox methods throw a table with Code and Message
function Util.why(problem: any): string
	if type(problem) == "table" then
		return tostring(problem.Message or problem.message or problem.Code or Util.json(Util.pack(problem)))
	end
	return tostring(problem)
end

return Util
