# Scenery (engine/scenery.js)

Everything you see in the world that is not a building plan or a creature. Generated in code, plus the CC0 Poly Haven PBR sets in `assets/pbr` (`python tools/fetch_scenery_assets.py` downloads them and derives the grey `*_d` detail sets).

## What is in it
- **Trees**: spruce/fir (dominant), tall pine, broadleaf, dead tree. Real foliage cards (canvas-drawn needle/leaf textures, alpha-tested) on tapered bark tubes with UV-mapped PBR bark. Every species has 1-3 variants and two levels of detail (`hi` within 125 m of the chunk centre, `lo` beyond). Wind sway in the vertex shader (`windify`), phase repeats every loop period.
- **Undergrowth**: bushes, ferns, saplings (cheap model), procedural logs and stumps, rocks (Kenney geometry + mossy PBR), grass tufts (dense, built lazily within 150 m, also for the mirror side of the loop seam; off on `?q=low`).
- **Ground and road**: terrain = vertex colours (hue) x grey PBR detail map; the main road is a multi-vertex strip (tyre tracks, worn edge lines, gravel shoulders, cracked asphalt), tracks are rutted mud.
- **Buildings**: siding (grey paint set tinted by wall colour), shingle/slate/metal roofs by kind, stone foundations, porches, shutters, corner boards, chimneys, roof-edge signs (canvas), mailboxes, woodpiles, benches; Colony House has a portico with columns, balcony and pediment; the lighthouse is banded with a gallery and a sweeping beam at night.
- **Along the road**: power poles and sagging wires (identical on both sides of the loop seam).
- **Landmarks**: bottle tree (110 instanced bottles that sway), cave mouth (boulder arch), fallen tree with root ball and needle crown, stone/metal retextured ruins, tower, water tower.
- **Caves** (`engine/tunnels.js`): wet cave-rock PBR, stalactites and stalagmites, flickering torch flames, falling drips.
- **Atmosphere**: drifting leaves, three scrolling ground-mist layers (thicker near the dread places and at night). `W.dread(x, z)` = 0..1 around the cave, mine, ruined church, altars, inverted tree and cemetery: dead trees, grey ground, more mist.

## Rules that keep it correct
- **Loop seam**: texture tile sizes (`metres`) must divide the loop period (5760 m), the wind phase uses `mod(z, P)`, the chunk generators use the same seeds on both sides, and power poles are placed for the copy as well. `tests/loop.py` (with `window.__freezeFx`) checks it.
- **AO pass**: alpha-tested or transparent scenery must set `mesh.userData.noAO = true` (GTAO renders normals with an override material that ignores alpha). The vendored `GTAOPass.js` honours it.
- **Draw budget**: ~900k triangles and ~800 draw calls at the road in the forest. Add detail only with a cheap LOD.
- **Software GL / low tier** (`?q=low`): no grass tufts.

## Shots
`SHOTS=road,town,forest,colony,fallen,bottle,lighthouse,cave,night,dread python tests/scenery_shot.py [low|medium|high] [port] [tag]` writes `shots/<tag>_<tier>_<scene>.png` (software GL: use `low` or `medium` to iterate).

## World polish (branch polish-world)
- **Wind** (`WIND` in scenery.js): gusts travel along +x with a z-periodic wobble (so the loop seam is exact); low plants sway linearly with height. Strength follows the weather. **Cloud shadows**, **standing puddles** (rise in rain, dry slowly), **road haze sheen** and a second **detail normal** scale are fragment patches (`skyfx`) on terrain and road materials.
- **Ground cover** (`flowerGeo`, `mushroomGeo`, `reedGeo`, `rockClusterGeo`, `branchGeo`, moss patches): own random stream per chunk on folded coordinates; half density on `?q=low`.
- **Village detail** (`villageDetail`): picket fence, vegetable patch, laundry line, firewood stack, rain barrel, bike, hanging lantern whose glass glows at dusk; chimneys feed the smoke system.
- **Road detail**: cat's eyes, delineators, warning signs, skid marks before the fallen tree and at hash-chosen spots (folded coordinates, identical in the loop copy).
- **Landmarks**: lighthouse beam (long, tilted, fading, with a lens flare), radio tower and water tower beacons, bottle tree glints, water tower dusk silhouette.
- **Ambient tick** (`engine/ambient_world.js`, driven from the atmosphere hook, frozen by `__freezeFx`): fireflies, pollen, smoke, lanterns, beacons, wind uniforms, wildlife (`engine/wildlife.js`: spawned around the camera at runtime, never harms, tier-gated counts).
- **Chunk streaming**: terrain and forest chunks are generators run from a job queue with a per-frame time budget (`W.buildMs`); `updateForest(..., budget > 100)` still builds everything at once (tests).
- Test: `python tests/polish_world.py [tier] [port] [shots]` writes `shots/pw_<tier>_<name>.png`.
