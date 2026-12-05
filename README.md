# FROM (3D)

A 3D browser role-playing game in the world of the series FROM, in the visual style of Eindeloos Veen (Three.js, everything generated in code, no asset files, no build step).
A **game master agent** (LLM) steers the story based on what you do. Built so that other worlds can be added later as **world packs** (`worlds/<id>/pack.js`).

## Run
```
node server/server.js              # http://127.0.0.1:8820/   (GM offline: local rules)
ANTHROPIC_API_KEY=... node server/server.js   # real game master (model: GM_MODEL, default claude-sonnet-5-5)
GM_MOCK=1 node server/server.js    # fake GM for tests
python tests/shot.py [title road town night creature top]   # screenshots to shots/
python tests/logic.py                                      # headless story-spine test
```
Controls: WASD walk/drive, mouse look (click the game), F use/talk, hold F at a talisman to strengthen it, Z sleep, L torch, Enter type what you do (free text goes to the GM), Tab journal, Q/E rotate camera, wheel zoom.

See `DESIGN.md` for architecture, the GM contract and the roadmap.
