local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local PlayerData = require(script.Parent.Services.PlayerData)
local folder = workspace.Coins

RunService.Heartbeat:Connect(function()
	local coin = Instance.new("Part")
	coin.Shape = Enum.PartType.Cylinder
	coin.Size = Vector3.new(0.4, 3, 3)
	coin.Color = Color3.fromRGB(255, 200, 40)
	coin.Anchored = true
	coin.CanCollide = false
	coin.Position = Vector3.new(math.random(-90, 90), 2, math.random(-90, 90))
	coin.Parent = folder
	coin.Touched:Connect(function(hit)
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if player then
			PlayerData.AddCoins(player, Config.CoinValue)
			coin.Transparency = 1
		end
	end)
end)
