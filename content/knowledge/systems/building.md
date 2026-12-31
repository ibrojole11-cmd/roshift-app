---
title: Player building and tycoons
about: Placing things on a plot, grids, previews, saving a base, tycoon buttons and droppers
tags: build building place placement tycoon plot base house furniture grid snap rotate dropper conveyor sandbox decorate claim owner
needs: remotes, datastores, physics
guide: building
sources: workspace/raycasting.md, cloud-services/data-stores/best-practices.md, scripting/security/client-server-boundary.md
checked: 2026-12-31
---
**How it's built:** the client shows a see-through preview that follows the mouse or finger. On click it sends item id, position in the plot and turn. The server checks and makes the real one from ServerStorage.
**Server checks:** the plot is yours, the item exists and you have it, position is a number on the grid and inside the plot, nothing in the way (GetPartBoundsInBox), under the limit. Round to the grid on the server as well.
**Save** each thing as `{ id, x, y, z, r }` relative to the plot's CFrame, so it fits on every plot. Load in pieces with task.wait.
**Tycoon:** a plot template in ServerStorage, claim by a door, Owner as attribute, buttons with Price, Unlocks and Needs as attributes, one script for all of them through tags. Dropper → conveyor (AssemblyLinearVelocity on an anchored part) → collector that destroys the part and adds the money on the server.
**Goes wrong:** a script in every button; drops that never disappear (lifetime 20 s and a limit); the plot stays taken after leaving; things from the last owner; the client decides where things may stand; buying the same button twice.
**Check:** claim, leave, another player claims, load a full base, build at the edge.
