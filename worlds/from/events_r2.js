// FROM: round 2 story content. 30 new events (with variants and flags) and 10 new openings. Data only; wired in by one import in events.js.
// New ops used here are executed by engine/story_r2.js: clue(id,text), topic(key), broadcast(kind), remember(text), worldEvent(kind).
// Original text, written for this fan project.

export const SCENARIOS_R2 = [
  { id: 'fatima_supply', weight: 0.9, vehicle: 'pickup', people: [{ ref: 'T', named: 'fatima' }], crate: false, follow: 1, delay: [18, 50], intro: 'A pickup with a crooked red cross taped to the windscreen stops behind you. The woman at the wheel counts you with her eyes, as a doctor counts, then asks if anything hurts.' },
  { id: 'kristi_donna_haul', weight: 0.8, vehicle: 'pickup', people: [{ ref: 'T', named: 'kristi' }, { ref: 'X', named: 'donna' }], crate: false, follow: 1, delay: [18, 50], intro: 'A flatbed piled with sacks of flour and crates of jars stops behind you. A woman in an apron hops down; a second woman stays in the cab and does not hurry.' },
  { id: 'julie_ethan_lost', weight: 0.7, vehicle: 'none', people: [{ ref: 'T', named: 'julie' }, { ref: 'X', named: 'ethan' }], crate: false, follow: 1, delay: [15, 40], intro: 'Two young people walk out of the verge, the older holding the younger one by the sleeve. "Please do not tell our dad we were out here," she says, before hello.' },
  { id: 'sara_searching', weight: 0.7, vehicle: 'none', people: [{ ref: 'T', named: 'sara' }], crate: false, follow: 1, delay: [15, 40], intro: 'A woman in a man\'s coat stands in the road, calling a name into the trees. She stops when she sees you and looks, for a moment, almost hopeful.' },
  { id: 'tabitha_road', weight: 0.6, vehicle: 'none', people: [{ ref: 'T', named: 'tabitha' }], crate: false, follow: 1, delay: [15, 40], intro: 'Someone is already standing at the bend, waiting, as though she knew the time of your arrival. "Go back to the car," she says. "No. Come this way. Quickly."' },
  { id: 'jade_stopwatch', weight: 0.8, vehicle: 'car', people: [{ ref: 'T', named: 'jade' }, { ref: 'X', gen: { adult: true } }], crate: false, follow: 1, delay: [18, 50], intro: 'A car idles ahead with its hazards on. A woman with a stopwatch steps out, looks at it, looks at you, and says: "Eleven minutes. You are eleven minutes early."' },
  { id: 'two_hikers_hurt', weight: 1.1, vehicle: 'none', people: [{ ref: 'T', gen: { adult: true, hurt: true } }, { ref: 'X', gen: { adult: true } }], crate: false, follow: 0.9, delay: [15, 40], intro: 'Two hikers limp down the road, one leaning on the other. Their packs are gone and their boots are wet to the knee. They both start talking at once.' },
  { id: 'victor_and_boyd', weight: 0.6, vehicle: 'pickup', people: [{ ref: 'T', named: 'boyd' }, { ref: 'X', named: 'victor' }], crate: false, follow: 1, delay: [18, 50], intro: 'The sheriff\'s pickup stops behind you. A boy sits in the passenger seat with a sketchbook on his knees, drawing your car. The sheriff looks tired of arguing about it.' },
  { id: 'local_hunters', weight: 1, vehicle: 'pickup', people: [{ ref: 'T', gen: { adult: true, local: true } }, { ref: 'X', gen: { adult: true, local: true } }, { ref: 'Y', gen: { adult: true } }], crate: false, follow: 1, delay: [18, 50], intro: 'A truck full of rope and tarpaulin pulls up. Two locals and a nervous passenger climb out, arguing about whether you can be left here or must be taken along.' },
  { id: 'ethan_alone', weight: 0.5, vehicle: 'none', people: [{ ref: 'T', named: 'ethan' }], crate: false, follow: 1, delay: [15, 40], intro: 'A small boy sits on the verge humming the same few notes. He stops when your engine does. "You are late," he says kindly. "The bottles already started."' },
];

