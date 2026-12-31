-- A pretend Roblox Studio. The plugin's real code from Roshift.rbxm runs in it, with an edit side and playtest sides
local roblox, fs, net, serde, luau, process, task = require("@lune/roblox"), require("@lune/fs"), require("@lune/net"), require("@lune/serde"), require("@lune/luau"), require("@lune/process"), require("@lune/task")
local Enum = roblox.Enum
local HTTP_CLIENT = process.env.CLIENT_HTTP ~= "0"
local SETTING = { upload = process.env.UPLOAD == "1", shots = process.env.SHOTS ~= "0" }
local settings = {}
local log = { undo = {}, input = {}, published = {}, http = 0 }
local sides, relay, frame = {}, nil, 0

local function signal()
	local s = { list = {} }
	function s:Connect(f) local c = { f = f } table.insert(s.list, c) function c:Disconnect() local i = table.find(s.list, c) if i then table.remove(s.list, i) end end return c end
	function s:Once(f) local c c = s:Connect(function(...) c:Disconnect() f(...) end) return c end
	function s:Fire(...) for _, c in table.clone(s.list) do task.spawn(c.f, ...) end end
	return s
end
local function rootOf(inst) local at = inst while at.Parent do at = at.Parent end return at end
local function sideOf(inst) local r = rootOf(inst) for _, s in sides do if s.game == r then return s end end error("no side for " .. inst.ClassName) end
local events = {}
local function event(inst, name)
	for _, e in events do if e.inst == inst and e.name == name then return e.signal end end
	local s = signal() table.insert(events, { inst = inst, name = name, signal = s }) return s
end
local function method(class, name, f) roblox.implementMethod(class, name, f) end
for _, name in { "MouseEnter", "MouseLeave", "MouseButton1Down", "MouseButton1Up", "Activated", "Click" } do
	roblox.implementProperty(if name == "Click" then "PluginToolbarButton" elseif name == "Activated" or string.find(name, "Button") then "GuiButton" else "GuiObject", name, function(self) return event(self, name) end)
