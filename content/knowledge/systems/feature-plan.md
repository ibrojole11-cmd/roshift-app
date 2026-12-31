---
title: From a short wish to a complete feature
about: How to find out what a short request needs, and how to plan it at the right size
tags: plan planning feature idea make add create system game complete finished whole build me want architecture design scope
needs: modules, server-authority
guide: games
sources: production/game-design/index.md, scripting/locations.md
checked: 2026-12-31
---
**Read the wish as a player would.** For every system answer: who does it (every player, or one), what starts it, what happens step by step, what the player sees and hears, what ends it, what it gives, what is kept when they leave, what can go wrong, what can be cheated.
**Example: "Make the enemies chase me and attack when they get close."** "Me" is every player. Chase needs: which enemies, how far they see, walking around walls, giving up. Attack needs: a range, a wind-up you can see, a cooldown, damage on the server. Then: death, the loop ending, coming back. And a way to fight, if there is none.
**The right size:** one thing to change → just change it, no plan. A feature → name the scripts, remotes and data first in a few lines, then build. A game → the core loop first, playable, then the rest around it.
**Plan of a feature:** 1 data (config, what is saved), 2 server rules, 3 remotes, 4 the world objects, 5 client input and screen, 6 feedback, 7 try it.
**Use what is there.** An existing money module, message remote or shop gets one more function. Only make a new system when none does that job.
**It's complete when** a player can start it, understand it without help, win or lose it, do it again, and nothing is left behind.
