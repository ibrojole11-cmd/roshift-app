---
title: Abilities, cooldowns and status effects
about: Skills with keys, energy, cooldowns, buffs, stuns and effects over time
tags: ability abilities skill skills power powers magic spell cooldown dash ultimate mana energy stamina buff debuff stun slow poison burn status effect sprint double jump
needs: remotes, combat, animations
sources: scripting/events/remote.md, input/index.md, reference/engine/classes/ContextActionService.yaml
checked: 2026-12-31
---
**How it's built:** Shared/AbilityConfig (id → cooldown, cost, range, key), one remote `UseAbility(id, aim)`, server AbilityService with one handler module for each ability: `canUse(player)`, `use(player, aim)`.
**Server:** knows the ability, is alive, not stunned, `now >= readyAt[player][id]`, enough energy → take the energy and set the cooldown first → do it → send the effect to clients, and `readyAt` so the button shows the right time.
**Client:** key, touch button and gamepad through ContextActionService or InputActions, an animation and effect at once, a cooldown sweep on the icon.
**Status effects:** a table per character `{ [name] = { untilTime, strength } }`. Work out WalkSpeed again from the base and all effects each time one starts or ends. Never save the old speed and put it back: two slows then leave a player slow for ever.
**Dash:** the player's client moves its own character (LinearVelocity 0.15 to 0.25 s), the server checks the cooldown and distance.
**Goes wrong:** aim sent as any position (limit it to the range); cooldown by task.wait in the handler; effects that go on after death; double jump that never resets (use Humanoid.StateChanged Landed).
**Check:** spam, use while dead or stunned, two effects at once, respawn in the middle.
