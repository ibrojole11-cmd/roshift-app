---
title: Which script runs where
about: Script, LocalScript and ModuleScript, RunContext, and why a script does nothing
tags: script localscript modulescript runcontext run runs doesnt work nothing happens location environment client server require bootstrap
needs: places
sources: scripting/locations.md, scripting/module.md, reference/engine/classes/BaseScript.yaml
checked: 2026-12-31
---
- Script (RunContext Legacy) runs on the server, only inside Workspace or ServerScriptService. In ReplicatedStorage, ServerStorage or a Starter container it never runs.
- LocalScript runs on the client, only inside PlayerScripts, PlayerGui, Backpack, the player's character or ReplicatedFirst. In Workspace, ServerScriptService or ReplicatedStorage it never runs.
- Script with RunContext Client runs on clients, also from ReplicatedStorage. Never leave one in a Starter container: the original and the copy both run.
- ModuleScript never runs by itself. The first require runs it once on that side and keeps the result. Server and each client have their own copy, so a table in a shared module is NOT shared between them.
- A module must return exactly one value. Two modules that require each other fail: move the shared part to a third one, or require inside the function.

Only on the client: Players.LocalPlayer, UserInputService, ContextActionService, workspace.CurrentCamera, RunService.RenderStepped, SetCoreGuiEnabled, FireServer, OnClientEvent.
Only on the server: DataStoreService, MessagingService, ServerStorage, ServerScriptService, HttpService requests, FireClient, FireAllClients, OnServerEvent, BindToClose.

**When "nothing happens", check in this order:** is the script in a place where it runs, is it enabled, did an earlier line stop it (Output on Server and on Client), is it waiting for something that never comes (Infinite yield warning), is the remote's name the same on both sides, is anyone listening.
