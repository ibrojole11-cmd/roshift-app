local ShopData = {}

-- Currency used by the shop
ShopData.CurrencyName = "Coins"
ShopData.CurrencyIcon = "rbxassetid://2859190429"

-- Every item that can be bought
ShopData.Items = {
	{
		Id = "speed_boots",
		Name = "Speed Boots",
		Description = "Run a little faster.",
		Price = 150,
		Icon = "rbxassetid://60311014",
		-- What the item actually does (handled by the shop server)
		Effect = "WalkSpeed",
		Value = 16,
	},
	{
		Id = "jump_coil",
		Name = "Jump Coil",
		Description = "Jump higher.",
		Price = 250,
		Icon = "rbxassetid://228233889",
		Effect = "JumpPower",
		Value = 70,
	},
	{
		Id = "gold_ring",
		Name = "Gold Ring",
		Description = "Earn +1 coin every minute.",
		Price = 500,
		Icon = "rbxassetid://12409510",
		Effect = "None",
		Value = 0,
	},
	{
		Id = "mystery_box",
		Name = "Mystery Box",
		Description = "A random surprise.",
		Price = 1000,
		Icon = "rbxassetid://1565370643",
		Effect = "None",
		Value = 0,
	},
}

function ShopData.GetItem(id)
	for _, item in ipairs(ShopData.Items) do
		if item.Id == id then
			return item
		end
	end
	return nil
end

return ShopData
