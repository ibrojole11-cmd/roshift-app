---
title: Vehicles and other machines
about: Anything you drive, fly, sail or ride: seat, movement, who owns the physics, spawning, races and jobs
tags: car vehicle drive kart boat ship truck bike motorcycle race racing vehicleseat wheel steering airplane plane aeroplane aircraft jet helicopter flying flight pilot cockpit drone hoverboard mech train
needs: network-physics
guide: machines
sources: reference/engine/classes/VehicleSeat.yaml, reference/engine/classes/LinearVelocity.yaml, reference/engine/classes/AlignOrientation.yaml, physics/constraints/hinge.md, physics/network-ownership.md
checked: 2027-01-02
---
**How it's built:** one invisible Root part (PrimaryPart) carries the mass, low down, nose along -z. Body parts are Massless, without collisions, welded to it. A VehicleSeat for the driver, Seats for passengers. The skill `machines` has the forces for wheels, air, water, rails and legs: read it before building one.
**Who does what:** the server spawns it, checks who sits down and gives the driver network ownership when `Occupant` changes, and takes it back when they get out. The driver's own LocalScript reads ThrottleFloat and SteerFloat and moves it in PreSimulation, so it answers at once. The server owns fuel, damage, jobs, laps and money.
**Settings in one place:** top speed, pull, grip, turn speed and the special numbers of each machine in a config table.
**Spawning:** templates in ServerStorage, one for each player, the old one goes when a new one comes, and when they leave.
**Races and jobs:** checkpoints in order, checked on the server with the machine's real position. Never trust a remote that says "finished" or "landed".
**World:** wide ways, goals about 45 seconds apart at full speed, StreamingEnabled, haze and a soft edge for fast machines.
**Goes wrong:** one part is still anchored, so nothing moves; SetNetworkOwner on an anchored part is an error; the seat or the nose doesn't face -z; high mass tips it over; the movers stay on after the driver leaves; the server owns the physics, so steering lags; no phone buttons for up and down.
**Check:** get in, start, full speed, turn both ways, brake, a bump, crash, get out while it moves, a passenger, a second player next to you, a phone.
