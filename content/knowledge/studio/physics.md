---
title: Physics, constraints and collisions
about: Assemblies, welds, constraints, movers, touch, raycasts and collision groups
tags: physics constraint constraints weld hinge spring rope motor velocity force linearvelocity alignposition alignorientation vectorforce collision collide touched touch hitbox raycast overlap shapecast spatial query massless anchored assembly knockback push launch projectile
needs: replication
sources: physics/assemblies.md, physics/mechanical-constraints.md, physics/mover-constraints.md, workspace/raycasting.md, workspace/collisions.md
checked: 2026-12-31
---
- Parts joined by WeldConstraint or Motor6D are one assembly. One anchored part anchors all of it. Set velocity on the assembly: AssemblyLinearVelocity, ApplyImpulse.
- Use LinearVelocity, AlignPosition, AlignOrientation, AngularVelocity and VectorForce, with an Attachment. BodyVelocity, BodyPosition and BodyGyro are outdated.
- Doors and wheels: HingeConstraint (Servo or Motor). Lifts and sliding doors: PrismaticConstraint, or a tween when nothing has to ride on it. Players don't move along with a tweened platform.
- **Hits:** Touched is late, fires many times and can be faked by a cheater's client. For melee use `workspace:GetPartBoundsInBox(cframe, size, overlapParams)` on the server, for bullets and line of sight `workspace:Raycast(origin, direction * range, params)`, for thick shots Spherecast or Blockcast. Filter out the attacker with FilterDescendantsInstances and FilterType Exclude.
- A direction for Raycast includes its length. A unit vector only looks 1 stud far.
- Touched needs CanTouch and at least one unanchored part. Use a debounce for each player.
- Who can walk through whom: PhysicsService:RegisterCollisionGroup and part.CollisionGroup, instead of turning CanCollide on and off.
- Details that nobody can touch: CanCollide, CanTouch and CanQuery off, Massless on.
- Knockback on a player: the player owns their character, so the server sets the velocity through a remote to that client, or briefly uses a LinearVelocity in the character.
