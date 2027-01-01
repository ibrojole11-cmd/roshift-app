---
title: UI looks: style, colour, depth and text of an interface
about: What makes a menu, shop or HUD look expensive instead of cheap
tags: ui gui interface menu screen hud panel redesign stroke outline gradient shadow uishadow uistroke uigradient uicorner font fonts icon icons theme contrast readable
needs: ui-system, ui-motion
guide: ui
sources: ui/appearance-modifiers.md, production/game-design/ui-ux-design.md, tutorials/curriculums/user-interface-design/choose-an-art-style.md, production/publishing/accessibility.md, ui/styling/index.md
checked: 2026-12-31
---
- **Order first:** one main action for each screen, the biggest and brightest. Second action quieter, the rest small. Group what belongs together, and leave more space around a group than inside it.
- **Same meaning, same look:** health is always one colour in text, icon and bar. Close is always the same X at the top right. Too expensive is always shown the same way. Grey means it can't be used, a lock means not earned yet.
- **The look decides:** a cartoon game gets thick layers, a serious or realistic one gets see-through black, hairlines and one accent, without shadows or round corners. The guide looks has the rules for each.
- **Depth of a solid surface, from back to front:** UIShadow (Color a very dark panel colour, Transparency .5 to .6, BlurRadius 16 to 24, Offset down 6 to 10), UIStroke, body with a soft UIGradient at Rotation 90, a darker well for the content, light on the top edge (a UIShadow with Inset = true, white, Offset down 2 to 3).
- **UIStroke:** on a text object it goes around the letters. For the edge of a TextButton set ApplyStrokeMode Border, or use one of each. BorderStrokePosition is Outer, Center or Inner. StrokeSizingMode ScaledSize makes Thickness follow the size of the parent, FixedSize is pixels. Never tween Thickness on text: it is slow and flickers.
- **UIGradient** multiplies the colour below it: start from white and go to a light grey for a soft shade. Type Radial makes a glow behind an item, Conical a cooldown or a shine. It also works inside a UIStroke or a UIShadow.
- **UICorner:** pixels for panels, scale .5 for pills and circles, and every corner can have its own radius (tabs: only the top two).
- **UIShadow:** Roblox advises under about 100 on the screen at once. Long lists: shadow on the window, not on every row.
- **Text:** two fonts at most. Three sizes. 4.5 to 1 contrast for normal text, 3 to 1 for big. Bright colours need a dark outline or dark letters. Leave room: other languages are often longer.
- **Colour is never the only sign.** Add an icon, a word or a shape.
- **Icons** simple enough to know at 32 pixels, one style, no invented asset ids.
- **Player settings:** multiply BackgroundTransparency by GuiService.PreferredTransparency for see-through panels. TextScaled ignores the text size a player picked, AutomaticSize follows it.
- **Many screens:** put colours, font and corners in one module, or in a StyleSheet with StyleRules and a StyleLink in the ScreenGui. Never by hand on each screen.
