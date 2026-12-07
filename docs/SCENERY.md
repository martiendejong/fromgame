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
