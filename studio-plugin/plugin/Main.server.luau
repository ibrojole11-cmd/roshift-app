--!strict
-- Roshift for Roblox Studio, V4
if not plugin then
	return
end

local Link = require(script.Parent.Link)
local Tools = require(script.Parent.Tools)
local Util = require(script.Parent.Util)

-- TEST BUILD: uploads the logo to your own Roblox account once, so the toolbar button gets its icon.
-- Studio only allows it while Studio Settings > Allow Local Plugins To Create Assets is on. Set this to false before you publish
local UPLOAD_ICON = true

local dataModel = Util.dataModel()
Tools.plugin = plugin
Link.info = { place = game.Name, placeId = game.PlaceId, version = "V9" }

if dataModel ~= "Edit" then -- a playtest started: join in, without any window
	if dataModel == "Server" then
		Link.openRelay()
		task.spawn(function() -- a second way to stop the playtest, in case the server can't be reached from here
			local StudioTestService = game:GetService("StudioTestService")
			plugin:SetSetting("stop", false)
			while task.wait(1) do
				if plugin:GetSetting("stop") then
					plugin:SetSetting("stop", false)
					StudioTestService:EndTest("stopped")
				end
			end
		end)
	end
	if not plugin:GetSetting("paused") then
		Link.connect(Tools)
	end
	return
end

local Panel = require(script.Parent.Panel)
local toolbar = plugin:CreateToolbar("Roshift")
local opener = toolbar:CreateButton("RoshiftOpen", "Open Roshift", plugin:GetSetting("icon") or "", "Roshift")
opener.ClickableWhenViewportHidden = true

local function toggle()
	if Link.state == "off" then
		plugin:SetSetting("paused", false)
		Link.connect(Tools)
	else
		plugin:SetSetting("paused", true)
		Link.disconnect()
	end
end
local panel = Panel.new(plugin, toggle)
Tools.progress = panel.busy

opener.Click:Connect(function()
	panel.window.Enabled = not panel.window.Enabled
end)
panel.window:GetPropertyChangedSignal("Enabled"):Connect(function()
	opener:SetActive(panel.window.Enabled)
end)
opener:SetActive(panel.window.Enabled)

local tried = false
local function uploadIcon()
	if tried or not UPLOAD_ICON or plugin:GetSetting("icon") then
		return
	end
	tried = true
	local ok, uri = pcall(Tools.publish, Panel.logo(), Enum.AssetType.Image, "Roshift icon")
	if ok then
		plugin:SetSetting("icon", uri)
		opener.Icon = uri
	end
	pcall(Link.post, "/plugin/note", { note = if ok then `The Roshift icon was uploaded to your account ({uri}).` else `The toolbar icon isn't uploaded yet: {Util.why(uri)}` })
end

Link.changed = function(state)
	panel.show(state)
	if state == "on" then
		task.spawn(uploadIcon)
	end
end
plugin.Unloading:Connect(function()
	Link.changed = nil
	Link.disconnect()
end)

-- Every time Studio opens it connects by itself, even if you disconnected last time
plugin:SetSetting("paused", false)
Link.connect(Tools)
