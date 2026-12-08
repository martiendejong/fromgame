# Creatures and AI, round 2 (engine/ai2_*.js)

Everything lives in new modules; `engine/game.js` only gets two lines (construct `AI2`, call `ai2.update(dt)`). `engine/ai2.js` wraps `navGoal`, `stepCreature`, `stepNpc`, `makeNoise`, `hurtPlayer`, `killNpc`, `hitNpc`, `useBandage`, `act`, `pressF`, `computeInteract`, `updateHud` and `initEntities` on the Game instance. Reach it as `window.__game.ai2`. Test: `python tests/r2_ai2.py [nav scent pack senses person vault takedown raid siege fear rescue perf]`.

| # | Item | Where |
|---|------|-------|
| 1 | Outdoor A* (lazy 2 m grid over the colliders, obstacle cost, string pulling, shared path cache, per-frame budget and 7 ms hard cap) | `ai2_nav.js` |
| 2 | Scent trail (wounded / running stronger, sneaking weaker, car almost none, rain washes it out), creatures follow it, footprints as clues by day | `ai2_scent.js` |
| 3 | Pack roles (alpha, scout, flank, follow), howl, idle creatures obey a hunting alpha, retreat when the alpha is hurt, separation | `ai2_creatures.js` |
| 4 | Vaulting over low obstacles, window breaking when a talisman is weak or a barricade is under pressure (`place.ai2win`), entering through the window | `ai2_creatures.js` |
| 5 | Senses: bandages and wounds (blood), cooking, music, singing, horn; `window` event `from:sound` `{kind,x,z,r}` lets other agents make noise | `ai2_creatures.js`, `ai2.js` |
| 6 | Personalities (aggressive, curious, shy, mimic), memory of you (`c.mem`), whispers, mimicry, item snatching | `ai2_creatures.js` |
| 7 | Stealth takedown of unaware raiders: F prompt behind them, stun (crouch + weapon = lethal), noise cost, witnesses | `ai2_human.js` |
| 8 | Siege: warning, barricade, defenders, 2-4 waves, morning report card and `from:siege` events | `ai2_events.js` |
| 9 | Raiders on day 3+ (approach, demand, rob or pay the toll with F, flee), guards repel small raids, killing a raider does not trigger the murder rules, raiders in `from:raid` events, heat is reduced after a won fight | `ai2_human.js` |
| 10 | Fear: `from:fear` `{level 0..1, stage 0..3, value, calming}`; calm by talking to a friend, light, daylight, singing (`act` text "sing" or "hum") | `ai2_events.js` |
| 11 | Rescue: stranded villager at dusk (compass `HELP name`), unrescued villagers are taken to the nest, cut them free there | `ai2_human.js` |
| 12 | Backquote overlay (states, roles, paths, perception rings, scent, numbers) and distance LOD for creatures and NPCs with an auto budget | `ai2_debug.js`, `ai2.js` |

Difficulty: `window.__settings.difficulty` scales `sense`, `pack`, `siege`, `raid`, `fear`, `rescue` (table `DIFF2` in `ai2.js`). Window events fired: `from:fear`, `from:siege`, `from:raid`, `from:rescue`, `from:takedown`, `from:window_break`, `from:clue`, `from:heat`.
