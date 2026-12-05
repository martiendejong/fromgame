// FROM: the story library. Everything here is DATA that the story engine (engine/story.js) combines at random, within rules.
// Events are declarative so the game master (LLM) can add new ones at run time. Placeholders: {A} {B} {H} are filled slots (names), {T} is the first opening person.
//   req   : conditions on the world state (flags, day/time, who is alive, trust, tension, where the player is, probability, cooldown, once)
//   slots : who/what the event picks at random (npc, house) with constraints, so the same event plays out with different people
//   fx    : effects, executed in order (narrate/say/flag/rel/kill/knock/crack/...). Flags are the memory: events SET flags that later events REQUIRE or BOOST on.
//   boost : weight multipliers when the world is in a certain state
// Phases: morning, day, dusk, night, roam (forest encounters), arrival (new strangers). Opening scenarios are chosen once per run.

export const POOLS = {
  names: ['Marlene', 'Ruth', 'Dale', 'Priya', 'Oscar', 'Lena', 'Tomasz', 'Ines', 'Cal', 'Wren', 'Hector', 'Nadia', 'Bram', 'Yuki', 'Mara', 'Leo', 'Greta', 'Sol', 'Ilse', 'Femi', 'Dara', 'Pim'],
  roles: ['nurse', 'teacher', 'mechanic', 'student', 'retired soldier', 'salesman', 'musician', 'farmer', 'journalist', 'pastor', 'truck driver', 'tourist'],
  traits: [
    'panicky, talks too much, cries easily', 'calm, observant, hides a limp', 'suspicious of strangers, hoards supplies', 'kind, naive, trusts the first person who is nice to them',
    'sarcastic, copes with jokes, hides fear', 'religious, sees signs everywhere', 'practical, wants to build and fix things', 'secretive, keeps checking a locked case', 'angry, blames the player for everything',
  ],
  secrets: ['is carrying a sealed crate they will not open', 'has been here before and does not say so', 'hums a melody of eight notes without knowing why', 'is being followed by someone only they can see', 'keeps a talisman-like stone in a pocket', 'recognises Victor from somewhere'],
  looks: [
    { shirt: [0.6, 0.3, 0.25], pants: [0.2, 0.2, 0.28] }, { shirt: [0.25, 0.45, 0.55], pants: [0.25, 0.25, 0.25] }, { shirt: [0.5, 0.5, 0.3], pants: [0.3, 0.25, 0.2] }, { shirt: [0.7, 0.7, 0.65], pants: [0.2, 0.25, 0.35] },
    { shirt: [0.3, 0.5, 0.3], pants: [0.2, 0.2, 0.2] }, { shirt: [0.45, 0.3, 0.5], pants: [0.25, 0.2, 0.25] },
  ],
  hair: [[0.1, 0.07, 0.05], [0.35, 0.22, 0.1], [0.6, 0.5, 0.3], [0.8, 0.8, 0.78], [0.05, 0.05, 0.05], [0.4, 0.15, 0.1]],
  vehicleColors: [0xe6e6e0, 0x2f4a6a, 0x8a2f2a, 0x3a5a3a, 0xc9b06a, 0x5a5a5e],
};

// capacity per shelter kind (how many people a building can hold before people start to argue)
export const CAPACITY = { house: 3, station: 5, diner: 6, clinic: 4, church: 5, mansion: 12 };

