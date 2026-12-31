---
title: Progression, levels and rewards
about: XP, levels, upgrades, rebirths, daily rewards, unlocks and pacing
tags: progression level levels xp experience rank rebirth prestige upgrade upgrades unlock daily reward rewards streak badge achievement quest battle pass offline playtime chest
needs: datastores, shop
sources: production/game-design/onboarding.md, reference/engine/classes/BadgeService.yaml, cloud-services/data-stores/best-practices.md
checked: 2026-12-31
---
**How it's built:** all progress in the player's one save, changed only by server modules; a config with the curve; an event to the client for the level-up show.
**Curves:** next level = `math.floor(100 * level ^ 1.5)`. First reward within 30 seconds, first unlock within 3 minutes, then each step a little longer. Income and prices grow at about the same rate.
**Daily reward:** save `LastDaily = os.time()` in the player's data, on the server. Ready when `os.time() - LastDaily >= 24 * 3600` (or a new UTC day: `os.time() // 86400`). Set the time first, then pay, so a double click pays once. Tell them how long is left. Streak: broken when more than 48 hours passed. An attribute or a table alone is gone when they leave.
**Structure:** ServerScriptService/ProgressionService, Shared/ProgressionConfig, fields in PlayerData with a default for old saves, Remotes for the show, the object in the world with a ProximityPrompt.
**Goes wrong:** the client's clock decides; time kept only in memory; a new field is nil in old saves; the reward goes to leaderstats and not to the saved data; paying from two scripts; numbers without a limit that break the text on screen (shorten: 1.2K, 3.4M).
**Check:** claim twice quickly, leave and come back, an old save without the field, exactly at the limit, several levels at once.
