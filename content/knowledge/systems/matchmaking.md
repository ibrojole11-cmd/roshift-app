---
title: Matchmaking, queues and several places
about: Queues, parties, reserved servers and teleporting between places
tags: matchmaking queue queues party friends teleport teleportservice reserved server private lobby place places universe messagingservice memorystore ranked elo skill
needs: errors, rounds
sources: projects/teleport.md, cloud-services/memory-stores/queue.md, cloud-services/cross-server-messaging.md
checked: 2026-12-31
---
**Choose the smallest that works:** (1) rounds in one server need no matchmaking; (2) queue pads in a lobby: a group stands on a pad, countdown, then TeleportService:TeleportAsync with TeleportOptions.ShouldReserveServer = true; (3) across servers: a MemoryStoreService sorted map or queue, one server makes the match, MessagingService tells the others.
**Structure:** a lobby place and a match place in one experience, a server module QueueService, settings for sizes and times.
**Teleport:** only from the server, pcall, TeleportInitFailed with a few retries, keep parties in one call. Data for the match: TeleportOptions:SetTeleportData can be read and faked by the client, so put what matters (teams, rank, rewards) in a MemoryStore with the server's id as key.
**Save before you teleport**, and let the match place load again (session lock).
**Ratings:** Elo, new = old + 32 × (result − expected). Widen the search every few seconds so nobody waits for ever.
**Goes wrong:** teleports don't work in Studio (say so, and show a message); players who left are still in the queue; one queue entry read by two servers; a party split up; a match starts before all have arrived (wait with a limit).
**Check:** leave the queue, close the server, one player fails to teleport.
