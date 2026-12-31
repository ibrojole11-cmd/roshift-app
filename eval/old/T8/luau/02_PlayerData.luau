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
	profiles[player] = (ok and saved) or { Coins = Config.StartCoins, Owned = {}, LastDaily = 0 }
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

function PlayerData.CanClaimDaily(player)
		local data = profiles[player]
		if not data then return false, 0 end
		local now = os.time()
		local last = data.LastDaily or 0
		if now - last >= 86400 then
			return true, 0
		end
		return false, 86400 - (now - last)
	end

function PlayerData.ClaimDaily(player)
	local data = profiles[player]
	if not data then return false end
	local ok, can = PlayerData.CanClaimDaily(player)
	if not can then return false end
	data.LastDaily = os.time()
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
