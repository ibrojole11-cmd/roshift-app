---
title: Objects with metatables
about: Classes in Luau, inheritance, and when a plain table is better
tags: metatable metatables oop class classes object objects self setmetatable __index inheritance constructor new method enemy npc weapon
needs: types, cleanup
sources: luau/metatables.md
checked: 2026-12-31
---
```lua
--!strict
local Enemy = {}
Enemy.__index = Enemy
export type Enemy = typeof(setmetatable({} :: { model: Model, health: number, connections: { RBXScriptConnection } }, Enemy))

function Enemy.new(model: Model): Enemy
	local self = setmetatable({ model = model, health = 100, connections = {} }, Enemy)
	return self
end
function Enemy.hit(self: Enemy, damage: number)
	self.health -= damage
	if self.health <= 0 then self:destroy() end
end
function Enemy.destroy(self: Enemy)
	for _, c in self.connections do c:Disconnect() end
	table.clear(self.connections)
	self.model:Destroy()
end
return Enemy
```
- Use it for things that exist many times and keep their own state: enemies, weapons, rounds, projectiles. One-of-a-kind systems are plain modules.
- Call with a colon (`enemy:hit(5)`). A dot call forgets self, which is the most common "attempt to index nil" here.
- Tables in the class itself are shared by all objects. Make them inside `new`.
- Metatables don't survive a RemoteEvent or a DataStore: send plain data and make the object again there.
- Rather put parts together (enemy.mover, enemy.weapon) than build deep inheritance.
