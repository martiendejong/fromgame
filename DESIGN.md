# FROM 3D: design

## Goal
Play yourself in the series FROM. Start in your car, find the fallen tree, turn back, reach the town (the roads loop), survive the nights, solve the fixed hidden puzzle. Semi-faithful terrain, locations and mechanics. A game master agent adjusts the game dynamically from your behaviour (based on the ChatGPT hard-mode role-play: fixed hidden puzzle, NPCs with own interests, free-text actions, real consequences, sunset clock).
Phase 2 (later): generate other worlds from an instruction ("make the world of series X") with the same engine.

## Reuse check (done 2026-12-05)
Searched GitHub for LLM game master / AI RPG engines: DreamEngine, TaleWeaver, NarrativeEngine-P, Aetheria GM, Virtual Game Master, AiChatTrpg, a WebLLM roguelike. All are text/2D; none is a 3D world with a hidden-truth GM. We reuse only the ideas (structured state, whitelisted actions, persistent memory). Visual/engine base: our own Eindeloos Veen and Return to Hoelevaartseveen (same author, Three.js r187 vendored in `lib/`).

## Architecture
```
worlds/<id>/pack.js   ALL world content: map layout, places, cast, rules, beats, hidden truth (data only)
engine/world.js       pack -> terrain, roads, instanced forest, buildings (walls, door, talisman, roof, interior), landmarks, colliders
engine/models.js      procedural low-poly models (vertex colours merged)
engine/game.js        loop: clock/light, player + car, NPC schedules, creatures, interactions, sleeping, save
engine/director.js    GM client: state snapshot, whitelisted events, offline night-event deck
engine/offline.js     fallback NPC replies / action keywords when no LLM
engine/ui.js          HUD, log, dialogue, audio (generated)
server/gm.js          GM agent: prompt from pack (+ hidden truth, server side only), LLM call, VALIDATION of the answer
server/server.js      static files + POST /api/gm (zero npm dependencies)
```
### GM contract
Client sends `{mode: talk|action|tick, text, npc, state}`; `state` = time, player place/items, NPC positions/moods, talisman health, creature count, tension, flags, last 14 log entries. Server answers `{narration, say:[{id,text}], events:[...]}`; only these events execute: narrate, say, knock, voice, apparition, crack, radio, flag, objective, tension, item, blackout, npc_go (ids/places checked against the pack, numbers clamped, max 4). The GM never kills the player directly; physical danger is engine-side. The hidden truth never reaches the client.

### Rules implemented in the slice
Clock (16:43 start, sunset 18:07, 3 s per game minute), day/night light, stars, fog; creatures spawn at sunset from the cave and forest, walk (1.5 m/s), cannot cross a talisman doorway, kill anyone outside; talismans have health (cracks via GM events, repair by holding F), broken talisman = open door; sleeping (x30 time, interrupted by events); the roads loop (leave town > 520 m and you arrive again from the same side); the fallen tree blocks the road; Thomas arrives in a van; save at dawn.

## Roadmap (not done yet)
1. Canon pass on the series: real layout of the town (street names, house owners), more locations (Colony House interior, tunnels, church, lighthouse interior, bottle tree details), full cast, per-season state ("which season are we in").
2. The hidden puzzle as playable systems: inverted tree hatch with nine dials/eight tones, control room (OBSERVER/CARETAKER/ARCHITECT, ACCESS/OBSERVATION/RESET), clues, the girl's one-question rule.
3. Settlement layer (the wall-building you did in the chat): workers, food, wood, stone, build ring wall with talismans.
4. GM memory: summary of the whole run, NPC relationship state, persistent consequences across nights.
5. Better creatures and NPC models, animations, interiors, sound design, more props and streets (fences, signs, wrecks).
6. Touch controls (twin stick like Eindeloos Veen), map (M), settings.
7. Deploy to a public subdomain.
8. Generic world generator: an instruction -> pack.js via a world-builder agent (canon research, map, cast, rules, beats, hidden truth), validated against a pack schema.

## Story engine (added)
`engine/story.js` + `worlds/from/events.js`. A run seed picks an opening scenario (who you meet on the road: a lone driver, a couple, a child, strangers in a car, a hitchhiker, a convoy, nobody) and generates characters (names, roles, traits, secrets). Each dusk it plans where everyone sleeps (trust, crowding, talisman state, randomness). Events (morning, day, dusk, night, roam, arrival) are declarative data with requirements, random slots and effects; they set flags and change relations, which later events require or boost. The game master can add validated events to the run library at dawn. Everything is deterministic from the seed and saved.
