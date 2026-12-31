---
title: Doors, levers and things you use up close
about: ProximityPrompt and ClickDetector: opening doors, chests, levers, pickups
tags: door doors proximityprompt prompt interact lever chest clickdetector pickup key locked gate touch
needs: remotes
sources: ui/proximity-prompts.md, reference/engine/classes/ProximityPrompt.yaml, reference/engine/classes/ClickDetector.yaml
checked: 2026-12-31
---
**How it's built:** a ProximityPrompt inside the part, model or attachment. One Script on the server listens to `Triggered(player)` and does the thing. No RemoteEvent needed: the engine already tells the server who used it. For many doors: tag them with CollectionService and let one script look after all of them.
**Set:** ActionText ("Open"), ObjectText ("Door"), KeyboardKeyCode (E by default), HoldDuration (0 is at once), MaxActivationDistance (about 8), RequiresLineOfSight (off for thick or see-through things, it is measured from the camera).
**A door that swings:** put the pivot at the hinge edge, anchor the door, and tween a CFrame: closed and `closed * CFrame.Angles(0, math.rad(90), 0)`. Tweening the middle of the door makes it spin around itself. More parts: weld them to one anchored root and tween only that.
**State:** one `open` value for each door, a `busy` flag while it moves, and ActionText that follows ("Close"). Keep the closed CFrame from the start, never work it out from where the door is now.
**On the server too:** has the player the key, is it their plot, is the chest still full? A cheater can fire a prompt from far away, so check the distance for anything of value.
**Goes wrong:** the prompt sits in the wrong part and is out of range; two prompts with the same key next to each other (Exclusivity); Touched fires many times a second, so it needs a debounce for each player; the door ends up crooked after quick presses.
**Check:** open, close, press quickly, two players at once, on a phone (the prompt can be tapped).
