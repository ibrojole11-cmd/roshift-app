local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Inventory = require(ReplicatedStorage:WaitForChild("Inventory"))

local InventoryServer = {}
InventoryServer.__index = InventoryServer

local SAVE_KEY = "Inventory_v1"
local dataStore = DataStoreService:GetDataStore(SAVE_KEY)

-- Player -> Inventory
local playerInventories: {[Player]: Inventory.Inventory} = {}

---
-- Get the Inventory object for a player (nil until loaded).
function InventoryServer:GetInventory(player: Player): Inventory.Inventory?
	return playerInventories[player]
end

---
-- Add items to a player's inventory.
-- @returns success, leftover, errorMessage
function InventoryServer:AddItem(player: Player, itemId: string, amount: number): (boolean, number, string?)
	local inv = self:GetInventory(player)
	if not inv then
		return false, 0, "Inventory not loaded"
	end
	return inv:AddItem(itemId, amount)
end

---
-- Remove items from a player's inventory.
-- @returns success, errorMessage
function InventoryServer:RemoveItem(player: Player, itemId: string, amount: number): (boolean, string?)
	local inv = self:GetInventory(player)
	if not inv then
		return false, "Inventory not loaded"
	end
	return inv:RemoveItem(itemId, amount)
end

---
-- Get total amount of an item a player has.
function InventoryServer:GetItemAmount(player: Player, itemId: string): number
	local inv = self:GetInventory(player)
	if not inv then
		return 0
	end
	return inv:GetItemAmount(itemId)
end

---
-- Check if player has enough of an item.
function InventoryServer:HasItem(player: Player, itemId: string, amount: number): boolean
	local inv = self:GetInventory(player)
	if not inv then
		return false
	end
	return inv:HasItem(itemId, amount)
end

local function loadInventory(player: Player)
	local success, data = pcall(function()
		return dataStore:GetAsync("Player_" .. player.UserId)
	end)

	local inv = Inventory.new()
	if success and data then
		local ok, err = pcall(function()
			inv:LoadData(data)
		end)
		if not ok then
			warn("InventoryServer: failed to load inventory for " .. player.Name .. ": " .. tostring(err))
		end
	end

	playerInventories[player] = inv
end

local function saveInventory(player: Player)
	local inv = playerInventories[player]
	if not inv then
		return
	end

	local success, err = pcall(function()
		dataStore:SetAsync("Player_" .. player.UserId, inv:SaveData())
	end)

	if not success then
		warn("InventoryServer: failed to save inventory for " .. player.Name .. ": " .. tostring(err))
	end
end

Players.PlayerAdded:Connect(loadInventory)

Players.PlayerRemoving:Connect(function(player)
	saveInventory(player)
	playerInventories[player] = nil
end)

-- Save remaining inventories when the server shuts down.
game:BindToClose(function()
	for player in pairs(playerInventories) do
		saveInventory(player)
	end
end)

return InventoryServer