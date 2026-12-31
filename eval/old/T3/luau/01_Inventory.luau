local Inventory = {}
Inventory.__index = Inventory

type Slot = {
	ItemId: string,
	Amount: number,
}

type InventoryData = {
	MaxSlots: number?,
	Slots: {Slot}?,
}

local DEFAULT_MAX_SLOTS = 24
local DEFAULT_STACK_SIZE = 64

---
-- Create a new inventory.
-- @param maxSlots Maximum number of item stacks the inventory can hold.
-- @param stackSize Maximum amount per stack.
function Inventory.new(maxSlots: number?, stackSize: number?)
	local self = setmetatable({}, Inventory)
	self.MaxSlots = maxSlots or DEFAULT_MAX_SLOTS
	self.StackSize = stackSize or DEFAULT_STACK_SIZE
	self.Slots = {} :: {Slot}
	return self
end

---
-- Add items. Existing stacks are filled first, then empty slots are used.
-- @returns success, leftoverAmount, errorMessage
function Inventory:AddItem(itemId: string, amount: number): (boolean, number, string?)
	if amount <= 0 then
		return false, 0, "Amount must be positive"
	end

	local remaining = amount

	-- 1. Top off existing stacks of the same item.
	for _, slot in ipairs(self.Slots) do
		if slot.ItemId == itemId then
			local space = self.StackSize - slot.Amount
			if space > 0 then
				local take = math.min(space, remaining)
				slot.Amount += take
				remaining -= take
				if remaining == 0 then
					return true, 0
				end
			end
		end
	end

	-- 2. Create new stacks in empty slots.
	while remaining > 0 do
		if #self.Slots >= self.MaxSlots then
			return false, remaining, "Inventory full"
		end
		local take = math.min(self.StackSize, remaining)
		table.insert(self.Slots, {
			ItemId = itemId,
			Amount = take,
		})
		remaining -= take
	end

	return true, 0
end

---
-- Remove items from the inventory.
-- @returns success, errorMessage
function Inventory:RemoveItem(itemId: string, amount: number): (boolean, string?)
	if amount <= 0 then
		return false, "Amount must be positive"
	end

	local remaining = amount

	for i = #self.Slots, 1, -1 do
		local slot = self.Slots[i]
		if slot.ItemId == itemId then
			local take = math.min(slot.Amount, remaining)
			slot.Amount -= take
			remaining -= take
			if slot.Amount <= 0 then
				table.remove(self.Slots, i)
			end
			if remaining == 0 then
				return true
			end
		end
	end

	return false, "Not enough items"
end

---
-- Get total amount of an item across all stacks.
function Inventory:GetItemAmount(itemId: string): number
	local total = 0
	for _, slot in ipairs(self.Slots) do
		if slot.ItemId == itemId then
			total += slot.Amount
		end
	end
	return total
end

---
-- Check if the player has at least this amount of an item.
function Inventory:HasItem(itemId: string, amount: number): boolean
	return self:GetItemAmount(itemId) >= amount
end

---
function Inventory:GetEmptySlots(): number
	return self.MaxSlots - #self.Slots
end

---
function Inventory:IsFull(): boolean
	return #self.Slots >= self.MaxSlots
end

---
function Inventory:SetMaxSlots(maxSlots: number)
	self.MaxSlots = maxSlots
end

---
-- Serialize for DataStore.
function Inventory:SaveData(): InventoryData
	local slots = {}
	for _, slot in ipairs(self.Slots) do
		table.insert(slots, {
			ItemId = slot.ItemId,
			Amount = slot.Amount,
		})
	end
	return {
		MaxSlots = self.MaxSlots,
		Slots = slots,
	}
end

---
-- Load from saved data.
function Inventory:LoadData(data: InventoryData)
	self.Slots = {}
	self.MaxSlots = data.MaxSlots or self.MaxSlots
	for _, slot in ipairs(data.Slots or {}) do
		table.insert(self.Slots, {
			ItemId = slot.ItemId,
			Amount = slot.Amount,
		})
	end
end

return Inventory