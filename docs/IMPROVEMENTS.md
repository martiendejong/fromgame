# 100 improvement points (status)

Legend: DONE = in the game now, TODO = on the JengoWork board (FROM (3D game)).

## A. Creature behaviour
1. DONE Perception: sight range, line of sight (walls and doors block), torch makes you easier to spot, sneaking (C) halves it
2. DONE Hearing: footsteps (sprint), doors, shouts, gunshots, engines create noise creatures investigate; rain masks noise
3. DONE Memory: they search where they last saw you
4. DONE State machine (sleep, hunt, investigate, search, watch, retreat, flee, friend)
5. DONE Pack surround: hunters take different approach angles
6. DONE Watch spots at doors AND windows (side/back walls), biased to occupied houses
7. DONE Mimic lures: they imitate a missing villager at a door; occupants who care may open it
8. DONE Talismans wear down with creatures standing at the door (repair by hand)
9. DONE Wounded creatures flee to the caves and heal
10. DONE Dawn: they retreat into the nearest cave entrance and sleep in the nest instead of vanishing
11. DONE Stuck handling: side-steps around obstacles
12. DONE Sleeping creatures in the caves wake from noise, light and dusk
13. DONE Creatures talk (greet, demand you leave the car, pleased lines) and can be talked to
14. DONE Barricaded doors are broken down by creatures (unless the talisman holds)
15. TODO Real pathfinding (nav grid / A*), creature crowd avoidance, climbing, scent tracking

## B. NPC and town life
16. DONE Nightly shelter plan with trust, crowding, talismans, randomness
17. DONE Invitations at dusk from friends ("come stay with me") with consequences for accepting or refusing
18. DONE Wanted level (heat) with decay
19. DONE Arrest and jail instead of shooting at low heat (weapons confiscated, a night in a cell)
20. DONE Witnesses remember; trust and fear per NPC; rumours via world-wide trust drops
21. DONE Burial: bury the dead at the cemetery; graves with names; grief and trust effects
22. DONE Day summary at dawn (who died, who arrived, what happened, weak talismans, trust)
23. DONE Daily jobs (chop wood, cook, repair talismans) visible on the map
24. DONE NPC-to-NPC conversations with gestures and subtitles, gossip that spreads facts and shifts trust (engine/life2_social.js, text pool in life2_text.js; a GM provider can plug in via `life2.provider`)
25. DONE Barter and trading
26. DONE Funerals (casket, pews, preacher, mourners, attendance in story.l2) and Sunday sermons at the chapel, `from:hymn` window event (engine/life2_places.js)
27. DONE Boyd's rounds, checking talismans each dusk
28. DONE Colony House rules + roster board inside (readable, earn-your-bed shifts tracked in story.l2.colony)
29. DONE Sitting, reading, eating (at a table and standing with a plate at the diner), leaning on a rail, chopping wood and smoking idle activities, picked by role and time of day (engine/charprops.js)
30. DONE Children playing tag, hopscotch and swing at a playground; Victor's drawings pinned on a board (readable, a new one appears when he draws)

## C. Series content
31. TODO Canon pass: street names, house owners, real cast, per-season state
32. DONE Abandoned cars with loot on the town edge; Matthews' RV; hunters' cabin, barn, ruined church, altars, mine, water tower
33. DONE Man in Yellow (rare night apparition) that can be talked to
34. DONE Girl in white, Boy in White (tunnel lake), crates, drawings, the melody, the nine-dial bunker door
35. DONE The caves: nest, altar chamber with carved talismans, cache, lake, bones, gate, bunker, three exits
36. TODO Lighthouse and radio tower interiors and broadcasts
37. TODO Bottle tree messages
38. TODO Clinic: healing, autopsy of a creature with Jade
39. TODO Playable hidden puzzle (inverted tree hatch, control room)
40. DONE Water supply (hand pump, electric pump with tank), generator shed with fuel, street lamps that need power, outage hook `from:power` (round 2, engine/w2_utils.js)
41. TODO Church interior events
42. TODO Colony House rooms and roles
43. DONE Fuel station: three pumps with their own stock (one dry), power needed (hand-crank gives half), refuel car.fuel and other vehicles, fill fuel cans, `from:fuel` deliveries (round 2)
44. DONE Weather: clear, fog, rain with thunder at night
45. DONE Seasons: spring/summer/autumn/winter per run seed, advancing every 3 days: leaf colours, bare trees, snow on ground and roofs, frost, light, falling snow/leaves/petals (round 2, engine/w2_season.js)

## D. Interactivity and systems
46. DONE Inventory (I) with eat, use, equip, drop, study, barricade, refuel
47. DONE Items: food, bandages, batteries (torch boost), planks, fuel can, notes
48. DONE Barricades (planks on a door)
49. DONE Compass and town bearing in the HUD
50. DONE Sneak (C)
51. DONE Doors, windows with frames, talismans (take, place, strengthen), weapons, kick, shout, GTA-style consequences
52. DONE Exploration map (M), cave map
53. DONE Seeded story engine, event library, GM-added events, saves
54. DONE Crafting (talismans from stone, torches), hunger and thirst (optional)
55. DONE Handheld radio (3 channels), phone camera with photo album and from:photo event (r2 systems II)
56. DONE Campfires, held lantern/torch, fuel, creatures avoid fire, fire spread to buildings (r2 systems II)
57. TODO Spatial audio, footsteps, voices (TTS option)
58. DONE Interaction wheel (Q), data driven actions (r2 systems II)
59. TODO Journal clue board and relationship graph
60. TODO Save slots, settings, difficulty presets, permadeath option
61. TODO Touch controls, gamepad, accessibility (subtitles for sounds)
62. DONE Jump, vault low obstacles, ladders, lookout and watchtower (r2 systems II)
63. TODO Vehicles: other cars, horn, headlight signalling
64. DONE Throwables (rocks, bottles) to lure creatures
65. DONE Traps (tripwires, bells) and alarms

