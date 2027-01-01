---
title: How interface objects work
about: ScreenGui, layout, scaling for phones, insets, display order, and UI in the world
tags: main title menu settings loading popup hud ui gui interface screen screengui frame textbutton textlabel imagebutton udim2 scale offset layout uilistlayout uigridlayout uipadding uiscale constraint aspect phone tablet mobile safe area inset topbar notch displayorder zindex billboardgui surfacegui proximityprompt responsive cross platform console gamepad
needs: ui-looks
guide: ui
sources: ui/on-screen-containers.md, ui/position-and-size.md, ui/list-flex-layouts.md, ui/size-modifiers.md, ui/in-experience-containers.md
checked: 2026-12-31
---
- ScreenGui in StarterGui: ResetOnSpawn = false, ZIndexBehavior Sibling, DisplayOrder higher for pop-ups. A Folder between StarterGui and the ScreenGui makes it reset on every spawn anyway.
- ScreenInsets: CoreUISafeInsets (default) keeps clear of the top bar and the notch. DeviceSafeInsets may go under the top bar. Use None only for full-screen backgrounds.
- Sizes: scale for the big panel, offset for text, gaps and borders. Panel recipe: Size scale .9 × .8 + AnchorPoint (.5, .5) + Position (.5, .5) + UISizeConstraint MaxSize (e.g. 640 × 460). It then fits a phone and doesn't fill a big screen. UIAspectRatioConstraint keeps cards in shape. A UIScale can shrink everything on small screens.
- Lay out with UIListLayout or UIGridLayout (SortOrder LayoutOrder) + UIPadding. Long lists: ScrollingFrame with AutomaticCanvasSize Y, CanvasSize 0. Things under a layout can't be positioned by hand: put a badge inside the card instead.
- Buttons at least 44 × 44 pixels on a phone, away from the bottom left (thumbstick) and bottom right (jump). `Activated` works for mouse, touch and gamepad. MouseButton1Click doesn't cover a gamepad well.
- Gamepad: GuiService.SelectedObject to the first button when a menu opens, and nil on close.
- Text: TextWrapped, AutomaticSize or TextScaled with a UITextSizeConstraint (min 12). Never cut words.
- In the world: BillboardGui over heads (Size in scale is studs, AlwaysOnTop, MaxDistance), SurfaceGui on parts, ProximityPrompt for "press E" on every device.
- For looks read the guide ui, and for what belongs on each kind of screen the guide screens.
