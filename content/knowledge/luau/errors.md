---
title: Error handling and debugging
about: pcall, retries, reading errors, and finding the real cause of a bug
tags: error errors pcall xpcall assert warn bug bugs debug debugging broken fix not working nil attempt to index stack trace retry output log crash
needs: scripts-run
sources: luau/functions.md, studio/debugging.md, reference/engine/globals/LuaGlobals.yaml
checked: 2026-12-31
---
- pcall what can fail through no fault of yours: DataStore, MarketplaceService, TeleportService, HttpService, TextService, ComputeAsync, thumbnails. Not your own logic: hiding a bug makes it harder to find.
- `local ok, result = pcall(function() return store:GetAsync(key) end)`. When not ok: warn with what and who, try again with growing waits (1, 2, 4 s) a few times, then a safe fallback the player can see.

**Reading errors**
- `attempt to index nil with 'X'`: the thing left of the dot is nil. Look at where it came from: a wrong name, not loaded yet, gone, or a function that returned nothing.
- `X is not a valid member of Folder "…"`: a wrong path, a typo, or it's made later (WaitForChild).
- `Infinite yield possible on …:WaitForChild("X")`: that name never appears there. Compare the names letter by letter.
- `attempt to call a nil value`: a typo in a function's name, or the module doesn't return it.
- `Requested module experienced an error while loading`: the first error above it is the real one.

**Finding the cause**
1. Follow the whole chain once: input → client → remote → server check → data → answer → screen. Read every script on it before changing one.
2. A bug report often has more than one cause. List everything wrong on the chain, then fix all of it.
3. Fix the cause, not the sign. `if x then` around a nil hides it.
4. Run the exact thing that failed again, and read the Output on both sides.
