---
title: Inventory
about: Items a player owns: slots, stacking, moving, equipping, saving and showing them
tags: inventory backpack items item slot slots stack stacking bag hotbar equip storage chest loot collect pickup drop crate
needs: datastores, remotes, modules, ui-system
sources: scripting/module.md, scripting/events/remote.md, cloud-services/data-stores/best-practices.md
checked: 2026-12-31
---
**How it's built:** a pure module that only knows data (easy to reuse and test), a server service that owns every player's inventory, and an interface that only shows what the server sent.
**Structure:** Shared/ItemConfig (id → name, icon, maxStack, kind), Shared/Inventory (the module), ServerScriptService/InventoryService (load, save, remotes), Remotes/InventoryChanged and Remotes/UseItem, a client controller.
**The module:** `Inventory.new(maxSlots)`, `add(id, amount) → how many didn't fit`, `remove(id, amount) → true or false, nothing removed when there isn't enough`, `count(id)`, `has`, `move(from, to)`, `serialize()`, `Inventory.load(data, maxSlots)`. Fill existing stacks first, then empty slots. Refuse amounts that aren't whole numbers above 0.
**Slots with gaps:** save a list of `{ slot, id, n }`, because a table with holes breaks in a DataStore. Drop ids that no longer exist when loading, with a warning.
**Goes wrong:** the client tells the server what it owns; an item is used twice when clicked fast; add succeeds half and says nothing; the item is destroyed before there was room for it; saving empty data after a failed load; Tools kept as Instances instead of ids.
**Check:** full bag, more than one stack, removing too much, unknown id, leave and come back, two servers.
