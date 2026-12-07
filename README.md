# FROM (3D)

An unofficial, non-commercial fan project: a 3D browser role-playing game in the world of the TV series *FROM*. You arrive by car, find the fallen tree, turn back, reach the town, and survive the nights. A **game master agent** (LLM) steers the story from what you do, and a **seeded story engine** makes every run different.

This project is not affiliated with, endorsed by or connected to the makers or distributors of the series. It contains no assets from the series: all models, textures, sounds and text are generated in code or written for this project. Names and places are used for fan purposes only.

## Features
- Endless forest world from fractal noise (rivers, lakes, ridges, undergrowth), authored town and landmarks from a world pack, exploration map (M).
- Third person: walk, drive, open and close doors, take and place talismans, punch/kick/shoot, loot, shout, talk to anyone (including the creatures).
- Creatures at night: they cannot pass a closed door with an intact talisman, open doors themselves without one, claw villagers, talk, and may even become pleased with you.
- GTA-style consequences: hit or kill people and the town reacts; witnesses remember.
- Story engine: seeded opening scenarios, generated strangers with secrets, a library of events that set flags and relations, nightly shelter plans, and game-master-added events.
- Everything is generated in code (Three.js, no asset files, no build step, zero npm dependencies on the server).

## Run
```
node server/server.js                          # http://127.0.0.1:8820/  (game master offline: local rules)
OPENAI_API_KEY=... node server/server.js       # game master + NPC chat with OpenAI (models via GM_MODEL_TALK / GM_MODEL)
ANTHROPIC_API_KEY=... node server/server.js    # or Anthropic
GM_MOCK=1 node server/server.js                # fake game master for tests
```
Open the page, click "New game", click the game to capture the mouse. `?scenario=thomas_alone&seed=5` forces an opening for testing.

Controls: WASD move/drive, mouse look, F use/take/talk, hold R strengthen talisman, X put talisman down, click/V attack, K kick, 1/2/3 weapons, G shoot, B bandages, Y/H shout, Z sleep, L torch, Enter type what you do, M map, Tab journal, Esc back.

## Online and sign-in
The server refuses to listen on anything but loopback unless `AUTH_MODE=iam` (sign-in with a Jengo IAM account, OpenID Connect + PKCE). See `DEPLOY.md` for the production setup and `tests/auth.mjs` for the 15 sign-in tests.

## Tests (Playwright for Python, software WebGL)
`python tests/story.py`, `logic.py`, `interact.py`, `rampage.py`, `night_rules.py`, `weapons.py`, `witness.py`, `world.py`, `access.py`, `shot.py` (screenshots).

See `DESIGN.md` for architecture and roadmap. License: MIT (see `LICENSE`); `lib/` contains three.js (MIT).


## Credits (open-source assets)
The cars, characters and vegetation use CC0 (public domain) models by Kenney (https://kenney.nl): Car Kit 3.1, Blocky Characters 2.0 and Nature Kit 2.1, in `assets/models/` (licence files next to the models).

Scenery textures (assets/pbr, 1k, CC0, https://polyhaven.com): forrest_ground_01, leafy_grass, asphalt_02, mossy_rock, pine_bark, weathered_plank_siding, grey_roof_tiles, mossy_stone_wall, rock_wall_08, brown_mud_leaves_01 (`tools/fetch_scenery_assets.py` downloads them and makes the grey `*_d` detail sets). Trees, foliage cards, undergrowth, power lines, landmarks and signs are generated in code (`engine/scenery.js`).
They are loaded by `engine/assets.js` with three.js' `GLTFLoader` (MIT, `lib/loaders`, `lib/utils`); the procedural models in `engine/models.js` are the fallback when the files are missing.
