local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local BuyItem = ReplicatedStorage.Remotes.BuyItem

BuyItem.OnServerEvent:Connect(function(plr, item, price)
	local player = Players.LocalPlayer
	local coins = player.leaderstats.Coin
	if coins.Value > price then
		coins.Value = coins.Value - price
		if item == "Speed" then
			player.Character.Humanoid.WalkSpeed = 32
		elseif item == "Jump" then
			player.Character.Humanoid.JumpPower = 90
		elseif item == "Sword" then
			ReplicatedStorage.Items.Sword:Clone().Parent = player.Backpack
		end
	end
end)
