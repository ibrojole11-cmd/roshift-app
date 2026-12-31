---
title: Packages, plugins and reusing work
about: Packages, PackageLinks, plugins, and sharing modules between games
tags: package packages packagelink plugin plugins toolbar reuse reusable library share module wally rojo toolbox free model creator store
needs: modules
sources: projects/assets/packages.md, studio/plugins.md, scripting/module.md
checked: 2026-12-31
---
- A Package is a model saved to Roblox with a PackageLink inside. Copies in all places can be updated to the newest version, and with AutoUpdate they do it by themselves. Change a copy and it shows as modified until you publish it.
- For code reused in other games: one ModuleScript (or a folder with a main one) that has no paths to this game in it. What it needs goes in through arguments or a config table. Turn that into a package.
- Plugins run in Edit with more rights than game scripts: `plugin:CreateToolbar`, `plugin:CreateDockWidgetPluginGui`, Selection, ChangeHistoryService:TryBeginRecording so one undo takes a change back. Plugin code doesn't run in the published game, and game scripts can't use `plugin`.
- Free models from the Creator Store: look in every script before you use it. require(number), getfenv, loadstring, HttpService and very long lines are warning signs. Keep the parts, throw away the scripts.
