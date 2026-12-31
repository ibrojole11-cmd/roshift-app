local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local PlayerData = require(script.Parent.Services.PlayerData)
local folder = workspace.Coins

local SPAWN_EVERY = 2
local MAX_COINS = 40
local COIN_LIFETIME = 30

local active = 0

local function spawnCoin()
	if active >= MAX_COINS then
		return
	end

	local coin = Instance.new("Part")
	coin.Name = "Coin"
	coin.Shape = Enum.PartType.Cylinder
	coin.Size = Vector3.new(0.4, 3, 3)
	coin.Color = Color3.fromRGB(255, 200, 40)
	coin.Anchored = true
	coin.CanCollide = false
	coin.Position = Vector3.new(math.random(-90, 90), 2, math.random(-90, 90))
	coin.Parent = folder

	active += 1

	local collected = false

	coin.Touched:Connect(function(hit)
		if collected then return end
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if player then
			collected = true
			PlayerData.AddCoins(player, Config.CoinValue)
			coin:Destroy()
			active -= 1
		end
	end)

	task.delay(COIN_LIFETIME, function()
		if coin.Parent then
			coin:Destroy()
			active -= 1
		end
	end)
end

while true do
	task.wait(SPAWN_EVERY)
	spawnCoin()
end
