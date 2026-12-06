# 50 things from the series, and how the game makes them (never the same way twice)

Status: **D** = built and live, **N** = new in this round, **P** = partly. "Variation" says how the same thing differs between plays. The game is semi-faithful: it follows the series' world and rules, not its exact plot.

## Places (1-16)
| # | Thing | Status | Variation |
|---|---|---|---|
| 1 | The road with the fallen tree, the looping road | D | seamless loop; the opening (who arrives, how) is rolled from 20 scenarios; `loop_marker` event after you looped |
| 2 | The village along one main road | D | houses, people and cars differ per run |
| 3 | Sheriff's station: cells, radio, notebook | D | Boyd/Kenny presence depends on the opening |
| 4 | The diner: shared meals | D | meals come from the real food stock; `community_dinner` has 3 variants |
| 5 | Colony House on the hill (hall, kitchen, 6 bedrooms, attic) | D | Donna's rules vary (`donna_meeting`) |
| 6 | The clinic and the dead on the table | D | `fatima_clinic` variants |
| 7 | The chapel | D | burials at the cemetery (`funeral`) |
| 8 | The lighthouse (climbable, lamp, telescope) | N | `lighthouse_lamp` 4 variants, telescope text depends on day/night |
| 9 | The radio tower | P | `radio_voice`, `radio_answered` |
| 10 | The bottle tree and the eight notes | D/N | `bottle_tree_song` depends on whether Victor lives |
| 11 | The caves and the nest, with six entrances (cave, mine, ruined church, crypt, chapel cellar, village well) | N | which creatures leave and where differs nightly |
| 12 | The cemetery | D | new graves after deaths |
| 13 | The Matthews family RV | P | `rv_search` variants |
| 14 | Abandoned mine and ruined church | D | |
| 15 | Water tower, hunters' cabin, barn | D | |
| 16 | The stone altars | D | `stones_hum` |

## People (17-32)
Boyd 17, Kenny 18, Tabitha 19, Victor 20, Jade 21, Sara 22, Donna 23, Thomas 24: **D**. Jim 25: P (optional). **Julie 26, Ethan 27, Fatima (doctor) 28, Kristi (Colony kitchen) 29: N.** Man in Yellow 30 (five ways to appear: road, door, follows you, forest edge, Colony House), Boy in White 31 (watches, follows or leads you to the bottle tree, cave, lighthouse, radio tower or stones), Girl in White 32: **N**.
Newcomers keep arriving with their own skills (farmer, carpenter, mechanic, nurse, cook, fisher...): D/N.

## Events (33-50)
| # | Thing | Status | Variation |
|---|---|---|---|
| 33 | Voices at the door (mimicry) | N | `voice_at_door`: a villager, a child, the player's own deeds |
| 34 | Talismans wear down and are renewed | D | wear rates, people renew them, a dropped one is returned |
| 35 | Creatures talk and bargain | D/N | `creature_bargain` 3 variants, alliance when favour is high |
| 36 | Sleepwalking (NPCs and **you**) | N | where you wake depends on what you did (cave, yellow man, boy, lighthouse) |
| 37 | Tabitha and the lighthouse | N | `lighthouse_fall` depends on trust |
| 38 | Victor's drawings | D | |
| 39 | Jade and the clocks | N | `jade_clock` incl. a looped-road variant |
| 40 | Radio messages in the night | N | 4 variants incl. a countdown |
| 41 | The shared dinner | N | scarce, joyful or hungry |
| 42 | Funerals | N | after any death (also while you were away) |
| 43 | Arrivals by the road, with skills | D/N | seeded strangers, skills assigned by role |
| 44 | Attacks on a house; damage | N | `night_attack_house`, `storm_damage` damage real buildings |
| 45 | Boyd's patrol and notebook | D | |
| 46 | Donna's meetings and rules | N | |
| 47 | The hidden symbols puzzle | D | |
| 48 | The sun kills the creatures | N | burned creatures leave ash (`burned_ash`) |
| 49 | Farming, repair, building (greenhouse, watchtower, woodshed) | N | by whoever has the skill; the village can go hungry |
| 50 | The Man in Yellow's deals | N | `yellow_deal`: a way out, a night back, a field that never fails |

## How "never the same twice" works
1. Every event can have `variants`; the engine picks one whose conditions fit (flags, time, who lives, trust) and never the one used last (`lastVariant`).
2. Slots (who, which house) are drawn at random from the living world; weights drop when an event repeats.
3. Texts use `{A} {B} {H} {time} {day} {weather}`.
4. The game master (LLM) reads the whole state each night and adds new events (`library_add`), damage, projects and gifts, so the story answers what you did.
