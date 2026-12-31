---
title: Quests and objectives
about: Tasks with goals, progress, rewards, chains, and showing where to go
tags: quest quests mission missions objective objectives task goal progress collect tutorial story chapter marker npc
needs: player-data, dialogue
sources: scripting/events/bindable.md, cloud-services/data-stores/best-practices.md
checked: 2026-12-31
---
**How it's built:** Shared/QuestConfig as data: `{ id, title, goals = { { kind = "Kill", what = "Zombie", count = 5 } }, reward = { Coins = 100 }, needs = { "FirstSteps" } }`. A server QuestService listens to game events: `QuestService.report(player, "Kill", "Zombie", 1)`. Other systems only report, they know nothing about quests.
**Saved for each player:** active `{ [id] = { progress for each goal } }` and done `{ [id] = true }`.
**Structure:** QuestService, QuestConfig, Remotes/QuestUpdated, a tracker on the HUD (title, 3/5, a small tick with sound), a marker above the next goal.
**Finish:** check on the server, mark as done, then pay. Once.
**Goes wrong:** goals counted on the client; progress lost on leaving; the reward paid twice when the last two goals arrive together; a quest that can't be finished because the thing is already done or gone; a changed config that breaks saves (keep ids for ever).
**Check:** accept, leave, come back, finish, try again, two quests that count the same thing.
