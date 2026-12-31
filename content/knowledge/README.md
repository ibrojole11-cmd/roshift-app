# What Roshift's AI knows about Roblox

One subject for each file. `../library.js` reads them all when the app starts, finds the few that fit a request and gives only those to the AI. Nothing here is sent in full.

- `studio/` how Roblox Studio and the engine work
- `luau/` writing good Luau
- `safety/` cheating, remotes, saving
- `systems/` complete game systems: how they are built, what they need, what goes wrong, what to check
- `api.json` every class, member and enum of the engine in short form, made from the official docs by `../../build/api.py`

## A file
```
---
title: Shops, currency and purchases
about: one line on what is in it
tags: words people use when they need this, also slang
needs: names of other files that often go with it
guide: optional, the longer guide in ../skills.js that is sent along when something has to be built
sources: pages in the official docs it was checked against
checked: the day that was
---
The text. Under about 350 words. Facts and choices, no long stories.
```
Add or change a file and run `node test/knowledge.test.js`. It checks the format, the links between files, the code in them and that searches still find the right one.

## Where it comes from
The texts are written for Roshift and checked against Roblox's creator docs (https://github.com/Roblox/creator-docs, commit 589c6d4227f1, 31 December 2026, engine 0.751). `sources` are paths under `content/en-us/` there. `api.json` is a shortened version of the engine reference in that repository, © Roblox Corporation, CC BY 4.0. Names the docs leave out come from luau-lsp (https://github.com/JohnnyMorganz/luau-lsp, MIT), which makes its list from the engine itself.

To update: get the newest creator-docs, run `python3 build/api.py <creator-docs> content/knowledge/api.json <luau-lsp>/scripts/globalTypes.None.d.luau`, look at what changed in the pages under `sources`, fix the files and their `checked` date.