## E. World
66. DONE Endless streamed terrain, rivers, lakes, ridges, undergrowth, procedural points of interest
67. DONE Trails to the cabin, ruined church, altars, mine, barn, water tower, cemetery and cave; worn footpaths between the village houses (round 2)
68. DONE Bridges and fords where trails cross water (walkable decks, stepping stones), a rowing boat on the lake (W/S row, A/D turn) (round 2)
69. DONE Wildlife (deer that graze and bolt, rabbits, bird flocks that burst out of trees), fireflies at dusk, pollen by day (engine/wildlife.js, engine/ambient_world.js)
70. DONE Wind gusts that travel across the land, cloud shadows on the ground, chimney smoke that follows the wind (water ripples and moon phases still TODO)
71. DONE Terrain colour blend (dry grass, soil, silty bank, dark wet shore edge), finer detail normal, ground cover per biome (flowers, mushrooms, reeds, rock clusters, branches, moss)
72. DONE Four more caves (lighthouse cellar, glowing grotto, smugglers' cove, sinkhole) with their own props and three new ways down (round 2)
73. DONE Chunk building spread over frames (generator job queue, W.buildMs per frame); LOD still as before

## F. Narrative and the game master
74. DONE OpenAI game master and NPC chat with story state, attitude, relations
75. DONE Dawn planning: the GM adds events to the library
76. TODO GM long-term memory (rolling summary)
77. TODO Overheard NPC conversations, NPC memory of what they were told
78. TODO Multiple endings, the control room, threads across days
79. TODO World events (storm, outbreak, fire spread, power loss)
80. DONE Replay seeds and shareable runs
81-100. PARTLY DONE: animation polish (gun, melee, kick, death variants, hit-stop, talk/listen gestures, fidgets, held torch and weapons, car passengers, clothing and creature variety, rim light, footprints) is in engine/charfx.js + charprops.js; still TODO (see JengoWork board): better models, interiors, more music and ambience, stealth takedowns, creature variants (children, alphas), item durability, talisman crafting recipes, NPC skills, colony building, siege events, rescue missions, cave exploration events, dialogue topics learned, photo clues, evidence board, secret doors, achievements, tutorial and onboarding, mod hooks for new world packs.

## Added after playtest feedback
- DONE Residents are veterans: they do NOT shoot at creatures (bullets do nothing; guns are for people), keep quiet watch from windows, are hard to lure with mimicked voices, give rules and facts, and treat newcomers as ignorant (GM prompt + offline facts)
- DONE Guns barely hurt creatures (a flinch); fists and kicks still do
- DONE Talismans start at 72-99 health, not 100
- DONE 20 openings: Thomas alone/with spouse/with a child, Boyd on patrol, Boyd and Kenny, Kenny alone, Boyd bringing Thomas, Jade and Tabitha out of the woods, Victor at the tree, Donna's wood crew, townsfolk in a pickup, a local leading a visitor, a visiting family, strangers in a car, a hitchhiker, a convoy, nobody
- DONE Generated townsfolk (2-5 veterans with roles, homes, routines) live in town from the start
- DONE New visitors and returning townsfolk arrive on later days
- DONE Known landmarks are on your map from the start (you know the series), dirt tracks to Colony House, lighthouse, radio tower and bottle tree, N cycles a navigation target with a compass arrow


## Round 2 · Characters and village life II (branch r2-chars2, test: python tests/r2_chars2.py)
1. DONE NPC-to-NPC conversations (stand close, gesture, short generated lines, subtitles when near) and gossip with trust effects
2. DONE Funerals and sermons at the chapel with attendance and a `from:hymn` window event
3. DONE Boyd's flashlight rounds (point at the talisman) and Donna's key ring; Colony House rules board with the roster
4. DONE Children playing (tag, hopscotch, swing) and Victor's readable pinned drawings
5. DONE 16 procedural hair styles and an expression overlay (fear, anger, joy, sad, surprise, talking) that follows emotion, also in dialogue
6. DONE Raincoats and hoods, wet look, dirt / sweat / blood marks that accumulate, torn clothes (high tier)
7. DONE Persona per cast member: posture, gait sway, voice pitch (`n.voice`, `window.__voices`, used by TTS), signature props (badge, keys, cane, stethoscope ...)
8. DONE Crowds: the diner queue at mealtimes, group reactions to gunshots, creature sightings and shouts, panic flow with separation and collision avoidance
9. DONE Routines: sleep in beds under blankets (lying pose), wash and brush teeth at sinks, cook at stoves (steaming pots), pray at the altar, read the notice board
10. DONE Relationships (friend, rival, romance, family) that develop, hugs, arguments, jealousy and make-ups, saved in story.l2.bonds and shown in the journal board tab
11. DONE Player emotes: wave (4), nod (5), point (6), sit (7), hug (8), beckon (9) with NPC reactions
12. DONE 220+ offline lines per language (idle talk by mood, time, weather and trust, no repeats within a day) and emotional dialogue portraits
