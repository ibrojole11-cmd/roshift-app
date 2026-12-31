---
title: Movement, hits and network ownership against cheating
about: Checking hits, distance and physics that a client controls
tags: hit detection hitbox latency compensation ownership network owner teleport fly speed noclip distance check raycast server projectile bullet
needs: server-authority, physics
sources: scripting/security/network-ownership.md, scripting/security/server-side-detection.md, physics/network-ownership.md
checked: 2026-12-31
---
- The client may say "I shot, from here, in this direction, and I think I hit X". The server checks: has the weapon, is alive, cooldown over, ammunition left, the start is within a few studs of the character, X is within range, nothing solid in between (Raycast), and works out the damage itself.
- Allow for lag: a target moves about WalkSpeed × ping. A few studs extra (4 to 8) is fair, 50 isn't.
- Touched on parts a client owns can be faked. For pickups check the distance on the server: `(root.Position - coin.Position).Magnitude < 15`. For checkpoints check that the one before was reached, and a believable time.
- ProximityPrompt and ClickDetector: check distance and state in the server handler too.
- Loose parts that matter: SetNetworkOwner(nil), or anchor them and move them from the server.
- When something looks wrong, refuse that one action and count it. Kick only after many clear cases: real players lag.
