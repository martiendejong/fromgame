// Events taken from (and inspired by) the series, each with VARIANTS: the engine picks the variant that fits the situation (flags, time, who is alive) and never repeats the last one,
// so the same event does not play out the same way twice. Texts may use {A} {B} {H} (slots), {time}, {day}, {weather}.
const night = { minMin: 0 };
export const SERIES = [
  // ---------------------------------------------------------------- places
  { id: 'lighthouse_lamp', phase: 'night', weight: 1.1, req: { minDay: 2 }, fx: [{ op: 'flag', key: 'lighthouse_seen' }], variants: [
    { fx: [{ op: 'narrate', text: 'Far out on the lake shore the lighthouse lamp comes on by itself. Nobody has been in there for years.' }, { op: 'tension', delta: 0.1 }] },
    { when: { flags: ['saw_valley'] }, fx: [{ op: 'narrate', text: 'The lighthouse lamp blinks a pattern you saw through the telescope: three long, two short. Someone is up there, or something is.' }, { op: 'flag', key: 'lamp_pattern' }] },
    { fx: [{ op: 'narrate', text: 'The lamp of the lighthouse sweeps over the trees and, for one rotation, lights a row of pale faces turned towards the town.' }, { op: 'tension', delta: 0.15 }] },
    { when: { alive: ['tabitha'] }, fx: [{ op: 'narrate', text: 'Tabitha stands at a window staring at the lighthouse lamp. She whispers: "Not again."' }, { op: 'rel', who: 'tabitha', fear: 1 }] },
  ] },
  { id: 'lighthouse_fall', phase: 'day', weight: 1, once: true, req: { minDay: 3, alive: ['tabitha'], chance: 0.5 }, fx: [{ op: 'flag', key: 'lighthouse_fall_told' }], variants: [
    { when: { rel: [{ who: 'tabitha', key: 'trust', op: '>=', val: 1 }] }, fx: [{ op: 'say', who: 'tabitha', text: 'I was pushed from the lighthouse. I remember the stones coming up and then... I woke in a bed in the clinic and everybody said I had been gone for a day.' }, { op: 'rel', who: 'tabitha', trust: 1 }] },
    { fx: [{ op: 'narrate', text: 'People go quiet when the lighthouse comes up. Somebody says Tabitha fell from it once. Somebody else says she did not fall.' }] },
    { fx: [{ op: 'say', who: 'tabitha', text: 'Do not go up there alone. The stairs are fine. It is the top that is wrong.' }] },
  ] },
  { id: 'bottle_tree_song', phase: 'day', weight: 1.4, req: { minDay: 1 }, fx: [], variants: [
    { when: { alive: ['victor'] }, fx: [{ op: 'narrate', text: 'From the bottle tree comes a violin, thin and careful. Victor is playing the eight notes over and over, and the bottles answer on their strings.' }, { op: 'flag', key: 'eight_notes' }] },
    { when: { dead: ['victor'] }, fx: [{ op: 'narrate', text: 'The bottle tree rings by itself, in the shape of a tune. Nobody has played the violin there since Victor died.' }, { op: 'tension', delta: 0.1 }] },
    { fx: [{ op: 'narrate', text: 'The bottles on the bottle tree clink although there is no wind. They stop when you look at them.' }] },
    { when: { alive: ['ethan'] }, fx: [{ op: 'say', who: 'ethan', text: 'The bottles sing when it is quiet. Today they are saying a name. I did not catch whose.' }] },
  ] },
  { id: 'rv_search', phase: 'roam', weight: 0.9, req: { minDay: 1, chance: 0.5 }, fx: [], variants: [
    { fx: [{ op: 'narrate', text: 'You pass the Matthews family RV beside the road. The door is open. A child\'s shoe lies in the doorway.' }, { op: 'item', name: "Child's shoe" }] },
    { fx: [{ op: 'narrate', text: 'Inside the RV the table is still set for four. The food has not rotted.' }, { op: 'item', name: 'Family photograph' }] },
    { when: { flags: ['looped'] }, fx: [{ op: 'narrate', text: 'The RV stands exactly where you saw it before. The door is open the other way now.' }, { op: 'tension', delta: 0.1 }] },
  ] },
  { id: 'radio_voice', phase: 'night', weight: 1.1, req: { minDay: 2 }, fx: [{ op: 'flag', key: 'radio_heard' }], variants: [
    { fx: [{ op: 'radio', text: '...copy... anyone... we are coming... we are near the... stay on the road...' }, { op: 'tension', delta: 0.1 }] },
    { when: { alive: ['boyd'] }, fx: [{ op: 'radio', text: 'Boyd? Boyd, it is me. I am at the door. Open up.' }, { op: 'say', who: 'boyd', text: 'That is not her voice. Nobody touch the radio.' }] },
    { fx: [{ op: 'radio', text: 'Today is Tuesday. Today is Tuesday. Today is Tuesday. Today is Tuesday. Today is...' }] },
    { when: { flags: ['yellow_seen'] }, fx: [{ op: 'radio', text: 'Good evening. You have seen me, and I have seen you. Shall we talk about the exit?' }, { op: 'tension', delta: 0.15 }] },
  ] },
  { id: 'radio_answered', phase: 'day', weight: 1, req: { minDay: 3, alive: ['boyd'], flags: ['radio_heard'], chance: 0.5 }, fx: [{ op: 'say', who: 'boyd', text: 'The radio tower picked up something in the daytime this time. Not static. A countdown.' }, { op: 'objective', text: 'Find out what the radio tower is picking up (go to the tower).' }, { op: 'flag', key: 'countdown_heard' }] },
  // ---------------------------------------------------------------- the three apparitions
  { id: 'boy_in_white', phase: 'dusk', weight: 1.4, req: { minDay: 1, chance: 0.6 }, fx: [], variants: [
    { fx: [{ op: 'apparition', kind: 'boy' }] },
    { when: { alive: ['tabitha'] }, fx: [{ op: 'apparition', kind: 'boy' }, { op: 'say', who: 'tabitha', text: 'He is near. I can feel it, like a draught from a door that is not there.' }] },
    { when: { alive: ['ethan'] }, fx: [{ op: 'apparition', kind: 'boy' }, { op: 'say', who: 'ethan', text: 'He is not scary. He is just lonely.' }] },
  ] },
  { id: 'boy_in_white_night', phase: 'night', weight: 0.9, req: { minDay: 2, flags: ['boy_seen'] }, fx: [{ op: 'apparition', kind: 'boy' }] },
  { id: 'girl_in_white', phase: 'day', weight: 1, req: { minDay: 2, chance: 0.45 }, fx: [{ op: 'apparition', kind: 'girl' }] },
  { id: 'yellow_edge', phase: 'day', weight: 1.1, req: { minDay: 2, chance: 0.5 }, fx: [{ op: 'apparition', kind: 'yellow' }] },
  { id: 'yellow_dusk', phase: 'dusk', weight: 1.2, req: { minDay: 2, chance: 0.45 }, fx: [{ op: 'apparition', kind: 'yellow' }] },
  { id: 'yellow_deal', phase: 'dusk', weight: 1.2, req: { minDay: 3, flags: ['yellow_seen', '!deal_offered'], chance: 0.5 }, fx: [{ op: 'flag', key: 'deal_offered' }], variants: [
    { fx: [{ op: 'voice', text: 'I can tell you the way out. It costs one name. Think about whose.', who: 'Man in Yellow' }] },
    { fx: [{ op: 'voice', text: 'Time is cheap here. I can give you a night back. The price is small print, and you have already signed it.', who: 'Man in Yellow' }] },
    { when: { flags: ['hunger'] }, fx: [{ op: 'voice', text: 'Your people are hungry. I know a field that never fails. It only wants a little company.', who: 'Man in Yellow' }] },
  ] },
  // ---------------------------------------------------------------- the nights
  { id: 'voice_at_door', phase: 'night', weight: 1.6, req: { minDay: 1, playerPlace: 'safe' }, slots: { A: { npc: true } }, fx: [], variants: [
    { fx: [{ op: 'knock', place: 'player', text: 'Open the door. It is {A}. Please. They are right behind me.' }, { op: 'tension', delta: 0.1 }] },
    { fx: [{ op: 'voice', text: 'Is {A} in there with you? I need to tell them something.', who: 'a familiar voice' }, { op: 'knock', place: 'player' }] },
    { when: { flags: ['rampage'] }, fx: [{ op: 'knock', place: 'player', text: 'You know what you did. Open up and we will talk about it.' }, { op: 'tension', delta: 0.15 }] },
    { fx: [{ op: 'voice', text: 'Mummy? Mummy, it is cold outside. Please let me in.', who: 'a child' }] },
  ] },
  { id: 'creature_bargain', phase: 'night', weight: 1.1, req: { minDay: 2, playerPlace: 'safe', chance: 0.5 }, slots: { A: { npc: true } }, fx: [], variants: [
    { fx: [{ op: 'voice', text: 'We can bring back {A}\'s voice, if you let us in. We only want to listen.', who: 'creature' }] },
    { fx: [{ op: 'voice', text: 'You smell of the cave. Come out; we will show you the rooms you missed.', who: 'creature' }] },
    { when: { flags: ['favor'] }, fx: [{ op: 'voice', text: 'You are one of us in the ways that count. Open the door, friend.', who: 'creature' }] },
  ] },
  { id: 'sleepwalker', phase: 'night', weight: 1.1, req: { minDay: 2, minAlive: 4 }, slots: { A: { npc: true, inHouse: true } }, fx: [{ op: 'sleepwalk', who: 'A' }, { op: 'flag', key: 'sleepwalked' }], variants: [
    { fx: [{ op: 'narrate', text: 'The door of {A.house} swings open in the night. {A} walks out, barefoot, humming eight notes.' }] },
    { fx: [{ op: 'narrate', text: 'Somebody is walking down the road in a nightshirt, straight towards the trees. It is {A}, asleep.' }, { op: 'tension', delta: 0.1 }] },
    { fx: [{ op: 'narrate', text: '{A} stands in the doorway of {A.house} with eyes wide open and does not answer when called.' }] },
  ] },
  { id: 'player_sleepwalk', phase: 'night', weight: 0.7, req: { minDay: 2, chance: 0.35, playerPlace: 'safe' }, fx: [{ op: 'playerWalk' }] },
  { id: 'night_attack_house', phase: 'night', weight: 0.9, req: { minDay: 3, tensionMin: 0.4 }, slots: { H: { house: true, occupied: true } }, fx: [{ op: 'crack', place: 'H', amount: 18 }, { op: 'damage', place: 'H', amount: 14 }], variants: [
    { fx: [{ op: 'narrate', text: 'Something throws itself against the door of {H} again and again until the boards split.' }] },
    { fx: [{ op: 'narrate', text: 'A window of {H} is smashed in the night. The creatures cannot cross the stone, but the glass does not know that.' }] },
    { fx: [{ op: 'narrate', text: 'In the morning there are long scratches around the door of {H}. They are at the height of a child.' }] },
  ] },
  { id: 'storm_damage', phase: 'night', weight: 0.8, req: { minDay: 3, chance: 0.35 }, slots: { H: { house: true } }, fx: [{ op: 'damage', place: 'H', amount: 28 }], variants: [
    { fx: [{ op: 'narrate', text: 'A storm tears shingles off {H}. By dawn the rain is coming through.' }] },
    { fx: [{ op: 'narrate', text: 'A tree comes down across the porch of {H} in the wind. Nobody is hurt, but the porch is gone.' }] },
  ] },
  // ---------------------------------------------------------------- people
  { id: 'ethan_missing', phase: 'day', weight: 1.1, req: { minDay: 2, alive: ['ethan'], chance: 0.4 }, fx: [{ op: 'flag', key: 'ethan_missing' }], variants: [
    { fx: [{ op: 'say', who: 'julie', text: 'Ethan is gone again. I looked everywhere. He keeps saying the bottles call him.' }, { op: 'objective', text: 'Julie asks you to help find Ethan. Try the bottle tree.' }] },
    { fx: [{ op: 'say', who: 'tabitha', text: 'Have you seen my son? He walked off after breakfast. He always says he is only following a boy.' }, { op: 'objective', text: 'Tabitha is looking for Ethan. Ask around.' }] },
  ] },
  { id: 'julie_symbol', phase: 'morning', weight: 1, req: { minDay: 2, alive: ['julie'], chance: 0.5 }, fx: [{ op: 'item', name: "Julie's notes" }], variants: [
    { fx: [{ op: 'say', who: 'julie', text: 'I wrote down the symbols on every talisman. They are not the same. Look: this one has an extra line.' }] },
    { fx: [{ op: 'say', who: 'julie', text: 'I counted the nights. Everybody keeps a different count. Nobody agrees on the first one.' }] },
  ] },
  { id: 'fatima_clinic', phase: 'day', weight: 1.1, req: { minDay: 2, alive: ['fatima'], chance: 0.5 }, fx: [], variants: [
    { fx: [{ op: 'say', who: 'fatima', text: 'I have run out of antiseptic. If you are going out, look for plants, honey, anything clean.' }, { op: 'objective', text: 'Fatima needs antiseptic or honey. Search the wrecks and cabins.' }] },
    { fx: [{ op: 'say', who: 'fatima', text: 'I keep a list of everyone who died here, with the cause. Not one of the causes is the same twice. Make of that what you want.' }] },
    { when: { flags: ['death_recent'] }, fx: [{ op: 'say', who: 'fatima', text: 'I could not save them. Do not tell the children it was quick.' }, { op: 'tension', delta: 0.05 }] },
  ] },
  { id: 'kristi_kitchen', phase: 'day', weight: 1, req: { minDay: 2, alive: ['kristi'], chance: 0.5 }, fx: [], variants: [
    { when: { flags: ['hunger'] }, fx: [{ op: 'say', who: 'kristi', text: 'The pantry is nearly empty. Donna says to ration, and I say Donna has not looked at the shelves.' }] },
    { fx: [{ op: 'say', who: 'kristi', text: 'There is soup at the colony tonight, if somebody brings wood. I do not ask where people sleep.' }, { op: 'rel', who: 'kristi', trust: 0.5 }] },
  ] },
  { id: 'jade_clock', phase: 'day', weight: 1.1, req: { minDay: 2, alive: ['jade'], chance: 0.5 }, fx: [{ op: 'flag', key: 'clocks_compared' }], variants: [
    { fx: [{ op: 'say', who: 'jade', text: 'I compared nine clocks. They differ by minutes, and the difference changes after every night. Time here is not one number.' }] },
    { when: { flags: ['looped'] }, fx: [{ op: 'say', who: 'jade', text: 'You drove out and came back in from the same side? Then the road is a ring. How long did it take you, exactly? What does your watch say?' }, { op: 'objective', text: 'Jade wants an exact clock reading next time you loop the road.' }] },
    { fx: [{ op: 'say', who: 'jade', text: 'Rules and intentions. The creatures keep the first and break the second. It is the only pattern I trust.' }] },
  ] },
  { id: 'donna_meeting', phase: 'day', weight: 1, req: { minDay: 3, alive: ['donna'], chance: 0.5 }, fx: [], variants: [
    { when: { flags: ['hunger'] }, fx: [{ op: 'say', who: 'donna', text: 'Meeting at the colony: rations are halved until the harvest. Anyone who steals eats outside.' }, { op: 'tension', delta: 0.1 }] },
    { fx: [{ op: 'say', who: 'donna', text: 'Colony House has a new rule: strangers sleep in the hall for three nights before they get a room.' }, { op: 'flag', key: 'colony_closed' }] },
    { fx: [{ op: 'say', who: 'donna', text: 'We need more hands in the field than guns on the wall. Tell people.' }] },
  ] },
  { id: 'community_dinner', phase: 'dusk', weight: 1.2, req: { minDay: 2, minAlive: 5 }, fx: [], variants: [
    { fx: [{ op: 'narrate', text: 'Everybody eats together at the diner before dark, loud on purpose, the way people sing in a graveyard.' }, { op: 'rel', trustAll: 0.5 }] },
    { when: { flags: ['hunger'] }, fx: [{ op: 'narrate', text: 'There is only thin soup at the diner tonight. Two people start arguing about who ate more yesterday.' }, { op: 'rel', trustAll: -0.3 }] },
    { when: { flags: ['built_greenhouse'] }, fx: [{ op: 'narrate', text: 'The first tomatoes from the greenhouse are on every plate. People pretend not to cry.' }, { op: 'rel', trustAll: 0.8 }] },
  ] },
  { id: 'funeral', phase: 'morning', weight: 1.6, req: { flags: ['death_recent'] }, fx: [{ op: 'flag', key: 'death_recent', value: false }], variants: [
    { fx: [{ op: 'narrate', text: 'They bury the dead at the cemetery in the grey light. Nobody speaks. The eight notes are hummed, once, by someone at the back.' }] },
    { when: { alive: ['fatima'] }, fx: [{ op: 'narrate', text: 'Fatima reads the name and the cause aloud, as she does for every one of them, and then adds one more line to her list.' }] },
    { fx: [{ op: 'narrate', text: 'Four people carry the body to the cemetery on a door. The creatures have taken everything else from this place; they will not take the burial.' }, { op: 'rel', trustAll: 0.3 }] },
  ] },
  { id: 'burned_ash', phase: 'morning', weight: 1.4, req: { flags: ['burned_creature'] }, fx: [{ op: 'flag', key: 'burned_creature', value: false }], variants: [
    { fx: [{ op: 'narrate', text: 'On the road lies a drift of grey ash in the shape of someone who lay down to sleep. It is still warm.' }] },
    { fx: [{ op: 'narrate', text: 'Boyd stands over a pile of cinders at the edge of town. "The sun got that one. They are not as clever as they sound."' }] },
  ] },
  { id: 'harvest_festival', phase: 'day', weight: 1, req: { minDay: 4, flags: ['built_greenhouse'], chance: 0.4 }, fx: [{ op: 'rel', trustAll: 0.6 }, { op: 'tension', delta: -0.1 }], variants: [
    { fx: [{ op: 'narrate', text: 'There is a harvest supper in the street. Someone found a guitar. For an hour nobody looks at the trees.' }] },
    { fx: [{ op: 'narrate', text: 'The first real loaves of bread are shared at the diner, hot. Kenny laughs out loud and looks surprised at himself.' }] },
  ] },
  // ---------------------------------------------------------------- the world
  { id: 'stones_hum', phase: 'roam', weight: 0.8, req: { minDay: 2, chance: 0.4 }, fx: [], variants: [
    { fx: [{ op: 'narrate', text: 'Somewhere ahead the air hums on a low note. Between the trees stand stones in a ring, and the hum comes from the middle.' }, { op: 'revealPoi' }] },
    { fx: [{ op: 'narrate', text: 'You come across a stone slab with seven worn shapes around it. Your torch flickers in time with something you cannot hear.' }] },
  ] },
  { id: 'loop_marker', phase: 'roam', weight: 0.9, req: { flags: ['looped'], chance: 0.5 }, fx: [], variants: [
    { fx: [{ op: 'narrate', text: 'A mile marker you remember passing hours ago stands by the road again. The number on it has changed by one.' }] },
    { fx: [{ op: 'narrate', text: 'You pass the same crow on the same branch. It turns its head and watches you with something like recognition.' }] },
  ] },
  { id: 'tunnel_whispers', phase: 'tunnel', weight: 1.2, fx: [], variants: [
    { fx: [{ op: 'voice', text: 'Whose turn is it? Whose turn is it now?', who: 'the dark' }] },
    { fx: [{ op: 'narrate', text: 'The walls are warm to the touch, like the flank of a sleeping animal. Something sighs far off.' }, { op: 'tension', delta: 0.1 }] },
    { when: { alive: ['victor'] }, fx: [{ op: 'voice', text: 'Victor? Victor, draw us again. Draw us properly this time.', who: 'the dark' }] },
  ] },
  { id: 'settler_skill', phase: 'arrival', weight: 1.1, req: { minDay: 3, maxDay: 14, chance: 0.35 }, fx: [{ op: 'spawnStranger', where: 'road', walkTo: 'diner', count: 1 }], variants: [
    { fx: [{ op: 'narrate', text: 'A tired stranger arrives with a toolbox, asking if anything here needs fixing. Everything does.' }] },
    { fx: [{ op: 'narrate', text: 'Someone comes down the road with a seed bag over one shoulder and an apology on the tip of their tongue.' }] },
    { fx: [{ op: 'narrate', text: 'A person in a stained medical coat walks into town and asks, very politely, who is in charge of the sick.' }] },
  ] },
  { id: 'building_started', phase: 'morning', weight: 1, req: { minDay: 4, chance: 0.3 }, fx: [{ op: 'project' }], variants: [
    { fx: [{ op: 'narrate', text: 'There is sawing at the edge of town: somebody has decided the village will build, not just survive.' }] },
    { fx: [{ op: 'narrate', text: 'A line of stakes and string marks out a new building on the east side of the road. Nobody admits whose idea it was.' }] },
  ] },
];
