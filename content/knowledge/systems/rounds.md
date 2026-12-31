---
title: Rounds and minigames
about: Lobby, countdown, match, result, and doing it all again
tags: round rounds match matches minigame intermission lobby countdown timer winner win lose vote map arena battle royale last standing team game manager gamemode
needs: teams-players, async, cleanup
sources: reference/engine/classes/Players.yaml, reference/engine/classes/Workspace.yaml, players/teams.md
checked: 2026-12-31
---
**How it's built:** one server module with one loop and clear states: Waiting (too few players) → Intermission (15 s) → Loading (map, teleport) → Playing → Results (6 s) → clean up → again.
**Structure:** ServerScriptService/RoundService, ServerStorage/Maps, Shared/RoundConfig (MinPlayers, times, rewards), state in ReplicatedStorage attributes (`State`, `EndsAt`) so late joiners see it at once, a HUD that counts down from `EndsAt - workspace:GetServerTimeNow()`.
**Who is in:** a list `alive[player]` made at the start. Remove on Died, on leaving, and never add in the middle: late joiners watch.
**The end:** time over, one or no players left, or the goal reached. Test it with an event, not only once a second. Work out the winner once, pay through PlayerData, then one clean function removes the map, tools, enemies and connections.
**Goes wrong:** the loop stops for ever after one error (pcall each round and start the next); a winner who left; two rounds at once; tools kept from the last round; everyone teleported into the same spot; the round goes on with 0 players; respawning into the arena.
**Check:** play two rounds in a row, everyone dies at once, the last one leaves, one joins in the middle, only one player on the server.
