---
title: The server decides
about: What a cheater can do, and what therefore has to be decided on the server
tags: security secure cheat cheater exploit exploiter hack hacker anti cheat anticheat server authority authoritative trust validate validation client safe fair speedhack
needs: remotes
sources: scripting/security/security-tactics.md, scripting/security/client-server-boundary.md, scripting/security/defensive-design.md, projects/server-authority/index.md
checked: 2026-12-31
---
**A cheater owns their client.** They can read every LocalScript and every module that is copied to them, change any number on their side, fire any remote with any values as often as they like, move their character anywhere, fake Touched and trigger prompts from afar.

- The client says what the player WANTS ("buy sword", "swing"). The server decides what HAPPENS: price, damage, hit, reward, win, cooldown.
- Never let the client send: a price, a damage number, an amount of money, "I won", another player's data, or the result of a check.
- For each request the server asks: is this the right kind of value, does that item exist, is it this player's, can they pay, are they near enough, are they alive, is it the right moment in the round, is it too soon after the last one.
- Secrets, admin lists, drop chances, anti-cheat and keys stay in ServerScriptService or ServerStorage. Real keys for web services go in the experience's Secrets store (HttpService:GetSecret), never in code.
- Hiding or locking a button on the client is for looks. The server checks again.
- Movement: compare how far a character went with the time and its WalkSpeed, allow for lag, and put them back instead of kicking on the first sign. Workspace.AuthorityMode Server lets the server simulate movement in competitive games. It changes how input code is written, so choose it at the start.
- Ask of every new feature: what is the worst that happens when it is called 1000 times a second with the worst values?
