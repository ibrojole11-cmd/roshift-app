---
title: Competitive and fair games
about: Teams, scoring, balance, kill credit, spectating, leaderboards and ranks
tags: competitive pvp ranked fair balance leaderboard leaderboards score kills deaths kd team deathmatch capture flag fps shooter race racing obby time trial spectate esports
needs: combat, rounds, server-authority
sources: projects/server-authority/index.md, players/teams.md, cloud-services/data-stores/index.md
checked: 2026-12-31
---
**How it's built:** rounds + combat + a server ScoreService that is the only one to change points. Kill credit from the last hit within 10 seconds, assists from a damage table.
**Fair:** even teams by number, then by rating. Spawns away from enemies with 3 seconds of ForceField that ends when you shoot. The same rules for all: nothing for Robux that wins fights.
**Fast and honest:** show your own shot at once, the server confirms the hit with range, line of sight and cooldown. For movement-heavy games look at Workspace.AuthorityMode Server.
**Race and obby times:** started and stopped by the server at checkpoints in order, with a shortest possible time. Best times in an OrderedDataStore as whole milliseconds.
**Leaderboards:** weekly ones have the week number in the store's name. Update once a minute, show the name through UserId.
**Goes wrong:** points on the client; a player who leaves to save their rating; spawn kills; a tie without a rule; stats of one round carried into the next.
**Check:** a tie, everyone leaves one team, two kills at the same moment, high ping (Studio's network settings).
