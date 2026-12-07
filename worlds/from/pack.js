// WORLD PACK: "FROM" (the MGM+ series). Everything the engine needs to know about this world is data here.
// A new world = a new pack with the same shape (later generated from an instruction by a world-builder agent).
// Coordinates are metres, x east, z south. The town centre is (0,0).
// `canon`: 'high' = certain from the series, 'med' = roughly right, 'low' = invented filler. Refine later against the series.

export const pack = {
  id: 'from',
  title: { nl: 'FROM', en: 'FROM' },
  premise: {
    nl: 'Je rijdt een bosweg op en komt in een stad die je niet meer kunt verlaten. Overdag is het stil. Bij zonsondergang komen ze uit het bos.',
    en: 'You drive onto a forest road and arrive in a town you cannot leave. By day it is quiet. At sunset they come out of the woods.',
  },
  // ---- clock ----
  clock: {
    start: { day: 1, h: 16, m: 43 },
    sunrise: 6 * 60 + 40,           // minutes after midnight
    sunset: 18 * 60 + 7,
    secPerMin: 3,                    // real seconds per game minute (day); sleeping runs faster
  },
  // ---- the world ----
  size: 2600,
  forestSeed: 1864,
  road: {
    // the road the player arrives on: from the fallen tree (north) south to the town; width m
    width: 7,
    points: [[0, -1180], [10, -1000], [-30, -820], [-60, -640], [-20, -460], [30, -300], [20, -180], [0, -90]],
    fallenTree: { at: [0, -1180], len: 15 },
    start: { at: [8, -1060], heading: 0 },          // player's car, facing north (-z)
    vanStop: { at: [18, -1010] },
    // the road is a loop: the far end of the town road is an exact copy of the stretch of arrival road between the fallen tree and the town,
    // so driving on (or walking) you pass from one into the other without any visible change. P = shift in z (multiple of 640), zc = where the copy starts,
    // z0 = where terrain starts to blend towards the copy, zb = where the player is moved back by P.
    loop: { P: 5760, z0: 3840, zc: 4480, zb: 5120 },
  },
  // one single road runs past the town (no crossroads): the arrival road continues through the village and leaves it again to the south
  town: { radius: 300, road: [[0, -90], [-6, -30], [-2, 30], [6, 100], [8, 170], [0, 240], [-8, 300], [-6, 420], [12, 640], [20, 900], [-16, 1250], [22, 1700], [-20, 2200], [14, 2800], [-22, 3400], [18, 3900], [-8, 4250], [4, 4480], [0, 4580]] },
  // ---- places (interactive buildings and landmarks) ----
  places: [
    { id: 'sheriff', faceRoad: true, kind: 'station', name: { nl: 'Sheriffspost', en: "Sheriff's station" }, at: [-24, -100], size: [26, 18], rot: 0, protected: true, talismans: 2, canon: 'high',
      desc: 'Boyd Stevens and Kenny. Cells, a radio, a map of the town, photographs of the dead.' },
    { id: 'diner', faceRoad: true, levels: [3.3, 2.8], kind: 'diner', name: { nl: 'Diner', en: 'Diner' }, at: [22, -60], size: [30, 18], rot: 0, protected: true, talismans: 1, canon: 'high', desc: 'Communal meals; the heart of daily life.' },
    { id: 'clinic', faceRoad: true, levels: [3.3, 3.0], kind: 'clinic', name: { nl: 'Kliniek', en: 'Clinic' }, at: [25, 55], size: [24, 16], rot: 0, protected: true, talismans: 1, canon: 'med', desc: 'Medicine and the dead on the table.' },
    { id: 'church', faceRoad: true, kind: 'church', name: { nl: 'Kerkje', en: 'Chapel' }, at: [-29, 25], size: [18, 26], rot: 0, protected: true, talismans: 1, canon: 'med', desc: 'Small chapel.' },
    { id: 'matthews', faceRoad: true, levels: [3.1, 2.8], kind: 'house', name: { nl: 'Huis van de Matthews', en: 'Matthews house' }, at: [-26, -40], size: [22, 17], rot: 0, protected: true, talismans: 1, canon: 'high', desc: 'The family that arrived in an RV.' },
    { id: 'house_a', faceRoad: true, levels: [3.1, 2.8], kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [19, -5], size: [20, 16], rot: 0.04, protected: true, talismans: 1, canon: 'low' },
    { id: 'house_b', faceRoad: true, kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [30, 115], size: [20, 16], rot: -0.04, protected: true, talismans: 1, canon: 'low' },
    { id: 'house_c', faceRoad: true, levels: [3.1, 2.7], kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [-6, -170], size: [20, 16], rot: 0.05, protected: true, talismans: 1, canon: 'low' },
    { id: 'house_d', faceRoad: true, kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [36, -150], size: [20, 16], rot: 0, protected: true, talismans: 1, canon: 'low' },
    { id: 'house_e', faceRoad: true, levels: [3.1, 2.7], kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [46, -210], size: [20, 16], rot: -0.05, protected: true, talismans: 1, canon: 'low' },
    { id: 'house_f', faceRoad: true, kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [31, 175], size: [20, 16], rot: 0, protected: true, talismans: 1, canon: 'low' },
    { id: 'house_g', faceRoad: true, kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [-22, 95], size: [20, 16], rot: 0.04, protected: true, talismans: 1, canon: 'low' },
    { id: 'house_h', faceRoad: true, kind: 'house', name: { nl: 'Woonhuis', en: 'House' }, at: [-18, 160], size: [20, 16], rot: 0, protected: true, talismans: 1, canon: 'low' },
    { id: 'colony', levels: [3.8, 3.4, 2.8], kind: 'mansion', name: { nl: 'Colony House', en: 'Colony House' }, at: [150, -135], size: [34, 22], rot: -0.5, protected: true, talismans: 4, canon: 'high', elevated: 14,
      desc: 'Big house on the hill, run by Donna. Residents share most of their belongings. Outside the sheriff\'s authority.' },
    { id: 'bottletree', kind: 'landmark', name: { nl: 'Flessenboom', en: 'Bottle tree' }, at: [-118, 92], canon: 'med', desc: 'Where Victor plays his violin among hanging bottles.' },
    { id: 'lighthouse', kind: 'lighthouse', levels: [3.4, 3.1, 3.1, 3.1, 2.8], name: { nl: 'Vuurtoren', en: 'Lighthouse' }, at: [-260, 170], size: [7, 7], rot: 0, protected: false, canon: 'med', desc: 'On the lake shore. Tabitha was pushed from it. The lamp room at the top looks over the whole valley.' },
    { id: 'radiotower', kind: 'tower', name: { nl: 'Radiotoren', en: 'Radio tower' }, at: [210, 150], canon: 'med', desc: 'Built to call for help. Something answered.' },
    { id: 'cave', kind: 'cave', name: { nl: 'Grot / tunnels', en: 'Caves / tunnels' }, at: [-130, -170], canon: 'high', desc: 'Where the creatures sleep by day.' },
    { id: 'cemetery', kind: 'graves', name: { nl: 'Begraafplaats', en: 'Cemetery' }, at: [-110, -110], canon: 'med', desc: 'Graves of the town.' },
    { id: 'rv', kind: 'landmark', name: { nl: 'Camper van de Matthews', en: "Matthews' RV" }, at: [-14, -820], canon: 'med', desc: 'The family\'s RV, abandoned beside the arrival road. Doors open, belongings scattered.' },
    { id: 'cabin', kind: 'cabin', name: { nl: 'Jagershut', en: "Hunters' cabin" }, at: [930, -470], size: [6, 5], rot: 0.4, protected: false, canon: 'low', desc: 'A cabin deep in the woods. No talisman.' },
    { id: 'ruinedchurch', kind: 'landmark', name: { nl: 'Kerkruine', en: 'Ruined church' }, at: [-720, -520], canon: 'low', desc: 'Roofless stone walls. A rotted cross. Victor says there used to be a church. In 1864.' },
    { id: 'altars', kind: 'landmark', name: { nl: 'Stenen altaren', en: 'Stone altars' }, at: [1180, 310], canon: 'med', desc: 'Seven altars in a ring, where the old inhabitants offered their children.' },
    { id: 'mine', kind: 'cave', name: { nl: 'Verlaten mijn', en: 'Abandoned mine' }, at: [-1100, 430], canon: 'low', desc: 'A mine entrance sealed with rusted bars that have been bent outward from the inside.' },
    { id: 'barn', kind: 'barn', name: { nl: 'Schuur', en: 'Barn' }, at: [-560, 390], size: [14, 10], rot: 0.9, protected: false, canon: 'low', desc: 'A big barn with a collapsed loft. No talisman.' },
    { id: 'watertower', kind: 'landmark', name: { nl: 'Watertoren', en: 'Water tower' }, at: [720, 640], canon: 'low', desc: 'An old water tower. The ladder starts three metres above the ground.' },
    { id: 'invertedtree', kind: 'landmark', name: { nl: 'Omgekeerde boom', en: 'Inverted tree' }, at: [330, -310], canon: 'low', hidden: true,
      desc: 'Not in the series as such; Part of this campaign\'s hidden puzzle. Do not reveal on the map.' },
  ],
  // vehicles that stand in the village; the keys are carried by people (keys: ids of vehicles a cast member owns)
  vehicles: [
    { id: 'car_player', label: 'Your car', owner: 'player' },
    { id: 'truck_sheriff', label: "Sheriff's truck", kind: 'pickup', color: 0x3a5a3a, at: 'sheriff', owner: 'boyd' },
    { id: 'pickup_colony', label: 'Colony pickup', kind: 'pickup', color: 0x5a3a2a, at: 'colony', owner: 'donna' },
    { id: 'car_jade', label: "Jade's car", kind: 'car', color: 0x2f4a6a, at: 'house_c', owner: 'jade' },
  ],
  lake: { at: [-300, 200], r: 120 },
  // ---- people ----
  cast: [
    { id: 'boyd', keys: ['truck_sheriff'], veteran: true, intro: 'Sheriff Boyd Stevens. You are a long way from anywhere, and it is getting late. Follow my truck and do not stop for anything. Nobody is on this road after dark.', name: 'Boyd Stevens', role: 'sheriff', armed: 'pistol', home: 'sheriff', canon: 'high', look: { skin: 0.55, shirt: [0.25, 0.3, 0.2], pants: [0.2, 0.22, 0.25], hat: [0.35, 0.28, 0.2], hair: [0.2, 0.15, 0.1] },
      traits: 'Careful, sceptical, protective. Keeps a notebook of every event. Does not send anyone out without proof. Will not be pushed.',
      day: [['sheriff', 480], ['diner', 720], ['sheriff', 780], ['patrol', 960], ['sheriff', 1020]] },
    { id: 'kenny', veteran: true, intro: 'Deputy Kenny Liu. Keep your hands where I can see them, please. Sorry. We have had bad experiences with people who just show up.', name: 'Kenny Liu', role: 'deputy', armed: 'rifle', home: 'sheriff', canon: 'high', look: { skin: 0.6, shirt: [0.3, 0.32, 0.25], pants: [0.2, 0.22, 0.25], hat: null, hair: [0.05, 0.05, 0.05] },
      traits: 'Young deputy, loyal to Boyd, armed, nervous. Suspicious of strangers who know too much.', day: [['sheriff', 480], ['patrol', 600], ['diner', 720], ['sheriff', 800]] },
    { id: 'donna', keys: ['pickup_colony'], veteran: true, intro: 'Donna Raines. You are on land I am responsible for. Do you work, or do you take?', name: 'Donna Raines', role: 'colony leader', home: 'colony', canon: 'high', look: { female: true, skin: 0.5, shirt: [0.55, 0.3, 0.3], pants: [0.2, 0.2, 0.22], hat: null, hair: [0.3, 0.2, 0.15] },
      traits: 'Runs Colony House; practical, controlling, protective of her people, offers nothing for free.', day: [['colony', 480], ['diner', 700], ['colony', 800]] },
    { id: 'jade', keys: ['car_jade'], veteran: true, intro: "I'm Jade. You came from outside? Tell me exactly how long the drive took you, and what your clock says. It matters more than you think.", name: 'Jade Herrera', role: 'scientist', home: 'house_c', canon: 'high', look: { female: true, skin: 0.45, shirt: [0.3, 0.45, 0.5], pants: [0.25, 0.25, 0.28], hat: null, hair: [0.1, 0.07, 0.05] },
      traits: 'Observer, loves hypotheses and data; asks what is rule and what is intention. Keeps notes.', day: [['house_c', 480], ['cemetery', 600], ['diner', 720], ['church', 800]] },
    { id: 'tabitha', veteran: true, intro: "You are real, aren't you? I can tell. Do not go back the way you came; the road only gets longer.", timid: true, name: 'Tabitha Matthews', role: 'villager', home: 'matthews', canon: 'high', look: { female: true, skin: 0.5, shirt: [0.4, 0.45, 0.3], pants: [0.25, 0.28, 0.3], hat: null, hair: [0.35, 0.2, 0.1] },
      traits: 'Has died and returned; hears things. Gentle, haunted, can feel when the Boy in White is near.', day: [['matthews', 480], ['church', 620], ['diner', 740], ['matthews', 820]] },
    { id: 'victor', veteran: true, intro: 'You came too. They always come before the dark. Do you have a pen?', timid: true, name: 'Victor', role: 'boy', home: 'house_f', canon: 'high', look: { skin: 0.5, shirt: [0.55, 0.5, 0.35], pants: [0.25, 0.28, 0.4], hat: null, hair: [0.1, 0.08, 0.06], small: true },
      traits: 'A boy who draws. Knows more than he says. Terrified of the Man in Yellow. Plays violin at the bottle tree.', day: [['house_f', 480], ['bottletree', 600], ['diner', 740], ['house_f', 840]] },
    { id: 'sara', veteran: true, timid: true, name: 'Sara Myers', role: 'widow', home: 'house_g', canon: 'high', look: { female: true, skin: 0.45, shirt: [0.35, 0.3, 0.45], pants: [0.2, 0.2, 0.25], hat: null, hair: [0.4, 0.3, 0.2] },
      traits: 'Grieving, impulsive; has lost her husband to the woods.', day: [['house_g', 480], ['diner', 720], ['house_g', 800]] },
    { id: 'jim', veteran: true, name: 'Jim Matthews', role: 'father', home: 'matthews', canon: 'high', look: { skin: 0.5, shirt: [0.3, 0.35, 0.45], pants: [0.25, 0.25, 0.3], hat: null, hair: [0.25, 0.18, 0.1] },
      traits: 'Husband of Tabitha; will do anything for his family. (Start of campaign: you decide what has happened yet.)', day: [['matthews', 480], ['sheriff', 600], ['patrol', 700], ['matthews', 840]], optional: true },
    { id: 'julie', timid: true, veteran: true, intro: 'I am Julie. My brother Ethan wanders off. Please do not tell Dad.', name: 'Julie Matthews', role: 'teenager', home: 'matthews', canon: 'high', look: { female: true, skin: 0.5, shirt: [0.55, 0.35, 0.45], pants: [0.25, 0.28, 0.4], hat: null, hair: [0.3, 0.2, 0.12] },
      traits: 'Teenage daughter of Jim and Tabitha. Sharp, restless, protective of her little brother, hides how scared she is. Notices details and writes them down.', day: [['matthews', 480], ['diner', 720], ['church', 780], ['matthews', 840]] },
    { id: 'ethan', timid: true, veteran: true, intro: 'Are you new? I like the bottle tree. The bottles sing when it is quiet.', name: 'Ethan Matthews', role: 'boy', home: 'matthews', canon: 'high', look: { skin: 0.5, shirt: [0.3, 0.5, 0.35], pants: [0.25, 0.25, 0.3], hat: null, hair: [0.3, 0.2, 0.1], small: true },
      traits: 'Young son of Jim and Tabitha. Curious, wanders off, talks to people nobody else sees, not afraid of the Boy in White.', day: [['matthews', 480], ['bottletree', 600], ['diner', 740], ['matthews', 840]] },
    { id: 'fatima', veteran: true, keys: [], intro: 'I am Fatima. I am a doctor, or I was. Out here I am whatever is needed. Are you hurt?', name: 'Fatima Hassan', role: 'doctor', skill: 'medicine', home: 'clinic', canon: 'high', look: { female: true, skin: 0.4, shirt: [0.8, 0.8, 0.82], pants: [0.22, 0.25, 0.3], hat: null, hair: [0.08, 0.06, 0.05] },
      traits: 'Doctor who runs the clinic. Calm under pressure, honest about odds, quietly furious at how little she can do. Keeps careful records of the dead.', day: [['clinic', 480], ['diner', 720], ['clinic', 780]] },
    { id: 'kristi', veteran: true, intro: 'Kristi. Colony House, kitchen. If you are hungry, you can work for it.', name: 'Kristi Miller', role: 'cook', skill: 'cooking', home: 'colony', canon: 'high', look: { female: true, skin: 0.45, shirt: [0.65, 0.4, 0.3], pants: [0.2, 0.2, 0.25], hat: null, hair: [0.55, 0.35, 0.2] },
      traits: 'Lives and works at Colony House. Cooks for everybody, hears everything, trusts slowly, believes in Donna but has doubts she does not voice.', day: [['colony', 480], ['diner', 700], ['colony', 800]] },
    { id: 'thomas', timid: true, intro: 'I am Thomas. I deliver medical equipment. I thought I was headed to Millbrook, but my navigation died. I would turn back. About five kilometres back I saw a turn-off.', name: 'Thomas', role: 'delivery driver', home: 'diner', spawn: 'van', canon: 'low', look: { skin: 0.35, shirt: [0.5, 0.52, 0.55], pants: [0.2, 0.22, 0.3], hat: null, hair: [0.3, 0.25, 0.2] },
      traits: 'Middle-aged American delivery driver; says he carries medical equipment (a lie: he was paid $5000 to deliver a sealed wooden crate he may not open). Wedding ring, dried blood on his right sleeve. Scared, evasive.', day: [['diner', 480]] },
  ],
  // ---- hidden truth (GM only; never shown to the player directly) ----
  hiddenTruth: `The town is an engineered environment kept by an unseen operator. The 'creatures' are reconstructions of the previous inhabitants who sacrificed children for immortality; they only come at night.
The Man in Yellow can take other forms, e.g. a girl in white. Talismans are access/permission keys, not magic. The way out is not where you entered; it is under the inverted tree (a hatch with nine dials, a melody with eight notes; the ninth never sings).
Beneath is a control room with terminals: OBSERVER / CARETAKER / ARCHITECT, switches ACCESS / OBSERVATION / RESET. The fixed puzzle never changes because the player guesses it. Characters have their own interests, can lie and refuse. Time passes; mistakes have consequences; the player can really lose.`,
  // ---- what the residents know. They are VETERANS; the player is a newcomer. ----
  veteranKnowledge: `The residents have survived here for a very long time (hundreds of nights; they stopped counting). They are veterans, the player is a newcomer. What they know from experience: the creatures come out at dusk and go back into the caves under the town by dawn; they cannot pass an intact talisman; bullets do not stop them (so nobody shoots at them; Boyd and Kenny keep their guns for people); they mimic the voices of the missing, so nobody ever answers a voice at the door; they push open any unprotected door; light does not scare them; the first hour after sunset and the last before dawn are the worst; houses are chosen carefully each night; talismans are checked every day and wear thin when many creatures stand at one door; nobody goes outside at night; the roads loop; the Colony House has its own rules; the cave is their nest and nobody goes down there; the Man in Yellow and the girl in white are not to be trusted. They treat a newcomer as ignorant, give hard-won rules, and are sometimes impatient about it.`,
  // ---- game rules ----
  rules: {
    night: 'From sunset to sunrise creatures walk (never run) from the woods. They cannot pass a talisman-protected doorway. Anyone outside at night is killed.',
    creature: { speed: 1.5, sightRange: 90, killRadius: 1.2, count: 22, spawnDelayMin: 10 },
    talisman: { maxHealth: 100, decayPerMinNearCreature: 0.05 },
  },
  // ---- story spine: beats the director may fire when the conditions hold ----
  beats: [
    { id: 'arrive', when: 'start', text: 'You drive alone through forest. Your navigation died twenty minutes ago; the radio gives only static. After a bend you brake: a huge fallen tree blocks the road. Black crows circle. You recognise the situation immediately.' },
    { id: 'van', when: 'after:arrive+25s', text: 'In the mirror a white delivery van approaches and stops thirty metres behind you. A middle-aged man gets out and walks to your window.' },
    { id: 'turnback', when: 'flag:turned', text: 'You turn the car around. The road is empty and silent.' },
    { id: 'town', when: 'enter:town', text: 'A small town. A diner, a post office, a sheriff\'s station. Unmistakably the town from the series.' },
    { id: 'loop', when: 'flag:looped', text: 'You drive out of town and, minutes later, you drive in again from the same side. The roads loop.' },
    { id: 'dusk', when: 'time:sunset-60', text: 'An hour of daylight left. Boyd tells everyone to get inside.' },
    { id: 'sunset', when: 'time:sunset', text: 'The light drops. Figures appear between the trees.' },
  ],
  start: { player: { name: 'You', hp: 100 }, items: ['phone (38%)', 'car keys'], car: { fuel: 0.62 } },
};

export default pack;
