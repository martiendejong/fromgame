// Systems II (round 2): data tables. Everything the new systems need to know about items, recipes, loot, skills, wheel text lives here (data driven).
export const RARITY = [{ id: 'common', name: 'common', color: '#c9c5b8' }, { id: 'uncommon', name: 'uncommon', color: '#7fd08a' }, { id: 'rare', name: 'rare', color: '#e6b650' }];

// food: hunger points restored, water: thirst points restored, spoil: days until it rots (0 = never), hp: health, sick: chance of getting sick (0..1), rar: rarity index
// kind: tool/medicine/fuel/part/weapon/misc. use: what E / the wheel does. dur: starting durability (per item name, one tracked instance).
export const ITEMS = {
  'Sandwich': { kind: 'food', food: 24, spoil: 1.2, rar: 0 }, 'Hot meal': { kind: 'food', food: 46, water: 6, spoil: 1.5, hp: 6, rar: 1 }, 'Canned food': { kind: 'food', food: 32, spoil: 0, rar: 0 },
  'Canned soup': { kind: 'food', food: 24, water: 12, spoil: 0, rar: 0 }, 'Coffee thermos': { kind: 'food', food: 4, water: 22, spoil: 0, rar: 1 }, 'Apple': { kind: 'food', food: 9, water: 5, spoil: 4, rar: 0 },
  'Berries': { kind: 'food', food: 10, water: 5, spoil: 2, sick: 0.04, rar: 0 }, 'Mushrooms': { kind: 'food', food: 12, spoil: 1.5, sick: 0.45, rar: 0 },
  'Raw meat': { kind: 'food', food: 18, spoil: 0.8, sick: 0.55, rar: 0, cook: 'Cooked meat' }, 'Cooked meat': { kind: 'food', food: 42, spoil: 1.5, hp: 4, rar: 1 },
  'Raw fish': { kind: 'food', food: 14, spoil: 0.7, sick: 0.45, rar: 0, cook: 'Cooked fish' }, 'Cooked fish': { kind: 'food', food: 34, spoil: 1.2, hp: 3, rar: 1 },
  'Rotten food': { kind: 'food', food: 6, spoil: 0, sick: 0.9, rar: 0 },
  'Water bottle': { kind: 'water', water: 38, rar: 0, empty: 'Empty bottle' }, 'Dirty water': { kind: 'water', water: 34, sick: 0.5, rar: 0, empty: 'Empty bottle', cook: 'Water bottle' }, 'Empty bottle': { kind: 'misc', rar: 0 },
  'Bandages': { kind: 'medicine', rar: 0 }, 'Antibiotics': { kind: 'medicine', rar: 2 }, 'Splint': { kind: 'medicine', rar: 1 }, 'Painkillers': { kind: 'medicine', rar: 1 },
  'Lantern': { kind: 'light', rar: 1, dur: 100 }, 'Lamp oil': { kind: 'fuel', rar: 1 }, 'Candle': { kind: 'fuel', rar: 0 }, 'Firewood': { kind: 'fuel', rar: 0 }, 'Matches': { kind: 'tool', rar: 0 }, 'Lighter': { kind: 'tool', rar: 1 },
  'Torch': { kind: 'light', rar: 0, dur: 100 }, 'Radio': { kind: 'tool', rar: 1, dur: 100 }, 'Water bucket': { kind: 'tool', rar: 0 },
  'Repair kit': { kind: 'repair', rar: 1 }, 'Gun oil': { kind: 'repair', rar: 1 }, 'Spare parts': { kind: 'part', rar: 1 }, 'Salt': { kind: 'misc', rar: 1 }, 'Wire': { kind: 'misc', rar: 0 },
  'Pistol': { kind: 'weapon', rar: 1, dur: 100 }, 'Rifle': { kind: 'weapon', rar: 2, dur: 100 }, 'Talisman': { kind: 'ward', rar: 2 },
  'Rusted knife': { kind: 'weapon', rar: 0, dur: 60 }, 'Kitchen knife': { kind: 'weapon', rar: 0, dur: 80 },
};
// phone items carry a battery percentage in their name in the pack ('phone (38%)')
export const isPhone = n => /^phone\b/i.test(String(n));
export const rarityOf = n => (ITEMS[n] && ITEMS[n].rar) || (isPhone(n) ? 1 : 0);
export const SPOIL_MIN = 1440;

// loot tables by location: [regex on place id + name, { item: weight }]. A 'rare' item (rar 2) is further scaled by the difficulty loot factor.
export const LOOT = [
  [/clinic|hospital|medic/, { Bandages: 6, Antibiotics: 2, Splint: 3, Painkillers: 4, Cloth: 3, 'Water bottle': 2 }],
  [/diner|kitchen|cafe|bakery/, { Sandwich: 5, 'Canned food': 4, 'Water bottle': 4, 'Raw meat': 2, Apple: 3, 'Coffee thermos': 2, 'Canned soup': 3, Matches: 1 }],
  [/sheriff|station|police|guard/, { Batteries: 4, Radio: 2, 'Gun oil': 3, Matches: 3, Bandages: 3, 'Repair kit': 1, Lighter: 1, 'Water bottle': 2 }],
  [/garage|mechanic|truck|gas|fuel|barn|shed|workshop/, { 'Spare parts': 4, 'Repair kit': 3, 'Fuel can': 3, Batteries: 2, 'Lamp oil': 2, Wire: 3, Planks: 3 }],
  [/church|chapel|cemetery|crypt/, { Candle: 5, Salt: 3, 'Old photograph': 1, Matches: 2, Cloth: 2 }],
  [/lighthouse|cabin|hunt/, { 'Lamp oil': 4, Candle: 3, Matches: 3, Lantern: 1, 'Canned food': 3, 'Raw meat': 2, Rope: 2 }],
  [/./, { 'Canned food': 3, Sandwich: 3, 'Water bottle': 3, Bandages: 2, Matches: 2, Candle: 2, Cloth: 3, Batteries: 2, Firewood: 2, Planks: 2, 'Tin can': 2, String: 2, Apple: 2, 'Lamp oil': 1, Splint: 1, Painkillers: 1, 'Repair kit': 1, Lantern: 0.5, Antibiotics: 0.5 }],
];