// ---- opening scenarios: what you meet on the road. Thomas may come alone, with a spouse or child, or not at all. ----
export const SCENARIOS = [
  { id: 'thomas_alone', weight: 3, vehicle: 'van', people: [{ ref: 'T', named: 'thomas' }], crate: true, follow: 0.6, delay: [18, 60], intro: 'In the mirror a white delivery van approaches and stops thirty metres behind you. A middle-aged man gets out and walks to your window.' },
  { id: 'thomas_spouse', weight: 2, vehicle: 'van', people: [{ ref: 'T', named: 'thomas' }, { ref: 'X', gen: { adult: true } }], crate: true, follow: 0.65, delay: [18, 60], intro: 'A white delivery van stops behind you. Two people get out: a man who looks like he has not slept, and a woman who does not take her eyes off the trees.' },
  { id: 'thomas_child', weight: 1.4, vehicle: 'van', people: [{ ref: 'T', named: 'thomas' }, { ref: 'X', gen: { kid: true } }], crate: true, follow: 0.7, delay: [20, 60], intro: 'A white van pulls up behind you. A man steps out, holding the hand of a small child who is staring at the crows.' },
  { id: 'two_strangers', weight: 2, vehicle: 'car', people: [{ ref: 'T', gen: { adult: true } }, { ref: 'X', gen: { adult: true } }], crate: false, follow: 0.6, delay: [18, 60], intro: 'A dusty car honks twice behind you and stops. Two strangers get out, arguing in whispers about the map.' },
  { id: 'hitchhiker', weight: 1.5, vehicle: 'none', people: [{ ref: 'T', gen: { adult: true, hurt: true } }], crate: false, follow: 1, delay: [15, 40], intro: 'Someone is walking down the middle of the road towards you from the direction of the fallen tree. They are holding their arm, and waving.' },
  { id: 'convoy', weight: 1, vehicle: 'van', people: [{ ref: 'T', named: 'thomas' }, { ref: 'X', gen: { adult: true } }, { ref: 'Y', gen: { adult: true } }], crate: true, follow: 0.55, delay: [18, 50], intro: 'Headlights in the mirror: a van, and behind it a second car. Three people climb out, all talking at once.' },
  { id: 'empty_road', weight: 1, vehicle: 'none', people: [], crate: false, follow: 1, delay: [999, 999], intro: 'Nobody comes. The crows circle. The road behind you stays empty, longer than it should.' },
];

