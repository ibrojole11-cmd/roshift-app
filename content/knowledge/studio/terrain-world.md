---
title: Terrain, lighting and sound in the engine
about: Which engine features make a world: terrain API, Lighting objects, atmosphere, streaming, SoundGroups
tags: weather rain snow storm terrain water grass voxel lighting atmosphere sky skybox bloom colorcorrection fog clouds sound soundservice soundgroup music ambient world map environment
needs: places, performance
guide: maps
sources: environment/lighting.md, environment/atmosphere.md, parts/terrain.md, sound/groups.md
checked: 2026-12-31
---
- Terrain: `workspace.Terrain:FillBlock(cframe, size, material)`, FillBall, FillCylinder, FillWedge, and WriteVoxels for noise landscapes (resolution 4). Do big areas in chunks with task.wait between them. Colours per material: Terrain:SetMaterialColor. Grass blades: Terrain.Decoration.
- Lighting holds the mood: ClockTime, Brightness, Ambient, OutdoorAmbient, ShadowSoftness, EnvironmentDiffuseScale and EnvironmentSpecularScale, plus children: Atmosphere (Density, Haze, Color), Sky, BloomEffect, ColorCorrectionEffect, SunRaysEffect, DepthOfFieldEffect. LightingStyle can't be set by a game script: set it in Studio.
- Rain and snow: a ParticleEmitter in a wide, invisible part that follows the camera on each client, plus darker light, more Haze and a sound. Never thousands of parts.
- One Atmosphere and one of each effect. With an Atmosphere, FogEnd does nothing.
- Lamps: PointLight, SpotLight, SurfaceLight with Range up to 60. Shadows on the few that matter. Neon parts glow with Bloom, and don't light anything by themselves.
- Sound in a part or attachment is 3D (RollOffMaxDistance), in SoundService it plays everywhere. Route through SoundGroups (Music, Effects, Voices) so a settings menu can turn each one down. Music around 0.3, effects 0.5 to 0.8. A client plays its own interface sounds.
- For looks, sizes and palettes read the guides style, lighting and maps.
