local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local BuyItem = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("BuyItme")

local keys = { [Enum.KeyCode.One] = "Speed", [Enum.KeyCode.Two] = "Jump", [Enum.KeyCode.Three] = "Sword" }

UserInputService.InputBegan:Connect(function(input)
	local item = keys[input.KeyCode]
	if item then
		BuyItem:FireServer(item, Config.Items[item].Price)
	end
end)
