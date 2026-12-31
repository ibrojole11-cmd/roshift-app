---
title: Instances, properties, attributes and tags
about: Making and organising objects, attributes, CollectionService tags, values, and cleaning up
tags: instance instances property properties attribute attributes tag tags collectionservice explorer hierarchy parent clone destroy value object folder model primarypart pivot debris findfirstchild waitforchild
needs: performance
sources: scripting/attributes.md, reference/engine/classes/CollectionService.yaml, reference/engine/classes/Instance.yaml
checked: 2026-12-31
---
- Make, set every property, then Parent last. `Instance.new("Part", parent)` is slower and fires events too early.
- Move models with `model:PivotTo(cframe)`, place templates with `template:Clone()`. Set PrimaryPart so the pivot stays put.
- **Attributes** for settings and state on one object: `door:SetAttribute("Locked", true)`, `door:GetAttributeChangedSignal("Locked")`. They replicate from the server, builders can edit them in Properties, and they replace most IntValue and BoolValue objects.
- **Tags** for many objects that behave the same: one script handles every coin, door or lava part, instead of a script in each.

```lua
local function setUp(coin: Instance)
	-- everything one coin needs
end
for _, coin in CollectionService:GetTagged("Coin") do setUp(coin) end
CollectionService:GetInstanceAddedSignal("Coin"):Connect(setUp)
CollectionService:GetInstanceRemovedSignal("Coin"):Connect(cleanUp)
```
- FindFirstChild gives nil when it's missing: check before you use it. WaitForChild without a time limit waits for ever.
- Destroy() removes an object and disconnects its events. Parent = nil leaves it in memory. For short effects: `Debris:AddItem(part, 2)`.
- Two children with the same name: a dot path finds the first one. Give things their own names.
