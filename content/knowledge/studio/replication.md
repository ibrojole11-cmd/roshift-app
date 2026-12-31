---
title: What the server and the clients share
about: Which changes travel between server and clients, streaming, and network ownership
tags: visible invisible others everyone localscript replicate replication filteringenabled client server other players see only me local streaming streamingenabled waitforchild network ownership setnetworkowner boundary
needs: remotes
sources: projects/client-server.md, physics/network-ownership.md, workspace/streaming/index.md
checked: 2026-12-31
---
- Changes the server makes to Workspace, ReplicatedStorage, Lighting, Teams and Players go to everyone. Changes a client makes stay on that client. So a part made in a LocalScript is seen by one player: ask the server with a RemoteEvent and make it there.
- Exceptions a client does send: physics of parts it owns, its own character's movement, animations played on its own Animator, and remotes.
- With StreamingEnabled far parts don't exist on the client yet. In client code use WaitForChild for things in Workspace, set a model's ModelStreamingMode to Persistent or Atomic when code needs it whole, and never count parts on the client.
- The server's children exist when its scripts start, so plain dots are fine there. Clients need WaitForChild for what loads, and for everything the server makes later.
- Network owner: the engine gives a loose part to the nearest player, who then simulates it, and can cheat with it. For NPCs, balls and vehicles that matter: `part:SetNetworkOwner(nil)` from the server, on an unanchored part. For a car, give it to the driver and check its speed on the server.
- Fast visual things (bullets, hit sparks, camera, sounds of your own click): show them at once on the client, let the server decide the result.
