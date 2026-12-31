---
title: Combat
about: Melee and ranged fighting with hits, damage, combos and feedback
tags: combat fight fighting sword melee gun shoot weapon weapons attack hit damage pvp punch combo block parry slash bullet projectile kill
needs: remotes, physics, animations, network-physics
guide: combat
sources: players/tools.md, workspace/raycasting.md, scripting/security/client-server-boundary.md
checked: 2026-12-31
---
**How it's built:** input on the client → `Attack` remote (no damage number) → server checks and finds hits → Humanoid:TakeDamage → effects to everyone near.
**Structure:** ServerScriptService/CombatService (module), ReplicatedStorage/Shared/WeaponConfig (damage, range, cooldown, animation), Remotes/Attack and Remotes/HitEffect, StarterPlayerScripts/CombatController (input, own animation at once), Tools in ServerStorage.
**Server for one attack:** alive? holds that weapon? `now - last >= cooldown`? Then a box in front of the attacker with GetPartBoundsInBox, each Humanoid once, skip yourself and team mates, TakeDamage, and note who did it: `humanoid:SetAttribute("LastHitBy", player.UserId)` with the time, so the kill can be rewarded.
**Feels good:** animation at once on the client, hit after about 0.1 to 0.2 s, spark, sound, small knockback, a hit marker, 0.05 s of hit stop, health bar.
**Goes wrong:** client sends damage; one swing hits five times (each Humanoid once per swing); hit counted by Touched; cooldown only on the client; dead players attack; no reward because nobody noted the attacker; ForceField on spawn ignored (TakeDamage respects it, Health -= doesn't).
**Check:** two players at once, attack while dead, spamming the button, hitting a dead enemy, leaving during an attack.
