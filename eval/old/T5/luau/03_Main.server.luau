local Players = game:GetService("Players")
local PlayerData = require(script.Parent.Services.PlayerData)

local function added(player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	local coins = Instance.new("IntValue")
	coins.Name = "Coins"
	coins.Parent = stats
	stats.Parent = player
	local data = PlayerData.Load(player)
	coins.Value = data.Coins
end

Players.PlayerAdded:Connect(added)
for _, player in Players:GetPlayers() do
	task.spawn(added, player)
end
Players.PlayerRemoving:Connect(PlayerData.Save)
