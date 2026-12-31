---
title: Services and where things live
about: What each container in the Explorer is for, who can see it, and what belongs in it
tags: service services explorer hierarchy container workspace replicatedstorage serverscriptservice serverstorage starterplayer startergui starterpack replicatedfirst lighting soundservice teams structure organise organize folder where put place project layout
needs: scripts-run, replication
sources: projects/data-model.md, scripting/locations.md, projects/client-server.md
checked: 2026-12-31
---
| Place | Who sees it | Put here |
|---|---|---|
| Workspace | everyone (streamed) | the 3D world: map, NPCs, pickups, in folders by kind |
| ServerScriptService | server only | Scripts and server-only ModuleScripts |
| ServerStorage | server only | templates to clone later: weapons, maps, monsters |
| ReplicatedStorage | everyone | shared modules, a Remotes folder, things clients clone (effects, UI pieces) |
| ReplicatedFirst | client, first | only a loading screen |
| StarterPlayer.StarterPlayerScripts | client, once per join | client controllers |
| StarterPlayer.StarterCharacterScripts | client, every spawn | code for this one character |
| StarterGui | copied to PlayerGui on spawn | ScreenGuis. Set ResetOnSpawn = false to keep them after dying |
| StarterPack | copied to Backpack on spawn | Tools everyone starts with |
| Lighting / SoundService / Teams | everyone | sky, atmosphere and post effects / music and SoundGroups / Team objects |

- What runs is a copy: change player.PlayerGui, player.Backpack or player.PlayerScripts during play, not the Starter containers.
- Anything a cheater must not read or take stays in ServerStorage or ServerScriptService. Everything in ReplicatedStorage, Workspace and the Starter containers can be read by every player, code included.
- A clean game: ServerScriptService/Main (one Script that starts things) + Services folder of ModuleScripts; ReplicatedStorage/Shared (config, types), ReplicatedStorage/Remotes; StarterPlayerScripts/Client + Controllers. Fit into the layout a game already has instead of adding a second one.
