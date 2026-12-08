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
Emotes: 4 wave, 5 nod, 6 point, 7 sit on a bench or chair (move to stand), 8 hug a friend, 9 beckon. Gameplay layer (`engine/play.js`): P actions menu (craft, gather, trunk, trade, repair; in the car: invite a passenger or ask someone to drive), T throw a stone/bottle (Shift = far), O drop passengers off (in the car) or place a trap (on foot), U horn, J headlights (auto/on/off), Space + steer at speed = handbrake drift. People may ask for a lift when you stop; say "can you drive me to the diner" to ride as a passenger. Difficulty comes from `window.__settings.difficulty` (relaxed, normal, hard, permadeath).

Systems II (`engine/sys2*.js`, see `docs/SYSTEMS2.md`): Q interaction wheel, E quick use and Comma/Period hotbar cycling, hunger and thirst, stamina, jump/vault/ladders, campfires and lanterns, radio and phone camera (`g.photos`, event `from:photo`), item durability and loot tables, village projects, secret doors and searching, wounds and medicine, skills (`g.skills`), save v2 with backup and export/import. Test: `python tests/r2_sys2.py`.

## Online and sign-in
The server refuses to listen on anything but loopback unless `AUTH_MODE=iam` (sign-in with a Jengo IAM account, OpenID Connect + PKCE). See `DEPLOY.md` for the production setup and `tests/auth.mjs` for the 15 sign-in tests.

## Tests (Playwright for Python, software WebGL)
`python tests/story.py`, `logic.py`, `interact.py`, `rampage.py`, `night_rules.py`, `weapons.py`, `witness.py`, `world.py`, `access.py`, `shot.py` (screenshots), `polish_chars.py` (character polish: poses, held items, deaths, car passengers; screenshots in `shots/polish_*.png`).

See `DESIGN.md` for architecture and roadmap. License: MIT (see `LICENSE`); `lib/` contains three.js (MIT).


