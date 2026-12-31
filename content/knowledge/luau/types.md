---
title: Types and strict mode
about: Writing typed Luau that the checker accepts
tags: type types typed typing strict nonstrict annotation annotations generic generics export luau autocomplete typecheck cast optional union
needs: modules
sources: luau/type-checking.md
checked: 2026-12-31
---
- `--!strict` on the first line of modules. Type function inputs and results, and shared data. Leave out types that are plain from the value.

```lua
--!strict
export type Item = { id: string, name: string, price: number, stack: number? }
type Handler = (player: Player, amount: number) -> boolean
local items: { [string]: Item } = {}
local list: { Item } = {}
local function first<T>(of: { T }): T? return of[1] end
```
- From another module: `local Items = require(path)` and then `Items.Item` as a type. It works only when the require has a path the checker can follow, so keep the module in a local with a direct path.
- Values that can be nil: `if not x then return end` makes x certain below it. `assert(x, "why")` does too.
- FindFirstChild returns Instance?. Say what it is: `local gui = player:FindFirstChildOfClass("PlayerGui") :: PlayerGui?`, or test `if part and part:IsA("BasePart") then`.
- Casts with `::` don't change the value. `:: any` is the last way out, not the first.
- typeof(value) tells Roblox types ("Vector3", "Instance"), type(value) only says "userdata" or "vector".
- Syntax to use: `+=`, `if a then b else c` as a value, `for _, x in list do` without pairs, `continue`, backtick texts `{name} has {n}`. Luau has no `++`, no `!=`, no `goto`, and no integer division sign other than `//`.
