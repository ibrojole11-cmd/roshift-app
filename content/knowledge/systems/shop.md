---
title: Shops, currency and purchases
about: Buying with game money or Robux, prices, checks, and showing what you own
tags: shop store buy buying purchase sell price currency coins money cash gems gamepass developer product robux microtransaction monetization merchant keeper vendor upgrade
needs: remotes, datastores, inventory, ui-system
sources: scripting/security/client-server-boundary.md, production/monetization/developer-products.md, production/monetization/passes.md
checked: 2026-12-31
---
**How it's built:** one ItemConfig that both sides read (id, name, price, icon, description). The menu is made from it. The client sends only the id. The server looks up the price, takes the money, gives the item, saves, answers.
**Buying on the server, in this order:** id is a string → item exists → not owned already (when it's a one-time thing) → room for it → `coins >= price` (exactly enough counts) → take the money → give it → if giving fails, give the money back → tell the client "ok" or why not.
**One place for money:** PlayerData.AddCoins and PlayerData.Spend. Nothing else changes the number, and leaderstats is only a copy of it. Whole numbers only.
**Structure:** ServerScriptService/ShopService, ReplicatedStorage/Shared/ItemConfig, Remotes/BuyItem (RemoteFunction, or an event with an answer event), StarterGui/Shop, item templates in ServerStorage.
**The menu:** shows your money, price, owned or equipped, "not enough" on the button, a sound and a small jump on success, and closes with X, the same key and tapping outside.
**Robux:** passes with UserOwnsGamePassAsync (pcall, on the server), products only in one MarketplaceService.ProcessReceipt.
**Goes wrong:** price sent by the client; `>` instead of `>=`; a remote's name spelled differently on the two sides; money taken but the item is looked for in the wrong folder; bought twice by clicking fast; owned things gone after rejoining.
**Check:** exactly enough money, one too little, double click, unknown id, buy again, rejoin.
