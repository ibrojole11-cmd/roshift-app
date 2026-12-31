---
title: Modules, dependencies and code structure
about: Organising a codebase: services, controllers, dependencies, start order and config
tags: module modules modulescript require architecture structure organisation organization dependency dependencies circular service controller framework init start config settings reusable clean code
needs: scripts-run, types
sources: scripting/module.md, scripting/locations.md
checked: 2026-12-31
---
- One script starts each side. All the rest is modules with one job each: CombatService, ShopService, PlayerData on the server; HudController, ShopController on the client; Config, Types and Remotes shared.
- Order: require all of them first, then call `Module.start()` on each. Nothing connects or waits while it is being required, so the order can't break.
- Dependencies go one way: game systems use PlayerData and Config, never the other way. When data has to tell others something, it offers a signal (BindableEvent) or a callback.
- All numbers a designer would change (prices, damage, times) live in one Config table, typed, frozen with table.freeze.
- A module returns a table with few, clear functions. What others must not touch stays local.

```lua
--!strict
local ShopService = {}
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local PlayerData = require(script.Parent.PlayerData)
function ShopService.buy(player: Player, id: string): (boolean, string)
	local item = Config.Items[id]
	if not item then return false, "Unknown item" end
	-- check, take the money, give the item
end
function ShopService.start()
	-- listen to the remotes
end
return ShopService
```
- When is it too much? A door needs one tagged script, not a framework. Split when a script does two jobs, is used twice, or passes 300 lines. In a game that has its own style, follow that.
