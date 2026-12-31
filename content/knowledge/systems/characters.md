---
title: Character controllers, camera and movement
about: Sprint, crouch, custom movement, cameras and input on every device
tags: character controller movement move sprint run crouch slide wall jump climb camera first person third person shift lock input keyboard touch gamepad humanoid walkspeed stamina swim fly
needs: replication, ui-system
sources: characters/index.md, workspace/camera/index.md, input/index.md, reference/engine/classes/Humanoid.yaml
checked: 2026-12-31
---
**How it's built:** movement and camera on the client, because the player's character is simulated there. The server only keeps limits: stamina that matters, highest speed, where you may be.
**Structure:** StarterPlayerScripts/MovementController and CameraController, settings in Shared/MovementConfig. Things tied to one body reset in CharacterAdded.
**Sprint:** key down and up (LeftShift, a touch button, L3), FieldOfView from 70 to 78 with a tween, speed from one function that adds up all changes. Stop on empty stamina, sitting, dying.
**Camera:** CameraType Scriptable + BindToRenderStep after the camera priority, and always put it back to Custom when it ends or the player dies. First person: Player.CameraMode LockFirstPerson. Shake: a small offset added each frame, with a setting to turn it off.
**Other movement:** Humanoid.StateChanged and SetStateEnabled for swimming and climbing, LinearVelocity for dashes. ControllerManager with GroundController for a body of your own.
**Goes wrong:** WalkSpeed set by two scripts; the camera stuck after a cutscene; only keyboard works; R6 and R15 differ (HipHeight, part names); running on when the window lost focus (WindowFocusReleased).
**Check:** respawn, phone, gamepad, sitting in a seat, low frame rate (use dt).
