---
title: Making code and places fast
about: Where time goes, budgets, and what really helps
tags: performance fast slow fps optimise optimize lag laggy stutter ping network traffic microprofiler parallel actor native draw calls triangles budget mobile low end
needs: cleanup
sources: performance-optimization/improve.md, performance-optimization/design.md, luau/native-code-gen.md, scripting/multithreading.md
checked: 2026-12-31
---
- Find the cause first (Developer Console, MicroProfiler Ctrl F6, counting instances). Then change that one thing and measure again.
- Budgets that keep phones happy: 60 pictures a second is 16 ms for everything, under about 500 thousand triangles in view, few unanchored parts, few lights with shadows.
- Scripts: no GetDescendants, FindFirstChild chains or new tables each frame. Keep references in locals. Many NPCs share one loop at 5 to 10 times a second and think less often when nobody is near.
- Network: send changes, not everything each frame. Positions of effects: one event with the start and direction, let clients draw it. UnreliableRemoteEvent for what may get lost. Never fire a remote on Heartbeat or while the mouse moves without a limit (20 a second is plenty).
- Parts: anchor what never moves, turn off CanCollide, CanTouch, CanQuery and CastShadow on small details, use the same MeshId, material and colour again so they are drawn together, StreamingEnabled for big maps.
- `--!native` and `@native` help heavy maths, not ordinary game code. Actors with task.desynchronize help when one big job splits into equal parts.
- string joining in long loops: table.concat. table.create for big lists. Squared distances aren't worth it: Magnitude is fast.
