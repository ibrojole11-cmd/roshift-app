---
title: Tools and equipment
about: Things players hold: Tool objects, grips, using them, and giving them out
tags: tool tools equip equipped handle grip backpack item gun sword pickaxe flashlight activated hold weapon
needs: combat, remotes
sources: players/tools.md, reference/engine/classes/Tool.yaml, reference/engine/classes/Backpack.yaml
checked: 2026-12-31
---
**How it's built:** a Tool with a part named exactly `Handle` (RequiresHandle), other parts welded to it, unanchored, Massless, CanCollide off. Set Grip so it sits right in the hand. Template in ServerStorage, cloned into player.Backpack by the server. For everyone at the start: StarterPack.
**Events:** Equipped, Unequipped, Activated (click, tap, trigger). On a client they are for animation and sound. The effect in the world is decided on the server: Activated also fires in a server Script inside the Tool.
**Better for many tools:** no scripts in the tools. One CombatService or ToolService with a config by the tool's name, found with CharacterAdded and ChildAdded.
**Keep it after dying:** the Backpack is emptied on death. Give owned tools again in CharacterAdded from the saved data.
**Goes wrong:** no Handle, so it falls through the floor or doesn't show; Handle anchored, so the player is stuck; cooldown only on the client; tools dropped or doubled (CanBeDropped = false); a clone put into StarterPack during play, which only counts after the next spawn.
**Check:** equip, use, die, respawn, use on a phone, two players with the same tool.