// ---- events ----
export const EVENTS = [
  // ===== opening consequences (they depend on what you did on the road) =====
  { id: 'stragglers_arrive', phase: 'sched', req: { flags: ['stayed_on_road'], aliveRef: ['T'] }, fx: [{ op: 'narrate', text: 'Late in the afternoon {T} and the others stumble into town on foot, exhausted. They look at you for a long moment.' }, { op: 'moveRoadPeople', place: 'diner' }, { op: 'rel', who: 'T', trust: -1 }, { op: 'flag', key: 'stragglers_in_town' }] },
  { id: 'stragglers_lost', phase: 'sched', req: { flags: ['stayed_on_road'], aliveRef: ['T'] }, fx: [{ op: 'narrate', text: 'The people you left on the road never arrived. Somebody will have to go and look in the morning.' }, { op: 'killRoadPeople' }, { op: 'flag', key: 'stragglers_dead' }, { op: 'tension', delta: 0.2 }] },
  { id: 'stragglers_found_dead', phase: 'morning', req: { flags: ['stragglers_dead', '!stragglers_found'] }, once: true, fx: [{ op: 'narrate', text: 'At dawn Kenny comes back from the arrival road, white in the face. He found the van empty and no sign of anyone. Only the crate, open.' }, { op: 'flag', key: 'stragglers_found' }, { op: 'flag', key: 'crate_open' }, { op: 'rel', who: 'player', trustAll: -1 }] },
  { id: 'crate_knocks', phase: 'night', weight: 3, req: { flags: ['crate_sealed', '!crate_open', '!crate_gone'], minDay: 1 }, once: true, slots: { H: { house: true, occupied: true } }, fx: [{ op: 'narrate', text: 'From the crate in {H} comes a soft knocking. Three short, three long, three short.' }, { op: 'knock', place: 'H', text: 'Somebody, please.' }, { op: 'flag', key: 'crate_knocked' }, { op: 'tension', delta: 0.15 }] },
  { id: 'crate_stolen', phase: 'morning', weight: 2, req: { flags: ['crate_sealed', '!crate_gone', 'crate_knocked'], minDay: 2 }, once: true, slots: { A: { npc: true, trait: 'secretive' } }, fx: [{ op: 'narrate', text: 'The crate is gone. {A} is not saying anything, and avoids your eyes.' }, { op: 'flag', key: 'crate_gone' }, { op: 'flag', key: 'crate_thief_known' }, { op: 'rel', who: 'A', trust: -2 }] },
  { id: 'crate_opened_by_thomas', phase: 'night', weight: 2, req: { flags: ['crate_sealed', '!crate_open'], alive: ['thomas'], rel: [{ who: 'thomas', key: 'trust', op: '<=', val: 0 }] }, once: true, fx: [{ op: 'narrate', text: 'You hear wood splinter. {T} has opened the crate. Whatever was in it, it is not in it any more.' }, { op: 'flag', key: 'crate_open' }, { op: 'apparition', kind: 'girl' }, { op: 'tension', delta: 0.3 }] },

  // ===== morning =====
  { id: 'morning_argument', phase: 'morning', weight: 2, req: { minDay: 2, minAlive: 4 }, slots: { A: { npc: true }, B: { npc: true, notSame: ['A'] } }, fx: [{ op: 'narrate', text: '{A} and {B} are arguing in the street about who left a door unlatched last night.' }, { op: 'relNpc', a: 'A', b: 'B', delta: -2 }, { op: 'say', who: 'A', text: 'It was you. It is always you.' }] },
  { id: 'morning_reconcile', phase: 'morning', weight: 1.2, req: { minDay: 2 }, slots: { A: { npc: true }, B: { npc: true, notSame: ['A'] } }, fx: [{ op: 'narrate', text: '{A} and {B} share breakfast on the porch without a word, which is its own kind of apology.' }, { op: 'relNpc', a: 'A', b: 'B', delta: 2 }] },
  { id: 'morning_drawing', phase: 'morning', weight: 2, req: { alive: ['victor'], minDay: 1 }, slots: {}, fx: [{ op: 'narrate', text: 'Victor has left a new drawing on the sheriff station steps. A yellow circle, and nine dark figures, one of them crossed out.' }, { op: 'item', name: "Victor's drawing" }, { op: 'revealPoi', kind: 'random' }, { op: 'flag', key: 'got_drawing' }] },
  { id: 'morning_gift', phase: 'morning', weight: 1.5, req: { minDay: 2 }, slots: { A: { npc: true, relMin: 2 } }, fx: [{ op: 'narrate', text: 'Someone left a plate of food and a thermos on your doorstep. {A} is watching from across the street, pretending not to.' }, { op: 'item', name: 'Warm meal' }, { op: 'rel', who: 'A', trust: 1 }] },
  { id: 'morning_body', phase: 'morning', weight: 1.2, req: { minDay: 2, flags: ['sleepwalked'] }, slots: {}, fx: [{ op: 'narrate', text: 'They find {S} at the edge of the trees, standing very still. Alive, but empty-eyed, and humming eight notes.' }, { op: 'flag', key: 'hum_heard' }, { op: 'tension', delta: 0.1 }] },
  { id: 'morning_radio_asks', phase: 'morning', weight: 1, req: { minDay: 2 }, fx: [{ op: 'radio', text: 'Good morning. Did you sleep well? You should not have opened that door.' }, { op: 'tension', delta: 0.1 }] },
  { id: 'morning_donna_rule', phase: 'morning', weight: 1, req: { minDay: 2, alive: ['donna'] }, fx: [{ op: 'say', who: 'donna', text: 'New rule at Colony House: everyone who sleeps here earns it. Wood, water, watch. No exceptions.' }, { op: 'flag', key: 'donna_rule' }] },
  { id: 'morning_boyd_talismans', phase: 'morning', weight: 1.6, req: { alive: ['boyd'], minDay: 1 }, fx: [{ op: 'say', who: 'boyd', text: 'I want every talisman checked before noon. If you find a crack, tell me first, not the whole street.' }, { op: 'objective', text: 'Check the talismans of the houses (go close to each one). Tell Boyd about any crack.' }, { op: 'flag', key: 'boyd_asks_check' }] },

  // ===== arrivals =====
  { id: 'arrival_foot', phase: 'arrival', weight: 2, req: { minDay: 2, maxDay: 9, chance: 0.4 }, slots: {}, fx: [{ op: 'spawnStranger', where: 'road', walkTo: 'diner', count: 1 }, { op: 'narrate', text: 'A stranger walks into town along the arrival road, shading their eyes, looking at the houses as if they are counting them.' }] },
  { id: 'arrival_pair', phase: 'arrival', weight: 1, req: { minDay: 3, maxDay: 10, chance: 0.25 }, fx: [{ op: 'spawnStranger', where: 'road', walkTo: 'diner', count: 2 }, { op: 'narrate', text: 'Two people come down the road together, one carrying the other. They are asking for the sheriff, and for water.' }] },
  { id: 'arrival_night', phase: 'night', weight: 0.6, req: { minDay: 2, chance: 0.15 }, fx: [{ op: 'knock', place: 'player', text: 'Please! Please let me in! They are right behind me!' }, { op: 'creature', count: 2, near: 'player' }, { op: 'flag', key: 'stranger_at_door' }, { op: 'tension', delta: 0.25 }] },

  // ===== day =====
  { id: 'day_victor_music', phase: 'day', weight: 1.4, req: { alive: ['victor'], minDay: 1 }, fx: [{ op: 'narrate', text: 'From the direction of the bottle tree you hear a violin, eight notes, over and over. The ninth is missing.' }, { op: 'revealPoi', place: 'bottletree' }, { op: 'flag', key: 'heard_melody' }] },
  { id: 'day_jade_theory', phase: 'day', weight: 1.6, req: { alive: ['jade'], minDay: 1 }, fx: [{ op: 'say', who: 'jade', text: 'I have been logging the creatures. They stop at exactly the same line every time. Come and help me measure it tonight, from a window.' }, { op: 'flag', key: 'jade_measures' }, { op: 'objective', text: 'Help Jade measure the creatures from a window tonight.' }] },
  { id: 'day_tabitha_warning', phase: 'day', weight: 1.6, req: { alive: ['tabitha'], minDay: 1 }, slots: { H: { house: true, occupied: true } }, fx: [{ op: 'say', who: 'tabitha', text: 'The boy in white was by {H} last night. I felt him. If you value the people in there, strengthen that talisman.' }, { op: 'flag', key: 'warned_house' }, { op: 'objective', text: 'Strengthen the talisman at {H} (hold R next to it).' }] },
  { id: 'day_supplies', phase: 'day', weight: 1.3, req: { minDay: 2 }, slots: { A: { npc: true } }, fx: [{ op: 'say', who: 'A', text: 'We are running low on food. Someone has to look in the abandoned places in the woods before the next dusk.' }, { op: 'objective', text: 'Scavenge food from the cabin, barn or camps in the woods and bring it back.' }, { op: 'flag', key: 'supply_quest' }] },
  { id: 'day_fight', phase: 'day', weight: 1.1, req: { minDay: 2, minAlive: 4 }, slots: { A: { npc: true }, B: { npc: true, notSame: ['A'] } }, fx: [{ op: 'narrate', text: '{A} shoves {B} against the diner wall. People pull them apart. Nobody says what it was about.' }, { op: 'relNpc', a: 'A', b: 'B', delta: -3 }] },
  { id: 'day_flare', phase: 'day', weight: 1, req: { minDay: 2 }, fx: [{ op: 'narrate', text: 'A red flare rises over the trees to the east, far away, and falls. Someone out there is alive, and signalling.' }, { op: 'revealPoi', kind: 'random' }, { op: 'flag', key: 'flare_seen' }] },
  { id: 'day_old_stranger_secret', phase: 'day', weight: 1.4, req: { minDay: 3, flags: ['has_stranger'] }, slots: { A: { npc: true, stranger: true } }, fx: [{ op: 'say', who: 'A', text: 'I should tell you something. I {SECRET}. I did not want to say it in front of the others.' }, { op: 'flag', key: 'secret_told' }, { op: 'rel', who: 'A', trust: 1 }] },

  // ===== dusk =====
  { id: 'dusk_refuses_inside', phase: 'dusk', weight: 1.3, req: { minDay: 2, chance: 0.5 }, slots: { A: { npc: true, trait: 'angry' } }, fx: [{ op: 'say', who: 'A', text: 'I am not sleeping in a box because a stone told me to. I will take my chances out here.' }, { op: 'stayOutside', who: 'A' }, { op: 'flag', key: 'someone_outside' }, { op: 'objective', text: 'Convince {A} to come inside before the creatures arrive.' }] },
  { id: 'dusk_house_full', phase: 'dusk', weight: 1.2, req: { minDay: 2, minAlive: 5 }, slots: { H: { house: true, occupied: true } }, fx: [{ op: 'narrate', text: 'There are too many people crowding into {H}. Voices rise; someone says the talisman will not hold if there are too many hearts under one roof.' }, { op: 'flag', key: 'crowded' }] },
  { id: 'dusk_lockdown', phase: 'dusk', weight: 1, req: { minDay: 3, alive: ['donna'] }, fx: [{ op: 'say', who: 'donna', text: 'Colony House closes at dusk. Anyone not through the door by then sleeps somewhere else.' }, { op: 'flag', key: 'colony_closed' }] },

  // ===== night =====
  { id: 'night_voice_knock', phase: 'night', weight: 3, req: { minDay: 1 }, slots: { H: { house: true, occupied: true }, V: { npc: true, notInHouse: 'H' } }, fx: [{ op: 'knock', place: 'H', text: "It's me, {V}. Let me in. It is so cold." }, { op: 'flag', key: 'voice_of_{V}' }, { op: 'tension', delta: 0.1 }] },
  { id: 'night_crack_busiest', phase: 'night', weight: 2, req: { minDay: 1 }, slots: { H: { house: true, occupied: true, busiest: true } }, fx: [{ op: 'crack', place: 'H', amount: 18 }, { op: 'narrate', text: 'In {H} the talisman groans. The most crowded house always draws them first.' }] },
  { id: 'night_sleepwalker', phase: 'night', weight: 1.6, req: { minDay: 2, flags: ['!sleepwalked'] }, slots: { A: { npc: true, inHouse: true, trait: 'kind' } }, fx: [{ op: 'sleepwalk', who: 'A' }, { op: 'flag', key: 'sleepwalked' }, { op: 'narrate', text: 'Somewhere in the dark a door opens. Someone walks out, humming.' }] },
  { id: 'night_blackout', phase: 'night', weight: 1.4, req: { minDay: 1 }, fx: [{ op: 'blackout', seconds: 10 }, { op: 'voice', text: 'Count them. Count them again.' }] },
  { id: 'night_girl', phase: 'night', weight: 2, req: { minDay: 1, flags: ['!killed_girl'] }, fx: [{ op: 'apparition', kind: 'girl' }, { op: 'flag', key: 'girl_seen' }] },
  { id: 'night_scream', phase: 'night', weight: 1.6, req: { minDay: 1 }, slots: { V: { npc: true, anywhere: true } }, fx: [{ op: 'voice', text: '{V}! Help me!' }, { op: 'flag', key: 'scream_mimic' }, { op: 'tension', delta: 0.12 }] },
  { id: 'night_fire', phase: 'night', weight: 0.8, req: { minDay: 3 }, slots: { H: { house: true, occupied: true } }, fx: [{ op: 'narrate', text: 'There is a glow in the window of {H}. Smoke. Someone knocked over a lantern. The people inside have to choose: the fire or the dark.' }, { op: 'burnHouse', place: 'H' }, { op: 'tension', delta: 0.3 }] },
  { id: 'night_betrayal', phase: 'night', weight: 0.9, req: { minDay: 3, flags: ['violence'] }, slots: { A: { npc: true, inHouse: true, hostileToPlayer: true } }, fx: [{ op: 'narrate', text: 'You hear a latch lift in the dark. {A} has opened the door of {A.house}, and stands in it, smiling at something you cannot see.' }, { op: 'openDoor', place: 'A.house' }, { op: 'flag', key: 'betrayed' }] },
  { id: 'night_yellow', phase: 'night', weight: 0.7, req: { minDay: 2, chance: 0.5, flags: ['!yellow_seen'] }, once: true, fx: [{ op: 'apparition', kind: 'yellow' }, { op: 'flag', key: 'yellow_seen' }, { op: 'tension', delta: 0.25 }] },
  { id: 'night_window_face', phase: 'night', weight: 1.6, req: { minDay: 1 }, fx: [{ op: 'narrate', text: 'A pale face has pressed itself against the window, smiling, silent. When you look again it is gone.' }, { op: 'creature', count: 1, near: 'player' }] },
  { id: 'night_radio', phase: 'night', weight: 1.4, req: { minDay: 1 }, fx: [{ op: 'radio', text: 'You really should not be telling them what happens next.' }, { op: 'tension', delta: 0.08 }] },
  { id: 'night_thomas_leaves', phase: 'night', weight: 1.2, req: { alive: ['thomas'], flags: ['crate_sealed', '!crate_gone'], minDay: 1 }, fx: [{ op: 'sleepwalk', who: 'T' }, { op: 'narrate', text: '{T} slips out into the night with the crate in his arms, without a word.' }, { op: 'flag', key: 'crate_gone' }, { op: 'flag', key: 'thomas_missing' }] },

  // ===== roam: encounters while you are far from town =====
  { id: 'roam_lost_villager', phase: 'roam', weight: 1.5, req: { minDay: 2 }, slots: { A: { npc: true, anywhere: true, notNearPlayer: true } }, fx: [{ op: 'narrate', text: 'Between the trees you find {A}, lost, wandering in circles, dazed.' }, { op: 'moveNpcNearPlayer', who: 'A' }, { op: 'flag', key: 'found_lost' }] },
  { id: 'roam_survivors', phase: 'roam', weight: 1, req: { minDay: 2, chance: 0.5 }, fx: [{ op: 'spawnStranger', where: 'player', walkTo: 'player', count: 1 }, { op: 'narrate', text: 'Someone steps out from behind a tree, hands raised. They have been walking for days. They ask if you are real.' }] },
  { id: 'roam_signs', phase: 'roam', weight: 1.4, req: {}, fx: [{ op: 'narrate', text: 'You notice that the trees here lean towards a point in the distance. Their bark is marked with symbols you have seen on the talismans.' }, { op: 'flag', key: 'saw_symbols' }] },
  { id: 'roam_creature_hunt', phase: 'roam', weight: 1.6, req: { tensionMin: 0.3 }, fx: [{ op: 'creature', count: 2, near: 'player' }, { op: 'voice', text: 'We can see you.' }] },
];

