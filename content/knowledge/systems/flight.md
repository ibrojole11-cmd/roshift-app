---
title: Planes and flying
about: Planes, helicopters, jets, flying games: throttle, lift, stall, landing, airports, missions
tags: airplane plane aeroplane aircraft jet helicopter flying flight pilot airport runway cockpit wings drone airline
needs: network-physics
guide: flight
sources: reference/engine/classes/LinearVelocity.yaml, reference/engine/classes/AlignOrientation.yaml, reference/engine/classes/VehicleSeat.yaml, physics/network-ownership.md
checked: 2027-01-01
---
**How it's built:** one invisible Root part carries the mass. Wings, body and tail are Massless, no collisions, welded to it. A LinearVelocity moves it and an AlignOrientation turns it, both on one Attachment in the Root. A VehicleSeat for the pilot, Seats for passengers. The skill `flight` has the code, sizes and the whole game loop.
**Who does what:** the server spawns the plane, checks who sits down and gives the pilot network ownership. The pilot's LocalScript reads ThrottleFloat and SteerFloat and sets both movers in PreSimulation, so it answers at once. The server owns fuel, damage, jobs and money.
**Flying:** throttle builds speed slowly, lift comes with speed, banking turns, climbing costs speed. Too slow means a stall: the nose drops. On the ground the nose only lifts after take-off speed.
**Settings in one place:** top speed, take-off speed, stall speed, pitch, roll and turn rate for each plane in a config table.
**World:** long flat runways, airports 6000 to 12000 studs apart, StreamingEnabled, haze, and a soft edge. Landmarks on the way.
**Jobs:** the server checks with the plane's real position that it took off, arrived and stands still, then pays. Never trust a remote that says "landed".
**Goes wrong:** one part still anchored, so nothing moves; the model's nose isn't -z, so it flies sideways; the movers stay on after the pilot leaves; the server owns the physics, so it lags; no phone buttons for up and down; the map ends in nothing.
**Check:** take off, turn both ways, stall and recover, land, crash, leave in the air, a passenger, a phone.
