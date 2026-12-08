# Audio II (round 2): procedural sound and music

Everything is synthesised in code (WebAudio, no sample files). `engine/audio.js` is the base engine; `engine/audio2.js` plus `audio2_*.js` extend it. They are installed from `build()` in audio.js, so nothing runs before the first user gesture (the first click or key creates the context) and every call is a no-op without an `AudioContext`.

| Module | Items |
| --- | --- |
| `audio2.js` | 1 buses and ducking, 12 mix (limiter, loudness trim, voice limit, CPU counters, low-end mode), 13 `window.__audioDebug` |
| `audio2_music.js` | 2 nine cues with crossfades, key and mode per run seed; 3 leitmotifs (Boyd, Donna, Man in Yellow, the girl in white) |
| `audio2_space.js` | 4 six reverb zones (outdoors, wood house, church, cave, tunnel, car); 5 wind gusts (follow the visual wind), rain bands, car-roof rain, thunder variants, snow hush; 10 ambient events |
| `audio2_voices.js` | 6 creature audio (breath, claws, door scratch, pack calls, mimic words, dread riser); 7 NPC babble voices per id, moods, barks |
| `audio2_foley.js` | 8 doors (wood/metal/creak), drawers, keys, items, eat/drink/bandage, torch, talisman, hammer, fire, lantern |
| `audio2_vehicle.js` | 9 engine per vehicle, tyre surfaces, suspension, brake hiss, backfire, car radio |
| `audio2_ui.js` | 11 menu, notification, achievement, dawn chime, death sting, typewriter ticks, map, low-health heartbeat |

## Mix
`window.__settings.volume {master, music, sfx, voice}` is read every 0.25 s (and at once after `audio.applyVolume()`): sfx = one-shots and footsteps, ambience bus follows sfx, music = cues, motifs and the car radio, voice = NPC babble, barks, creature voices. Chain: buses -> compressor -> loudness trim (slow, -17 dBFS target) -> brickwall limiter (-3 dB, 20:1) -> soft clip (peak never above 1.0).
Ducking: dialogue (`game.talking`), stingers, bells, death, gunshots, crashes, thunder and NPC speech lower music and ambience, then release. `X.duck(name, musicMul, ambMul, holdSeconds)`.
Voices: every tone/noise burst is tracked with a category priority (music/ui 4 > player/creature/combat 3 > voice 2.5 > foley/sfx/vehicle 2 > weather > ambient > footsteps). Above 56 simultaneous voices (24 in low-end mode) the quietest weighted voice is stolen. Low-end mode: `settings.quality === 'low'`, `window.__audioLowEnd = true`, or an audio frame average above 8 ms.

## Events
Consumed: `from:fear {level}`, `from:power {on}`, `from:hymn {dur}`, `from:funeral {dur}`, `from:victory {dur}`, `from:season {season}` (winter or snow = hush), `from:thunder` (existing), `from:heartbeat {bpm, low}` (one per beat; mutes the engine's own heartbeat), `from:radio {on, tune, freq}`.
Dispatched (for subtitles/debug): `from:sound {name, x, z, ...}` with names such as `bark:run`, `pack_call`, `door_scratch`, `mimic:help`, `dog_bark`, `far_bell`, `wind_chime`, `upstairs_steps`, `foley:<kind>`, `motif:<id>`, `cue:<name>`, `thunder:<variant>`, `radio:tune`.

## Tools
- `window.__audioDebug`: `sources()`, `meters()`, `stats()`, `categories()`, `zone()`, `cue()`, `cues()`, `play(name, ...args)`, `lowEnd(on)`.
- `window.__carRadio`: `toggle()`, `on()`, `off()`, `tune(+-1 | freq)`, `set(freq)`, `state()`. No key is claimed; the UI agent can bind it.
- `python tools/render_audio_demo.py [--only cue_,bark_] [--secs 14] [--seed 4]` renders cues, motifs, weather, voices, creatures, foley, vehicles, ambient and UI sounds offline to `shots/audio/*.wav` (+ `INDEX.txt` with levels).
- `python tests/r2_audio.py` (port 9440): buses, ducking, cues, motifs, zones, weather, voices, foley, vehicle, radio, limiter, voice limit, low-end, 60 s simulated play without leaks.
