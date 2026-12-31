---
title: Simulators and idle games
about: Click, collect, sell, upgrade, pets, zones and rebirths, with numbers that grow
tags: simulator sim clicker idle click pets pet hatch egg zone zones rebirth backpack sell multiplier auto farm mining grow garden
needs: progression, shop, player-data
sources: production/game-design/index.md, scripting/events/remote.md
checked: 2026-12-31
---
**The loop:** act → get stuff → bag full → sell → upgrade → stronger → new zone → rebirth for a multiplier. Every step has its own sound, number that pops up and bar that fills.
**How it's built:** server modules for Collect, Sell, Upgrades, Pets and Zones around one PlayerData. All power is worked out in one function: base × tool × pets × rebirth × boosts.
**Clicks:** the client sends "I clicked", the server gives at most what is possible in that time (about 10 a second). Things to collect: the client may show them, the server keeps the count and place.
**Pets and eggs:** the server picks with weights and shows the chances (the rules demand that for paid random items). Pets that follow are moved by each client, not by the server.
**Numbers:** doubles go to 1e308 but the text doesn't: shorten to 1.25M. Store whole numbers.
**Goes wrong:** a remote for each click without a limit; 200 pets moved by the server; upgrades that aren't worth it (10 to 30 seconds of play each at the start); a zone door that only opens on the client.
**Check:** time from start to first upgrade (under a minute), full bag, rebirth keeps what it should, autoclicker.