// ===== the caves under the town (phase 'tunnel': fired the first time you enter a room) =====
EVENTS.push(
  { id: 'tun_entry_whisper', phase: 'tunnel', weight: 3, req: { room: 'entry' }, once: true, fx: [{ op: 'voice', text: 'You came back. You always come back.' }, { op: 'flag', key: 'tunnel_whispered' }, { op: 'tension', delta: 0.1 }] },
  { id: 'tun_nest', phase: 'tunnel', weight: 4, req: { room: 'nest' }, once: true, fx: [{ op: 'narrate', text: 'Dozens of pale shapes lie curled on rock beds, perfectly still, smiling in their sleep. They breathe in unison.' }, { op: 'flag', key: 'saw_nest' }, { op: 'tension', delta: 0.2 }] },
  { id: 'tun_altars', phase: 'tunnel', weight: 4, req: { room: 'altar' }, once: true, fx: [{ op: 'narrate', text: 'The carvings on the altar stones are the same as on the talismans. The bench in the middle has fresh shavings on it. Someone has been working here, recently.' }, { op: 'flag', key: 'learned_symbols' }, { op: 'revealPoi', kind: 'random' }] },
  { id: 'tun_cache_diary', phase: 'tunnel', weight: 4, req: { room: 'cache' }, once: true, fx: [{ op: 'narrate', text: 'A waterlogged diary lies on top of the crates. The last legible line reads: they do not leave through the town. They leave through the earth.' }, { op: 'item', name: 'Waterlogged diary' }, { op: 'flag', key: 'diary_found' }] },
  { id: 'tun_bones', phase: 'tunnel', weight: 4, req: { room: 'bones' }, once: true, fx: [{ op: 'narrate', text: 'Skeletons in hiking gear, backpacks still on. Whatever killed them did not take their things. One has a compass in its hand, pointing at the bunker.' }, { op: 'item', name: "Dead hunter's compass" }, { op: 'flag', key: 'compass_found' }] },
  { id: 'tun_lake', phase: 'tunnel', weight: 4, req: { room: 'lake' }, once: true, fx: [{ op: 'narrate', text: 'A pale boy in white stands on the far shore of the black water. When you blink he is on your side, a few metres away, and he is not smiling any more.' }, { op: 'apparition', kind: 'girl' }, { op: 'flag', key: 'boy_in_white_seen' }] },
  { id: 'tun_bunker', phase: 'tunnel', weight: 4, req: { room: 'bunker' }, once: true, fx: [{ op: 'radio', text: 'ACCESS WINDOW: 120 SECONDS. AUTHORIZATION REQUIRED: 2 OF 3.' }, { op: 'flag', key: 'clue_bunker' }, { op: 'tension', delta: 0.15 }] },
  { id: 'tun_ruin_cellar', phase: 'tunnel', weight: 4, req: { room: 'ruin' }, once: true, fx: [{ op: 'narrate', text: 'The cellar beneath the ruined church is dry and warm. On the wall someone has scratched a year: 1864, and below it eight musical notes.' }, { op: 'flag', key: 'clue_1864' }, { op: 'flag', key: 'heard_melody' }] },
  { id: 'tun_jade_sensor', phase: 'tunnel', weight: 2, req: { room: 'junction', alive: ['jade'] }, once: true, fx: [{ op: 'narrate', text: 'A small sensor with a note taped to it: "J.H. - measuring how long they sleep. Do not touch. Do not wake them."' }, { op: 'item', name: "Jade's sensor" }, { op: 'rel', who: 'jade', trust: 1 }] },
  { id: 'tun_dead_voice', phase: 'tunnel', weight: 2, req: { room: 'junction', flags: ['violence'] }, once: true, fx: [{ op: 'voice', text: 'You are not the first to bring the dead down here. You will not be the last.' }, { op: 'tension', delta: 0.2 }] },
);
export const ARRIVAL_CHANCE = 0.55;