end
method("Instance", "GetPropertyChangedSignal", function(self, name) return event(self, "changed " .. name) end)
method("Instance", "WaitForChild", function(self, name, t)
	local stop = os.clock() + (t or 5)
	repeat
		if name == "RoshiftRelay" and relay then return relay end
		local f = self:FindFirstChild(name) if f then return f end
		task.wait(.05)
	until os.clock() > stop
	return nil
end)
-- services
method("RunService", "IsEdit", function(self) return sideOf(self).kind == "Edit" end)
method("RunService", "IsServer", function(self) return sideOf(self).kind ~= "Client" end)
method("HttpService", "GenerateGUID", function() return string.gsub("xxxxxxxx-xxxx-4xxx-xxxx-xxxxxxxxxxxx", "x", function() return string.format("%x", math.random(0, 15)) end) end)
method("HttpService", "JSONEncode", function(_, v) return serde.encode("json", v) end)
method("HttpService", "JSONDecode", function(_, v) return serde.decode("json", v) end)
method("HttpService", "RequestAsync", function(self, o)
	if sideOf(self).kind == "Client" and not HTTP_CLIENT then error("Http requests can only be executed by game server") end
	log.http += 1
	if process.env.TRACE then print(o.Url, #o.Body, string.sub(o.Body, 1, 200)) end
	local r = net.request({ url = o.Url, method = o.Method, headers = o.Headers, body = o.Body })
	return { Success = r.ok, StatusCode = r.statusCode, Body = r.body }
end)
method("EncodingService", "Base64Encode", function(_, b) return buffer.fromstring(net.request and require("../sim/b64").encode(b)) end)
method("EncodingService", "Base64Decode", function(_, b) return require("../sim/b64").decode(b) end)
method("ScriptEditorService", "GetEditorSource", function(_, s) return s.Source end)
method("ScriptEditorService", "UpdateSourceAsync", function(_, s, f) s.Source = f(s.Source) end)
method("ChangeHistoryService", "TryBeginRecording", function(_, n) table.insert(log.undo, "begin " .. n) return "r" .. #log.undo end)
method("ChangeHistoryService", "FinishRecording", function(_, id, how) table.insert(log.undo, how.Name) end)
method("ChangeHistoryService", "Undo", function() table.insert(log.undo, "undo") end)
method("ChangeHistoryService", "Redo", function() table.insert(log.undo, "redo") end)
method("Selection", "Get", function() return {} end)
method("Selection", "Set", function() end)
method("LogService", "GetLogHistory", function(self) return { { message = "Studio is ready (" .. sideOf(self).kind .. ")", messageType = Enum.MessageType.MessageOutput, timestamp = os.time() }, { message = "Studio is a test copy", messageType = Enum.MessageType.MessageWarning, timestamp = os.time() } } end)
method("TweenService", "Create", function(_, inst, info, goal) return { Play = function() if info.loops ~= -1 then for k, v in goal do inst[k] = v end end end, Cancel = function() end } end)
local db = roblox.getReflectionDatabase()
method("ReflectionService", "GetPropertiesOfClass", function(_, name)
	local out, at = {}, name
	while at do local c = db:GetClass(at) if not c then break end for n, p in c.Properties do table.insert(out, { Name = n }) end at = c.Superclass end
	return out
end)
-- pictures
local function editable(size) return { Size = size, WritePixelsBuffer = function(self, at, s, b) assert(buffer.len(b) == s.X * s.Y * 4, "wrong pixel count") self.last = b self.rows = (self.rows or 0) + s.Y end } end
method("AssetService", "CreateEditableImage", function(_, o) return editable(o.Size) end)
method("AssetService", "CreateEditableMesh", function() local m = { v = 0, t = 0, n = 0, set = 0 } function m:AddVertex() m.v += 1 return m.v end function m:AddTriangle(a, b, c) assert(a and b and c) m.t += 1 return m.t end
	function m:AddNormal(v) assert(math.abs(v.Magnitude - 1) < .02) m.n += 1 return 5000000 + m.n end function m:SetFaceNormals(f, l) assert(f <= m.t and #l == 3) for _, x in l do assert(x > 5000000 and x <= 5000000 + m.n) end m.set += 1 log.set = (log.set or 0) + 1 end return m end)
method("AssetService", "CreatePlatformContentAsync", function(_, object, kind, o)
	if not SETTING.upload then error({ Code = "NotAllowed", Reason = "SettingOff", Message = "off" }) end
	table.insert(log.published, { kind = kind.Name, name = o.Name, rows = type(object) == "table" and object.rows or nil, triangles = type(object) == "table" and object.t or nil })
	return { Uri = "rbxassetid://" .. (9000 + #log.published) .. "&version=1" }
end)
method("AssetService", "CreateAssetAsync", function() error("CreateAssetAsync needs the beta") end)
method("AssetService", "CreateMeshPartAsync", function() return roblox.Instance.new("MeshPart") end)
method("AssetService", "LoadAssetAsync", function(_, id)
	if id == 404 then error("Asset is not trusted for this place") end
	local m = roblox.Instance.new("Model") local car = roblox.Instance.new("Model") car.Name = "Car" car.Parent = m
	local s = roblox.Instance.new("Script") s.Name = "Virus" s.Parent = car return m
end)
method("InsertService", "LoadAsset", function() error("User is not authorized to access Asset.") end)
method("InsertService", "GetFreeModelsAsync", function(_, q, page) return { { Results = { { AssetId = 11, Name = q .. " one", CreatorName = "Bob" }, { AssetId = 12, Name = q .. " two", CreatorName = "Ann" } } } } end)
method("AssetService", "SearchAudioAsync", function() return { GetCurrentPage = function() return { { Id = 5, Title = "Song", Artist = "X", Duration = 61 } } end } end)
method("GenerationService", "GenerateModelAsync", function(_, i, s) assert(i.TextPrompt) assert(s.PredefinedSchema or s.SchemaDefinition) task.wait(.3) local m = roblox.Instance.new("Model") local p = roblox.Instance.new("MeshPart") p.Parent = m return m, {} end)
method("Players", "CreateHumanoidModelFromDescriptionAsync", function() return roblox.Instance.new("Model") end)
method("Players", "GetHumanoidDescriptionFromUserIdAsync", function() return roblox.Instance.new("HumanoidDescription") end)
method("Players", "GetUserIdFromNameAsync", function() return 1 end)
local V = roblox.Vector3.new
local function reach(p) local c, h = p.CFrame, p.Size / 2 local r, u, l = c.RightVector, c.UpVector, c.LookVector return V(math.abs(r.X) * h.X + math.abs(u.X) * h.Y + math.abs(l.X) * h.Z, math.abs(r.Y) * h.X + math.abs(u.Y) * h.Y + math.abs(l.Y) * h.Z, math.abs(r.Z) * h.X + math.abs(u.Z) * h.Y + math.abs(l.Z) * h.Z) end
local function box(m) local a, b for _, p in m:GetDescendants() do if p:IsA("BasePart") and p.ClassName ~= "Terrain" then local e, at = reach(p), p.CFrame.Position a = if a then a:Min(at - e) else at - e b = if b then b:Max(at + e) else at + e end end if not a then return V(0, 0, 0), V(0, 0, 0) end return (a + b) / 2, b - a end
method("Model", "GetExtentsSize", function(m) local _, s = box(m) return s end)
method("Model", "GetBoundingBox", function(m) local c, s = box(m) return roblox.CFrame.new(c), s end)
local function hits(ca, sa, cb, sb) -- two turned boxes, by separating axes
	local A, B, d = { ca.RightVector, ca.UpVector, ca.LookVector }, { cb.RightVector, cb.UpVector, cb.LookVector }, cb.Position - ca.Position
	local ha, hb, axes = { sa.X / 2, sa.Y / 2, sa.Z / 2 }, { sb.X / 2, sb.Y / 2, sb.Z / 2 }, {}
	for i = 1, 3 do table.insert(axes, A[i]) table.insert(axes, B[i]) for j = 1, 3 do local x = A[i]:Cross(B[j]) if x.Magnitude > 1e-4 then table.insert(axes, x.Unit) end end end
	for _, x in axes do local r = 0 for i = 1, 3 do r += ha[i] * math.abs(A[i]:Dot(x)) + hb[i] * math.abs(B[i]:Dot(x)) end if math.abs(d:Dot(x)) > r then return false end end
	return true
end
method("WorldRoot", "GetPartBoundsInBox", function(_, cf, size, p) local out = {} for _, root in p.FilterDescendantsInstances do for _, x in { root, table.unpack(root:GetDescendants()) } do if x:IsA("BasePart") and hits(cf, size, x.CFrame, x.Size) then table.insert(out, x) end end end return out end)
method("WorldRoot", "Raycast", function(ws, from, way, p) log.ray = { from.X, from.Y, from.Z } return nil end)
method("BasePart", "GetConnectedParts", function(p) return { p } end)
local function worldPivot(m) local ok, v = pcall(function() return m.WorldPivot end) return ok and v or roblox.CFrame.new() end
local function pivot(m) if m:IsA("BasePart") then return m.CFrame * (m.PivotOffset or roblox.CFrame.new()) end if m.PrimaryPart then return m.PrimaryPart.CFrame * (m.PrimaryPart.PivotOffset or roblox.CFrame.new()) end return worldPivot(m) end
method("PVInstance", "PivotTo", function(self, cf)
	local go = cf * pivot(self):Inverse()
	for _, x in { self, table.unpack(self:GetDescendants()) } do if x:IsA("BasePart") then x.CFrame = go * x.CFrame elseif x:IsA("Model") and not x.PrimaryPart then x.WorldPivot = go * worldPivot(x) end end end)
method("PVInstance", "GetPivot", pivot)
method("Pose", "AddSubPose", function(self, p) p.Parent = self end)
method("Keyframe", "AddPose", function(self, p) p.Parent = self end)
method("KeyframeSequence", "AddKeyframe", function(self, k) k.Parent = self end)
-- screenshots
local function shot(width, n) local s = { BufferStatus = Enum.StudioCaptureBufferStatus.Pending, Resolution = roblox.Vector2.new(width, width * 900 // 1600) }
	task.delay(.03, function() s.BufferStatus = Enum.StudioCaptureBufferStatus.Ready end)
	function s:GetBuffer() assert(s.BufferStatus == Enum.StudioCaptureBufferStatus.Ready) return buffer.fromstring(fs.readFile(`shots/{width}_{n}.png`)) end
	function s:ScaleAsync(_, size) return shot(size.X, n) end
	function s:GetErrors() return {} end
	return s end
method("StudioCaptureService", "RequestScreenshotPermissionAsync", function() return SETTING.shots end)
method("StudioCaptureService", "CaptureScreenshot", function(_, o) assert(o.Format == Enum.StudioCaptureScreenshotFormat.PNG) frame += 1 return shot(1600, frame % 12) end)
-- input
method("UserInputService", "CreateVirtualInput", function(self)
	assert(sideOf(self).kind == "Client", "no input here")
	local v = { down = {} }
	local function note(...) local t = {} for i, x in { ... } do t[i] = tostring(x) end table.insert(log.input, table.concat(t, " ")) end
	function v:SendKey(on, key, rep) assert(rep == false) assert((v.down[key.Name] or false) ~= on, "already " .. key.Name) v.down[key.Name] = on note("key", key.Name, on) end
	function v:SendTextInput(t) note("text", t) end
	function v:SendMousePosition(p) note("move", p) end
	function v:SendMouseButton(p, b, on) note("mouse", b.Name, on, p) end
	function v:SendPointerAction(p, a) note("wheel", a.Wheel) end
	function v:SendMouseDelta(d) note("look", d) end
	return v
end)
method("Camera", "WorldToViewportPoint", function(_, p) return roblox.Vector3.new(400, 300, 10), true end)
method("TextBox", "CaptureFocus", function(self) table.insert(log.input, "focus " .. self.Name) end)
method("PathfindingService", "CreatePath", function() local p = { Status = Enum.PathStatus.NoPath }
	function p.ComputeAsync(self, a, b) p.Status = Enum.PathStatus.Success p.points = { { Position = a, Action = Enum.PathWaypointAction.Walk }, { Position = (a + b) / 2, Action = Enum.PathWaypointAction.Jump }, { Position = b, Action = Enum.PathWaypointAction.Walk } } end
	function p:GetWaypoints() return p.points end return p end)
method("Humanoid", "MoveTo", function(self, to) local r = self.Parent:FindFirstChild("HumanoidRootPart") local d = (to - r.CFrame.Position) * roblox.Vector3.new(1, 0, 1)
	if process.env.WALL and to.X > 20 then return end
	if d.Magnitude > 0 then r.CFrame = roblox.CFrame.new(r.CFrame.Position + d.Unit * math.min(d.Magnitude, self.WalkSpeed * .1)) r.Position = r.CFrame.Position end end)
roblox.implementProperty("Instance", "Archivable", function() return true end, function() end)
-- relay
roblox.implementProperty("RemoteFunction", "OnServerInvoke", function() return nil end, function(self, f) relay = { InvokeServer = function(_, ...) return f(nil, ...) end } end)
-- playtests
local openSide, closeSides
local waitingEnd
local edit
local function test(kinds) return function()
	if waitingEnd then error("a test is already running") end
	waitingEnd = signal() edit.game:GetService("StudioTestService").EditModeActive = false
	task.delay(.5, function() for _, k in kinds do openSide(k) end end)
	local done, value = false, nil waitingEnd:Once(function(v) done, value = true, v end)
	while not done do task.wait(.05) end
	closeSides() waitingEnd = nil edit.game:GetService("StudioTestService").EditModeActive = true return value
end end
method("StudioTestService", "ExecutePlayModeAsync", test({ "Server", "Client" }))
method("StudioTestService", "ExecuteRunModeAsync", test({ "Server" }))
method("StudioTestService", "EndTest", function(self, v) assert(sideOf(self).kind == "Server") waitingEnd:Fire(v) end)

openSide = function(kind)
	local side = { kind = kind, alive = true, threads = {}, unloading = signal() }
	local game = if kind == "Edit" then roblox.Instance.new("DataModel") else roblox.deserializePlace(roblox.serializePlace(edit.game))
	side.game = game table.insert(sides, side) game.PlaceId = 0 game:GetService("StudioTestService").EditModeActive = kind == "Edit"
	for _, s in { "Workspace", "Players", "ReplicatedStorage", "ServerScriptService", "ServerStorage", "StarterGui", "Lighting", "MaterialService" } do game:GetService(s) end
	local ws = game:GetService("Workspace")
	task.defer(function() end)
	if kind == "Edit" then
		edit = side
		local function add(class, name, parent, props) local i = roblox.Instance.new(class) i.Name = name for k, v in props or {} do i[k] = v end i.Parent = parent return i end
		add("Camera", "Camera", ws, { ViewportSize = roblox.Vector2.new(1600, 900) })
		if process.env.FIXTURE and process.env.FIXTURE ~= "" then
			local dir = process.env.FIXTURE
			for _, row in serde.decode("json", fs.readFile(dir .. "/tree.json")) do
				local at = game
				for i, n in string.split(row[3], ".") do at = if i == 1 then game:GetService(n) else (at:FindFirstChild(n) or add(n, n, at)) end
				local extra = row[4]
				if type(extra) == "string" then add(row[1], row[2], at, { Source = fs.readFile(dir .. "/" .. extra) })
				else local props = {} for k, v in extra or {} do props[k] = roblox.Vector3.new(v[1], v[2], v[3]) end if row[1] == "Part" or row[1] == "SpawnLocation" then props.Anchored = true end add(row[1], row[2], at, props) end
			end
		end
	elseif kind == "Client" then
		local p = roblox.Instance.new("Player") p.Parent = game:GetService("Players")
		local c = roblox.Instance.new("Model") c.Name = "Tester" local r = roblox.Instance.new("Part") r.Name = "HumanoidRootPart" r.CFrame = roblox.CFrame.new(0, 3, 0) r.Parent = c local h = roblox.Instance.new("Humanoid") h.WalkSpeed = 16 h.Health = 100 h.Parent = c c.Parent = ws p.Character = c game:GetService("Players").LocalPlayer = p r.Position = r.CFrame.Position
		for _, g in game:GetService("StarterGui"):GetDescendants() do if g:IsA("GuiObject") then g.AbsolutePosition = roblox.Vector2.new(100, 200) g.AbsoluteSize = roblox.Vector2.new(50, 20) end end
	end
	-- the plugin
	local plugin = { Unloading = side.unloading }
	function plugin:GetSetting(k) return settings[k] end
	function plugin:SetSetting(k, v) settings[k] = v end
	function plugin:CreateToolbar() return { CreateButton = function(_, id, tip, icon, text) local b = { Icon = icon, text = text, Click = signal(), active = false } function b:SetActive(v) b.active = v end side.opener = b return b end } end
	function plugin:CreateDockWidgetPluginGuiAsync(id, info) assert(info.state == Enum.InitialDockState.Float) local w = roblox.Instance.new("DockWidgetPluginGui") w.Enabled = true side.window = w side.info = info return w end
	ws.CurrentCamera = ws:FindFirstChildOfClass("Camera") ws.CurrentCamera.ViewportSize = roblox.Vector2.new(1600, 900)
	local env = {
		game = game, workspace = setmetatable({}, { __index = function(_, k) if k == "CurrentCamera" then return ws:FindFirstChildOfClass("Camera") end return ws[k] end }), plugin = plugin, Enum = Enum, Instance = { new = function(c, parent) local i = roblox.Instance.new(c) if c == "Part" or c == "MeshPart" then i.Position = roblox.Vector3.zero end if parent then i.Parent = parent end return i end, fromExisting = roblox.Instance.fromExisting }, Content = { fromUri = roblox.Content.fromUri, fromObject = function() return roblox.Content.fromUri("embedded") end },
		TweenInfo = { new = function(t, s, d, loops) return { loops = loops } end }, DockWidgetPluginGuiInfo = { new = function(state, on, over, x, y) return { state = state, x = x, y = y } end }, os = os, buffer = buffer, bit32 = bit32, utf8 = utf8, getfenv = getfenv, warn = warn,
	}
	env.OverlapParams = { new = function() return {} end } env.RaycastParams = { new = function() return {} end } env.Content = env.Content or roblox.Content
	for _, k in { "CFrame", "Vector3", "Vector2", "UDim2", "UDim", "Color3", "BrickColor", "Font", "NumberRange", "NumberSequence", "ColorSequence" } do env[k] = roblox[k] end
	env.task = setmetatable({ wait = function(t) if not side.alive then coroutine.yield() end local r = task.wait(t) if not side.alive then coroutine.yield() end return r end }, { __index = task })
	env.workspace = ws
		env.loadstring = function(code, name) if kind ~= "Edit" then return nil, "loadstring() is not available" end local ok, f = pcall(luau.load, code, { debugName = name, environment = table.clone(env) }) if ok then return f, nil end return nil, tostring(f) end
	local folder = roblox.deserializeModel(fs.readFile(process.env.PLUGIN))[1]
	local loaded = {}
	local function start(s) local e = table.clone(env) e.script = s return luau.load(s.Source, { debugName = s.Name, environment = e })() end
	env.require = function(m) if loaded[m.Name] == nil or m.Parent ~= folder then local r = start(m) if m.Parent ~= folder then return r end loaded[m.Name] = r end return loaded[m.Name] end
	side.mods = loaded
	task.spawn(start, folder:FindFirstChild("Main"))
	return side
end
closeSides = function() for i = #sides, 1, -1 do local s = sides[i] if s.kind ~= "Edit" then s.alive = false if s.mods.Link then s.mods.Link.disconnect() end task.wait(.05) table.remove(sides, i) end end relay = nil end

openSide("Edit")
local function dump(i)
	local o = { class = i.ClassName, name = i.Name, kids = {} }
	for _, k in { "Size", "Position", "AnchorPoint", "BackgroundColor3", "BackgroundTransparency", "Text", "TextColor3", "TextSize", "LayoutOrder", "Color", "Transparency", "Padding", "PaddingBottom", "CornerRadius", "MaxSize", "Scale", "TextYAlignment" } do
		local ok, v = pcall(function() return i[k] end)
		if ok and v ~= nil then o[k] = if typeof(v) == "UDim2" then { v.X.Scale, v.X.Offset, v.Y.Scale, v.Y.Offset } elseif typeof(v) == "Color3" then "#" .. v:ToHex() elseif typeof(v) == "Vector2" then { v.X, v.Y } elseif typeof(v) == "UDim" then { v.Scale, v.Offset } elseif typeof(v) == "EnumItem" then v.Name else v end
	end
	for _, k in i:GetChildren() do table.insert(o.kids, dump(k)) end
	return o
end
net.serve(tonumber(process.env.CONTROL) or 4999, function(r)
	if r.path == "/press" then event(edit.window:FindFirstChild("Connect", true), "Activated"):Fire()
	elseif r.path == "/open" then edit.opener.Click:Fire()
	elseif r.path == "/dump" then
		local out = {}
		local function walk(i, path)
			for _, k in i:GetChildren() do
				local o = { class = k.ClassName, name = k.Name, path = path .. "\0" .. k.Name }
				if k:IsA("LuaSourceContainer") then o.source = k.Source end
				if k:IsA("BasePart") and k.ClassName ~= "Terrain" then local s, c = k.Size, k.CFrame o.size = { s.X, s.Y, s.Z } o.cf = { c:GetComponents() } o.color = k.Color:ToHex() o.material = k.Material.Name o.t = k.Transparency end
				if k:IsA("GuiBase") or k:IsA("UIComponent") then o.gui = true for _, p in { "Text", "TextSize", "TextScaled", "Visible" } do local ok, v = pcall(function() return k[p] end) if ok and v ~= nil then o[p] = v end end end
				table.insert(out, o) walk(k, o.path)
			end
		end
		for _, s in edit.game:GetChildren() do walk(s, s.ClassName) end
		return { status = 200, body = serde.encode("json", out) }
	elseif r.path == "/quit" then edit.unloading:Fire() end
	task.wait(.1)
	return { status = 200, body = serde.encode("json", { state = edit.mods.Link.state, window = dump(edit.window), enabled = edit.window.Enabled, icon = edit.opener.Icon, log = log, settings = settings, sides = #sides }) }
end)
