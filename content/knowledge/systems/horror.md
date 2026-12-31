---
title: Horror games
about: Fear, dark places, a monster that hunts, hiding, sound and objectives with friends
tags: horror scary fear dark night school teacher monster jumpscare hide hiding flashlight backrooms escape notebook key chase survival spooky
needs: npc-ai, terrain-world, rounds
guide: games
sources: environment/lighting.md, characters/pathfinding.md, sound/index.md
checked: 2026-12-31
---
**What makes it scary:** not seeing enough, hearing it before you see it, and safe moments in between. Show the monster rarely in the first minutes.
**How it's built:** the server runs the monster with states Patrol → Investigate (goes to a noise) → Chase → Search (10 to 20 s around the last place) → Patrol. It sees with distance, angle and Raycast, and hears events with a loudness: running 45 studs, walking 15, crouching 0, doors 30.
**Gets harder** with each item found: speed, hearing and sight up a step from a table, lights go out, a new area opens. Always a little slower than a sprinting player, whose stamina ends.
**Friends:** items count for the whole group, shown as 3/5 for all. Caught: you're out and watch the others, or a friend can bring you back. All caught ends it. Decide what happens when someone leaves with an item (it counts already) or joins late (watches, or starts at the entrance).
**Hiding:** lockers with a prompt, the server notes who is inside, the monster checks one when it saw you go in.
**Mood:** ClockTime 0, dark Ambient but never pitch black on a phone, an Atmosphere, few warm lamps, a flashlight with a battery, room sounds, footsteps, a heartbeat that gets louder near it.
**Goes wrong:** the monster camps at the exit or a hiding place; stuck in doors (make openings 6 studs wide or its AgentRadius smaller); loud jumpscares again and again; the exit can be opened by a client.
**Check:** the whole way from start to escape, alone and with two.
