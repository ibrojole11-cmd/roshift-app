---
title: RemoteEvents and RemoteFunctions done safely
about: Naming, direction, checking arguments, limiting how often, and mistakes that break them
tags: remote remotes remoteevent remotefunction fireserver fireclient fireallclients invokeserver onserverevent onclientevent onserverinvoke argument arguments validate rate limit cooldown throttle spam network
needs: server-authority, replication
sources: scripting/events/remote.md, scripting/security/client-server-boundary.md, reference/engine/classes/RemoteEvent.yaml, reference/engine/classes/RemoteFunction.yaml
checked: 2026-12-31
---
```lua
local lastUse: { [Player]: number } = {}
BuyItem.OnServerEvent:Connect(function(player: Player, id: unknown)
	local now = os.clock()
	if now - (lastUse[player] or 0) < 0.2 then return end -- too fast
	lastUse[player] = now
	if type(id) ~= "string" then return end -- wrong kind of value
	local item = Config.Items[id]
	if not item then return end -- doesn't exist
	ShopService.buy(player, id) -- looks the price up itself
end)
Players.PlayerRemoving:Connect(function(player) lastUse[player] = nil end)
```
- The first argument on the server is always the player, added by Roblox. The client doesn't send it.
- Numbers: also refuse NaN and endless ones: `n ~= n or math.abs(n) == math.huge`, then check whole number, minimum and maximum. Tables: check each field and the size. Instances: check IsA and that it is where it should be.
- RemoteFunction: only client asks server, and always return something. Never InvokeClient: a player who leaves or cheats keeps your server waiting for ever.
- One remote for each action with a clear name, all in ReplicatedStorage.Remotes, made in Edit or by the server at the start. Clients use WaitForChild.
- UnreliableRemoteEvent for effects that may get lost. Messages over 1000 bytes are dropped there.
- What doesn't get across: functions, metatables, tables with mixed keys, and things the other side can't see (they arrive as nil).
- About 500 events a second per client is the limit for all of them together.
- "Remote event invocation discarded" means nobody listens on the other side: a wrong name, or a script that stopped.
