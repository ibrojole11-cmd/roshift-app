---
title: Waiting, threads and events
about: The task library, coroutines, signals, promises of timing, and race conditions
tags: async asynchronous task wait spawn delay defer coroutine coroutines thread yield event events signal bindableevent connect once race condition loop heartbeat timer timeout cancel parallel
needs: errors
sources: scripting/scheduler.md, reference/engine/libraries/task.yaml, scripting/events/index.md, scripting/events/deferred.md
checked: 2026-12-31
---
- task.wait, task.spawn (runs now), task.defer (a moment later), task.delay(seconds, fn), task.cancel(thread). wait, spawn and delay without task are outdated.
- Prefer events over checking in a loop: GetPropertyChangedSignal, ChildAdded, GetAttributeChangedSignal. A loop needs a wait inside and a way to end: `while enemy.Parent and humanoid.Health > 0 do … task.wait(0.2) end`.
- Every function that yields (WaitForChild, GetAsync, InvokeServer, task.wait, MoveToFinished:Wait) lets other code run meanwhile. After it, check again that the player, the character and the round still exist.
- Two at once: set the flag BEFORE you yield, not after it.

```lua
if busy[player] then return end
busy[player] = true
local ok, why = pcall(doTheSlowThing, player)
busy[player] = nil -- also after an error
```
- Take money before you wait for anything, and give it back when the rest fails.
- Timers: compare with os.clock() for short times, workspace:GetServerTimeNow() for countdowns everyone sees, os.time() for days. Send the end time once instead of a tick each second.
- Event order isn't promised between different events. With SignalBehavior Deferred, handlers run a little later, so don't count on a change being handled on the next line.
- Heartbeat for physics and game logic each frame (use dt), RenderStepped or BindToRenderStep only for camera and character looks on the client.
