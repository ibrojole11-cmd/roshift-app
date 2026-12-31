---
title: Player profiles
about: One module that owns every player's saved data for the whole game
tags: playerdata player data profile profiles stats leaderstats save load template default coins module session
needs: datastores, modules
sources: cloud-services/data-stores/player-data-purchasing.md, players/leaderboards.md
checked: 2026-12-31
---
**How it's built:** ServerScriptService/PlayerData, the only script that touches the DataStore. Others call its functions.
**Functions:** `load(player)`, `get(player)` (nil until loaded), `waitFor(player)`, `AddCoins(player, n)`, `Spend(player, n) → boolean`, `save(player)`, and a `Changed` signal so the HUD and leaderstats follow by themselves.
**Template:** `{ Version = 1, Coins = 0, Owned = {}, Settings = {} }`. After loading, copy in every missing field (deep), so new features work for old players.
**Joining:** load → make leaderstats → fire "ready". Everything that needs data waits for ready.
**Leaving:** save once, then clear the table. PlayerRemoving and BindToClose can both fire: a `saving[player]` flag keeps it to one.
**Goes wrong:** a second script opens its own DataStore for coins and the two overwrite each other; other systems change leaderstats.Value and it is lost; data used before it has loaded; a failed load saved as an empty profile.
**When a game already has such a module:** add your field to its template and a small function next to the others. Don't make a new store.
**Check:** join, earn, leave, join; two players; Studio without API access; the server closing.
