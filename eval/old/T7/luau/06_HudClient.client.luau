local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local player = Players.LocalPlayer
local hud = player:WaitForChild("PlayerGui"):WaitForChild("HUD")
local Remotes = ReplicatedStorage:WaitForChild("Remotes")

local function show(amount)
	hud.CoinsLabel.Text = "Coins: " .. amount
end

Remotes:WaitForChild("CoinsChanged").OnClientEvent:Connect(show)
show(player:WaitForChild("leaderstats"):WaitForChild("Coins").Value)

Remotes:WaitForChild("ShowMessage").OnClientEvent:Connect(function(text)
	hud.MessageLabel.Text = text
	task.wait(3)
	hud.MessageLabel.Text = ""
end)
