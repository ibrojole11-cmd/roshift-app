---
title: Saving that doesn't lose data
about: DataStoreService: load, save, retries, limits, session locking and versions
tags: datastore datastores save saving load loading data persistence persistent profile profileservice profilestore session lock updateasync setasync getasync bindtoclose leaderboard ordereddatastore throttle budget lose lost reset
needs: errors, async
sources: cloud-services/data-stores/index.md, cloud-services/data-stores/best-practices.md, cloud-services/data-stores/error-codes-and-limits.md, cloud-services/data-stores/player-data-purchasing.md
checked: 2026-12-31
---
1. **Load once** when the player joins, with pcall and a few retries. Keep the data in a server table and change only that during play.
2. **If loading failed, never save.** Mark it (`loaded[player] = false`), tell the player, don't let them play with empty data that would replace the real one.
3. **Fill up** missing fields from a template, so old saves work with new features. Keep a Version number for bigger changes.
4. **Save** in PlayerRemoving, every few minutes, after a purchase with Robux, and in game:BindToClose for all players at the same time (task.spawn each, wait at most about 25 of the 30 seconds).
5. Use UpdateAsync when two servers could write the same key. SetAsync overwrites without looking.
6. **Session lock**: when a player switches servers, the new one can load before the old one has saved. Store which server has the profile and since when (`JobId`, os.time), and don't load while a fresh lock is there. ProfileStore does this for you.

- One store, one key per player: `Player_{UserId}`. Never the name. One table with all that belongs together.
- Only plain data: no Instances, Vector3, functions, or tables with both numbered and named keys. Biggest size per key 4 MB.
- Requests are limited (60 + 10 for each player a minute is a safe rule for one server). Never save on every coin.
- Renaming a field in the save loses what players had: read the old name once and move it over.
- Leaderboards: OrderedDataStore with whole numbers, refreshed about once a minute.
- In Studio saving only works when the place is published and "Enable Studio Access to API Services" is on. Handle the error with a warning instead of breaking the game.
- Receipts (ProcessReceipt): give the item, save, then return PurchaseGranted. Remember PurchaseId so nothing is given twice.
