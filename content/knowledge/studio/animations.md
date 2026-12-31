---
title: Animations, Animators and tweens
about: Playing animations on characters and NPCs, priorities, markers, and when to tween instead
tags: animation animations animate animator animationtrack loadanimation tween tweenservice keyframe rig r15 r6 motor6d priority idle walk run attack emote controller
needs: replication
guide: animation
sources: animation/using.md, animation/events.md, reference/engine/classes/Animator.yaml, reference/engine/classes/TweenService.yaml
checked: 2026-12-31
---
- `animator:LoadAnimation(animation)` on the Animator inside the Humanoid (or AnimationController). Humanoid:LoadAnimation is outdated.
- Load each track once per character and keep it. Loading on every click piles up tracks until nothing plays any more (256 is the most).
- Your own character: play it on its client and everyone sees it. NPCs: play it on the server.
- Priority: Idle < Movement < Action. An attack that doesn't show usually has a priority that is too low, or belongs to another rig (R6 and R15 don't mix), or its asset isn't owned by the game's owner.
- Damage at the right moment: `track:GetMarkerReachedSignal("Hit")` for the look, and a server timer for the real hit. track.Stopped to end a state.
- An AnimationController state machine: one function `setState(name)` that fades the old track out (0.15 s) and the new one in, never two loops at once. track:AdjustSpeed to match walking speed.
- Tweens: TweenService:Create(object, TweenInfo.new(0.25, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), goals):Play(). Tween on the client for smooth looks. A server tween of a part is choppy and costs network. Models: tween a CFrameValue or number and PivotTo on each step.
