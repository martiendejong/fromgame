# World II (round 2 polish)

All code lives in `engine/w2_*.js` plus `engine/world2.js` (entry point, `window.__game.world2`). Hooks in existing files are tiny: `game.js` (create, tick, postLight, `it.onUse`, bridge support in `supportAt`/`stepPlayer`), `world.js` (`terrainDelta` in `h0`, `W.roadAdd`, `W.removeCollider`), `tunnels.js` (extra rooms + `extraCaves` hook, grid 76 to 96), `ambient_world.js` (`W.occupied` for chimney smoke).

| Item | Where |
|---|---|
| 1 seasons | `w2_season.js` (shader patches with shared uniforms, bare broadleaf trees, particles). `?season=winter`, `world2.season.setSeason('autumn', true)` |
| 2 trails, worn paths | `w2_land.js` (planner + per-cell ribbons, registered in `W.roadAdd`), `w2_town.js` (footpaths) |
| 3 bridges, fords, boat | `w2_sites.js crossing()`, `W.bridgeY`, `w2_boat.js` |
| 4 caves | `w2_caves.js` + `tunnels.js` |
| 5 farmland | `w2_sites.js farm()/barnyard()` (instanced crop rows, fences, hay, scarecrow, well, windmill) |
| 6 ruins and camps | `w2_sites.js build()` (camp, wreck, victim, carved post, plane wreck); six authored sites near the village in `FIXED` |
| 7 power and water | `w2_utils.js`; events `from:power` {on} (in) and `from:powerstate` {on} (out), `from:fuel` {add} |
| 8 fuel station | `w2_utils.js`, `useFuelPump`, `world2.utils.fuel.pumps[].stock` |
| 9 village streets | `w2_town.js` |
| 10 cemetery | `w2_town.js` (offerings persist in localStorage `from.w2.cem`) |
| 11 ambient animation | `w2_anim.js` (+ `X.swing` entries registered by town and sites) |
| 12 terrain variety | `w2_terrain.js` (pure `featureAt`/`terrainDelta`, feature grid 320 m) + `w2_sites.js feature()` |
| 13 distant scenery | `w2_far.js` (fog:false rings, instanced forest band, plume) |

Loop rule: every streamed cell is generated from folded coordinates (`z - P` beyond `LP.zc`), the terrain delta is a pure function of (x, z) and keeps out of the blend zone, mountains depend on bearing only.
Interactables carry `onUse(game, it)`; labels may be getters. Test: `python tests/r2_world2.py [tier] [port] [shots]`.
