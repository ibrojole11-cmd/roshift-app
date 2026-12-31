---
title: Dialogue and talking to characters
about: Conversations with choices, typing text, prompts, and what they start
tags: dialogue dialog talk npc conversation choice choices story text typewriter speech bubble prompt cutscene
needs: ui-system, quests
sources: ui/proximity-prompts.md, ui/text-filtering.md, reference/engine/classes/TextLabel.yaml
checked: 2026-12-31
---
**How it's built:** dialogue as data in a shared module: `{ start = { text = "…", choices = { { text = "I'll help", next = "thanks", action = "AcceptQuest" }, { text = "Not now" } } } }`. The client shows it. When a choice does something, the client sends NPC id and choice, and the server checks distance, that this choice exists there, and that the player may do it.
**The box:** at the bottom, name and portrait, text that types with MaxVisibleGraphemes (about 40 letters a second), one tap shows it all, the next tap goes on, choices as real buttons, also with gamepad.
**While talking:** slow or stop the character (or close when they walk away), face the NPC, hide its prompt, end it on death.
**Rules:** text one player writes and others see has to go through TextService:FilterStringAsync. Your own written text doesn't. For other languages use names and numbers as slots, not joined pieces.
**Goes wrong:** talking to two NPCs at once; the player stays frozen because the menu was closed in another way; typing with string.sub that cuts emoji and rich text; rewards on the client.
**Check:** walk away, die, press fast, longest text on a phone.
