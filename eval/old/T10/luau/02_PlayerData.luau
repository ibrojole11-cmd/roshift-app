-- Everything about a player's saved data goes through here
local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local CoinsChanged = ReplicatedStorage.Remotes.CoinsChanged

local store = DataStoreService:GetDataStore("PlayerData_v1")
local PlayerData = {}
local profiles = {}

function PlayerData.Load(player)
	local ok, saved = pcall(function()
		return store:GetAsync("Player_" .. player.UserId)
	end)
	profiles[player] = (ok and saved) or { Coins = Config.StartCoins, Owned = {} }
	return profiles[player]
end

function PlayerData.Get(player)
	return profiles[player]
end

function PlayerData.AddCoins(player, amount)
	local data = profiles[player]
	if not data then return end
	data.Coins += amount
	player.leaderstats.Coins.Value = data.Coins
	CoinsChanged:FireClient(player, data.Coins)
end

function PlayerData.Spend(player, amount)
	local data = profiles[player]
	if not data or data.Coins < amount then return false end
	PlayerData.AddCoins(player, -amount)
	return true
end

function PlayerData.Save(player)
	local data = profiles[player]
	if not data then return end
	pcall(function()
		store:SetAsync("Player_" .. player.UserId, data)
	end)
	profiles[player] = nil
end

return PlayerData
