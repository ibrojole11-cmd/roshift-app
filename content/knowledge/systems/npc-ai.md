---
title: NPCs and enemy behaviour
about: Enemies that notice, chase, attack, lose sight, die and come back, for many players
tags: npc npcs enemy enemies zombie zombies monster monsters ai chase chasing follow attack mob boss patrol guard pathfinding pathfind wander aggro behaviour behavior state machine teacher hunter creature spawn wave
needs: physics, async, cleanup, combat
guide: enemies
sources: characters/pathfinding.md, physics/network-ownership.md, reference/engine/classes/Humanoid.yaml
checked: 2026-12-31
---
**"Make them chase me and attack when close" means:** find the nearest living player in sight range, walk there around walls, stop at arm's length, hit with a wind-up and a cooldown, give up when they are too far, die properly, give a reward, and work for every player.
**How it's built:** one server Script or module drives all enemies, found by folder or CollectionService tag, with settings in Config (Sight 60, LoseSight 90, AttackRange 5, Damage 10, Cooldown 1.2, Speed 14).
**States:** Idle or Patrol → Chase → Attack → Return → Dead. Think 5 to 10 times a second, not each frame.
**Walking:** clear line (Raycast) and less than about 25 studs: `humanoid:MoveTo(target.Position)`. Otherwise PathfindingService:CreatePath with AgentRadius and AgentHeight of the enemy, ComputeAsync in pcall, follow the waypoints, jump where Action is Jump, and make a new path when the goal moved more than about 6 studs or path.Blocked fires. MoveTo gives up after 8 seconds, so call it again.
**Set up each one:** not anchored, PrimaryPart or HumanoidRootPart, `root:SetNetworkOwner(nil)`, a run and an attack animation played by the server.
**Death:** Humanoid.Died once → stop its loop, reward whoever hurt it last (attribute or damage table), fade out, Destroy, spawn a new one from a template in ServerStorage after a time.
**Goes wrong:** anchored enemies don't move; a loop for a dead enemy goes on; chasing players who are dead or spawning; damage each frame because the cooldown is missing; a reward but no weapon to kill it with; all of them standing in one spot (give each a small offset).
**Check:** walls in between, two players, player dies or leaves while chased, enemy killed during its wind-up, coins really go up. Working code: guide enemies.
