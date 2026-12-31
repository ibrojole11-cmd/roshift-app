---
title: Vehicles
about: Cars, boats, planes, karts: seat, driving, who owns the physics, spawning
tags: car vehicle drive kart boat plane truck bike motorcycle race racing vehicleseat wheel steering
needs: network-physics
guide: vehicles
sources: reference/engine/classes/VehicleSeat.yaml, physics/constraints/hinge.md, physics/network-ownership.md
checked: 2026-12-31
---
**How it's built:** one chassis part (PrimaryPart) that carries nearly all the mass, low down. Body parts Massless, welded to it, no collisions. A VehicleSeat welded on top, facing forward. The skill `vehicles` has the steps for wheels and suspension: read it before building one.
**Who does what:** the server spawns the car, checks the owner and gives the driver network ownership (`chassis:SetNetworkOwner(player)`) when `Occupant` changes, and takes it back when they get out. The driver's own LocalScript reads ThrottleFloat and SteerFloat and moves the car, so it feels instant. Others see it through physics.
**Settings in one place:** MaxSpeed, acceleration, grip, turn speed for each car in a config table.
**Spawning:** templates in ServerStorage, one car for each player, the old one goes when a new one comes, and when they leave.
**Racing:** checkpoints in order, checked on the server. A finish without all of them doesn't count.
**Goes wrong:** one part is still anchored, so nothing moves; SetNetworkOwner on an anchored part is an error; the seat faces backwards; high mass tips it over; the network owner is the server, so steering lags.
**Check:** sit, drive, turn both ways, brake, up a ramp, get out, get in on a phone, a second player next to you.
