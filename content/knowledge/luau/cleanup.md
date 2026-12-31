---
title: Memory and cleaning up
about: Leaks from connections, tables and instances, and how to end things
tags: memory leak leaks cleanup clean connection connections disconnect destroy maid janitor trove laggy lag slower over time garbage weak table
needs: instances
sources: performance-optimization/improve.md, performance-optimization/identify.md, reference/engine/classes/Instance.yaml
checked: 2026-12-31
---
**A game that gets slower the longer it runs almost always makes something and never removes it.** Look for:
- Instance.new or Clone in a loop, in Heartbeat or in an event, without Destroy, a lifetime or a limit.
- Things made invisible (Transparency = 1) or moved away instead of destroyed.
- `:Connect` inside another event (each spawn, each click, each round) without Disconnect. Handlers then run two, three, four times.
- Tables with players or models as keys that aren't cleared in PlayerRemoving or on Destroy.
- Loops that go on after the thing they are for has gone.
- Animation tracks and Sounds loaded again and again.

**Keep one bag per thing that ends** (a character, a round, a menu):
```lua
local bag: { any } = {}
local function keep(x) table.insert(bag, x) return x end
local function clean()
	for _, x in bag do
		if typeof(x) == "RBXScriptConnection" then x:Disconnect() elseif typeof(x) == "Instance" then x:Destroy() elseif type(x) == "thread" then task.cancel(x) end
	end
	table.clear(bag)
end
```
- Destroy() disconnects what is connected to that object itself. Connections from it to others, such as RunService or Players, stay: disconnect them yourself.
- Things that appear again and again: a limit (`#folder:GetChildren() < MAX`), a lifetime (Debris or task.delay), and a pool when there are hundreds.
- Measure it: count instances at two moments (`#workspace:GetDescendants()`), and LuauHeap in the Developer Console (F9).
