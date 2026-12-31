---
title: Players, characters, spawning and teams
about: The life of a player and a character, respawn, leaderstats, teams and spawns
tags: player players character characteradded playeradded respawn spawn spawnlocation leaderstats team teams humanoid died death join leave late playerremoving
needs: scripts-run
sources: players/index.md, players/teams.md, players/leaderboards.md, reference/engine/classes/Players.yaml
checked: 2026-12-31
---
```lua
local function onPlayer(player: Player)
	player.CharacterAdded:Connect(onCharacter)
	if player.Character then onCharacter(player.Character) end
end
Players.PlayerAdded:Connect(onPlayer)
for _, player in Players:GetPlayers() do task.spawn(onPlayer, player) end -- those who were faster than the script
```
- Every spawn makes a new character: connections, tracks and references to the old one are dead. Get `character:WaitForChild("Humanoid")` again.
- After anything that waits, check that `player.Parent` still exists. PlayerRemoving is the moment to save and to clear every table that has the player as key.
- leaderstats: a Folder called exactly `leaderstats` in the player, made on the server, with IntValue or StringValue inside. It is only a display: keep the real numbers in server data, and copy them to it.
- Teams: Team objects in the Teams service, player.Team set on the server. A SpawnLocation with TeamColor and Neutral = false spawns that team.
- Spawn yourself for rounds: Players.CharacterAutoLoads = false, then player:LoadCharacterAsync(). While it's off, StarterGui isn't copied until the first load. Players.RespawnTime sets the wait.
- Move a character with `character:PivotTo(cframe)` on the server, a little above the floor.