const m = (op, text) => ({ op, text });
export const EVENTS_R2 = [
  // ===== morning =====
  { id: 'r2_dew_footprints', phase: 'morning', weight: 1.4, req: { minDay: 2 }, fx: [{ op: 'flag', key: 'footprints_seen' }, { op: 'clue', id: 'footprints_trees', text: 'Bare footprints lead from a house to the treeline and do not come back.' }],
    variants: [
      { when: {}, weight: 1, fx: [m('narrate', 'Dew on the grass shows a line of small bare footprints from a back door to the treeline. None come back.')] },
      { when: { minDay: 3 }, weight: 1, fx: [m('narrate', 'The footprints in the dew are a grown person\'s, perfectly spaced, perfectly even. Whoever made them did not hurry and did not stumble.'), { op: 'tension', delta: 0.1 }] },
      { when: { alive: ['victor'] }, weight: 0.8, fx: [m('narrate', 'Victor is crouched beside the footprints, drawing them. "They go to the tree," he says, "and then the tree goes down."')] }] },
  { id: 'r2_coffee_rumor', phase: 'morning', weight: 1.6, req: { minDay: 2, minAlive: 3 }, slots: { A: { npc: true } }, fx: [{ op: 'flag', key: 'rumor_heard' }, { op: 'remember', text: 'Rumours go round before breakfast.' }],
    variants: [
      { when: { rel: [{ who: 'A', key: 'trust', op: '>=', val: 1 }] }, fx: [{ op: 'say', who: 'A', text: 'Between us: people are saying you are the first one in years who asks the right questions.' }, { op: 'rel', who: 'A', trust: 0.5 }] },
      { when: { rel: [{ who: 'A', key: 'trust', op: '<', val: 1 }] }, fx: [{ op: 'say', who: 'A', text: 'There is talk about you. I told them I do not listen to talk. That is a lie, in case you were wondering.' }] },
      { when: {}, weight: 0.7, fx: [m('narrate', 'Over bad coffee, {A} lowers their voice whenever you walk past, which is its own kind of message.')] }] },
  { id: 'r2_missing_bottle', phase: 'morning', weight: 1.1, req: { minDay: 3 }, once: true, fx: [{ op: 'flag', key: 'bottle_missing' }, { op: 'clue', id: 'ninth_bottle', text: 'One bottle is missing from the bottle tree. Someone says it was never there; someone else says it never sang.' }],
    variants: [
      { when: { alive: ['victor'] }, fx: [{ op: 'say', who: 'victor', text: 'The ninth one is gone again. It goes every time somebody counts.' }] },
      { when: { alive: ['ethan'] }, fx: [{ op: 'say', who: 'ethan', text: 'There were nine. Now there are eight, and they sound happier.' }] },
      { when: {}, fx: [m('narrate', 'At the bottle tree a bare loop of wire hangs where a bottle used to be. The other eight turn in no wind.')] }] },
  { id: 'r2_jade_log', phase: 'morning', weight: 1.4, req: { minDay: 2, alive: ['jade'], chance: 0.6 }, once: true, fx: [{ op: 'item', name: "Jade's log" }, { op: 'topic', key: 'clocks' }, { op: 'say', who: 'jade', text: 'I will lend you my log. Do not correct it, just compare. The numbers disagree with each other in a pattern.' }, { op: 'clue', id: 'clocks_differ', text: 'Jade\'s nine clocks drift by a different amount each night. The drift repeats every nine nights.' }] },
  { id: 'r2_donna_roster', phase: 'morning', weight: 1.3, req: { minDay: 3, alive: ['donna'] }, once: true, fx: [{ op: 'flag', key: 'roster_posted' }, { op: 'topic', key: 'roles' }, { op: 'objective', text: 'Colony House has posted its duty roster. Talk to Donna there about a role (cook, guard or medic).' }],
    variants: [{ when: {}, fx: [m('narrate', 'A sheet appears on the wall at Colony House: names, jobs, and a column headed WHO ELSE for people who are not yet trusted.')] }, { when: { alive: ['kristi'] }, fx: [{ op: 'say', who: 'kristi', text: 'The roster is Donna\'s. The soup is mine. Guess which one people read first.' }] }] },
  { id: 'r2_fatima_ledger', phase: 'morning', weight: 1.2, req: { minDay: 2, alive: ['fatima'] }, fx: [{ op: 'topic', key: 'autopsy' }],
    variants: [
      { when: { flags: ['stragglers_dead'] }, fx: [{ op: 'say', who: 'fatima', text: 'I write down every name, even the ones I never met. The road took three this week. I will not say how I know.' }] },
      { when: {}, fx: [{ op: 'say', who: 'fatima', text: 'My ledger has a column for cause. For a long time I wrote "unknown". Lately I write "ordinary", and that frightens me more.' }] }] },
  { id: 'r2_kristi_pantry', phase: 'morning', weight: 1, req: { minDay: 3, alive: ['kristi'] }, slots: { A: { npc: true } }, fx: [{ op: 'flag', key: 'pantry_noise' }],
    variants: [
      { when: { chance: 0.5 }, fx: [{ op: 'say', who: 'kristi', text: 'Somebody has been in the pantry at night. Not eating. Counting.' }, { op: 'relNpc', a: 'kristi', b: 'A', delta: -1 }] },
      { when: {}, fx: [{ op: 'say', who: 'kristi', text: 'Two jars of plums are gone, and {A} has purple fingers. I am not saying anything. I am just baking a very pointed cake.' }, { op: 'relNpc', a: 'kristi', b: 'A', delta: -1 }] }] },
  { id: 'r2_church_bell', phase: 'morning', weight: 0.9, req: { minDay: 2 }, once: true, fx: [{ op: 'flag', key: 'church_bell_rang' }, { op: 'tension', delta: 0.08 }, { op: 'clue', id: 'bell_no_rope', text: 'The chapel bell rang at dawn. The bell has no rope.' }, { op: 'narrate', text: 'At 05:30 the chapel bell rings, nine times, evenly. When people look, the bell hangs without a rope and the belfry door is locked from the outside.' }] },

  // ===== day =====
  { id: 'r2_stray_dog', phase: 'day', weight: 1, req: { minDay: 2, chance: 0.5 }, once: true, fx: [{ op: 'flag', key: 'dog_seen' }],
    variants: [
      { when: {}, weight: 1, fx: [m('narrate', 'A thin brown dog trots up Main Street, sits in front of you and offers a paw. Nobody in town admits to knowing it.'), { op: 'tension', delta: -0.1 }] },
      { when: {}, weight: 0.8, fx: [m('narrate', 'A dog stands at the edge of the road, ears forward, staring at one spot in the trees. When you look there, it is already gone.'), { op: 'tension', delta: 0.1 }] }] },
  { id: 'r2_well_note', phase: 'day', weight: 1.1, req: { minDay: 3 }, once: true, fx: [{ op: 'item', name: 'Bottle note' }, { op: 'clue', id: 'well_note', text: 'A note in a bottle pulled from the well: "Eight are enough to leave. Nine are enough to stay."' }, { op: 'narrate', text: 'The bucket comes up from the well with a corked bottle in it. The paper inside is dry. It says: "Eight are enough to leave. Nine are enough to stay."' }] },
  { id: 'r2_tower_static', phase: 'day', weight: 1.2, req: { minDay: 2 }, fx: [{ op: 'topic', key: 'radio' }, { op: 'broadcast', kind: 'static' }],
    variants: [
      { when: { alive: ['boyd'] }, fx: [{ op: 'say', who: 'boyd', text: 'The radio has been counting under the static again. Do not repeat the numbers out loud.' }] },
      { when: {}, fx: [m('narrate', 'The radio crackles in a rhythm: long, long, short. Then a pause long enough to notice, then nothing.')] }] },
  { id: 'r2_grave_flowers', phase: 'day', weight: 1.2, req: { minDay: 2 }, once: true, fx: [{ op: 'clue', id: 'grave_1864', text: 'Fresh flowers on a stone reading "Eliza Marrow, 1864". The stone is too clean for its age.' }, { op: 'narrate', text: 'At the cemetery fresh flowers lie on a stone that says Eliza Marrow, 1864. The lettering is crisp, as if cut last week.' }, { op: 'topic', key: 'year' }] },
  { id: 'r2_trade_visit', phase: 'day', weight: 0.9, req: { minDay: 3, maxDay: 12, chance: 0.35 }, fx: [{ op: 'spawnStranger', where: 'road', walkTo: 'diner', count: 1, local: true }, { op: 'narrate', text: 'A resident from the far end of the road arrives with a handcart of tools, claiming to have been on the road for nine days. The cart is full of things nobody asked for and everybody needs.' }, { op: 'item', name: 'Planks' }] },
  { id: 'r2_mirror_clock', phase: 'day', weight: 1, req: { minDay: 2, alive: ['jade'] }, fx: [{ op: 'topic', key: 'clocks' }],
    variants: [
      { when: { flags: ['clocks_differ'] }, fx: [{ op: 'say', who: 'jade', text: 'Look: the diner clock is now four minutes behind mine, and mine is behind the church. It is the same four minutes as last week.' }] },
      { when: {}, fx: [{ op: 'say', who: 'jade', text: 'Every clock in this room shows a different time, and every one of them is internally consistent. That is not a malfunction. That is a design.' }, { op: 'clue', id: 'clocks_differ', text: 'Jade\'s clocks drift by a pattern that repeats.' }] }] },
  { id: 'r2_children_game', phase: 'day', weight: 1, req: { minDay: 2, alive: ['ethan'] }, fx: [{ op: 'topic', key: 'melody' }, { op: 'clue', id: 'children_game', text: 'Ethan\'s hopscotch rhyme counts nine squares, but the ninth square is never stepped on.' }],
    variants: [
      { when: {}, fx: [{ op: 'say', who: 'ethan', text: 'One, three, five, four, three, down, one, five. Nobody jumps the ninth. It is rude.' }] },
      { when: { alive: ['julie'] }, fx: [{ op: 'say', who: 'julie', text: 'Do not ask him what the squares mean. He only knows how to hop them.' }] }] },

  // ===== dusk =====
  { id: 'r2_last_light_prayer', phase: 'dusk', weight: 1.2, req: { minDay: 2, minAlive: 3 }, fx: [{ op: 'flag', key: 'dusk_prayer' }],
    variants: [
      { when: { alive: ['tabitha'] }, fx: [{ op: 'say', who: 'tabitha', text: 'Hold hands or do not, but be inside. The light is ours until it is not.' }, { op: 'tension', delta: -0.05 }] },
      { when: { alive: ['julie'] }, fx: [{ op: 'say', who: 'julie', text: 'Mum used to say a sentence at dusk. I only remember the last word, which is "please".' }] },
      { when: {}, fx: [m('narrate', 'Without anyone asking, a few people stop in the street at the last light, say nothing together, and go in.')] }] },
  { id: 'r2_porch_whisper', phase: 'dusk', weight: 1.5, req: { minDay: 2, minAlive: 4 }, slots: { A: { npc: true }, B: { npc: true, notSame: ['A'] } }, fx: [{ op: 'flag', key: 'overheard_pair' }, { op: 'relNpc', a: 'A', b: 'B', delta: 1 }],
    variants: [
      { when: { rel: [{ who: 'A', key: 'trust', op: '<=', val: 0 }] }, fx: [m('narrate', 'On the porch {A} says to {B}, not quite quietly enough: "I do not trust them. Whatever they promised, they will not keep it."'), { op: 'rel', who: 'A', trust: -0.5 }] },
      { when: { rel: [{ who: 'A', key: 'trust', op: '>', val: 0 }] }, fx: [m('narrate', 'On the porch {A} says to {B}: "They are not bad. They are just new. Give it a few nights."'), { op: 'rel', who: 'B', trust: 0.5 }] },
      { when: {}, fx: [m('narrate', '{A} and {B} stop talking the moment you pass. {B} carries on with a different topic, much too loudly.')] }] },
  { id: 'r2_talisman_count', phase: 'dusk', weight: 1.1, req: { minDay: 2, alive: ['boyd'] }, fx: [{ op: 'say', who: 'boyd', text: 'Count with me: every door, every stone. If one is wrong I want to know before the sun does.' }, { op: 'objective', text: 'Walk the houses with Boyd\'s count: check each talisman before dark.' }, { op: 'flag', key: 'boyd_counts' }] },
  { id: 'r2_stranger_map', phase: 'dusk', weight: 0.9, req: { minDay: 3, chance: 0.4 }, once: true, slots: { A: { npc: true, stranger: true } }, fx: [{ op: 'item', name: 'Hand-drawn map' }, { op: 'revealPoi', kind: 'random' }, { op: 'rel', who: 'A', trust: 0.5 }, { op: 'say', who: 'A', text: 'Take it. I drew it from memory, from a place I am not sure I have been.' }, { op: 'clue', id: 'hand_map', text: 'A hand-drawn map shows a tree growing downward, north-east of the chapel and beyond the stones.' }] },

  // ===== night =====
  { id: 'r2_hum_under_floor', phase: 'night', weight: 1.4, req: { minDay: 2 }, fx: [{ op: 'flag', key: 'hum_under_floor' }, { op: 'tension', delta: 0.12 }, { op: 'topic', key: 'melody' }],
    variants: [
      { when: {}, weight: 1, fx: [m('narrate', 'A hum comes up through the floorboards: eight notes, repeated. The ninth is a gap exactly one note long.'), { op: 'clue', id: 'melody_heard', text: 'A hum under the floor repeats eight notes and then a gap where the ninth should be.' }] },
      { when: { minDay: 4 }, weight: 1, fx: [m('narrate', 'Under the boards something hums the eight notes. This time the gap at the end is answered, by someone in the house, quietly, on the wrong note.'), { op: 'crack', place: 'player', amount: 3 }] }] },
  { id: 'r2_door_scratch_word', phase: 'night', weight: 1.2, req: { minDay: 3 }, fx: [{ op: 'tension', delta: 0.1 }, { op: 'flag', key: 'scratch_word' }],
    variants: [
      { when: {}, fx: [{ op: 'knock', place: 'player', text: '' }, m('narrate', 'Something draws a fingernail down the door in a slow rhythm. It is not a word. It is the beginning of a word, repeated, getting the spelling a little more right each time.')] },
      { when: { flags: ['rumor_heard'] }, fx: [m('narrate', 'In the morning there will be a line scratched into the wood at head height, a sentence you said to somebody yesterday, quoted wrongly on purpose.'), { op: 'remember', text: 'Scratches at the door quoted something I said.' }] }] },
  { id: 'r2_numbers_night', phase: 'night', weight: 1.3, req: { minDay: 2, chance: 0.7 }, fx: [{ op: 'broadcast', kind: 'numbers' }, { op: 'topic', key: 'numbers' }, { op: 'tension', delta: 0.08 }] },
  { id: 'r2_lightbeam', phase: 'night', weight: 1, req: { minDay: 3 }, fx: [{ op: 'flag', key: 'lamp_wrong_way' }, { op: 'topic', key: 'lighthouse' }],
    variants: [
      { when: {}, fx: [m('narrate', 'Far off the lighthouse lamp turns, and for one revolution it turns the wrong way. Nobody has been up there for weeks.')] },
      { when: { alive: ['tabitha'] }, fx: [{ op: 'say', who: 'tabitha', text: 'It only reverses when somebody is about to go up there and should not. I do not know who. Maybe me.' }] }] },
  { id: 'r2_candle_vigil', phase: 'night', weight: 0.9, req: { minDay: 2, minAlive: 3 }, slots: { A: { npc: true, inHouse: true } }, fx: [{ op: 'rel', who: 'A', trust: 0.5 }, { op: 'flag', key: 'vigil_kept' }],
    variants: [
      { when: {}, fx: [m('narrate', '{A} sits up all night with a candle at the window, keeping watch for the rest. In the morning {A} is quieter and a little warmer to you.')] },
      { when: { dead: ['jim'] }, fx: [m('narrate', '{A} sits at the table with a candle and an empty chair, speaking softly to someone who is not there. In the morning nobody mentions it.')] }] },
  { id: 'r2_whistled_tune', phase: 'night', weight: 1.1, req: { minDay: 3 }, once: true, fx: [{ op: 'clue', id: 'ninth_silent', text: 'A whistled tune outside has eight notes. The ninth never comes. The street goes silent exactly at that gap.' }, { op: 'narrate', text: 'Outside, someone whistles a tune of eight notes. The street waits for the ninth. It never comes, and something out there seems relieved.' }, { op: 'topic', key: 'ninth' }] },
  { id: 'r2_cold_spot', phase: 'night', weight: 1, req: { minDay: 2, tensionMin: 0.3 }, fx: [{ op: 'tension', delta: 0.1 }],
    variants: [
      { when: {}, fx: [m('narrate', 'A cold spot drifts from room to room, stopping a little too long beside the sleeping.'), { op: 'blackout', seconds: 3 }] },
      { when: { chance: 0.4 }, fx: [m('narrate', 'Every candle in the house leans, together, towards the door, and stays leaning.'), { op: 'creature', count: 1, near: 'player' }] }] },
  { id: 'r2_boy_taps', phase: 'night', weight: 1, req: { minDay: 2 }, fx: [{ op: 'apparition', kind: 'boy' }, { op: 'flag', key: 'boy_seen' }, { op: 'topic', key: 'boy' }] },

  // ===== roam =====
  { id: 'r2_roam_roots', phase: 'roam', weight: 1.4, req: {}, once: true, fx: [{ op: 'clue', id: 'roots_point', text: 'Tree roots here lean strongly to the north-east, as if toward one place under the ground.' }, { op: 'narrate', text: 'The roots of the older trees here break the surface and lean, every one, towards the north-east, like people pointing without raising a hand.' }, { op: 'flag', key: 'roots_seen' }] },
  { id: 'r2_roam_camp', phase: 'roam', weight: 1.2, req: {}, once: true, fx: [{ op: 'item', name: 'Tape recorder' }, { op: 'clue', id: 'tape_voice', text: 'A tape from an abandoned camp: a voice counts numbers, then hums eight notes and apologises for the ninth.' }, { op: 'narrate', text: 'An abandoned camp: two tents folded, a stove still warm, and a tape recorder playing to nobody, a calm voice counting numbers in groups of nine.' }] },
  { id: 'r2_roam_lantern', phase: 'roam', weight: 1.1, req: { minDay: 2 }, fx: [{ op: 'tension', delta: 0.1 }],
    variants: [
      { when: {}, fx: [m('narrate', 'A lantern hangs from a branch in broad daylight, lit. Underneath it the grass is pressed flat in a circle, as if someone knelt there a long time.')] },
      { when: { minDay: 4 }, fx: [m('narrate', 'The lantern in the tree is lit again. This time there is a cup of water beneath it, set out like an offering to a guest.'), { op: 'flag', key: 'lantern_cup' }] }] },
];
