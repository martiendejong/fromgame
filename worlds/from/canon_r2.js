// FROM: canon pass II (data only). Street names, who owns which house, and the state of the world per season.
// Everything here is original text written for this fan project. Read by engine/story_r2*.js and tools/check_world.py.

// The town has one road. These are the named stretches (by distance along the main road, z in metres) plus lanes that leave it.
export const STREETS = [
  { id: 'arrival', en: 'Millbrook Road', nl: 'Millbrookweg', zMin: -1300, zMax: -95, note: 'The forest road you arrived on. The sign at the tree says Millbrook, 61 km. Nobody has seen Millbrook.' },
  { id: 'main', en: 'Main Street', nl: 'Hoofdstraat', zMin: -95, zMax: 220, note: 'Sheriff, diner, clinic and chapel all face it.' },
  { id: 'south', en: 'Long Road', nl: 'Lange Weg', zMin: 220, zMax: 6000, note: 'Leaves town to the south and, after a while, comes back from the north.' },
  { id: 'chapel_lane', en: 'Chapel Lane', nl: 'Kapelsteeg', at: [-45, 25], r: 40, note: 'A footpath behind the chapel, to the cellar hatch.' },
  { id: 'cemetery_lane', en: 'Cemetery Lane', nl: 'Kerkhofpad', at: [-110, -110], r: 60, note: 'Gravel path. The newest graves are on the left.' },
  { id: 'lake_road', en: 'Lake Road', nl: 'Meerweg', at: [-260, 170], r: 120, note: 'Runs from the bottle tree to the lighthouse.' },
  { id: 'colony_drive', en: 'Colony Drive', nl: 'Kolonieoprit', at: [150, -135], r: 90, note: 'The steep drive up to Colony House. Donna decides who may use it.' },
  { id: 'tower_track', en: 'Tower Track', nl: 'Torenpad', at: [210, 150], r: 90, note: 'A dirt track to the radio tower, cut for the power line.' },
];
export function streetAt(x, z) {
  for (const s of STREETS) if (s.at && Math.hypot(x - s.at[0], z - s.at[1]) < s.r) return s;
  if (Math.abs(x) < 80) return STREETS.find(s => !s.at && z >= s.zMin && z < s.zMax) || null;
  return null;
}

// Houses: who lives (or lived) there. `who` lists cast ids where they exist, otherwise just family names for gossip and graves.
export const HOUSES = {
  sheriff: { street: 'main', owners: ['Boyd Stevens', 'Kenny Liu'], who: ['boyd', 'kenny'], note: 'Cells in the back; the radio desk faces the door.' },
  diner: { street: 'main', owners: ['the Pike family (nobody has seen Martha Pike for a long time)'], who: [], note: 'Everybody eats here. The menu board still lists a pie that has not been baked in years.' },
  clinic: { street: 'main', owners: ['Fatima Hassan'], who: ['fatima'], note: 'Two cots, one table, a locked cabinet.' },
  church: { street: 'chapel_lane', owners: ['the parish (no pastor)'], who: ['tabitha'], note: 'A register of names on the lectern, the earliest dated 1864.' },
  matthews: { street: 'main', owners: ['Jim and Tabitha Matthews'], who: ['jim', 'tabitha', 'julie', 'ethan'], note: 'Four bedrooms, one of them kept locked.' },
  house_a: { street: 'main', owners: ['the Alder family'], who: [], note: 'Two chairs on the porch, one always turned to the trees.' },
  house_b: { street: 'south', owners: ['Hollis, carpenter'], who: [], note: 'A workshop full of unfinished talisman frames.' },
  house_c: { street: 'main', owners: ['Jade Herrera'], who: ['jade'], note: 'Walls papered with timelines. Nine clocks, none right.' },
  house_d: { street: 'main', owners: ['the Pruitts'], who: [], note: 'A tidy house where the table is laid for four and nobody sits.' },
  house_e: { street: 'main', owners: ['Okafor'], who: [], note: 'The garden is the best kept in town.' },
  house_f: { street: 'south', owners: ['Victor'], who: ['victor'], note: 'Drawings pinned in every room, face to the wall.' },
  house_g: { street: 'main', owners: ['Sara Myers'], who: ['sara'], note: 'A man\'s coat still hangs by the door.' },
  house_h: { street: 'south', owners: ['the Lindqvists'], who: [], note: 'Shutters nailed from the inside.' },
  colony: { street: 'colony_drive', owners: ['Donna Raines'], who: ['donna', 'kristi'], note: 'Shared kitchen, a duty roster on the hall wall.' },
};

