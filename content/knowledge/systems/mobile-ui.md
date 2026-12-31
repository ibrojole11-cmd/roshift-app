---
title: Mobile controls and interfaces for every device
about: Touch buttons, thumb zones, input kinds, text sizes, console and small screens
tags: mobile phone touch tablet console xbox playstation gamepad controller cross platform responsive small screen thumb button input device touchenabled preferredinput keyboard hint
needs: ui-system
guide: ui
sources: production/publishing/adaptive-design.md, input/mobile.md, input/gamepad.md, ui/size-modifiers.md
checked: 2026-12-31
---
**Which device:** UserInputService.PreferredInput (Touch, KeyboardAndMouse, Gamepad), and its changed signal. Change the hints when it changes: "E", "Tap", an A button. Don't decide by screen size alone, and don't treat TouchEnabled as "is a phone": laptops have it.
**Touch buttons:** at least 60 pixels for actions in play, near the right thumb around the jump button, never on top of it. Read its place from the TouchGui or ask ContextActionService:BindAction with createTouchButton = true, which puts it right.
**Layout:** money and goals at the top, left and right middle for menus (one column of round buttons), nothing important in the bottom corners. Test 667 × 375, 844 × 390 with a notch, 1024 × 768 and 1920 × 1080.
**One menu for all:** centre panel in scale with a biggest size, a grid that goes from 4 columns to 2 (from AbsoluteSize), a scrolling list, a close button of 44 pixels.
**Gamepad:** every button can be reached (Selectable, SelectionGroup), B closes, first thing selected on opening.
**Speed on phones:** few see-through layers over each other, no blur over the game, small textures.
**Goes wrong:** only `E` opens the shop; hover is the only sign that something is a button; offset sizes made on a big monitor; a menu that covers the thumbstick; text under 12 pixels.
**Check:** the device emulator in Studio, touch only, gamepad only.