export const RECIPES2 = [   // crafted from the P menu; the existing recipes in play.js stay as they are
  { id: 'campfire', name: 'Campfire (place and light)', need: { Firewood: 3 }, tool: ['Matches', 'Lighter'], special: 'campfire', hint: 'Three pieces of firewood and a flame. Keeps them away while it burns. Outdoors only.' },
  { id: 'lantern', name: 'Lantern', need: { 'Tin can': 1, Candle: 1, String: 1 }, give: 'Lantern', hint: 'A tin can, a candle and string. Fill it with lamp oil or candles to burn.' },
  { id: 'splint', name: 'Splint', need: { Planks: 1, Cloth: 1 }, give: 'Splint', hint: 'A plank bound with cloth. Holds a broken leg.' },
  { id: 'firewood', name: 'Firewood (chop)', need: { Planks: 1 }, give: 'Firewood', count: 2, hint: 'Split a plank into firewood.' },
  { id: 'repairkit', name: 'Repair kit', need: { Wire: 1, 'Tin can': 1, Planks: 1 }, give: 'Repair kit', hint: 'Wire, scrap metal and a bit of wood. Mends tools, weapons and cars.' },
  { id: 'oil', name: 'Lamp oil (from fuel can, uses 1/4)', need: { 'Fuel can': 1 }, give: 'Lamp oil', count: 2, hint: 'Not efficient, but it burns.', consumeFraction: true },
];
export const COOK = [   // at a campfire or a stove: input item -> output item (from ITEMS[x].cook), plus a few mixed recipes
  { in: ['Canned food'], out: 'Hot meal', name: 'Heat the canned food' }, { in: ['Raw meat'], out: 'Cooked meat', name: 'Roast the meat' }, { in: ['Raw fish'], out: 'Cooked fish', name: 'Cook the fish' },
  { in: ['Dirty water'], out: 'Water bottle', name: 'Boil the water' }, { in: ['Berries', 'Canned food'], out: 'Hot meal', name: 'Stew: berries and canned food', count: 2 }, { in: ['Sandwich'], out: 'Hot meal', name: 'Toast the sandwich' },
];

export const SKILLS = {
  cooking: { name: 'Cooking', perk: l => `Food is ${Math.round(l * 10)}% more filling, rots ${Math.round(l * 8)}% slower` },
  repair: { name: 'Repair', perk: l => `Repairs are ${Math.round(l * 15)}% stronger and use less wear` },
  sneaking: { name: 'Sneaking', perk: l => `Creatures notice you ${l * 4}% less, pickpocketing is easier` },
  driving: { name: 'Driving', perk: l => `Crash damage is ${l * 5}% lower` },
  firstaid: { name: 'First aid', perk: l => `Bandages and splints work ${l * 10}% better, infections are less likely` },
  foraging: { name: 'Foraging', perk: l => `Searching and foraging find ${l * 10}% more` },
};
export const XP_AT = [0, 20, 60, 130, 250, 450];   // xp needed for level 0..5
export const TEACHERS = { cooking: 'cooking', repair: 'repair', mechanic: 'driving', medicine: 'firstaid', farming: 'foraging', guard: 'sneaking', fishing: 'foraging' };

export const PROJECTS = {
  walls: { name: 'Reinforce the village walls', cost: 6, text: 'Fence posts, double planking and talisman niches around the village.' },
  watchtower: { name: 'Build a watchtower', cost: 7, text: 'A lookout you can climb. Warns of what walks the road at dusk.' },
  garden: { name: 'Plant a garden', cost: 3, text: 'Another field that feeds the village.' },
  well: { name: 'Dig a well', cost: 4, text: 'Clean water, day and night.' },
};

export const DIFF2 = {   // multipliers per difficulty name (read defensively from window.__settings.difficulty)
  relaxed: { need: 0.55, wound: 0.55, infect: 0.5, fire: 0.6, wear: 0.6, stam: 0.8, loot: 1.3 },
  normal: { need: 1, wound: 1, infect: 1, fire: 1, wear: 1, stam: 1, loot: 1 },
  hard: { need: 1.4, wound: 1.4, infect: 1.5, fire: 1.4, wear: 1.4, stam: 1.25, loot: 0.8 },
  permadeath: { need: 1.6, wound: 1.6, infect: 1.7, fire: 1.5, wear: 1.5, stam: 1.35, loot: 0.7 },
};