## Credits (open-source assets)
The cars, characters and vegetation use CC0 (public domain) models by Kenney (https://kenney.nl): Car Kit 3.1, Blocky Characters 2.0 and Nature Kit 2.1, in `assets/models/` (licence files next to the models).

Scenery textures (assets/pbr, 1k, CC0, https://polyhaven.com): forrest_ground_01, leafy_grass, asphalt_02, mossy_rock, pine_bark, weathered_plank_siding, grey_roof_tiles, mossy_stone_wall, rock_wall_08, brown_mud_leaves_01 (`tools/fetch_scenery_assets.py` downloads them and makes the grey `*_d` detail sets). Trees, foliage cards, undergrowth, power lines, landmarks and signs are generated in code (`engine/scenery.js`).
They are loaded by `engine/assets.js` with three.js' `GLTFLoader` (MIT, `lib/loaders`, `lib/utils`); the procedural models in `engine/models.js` are the fallback when the files are missing.

## Graphics (engine/render.js)
Tone mapping (ACES), HDR image-based lighting (forest HDRIs), sun shadows that follow the player, GTAO contact shadows, bloom on lamps and windows, a moody grade (vignette, grain, colour drains when the tension rises), MSAA / FXAA / SMAA, an analytic sky dome, height mist with sun in-scatter, wet roads with puddles and GPU rain. Every `MeshLambertMaterial` is upgraded to a rough `MeshStandardMaterial` by `lib/three-shim.js` (import-map target for `three`), so the whole world takes part.
- **Quality:** the pill "Graphics: ..." bottom right cycles Auto / Low / Medium / High / Ultra (stored in localStorage `from.q`; `?q=ultra` in the URL overrides). Auto sniffs the GPU (software GL -> Low, integrated/mobile -> Medium, else High) and steps down by itself if the frame time stays above 30 ms. Tests run on Low (SwiftShader).
- **Helpers:** `engine/pbr.js` (`pbrMaterial('forest', { metres: 3 })`, world-space mapping) and `engine/shaderfx.js` (fog/wet patches). `python tools/fetch_render_assets.py` downloads the CC0 assets; `python tests/render_shots.py <tier>` renders day/dusk/night/rain stills to `shots/`.
- Credits (all CC0, Poly Haven, 1k): HDRIs `forest_slope`, `dark_autumn_forest`, `moonlit_golf` (assets/env); textures `beige_wall_001`, `roof_slates_02`, `brick_wall_02`, `wood_planks`, `rusty_metal_02`, `forest_ground_04`, `bark_brown_02`, `asphalt_02` (assets/pbr). three.js addons (MIT) vendored in `lib/addons/`.

## Visual polish (engine/fx_*.js)
God rays through the trees at low sun, subtle depth of field (high+, dialogs and high tension), lens dirt and edge fringing (stronger in fear and when hit), low-health red vignette / desaturation / heartbeat breathing blur, volumetric torch and headlight beams (soft penumbra, torch shadows on high+), procedural stars + Milky Way + moon glow with a dark-blue readable night, rain splashes, lightning (flash, bolt, `from:thunder` window event with the sound delay in `detail.delay`), drifting ground fog banks, and living water (animated normals, sky fresnel reflection, sun glints, shore foam). Each effect is tier gated (`VTIERS` in `engine/fx_visual.js`), has a switch in the Graphics panel (click the pill bottom right; shift+click cycles the tier) and respects the auto watchdog. `window.__game.fx.setTier('high')`, `fx.setEffect('rays', false)`. Test: `python tests/polish_visual.py [tier]`.

## People (animated, CC0)
Skeletal-animated people (`engine/characters.js`): bodies and hair from **Universal Base Characters [Standard]**, clips from **Universal Animation Library** and **Universal Animation Library 2** [Standard], all by [Quaternius](https://quaternius.com), CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). UAL1 (Rigify rig) is retargeted at load to the Unreal-style skeleton; the 2020s clothing (jackets, tees, uniforms, coats, caps, the sheriff's hat) is generated in code from the body mesh, so it deforms with the skeleton. The creatures use the same body: pale skin, hunched, glowing eyes and a painted smile. The blocky Kenney characters remain the fallback. `tools/prep_people.py` rebuilds `assets/models/people/` from the downloaded packs. Polish layer (`engine/charfx.js`, `engine/charprops.js`): upper-body animation layers (weapon and torch holds, punches, recoil), lean and bank, idle fidgets, talk and listen gestures, idle activities (sit, read, eat, lean, chop, smoke), accessories and palettes so villagers differ, creature variants, death variants, rim light at night, footprints on wet ground, and car passengers (`seatNpc` / `unseatNpc`, documented at the top of `engine/characters.js`). Tests: `python tests/lineup_from.py` (whole cast), `python tests/creature_shot.py`, `python tests/polish_chars.py`.

## Audio II (round 2)
Buses with live volumes and ducking, nine procedural music cues (key and mode per run seed), character leitmotifs, six reverb zones, weather soundscapes, creature and NPC voices, world foley, vehicle audio with a car radio, ambient events, UI sounds, a limiter and voice limiting. See `docs/AUDIO2.md`; debug with `window.__audioDebug`; render everything to WAV with `python tools/render_audio_demo.py`; test with `python tests/r2_audio.py`.
## Visual II (round 2: engine/vis2*.js, engine/cine.js)
Thirteen visual upgrades, each tier gated (`V2TIERS` in `engine/vis2.js`) and honouring `reducedMotion`: sky reflections on puddles, wet road and window glass (fresnel, dome colours + sun glint, `shaderfx.js`); a richer cloud dome (self shadows, sunrise/sunset colour bands, burning cloud undersides, cirrus, orange god rays); window glow by occupancy that switches on house by house at dusk, light pools on the floor under every lamp and fireplace and four real lamp lights chosen by distance; torch flicker plus a leafy light cookie on the shadow casting tiers; colour grading per time of day and place (cave cold, church warm, forest green-teal, tension drained) blended smoothly; per-biome fog colour and density, valley mist at dawn and haze rings on distant ridges; sun lens flare with bloom streaks (only with the sun in view, tested against the depth buffer); motion blur while driving fast (depth weighted, centre stays sharp); **F9 photo mode** (free orbit camera, depth of field, FOV, filters, Save PNG) and **F8 hide HUD**; cinematic letterbox and a camera director (`window.__game.cine.play({ shots })`, `dawnArrival()`, `creatureSighting(c)`, `pushIn(target)`, documented at the top of `engine/cine.js`); status screens (`fx.vis2.setStatus('bleeding' | 'poison' | 'sick', 0..1)`, also read from `game.status` / `player`), cold breath puffs on cold nights and heat shimmer over the car engine; shadow edge fade plus contact blobs under people and cars; shooting stars, aircraft lights and dusk birds; and dynamic resolution scaling in Auto quality (`fx.vis2.setDynScale(0.7)` pins it for tests, `__settings.dynRes = false` disables it). Test: `python tests/r2_vis2.py [tier] [port]`.
## World II (round 2, engine/w2_*.js, docs/WORLD2.md)
Seasons (spring, summer, autumn, winter: bare trees, snow on ground and roofs, frost, falling snow/leaves/petals; `?season=winter`), dirt trails to the outlying places with bridges and fords, a rowing boat on the lake, four more caves and a lighthouse cellar, farmland with windmills and barns, forest ruins, camps, wrecks and carved marks, a generator with street lamps (`from:power` outage event), village pump, a fuel station with scarce stock that refuels the car, village streets (crosswalks, bus stop, daily notice board, mailboxes, benches, playground), a richer cemetery (flowers and candles persist), swaying signs, flags, swings and windmills, ponds with lily pads, meadow hills, cliffs and a waterfall, and mountain silhouettes with far forest impostors. Test: `python tests/r2_world2.py [tier] [port] [shots]`.

## Village life II (engine/life2*.js, round 2)
`engine/life2.js` is the orchestrator (`window.__life2`, ticked from the game loop): `life2_social.js` (NPC conversations and gossip, relationships, diner queue, crowd panic), `life2_places.js` (children, funerals and sermons with the `from:hymn` window event, Colony House board, routines: sleep, wash, cook, pray, read), `life2_face.js` (16 hair styles, expressions, raincoats / wet / dirt / blood / tears, persona and gestures; hooked into `characters.js` through `person._x2`) and `life2_text.js` (the NL + EN line pool). Relationship, gossip, funeral and Colony House data live in `story.l2` (saved). Every effect is tier gated and honours `reducedMotion`. Tests: `python tests/r2_chars2.py` (the game, 25 checks, screenshots in `shots/r2_chars2_*.png`) and `python tests/r2_chars2_faces.py` (hair, faces, gestures, wear on the small stage).