// Seasons: ten days each, starting in late summer. Data only; the engine reads `season(day)` and may use the weights.
export const SEASONS = [
  { id: 'late_summer', label: 'Late summer', days: [1, 10], dawn: 0, dusk: 0, rainChance: 0.2, fogChance: 0.25, foliage: [0.34, 0.45, 0.22], temp: 'warm', food: 1.15, storm: 0.9, outbreak: 0.5, fire: 1.4, power: 0.8,
    mood: ['Cicadas stop all at once at dusk.', 'The hay smell does not belong to any field you have seen.'], radio: 'dry, hot, no wind' },
  { id: 'autumn', label: 'Autumn', days: [11, 20], dawn: 12, dusk: -18, rainChance: 0.4, fogChance: 0.45, foliage: [0.55, 0.38, 0.16], temp: 'cool', food: 0.95, storm: 1.3, outbreak: 1.0, fire: 0.8, power: 1.0,
    mood: ['Leaves collect on the porches overnight.', 'Smoke from chimneys lies flat over the street.'], radio: 'cool, rain by evening' },
  { id: 'winter', label: 'Winter', days: [21, 30], dawn: 35, dusk: -45, rainChance: 0.3, fogChance: 0.35, foliage: [0.3, 0.32, 0.3], temp: 'cold', food: 0.6, storm: 1.0, outbreak: 1.6, fire: 0.6, power: 1.5,
    mood: ['Nights are long; the creatures are out for more of the clock.', 'Breath hangs in front of every face.'], radio: 'frost, long nights' },
  { id: 'spring', label: 'Spring', days: [31, 40], dawn: 15, dusk: -10, rainChance: 0.5, fogChance: 0.4, foliage: [0.35, 0.55, 0.25], temp: 'mild', food: 1.0, storm: 1.5, outbreak: 1.2, fire: 0.5, power: 1.0,
    mood: ['Meltwater runs in the ditches.', 'Everything is greening on schedule, which bothers Jade.'], radio: 'mild, unsettled' },
];
export function seasonOf(day) {
  const d = Math.max(1, day | 0), cycle = SEASONS[SEASONS.length - 1].days[1], dd = ((d - 1) % cycle) + 1;
  return SEASONS.find(s => dd >= s.days[0] && dd <= s.days[1]) || SEASONS[0];
}

// Per-season state of the settlement (what is plentiful, what is scarce, what the residents say).
export const SEASON_STATE = {
  late_summer: { plots: 'ripe', water: 'low', talk: 'Everybody is canning. Everybody pretends not to count the jars.' },
  autumn: { plots: 'harvest', water: 'normal', talk: 'Firewood is the new currency. Hollis is rich.' },
  winter: { plots: 'frozen', water: 'ice', talk: 'The pipes freeze; the well becomes the busiest place in town.' },
  spring: { plots: 'sowing', water: 'high', talk: 'The lake is up and the lighthouse path is wet again.' },
};

// Canon facts the engine and the clue system can quote without contradicting each other.
export const FACTS = {
  year: 1864, altars: 7, dials: 9, notes: 8, terminals: ['OBSERVER', 'CARETAKER', 'ARCHITECT'], switches: ['ACCESS', 'OBSERVATION', 'RESET'],
  grave: 'Eliza Marrow, 1864', bell: 'The chapel bell has no rope.',
};
