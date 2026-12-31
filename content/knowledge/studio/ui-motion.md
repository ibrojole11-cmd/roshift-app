---
title: UI motion: how menus, buttons and numbers move
about: Tweens for an interface, with times and easing, button states, opening windows, and players who turn motion off
tags: ui gui interface menu button hover press click transition fade slide popup tween easing countup notification toast reducedmotion canvasgroup uiscale
needs: ui-looks, ui-system
guide: ui
sources: ui/animation.md, ui/size-modifiers.md, production/publishing/accessibility.md, reference/engine/classes/CanvasGroup.yaml, reference/engine/classes/GuiObject.yaml
checked: 2026-12-31
---
- **Times:** press .05, hover .12, small message .2, window open .2 to .25, close .12, whole screen .3 to .4. Longer feels slow, and things people do a hundred times should be the fastest.
- **Easing:** what comes in slows down (Out), what leaves speeds up (In). Back with Out for a small overshoot on windows, rewards and icons. Linear only for timers and spinning. No Bounce or Elastic on things that open often.
- **Buttons:** light up and lift 2 pixels on hover, sink on press, spring back. The answer comes on press, not after the server. While it waits: "..." and no second press.
- **In a layout, don't tween Size or a UIScale:** the neighbours move along. Move or grow a Frame inside the item.
- **Windows:** a UIScale from .9 to 1 plus a dim layer behind. One window at a time. Hide with Visible = false after closing, so it can't be pressed.
- **CanvasGroup** fades everything inside together with GroupTransparency. It cuts off what sticks out, costs texture memory and gets blurry when it is scaled: only for short fades, at a fixed size. For a single text or image, tween its own transparency.
- **Rows that come in one after another:** .03 to .04 between them, at most the first 8, and never again when the list only refreshes.
- **Numbers** count to the new value in about .3 seconds, and stop when a newer value arrives. Bars: the colour jumps at once, a white piece behind it follows in .6.
- **Rewards** may be big, because they are rare: dim, light burst, the item grows with Back, confetti, sound. It can be skipped.
- **Attention:** at most one thing on the screen moves by itself, slowly, and it stops once it was pressed.
- **GuiService.ReducedMotionEnabled:** then use time 0, or only a fade. No shake, no sliding.
- **Interrupted:** a new tween on the same property stops the old one. Check the state before you hide something in a delayed call: it may be open again.
- **Speed:** connect to changes. No loop each frame for things that stand still.
