// Round 2 characters: the offline text pool for village life (NL and EN, 200+ lines per language).
//  idle talk by mood / time / weather / trust (no repeats within an in-game day), NPC-to-NPC exchanges, gossip, arguments, hugs, funerals and sermons,
//  crowd shouts, emote reactions. Every line is short enough for a subtitle. No dashes as punctuation. A GM provider can replace lines: Life2.provider.
const L = (en, nl) => ({ en, nl });

// ---- idle talk: category -> { en: [], nl: [] } (the two arrays are index-aligned translations, so a line id is the same in both languages)
export const IDLE = {
  morning: L(['Morning. Still here, then.', 'Coffee first, worries second.', 'We made it through the night. Good.', 'The light is the best part of the day.', 'Slept badly. Always do.', 'Breakfast is almost ready.', 'Another day. Let us keep it quiet.'],
             ['Goedemorgen. We zijn er nog.', 'Eerst koffie, dan pas zorgen.', 'We hebben de nacht overleefd. Mooi.', 'Het licht is het beste van de dag.', 'Slecht geslapen. Altijd.', 'Het ontbijt is bijna klaar.', 'Weer een dag. Laten we het rustig houden.']),
  day: L(['Plenty to do before dark.', 'Keep an eye on the sun.', 'Food does not grow itself.', 'Walls do not mend themselves either.', 'Do not wander far from the road.', 'Good light today. Use it.', 'You look like you need a meal.'],
         ['Veel te doen voor het donker wordt.', 'Houd de zon in de gaten.', 'Eten groeit niet vanzelf.', 'Muren herstellen zichzelf ook niet.', 'Dwaal niet te ver van de weg.', 'Goed licht vandaag. Gebruik het.', 'Jij ziet eruit alsof je een maaltijd kunt gebruiken.']),
  evening: L(['It is getting late. Think about shelter.', 'The shadows grow long.', 'Check your talisman before the sun goes.', 'I do not like this hour.', 'Soon. It will be soon.', 'Go home. Please.'],
             ['Het wordt laat. Denk aan onderdak.', 'De schaduwen worden lang.', 'Controleer je talisman voor de zon weg is.', 'Ik hou niet van dit uur.', 'Straks. Het is bijna zover.', 'Ga naar huis. Alsjeblieft.']),
  night: L(['Keep your voice down.', 'Do not open the door. Not for anyone.', 'Did you hear that?', 'I stopped counting the nights.', 'Stay away from the windows.', 'It is quiet. Too quiet.', 'Morning is a long way off.'],
           ['Praat zachter.', 'Doe de deur niet open. Voor niemand.', 'Hoorde je dat?', 'Ik ben gestopt met de nachten tellen.', 'Blijf weg bij de ramen.', 'Het is stil. Te stil.', 'De ochtend is nog ver weg.']),
  rain: L(['Rain again. The roof is leaking.', 'At least the rain covers the noise.', 'Mud everywhere. My boots are ruined.', 'I like the sound of rain. It feels normal.', 'Everything smells of wet pine.', 'Put your hood up. You will catch a cold.'],
          ['Alweer regen. Het dak lekt.', 'De regen dempt tenminste het geluid.', 'Overal modder. Mijn laarzen zijn kapot.', 'Ik hou van het geluid van regen. Het voelt gewoon.', 'Alles ruikt naar natte dennen.', 'Doe je kap op. Je wordt verkouden.']),
  fog: L(['You cannot see ten metres in this.', 'Fog is bad. Sound lies in fog.', 'Stay on the road. Please.', 'It is like the forest is breathing.'],
         ['Je ziet geen tien meter in dit weer.', 'Mist is slecht. Geluid liegt in de mist.', 'Blijf op de weg. Alsjeblieft.', 'Het is alsof het bos ademt.']),
  clear: L(['Nice day, almost. If you ignore the rest.', 'The sky is so blue it hurts.', 'Sun on my face. I will take it.', 'Days like this make you forget.', 'Look at that light on the trees.'],
           ['Mooie dag, bijna. Als je de rest negeert.', 'De lucht is zo blauw dat het pijn doet.', 'Zon op mijn gezicht. Ik neem het.', 'Dagen als deze laten je vergeten.', 'Kijk eens naar dat licht op de bomen.']),
  hungry: L(['We are running low on food.', 'My stomach has been talking all day.', 'Do not eat the last of the bread.', 'Rations again. I could cry.'],
            ['We hebben bijna geen eten meer.', 'Mijn maag praat al de hele dag.', 'Eet het laatste brood niet op.', 'Alweer rantsoenen. Ik kan wel huilen.']),
  afraid: L(['I cannot stop shaking.', 'Please stay close.', 'They are watching. I know it.', 'I do not want to be alone tonight.', 'Something is wrong. I feel it.'],
            ['Ik kan niet ophouden met trillen.', 'Blijf alsjeblieft dichtbij.', 'Ze kijken. Ik weet het zeker.', 'Ik wil vannacht niet alleen zijn.', 'Er is iets mis. Ik voel het.']),
  tense: L(['Something is out there.', 'Everyone is on edge tonight.', 'I keep counting the doors.', 'Boyd looks worried. That worries me.'],
           ['Er is iets daarbuiten.', 'Iedereen is gespannen vanavond.', 'Ik blijf de deuren tellen.', 'Boyd ziet er bezorgd uit. Dat maakt mij bezorgd.']),
  happy: L(['Good to see a friendly face.', 'We are doing all right, you know.', 'I laughed today. Properly laughed.', 'Things are looking up. Do not jinx it.', 'Stay for a bit. Talk to me.'],
           ['Fijn om een vriendelijk gezicht te zien.', 'Het gaat eigenlijk best goed met ons.', 'Ik heb vandaag gelachen. Echt gelachen.', 'Het gaat de goede kant op. Roep het niet af.', 'Blijf even. Praat met me.']),
  stranger: L(['You are still new here. Learn the rules quickly.', 'Who sent you? Nobody sends anyone here.', 'You ask a lot of questions.', 'Welcome. If that is the word.'],
              ['Je bent hier nog nieuw. Leer de regels snel.', 'Wie heeft jou gestuurd? Niemand wordt hierheen gestuurd.', 'Je stelt veel vragen.', 'Welkom. Als dat het woord is.']),
  friend: L(['You always know when to turn up.', 'I saved you a seat.', 'You are one of us now.', 'Tell me if you need anything. I mean it.', 'It is easier with you around.'],
            ['Jij komt altijd op het juiste moment.', 'Ik heb een plek voor je vrijgehouden.', 'Je hoort nu bij ons.', 'Zeg het als je iets nodig hebt. Echt waar.', 'Het is makkelijker met jou erbij.']),
  distrust: L(['I am watching you.', 'Keep your distance.', 'I have not forgotten.', 'Do not look at me like that.'],
              ['Ik houd je in de gaten.', 'Houd afstand.', 'Ik ben het niet vergeten.', 'Kijk me niet zo aan.']),
  work: L(['Hands full today.', 'If you want to help, ask Donna.', 'Hand me that board, will you?', 'One more row and I am done.', 'Good work is good medicine.'],
          ['Handen vol vandaag.', 'Als je wilt helpen, vraag Donna.', 'Geef me die plank eens.', 'Nog een rij en ik ben klaar.', 'Goed werk is goede medicijn.']),
  child: L(['Do you want to see my drawing?', 'I am not scared. Much.', 'Can we play after dinner?', 'The yellow man is not real. Right?', 'Look, I found a shiny stone!'],
           ['Wil je mijn tekening zien?', 'Ik ben niet bang. Niet echt.', 'Mogen we na het eten spelen?', 'De man in het geel bestaat niet. Toch?', 'Kijk, ik heb een glimmend steentje gevonden!']),
  church: L(['Peace be with you.', 'I came to sit with the quiet.', 'Say a prayer for the ones we lost.'],
            ['Vrede zij met je.', 'Ik kwam hier voor de stilte.', 'Zeg een gebed voor degenen die we verloren.']),
};

// ---- NPC to NPC exchanges: [first speaker, second, (first again)] with {a} {b} for names
export const CHAT = {
  weather: L([['Think it will rain?', 'Smells like it.', 'Then the washing stays inside.'], ['Beautiful morning.', 'Do not trust it.', 'I never do.']],
             [['Denk je dat het gaat regenen?', 'Het ruikt ernaar.', 'Dan blijft de was binnen.'], ['Mooie ochtend.', 'Vertrouw het niet.', 'Dat doe ik nooit.']]),
  food: L([['Did you eat?', 'Half a potato and some hope.', 'Come by the diner. Kristi saved soup.'], ['Is there bread left?', 'One loaf. Share it.', 'You are a saint.']],
          [['Heb je gegeten?', 'Een halve aardappel en wat hoop.', 'Kom naar het diner. Kristi heeft soep bewaard.'], ['Is er nog brood?', 'Eén brood. Deel het.', 'Je bent een heilige.']]),
  work: L([['Is the fence done?', 'Nearly. I ran out of nails.', 'I will find you some.'], ['Need a hand with that?', 'Always.', 'Then lift on three.']],
          [['Is het hek af?', 'Bijna. Mijn spijkers zijn op.', 'Ik zoek er wel een paar.'], ['Hulp nodig daarmee?', 'Altijd.', 'Dan tillen we op drie.']]),
  night: L([['Dusk soon. Lock up early?', 'Always. Check the talisman.', 'I did. Twice.'], ['Heard anything last night?', 'Singing. Far away.', 'Do not talk about it.']],
           [['Straks schemer. Vroeg afsluiten?', 'Altijd. Controleer het talisman.', 'Heb ik gedaan. Twee keer.'], ['Iets gehoord vannacht?', 'Gezang. Ver weg.', 'Praat er niet over.']]),
  kids: L([['Where are the children?', 'Playing by the chapel.', 'Keep them close to the road.']],
          [['Waar zijn de kinderen?', 'Aan het spelen bij de kapel.', 'Houd ze dicht bij de weg.']]),
  stranger: L([['Have you talked to the new one?', 'A little. Seems decent.', 'Seems is not enough.'], ['What do you make of {p}?', 'Hard to say yet.', 'Give it a few nights.']],
              [['Heb je met de nieuwe gesproken?', 'Een beetje. Lijkt fatsoenlijk.', 'Lijkt is niet genoeg.'], ['Wat vind je van {p}?', 'Moeilijk te zeggen.', 'Geef het een paar nachten.']]),
  memory: L([['Do you remember before?', 'Not really. Bits.', 'I remember the smell of coffee in a normal kitchen.']],
            [['Weet je nog hoe het ervoor was?', 'Niet echt. Flarden.', 'Ik herinner me de geur van koffie in een gewone keuken.']]),
};
// gossip: said by the teller, then the listener reacts. kind picks the effect (see life2_social.js)
export const GOSSIP = {
  violence: L(['Did you hear? {p} hurt somebody.', 'I heard shots near the road. {p} again.', 'They say {p} cannot be trusted.'], ['Heb je het gehoord? {p} heeft iemand pijn gedaan.', 'Ik hoorde schoten bij de weg. Weer {p}.', 'Ze zeggen dat {p} niet te vertrouwen is.']),
  help: L(['{p} helped me carry water. Quiet type, but decent.', '{p} fixed the door for {a}. Did not ask for anything.', 'I trust {p} a little more every day.'], ['{p} hielp me water dragen. Stil type, maar fatsoenlijk.', '{p} heeft de deur van {a} gemaakt. Vroeg nergens om.', 'Ik vertrouw {p} elke dag een beetje meer.']),
  death: L(['{d} is gone. Hard to believe.', 'We lost {d}. The chapel will be full.', 'I keep expecting {d} to walk in.'], ['{d} is weg. Moeilijk te geloven.', 'We zijn {d} kwijt. De kapel zit vol.', 'Ik verwacht steeds dat {d} binnenloopt.']),
  creature: L(['Somebody saw one near the fence in daylight.', 'They are getting bolder, I swear.', 'Boyd says they tested the doors again.'], ['Iemand zag er een bij het hek, overdag.', 'Ze worden brutaler, echt waar.', 'Boyd zegt dat ze de deuren weer testten.']),
  romance: L(['Have you noticed {a} and {b}?', 'I saw {a} and {b} walking together. Again.', '{a} smiles more since {b} arrived.'], ['Heb je {a} en {b} gezien?', 'Ik zag {a} en {b} samen lopen. Alweer.', '{a} lacht meer sinds {b} er is.']),
};
export const GOSSIP_REPLY = {
  agree: L(['I thought so too.', 'That fits.', 'Mm. I will remember that.'], ['Dat dacht ik ook.', 'Dat klopt wel.', 'Mm. Dat onthoud ik.']),
  doubt: L(['People talk too much.', 'I want to see it myself.', 'Do not spread that.'], ['Mensen praten te veel.', 'Dat wil ik zelf zien.', 'Verspreid dat niet.']),
};
export const ARGUE = L([['That was my turn!', 'It was not and you know it.', 'Do not walk away from me!'], ['You promised.', 'I promised nothing.', 'Fine. Be like that.'], ['Who is {c} to you, anyway?', 'Nobody. Stop it.', 'I saw how you looked at them.']],
                      [['Dat was mijn beurt!', 'Niet waar en dat weet je.', 'Loop niet bij me weg!'], ['Je had het beloofd.', 'Ik heb niets beloofd.', 'Prima. Doe maar zo.'], ['Wie is {c} eigenlijk voor jou?', 'Niemand. Hou op.', 'Ik zag hoe je naar ze keek.']]);
export const MAKEUP = L(['I am sorry.', 'Me too. Come here.', 'No more shouting.'], ['Het spijt me.', 'Mij ook. Kom hier.', 'Niet meer schreeuwen.']);
export const HUG = L(['There you are.', 'Missed you.', 'Do not let go yet.'], ['Daar ben je.', 'Ik miste je.', 'Laat nog niet los.']);
export const JEALOUS = L(['{b} has been spending a lot of time with {c}.', 'I am not jealous. I am just noticing.'], ['{b} brengt veel tijd door met {c}.', 'Ik ben niet jaloers. Ik merk het alleen op.']);

// ---- funerals and sermons (the preacher speaks, the congregation answers)
export const SERMON = L(['We gather to remember {d}.', '{d} was one of us. That is enough.', 'The night took {d}, but not our memory.', 'Let us bow our heads.', 'Rest now. We keep the watch.'], ['We komen samen om {d} te herdenken.', '{d} was een van ons. Dat is genoeg.', 'De nacht nam {d}, maar niet onze herinnering.', 'Laten we het hoofd buigen.', 'Rust nu. Wij houden de wacht.']);
export const SUNDAY = L(['Brothers and sisters, we are still here.', 'Be kind to each other. It is all we have.', 'Light a candle for the ones outside.', 'Hold on to the small things.', 'Amen.'], ['Broeders en zusters, we zijn er nog.', 'Wees goed voor elkaar. Meer hebben we niet.', 'Steek een kaars aan voor wie buiten zijn.', 'Houd vast aan de kleine dingen.', 'Amen.']);
export const MOURN = L(['Rest well.', 'I will miss you.', 'It should have been me.', 'Amen.'], ['Rust zacht.', 'Ik ga je missen.', 'Ik had het moeten zijn.', 'Amen.']);

// ---- crowd shouts (index-aligned)
export const SHOUT = {
  gunshot: L(['Gunshot!', 'Get down!', 'Run!', 'Who is shooting?!'], ['Een schot!', 'Naar beneden!', 'Rennen!', 'Wie schiet daar?!']),
  creature: L(['Look! There!', 'One of them!', 'Get inside!', 'In the trees!'], ['Kijk! Daar!', 'Eentje van hen!', 'Naar binnen!', 'In de bomen!']),
  shout: L(['What was that?', 'Who is screaming?', 'Quiet!'], ['Wat was dat?', 'Wie schreeuwt daar?', 'Stil!']),
  calm: L(['It is over. Breathe.', 'Everyone all right?', 'Back to what you were doing.'], ['Het is voorbij. Adem.', 'Is iedereen oké?', 'Ga maar verder met wat je deed.']),
};
// ---- queue at the diner and routines
export const ROUTINE = {
  queue: L(['Is it my turn?', 'Smells good today.', 'Please, a little soup.', 'The line moves slowly.'], ['Ben ik aan de beurt?', 'Het ruikt lekker vandaag.', 'Een beetje soep, alsjeblieft.', 'De rij schiet niet op.']),
  cook: L(['Careful, hot!', 'A pinch of salt, no more.', 'Stew again.'], ['Voorzichtig, heet!', 'Een snuf zout, meer niet.', 'Alweer stoofpot.']),
  pray: L(['Please keep us safe.', 'Give me strength.'], ['Hoed ons alsjeblieft.', 'Geef me kracht.']),
  notice: L(['Rota changed again.', 'Nobody signed for the night watch.'], ['Het rooster is weer veranderd.', 'Niemand heeft zich voor de nachtwacht opgegeven.']),
  wash: L(['Cold water. Good for the nerves.'], ['Koud water. Goed voor de zenuwen.']),
  sleep: L(['Goodnight.', 'Sleep tight.'], ['Welterusten.', 'Slaap lekker.']),
};
// ---- emote reactions
export const REACT = {
  wave: L(['Hello!', 'Hi there.', 'Good to see you.'], ['Hoi!', 'Hallo daar.', 'Fijn je te zien.']),
  nod: L(['Mm.', 'Right.', 'Understood.'], ['Mm.', 'Juist.', 'Begrepen.']),
  point: L(['What is it? Over there?', 'I see it.', 'What did you see?'], ['Wat is het? Daar?', 'Ik zie het.', 'Wat zag je?']),
  beckon: L(['Coming.', 'What is it?', 'One moment.'], ['Ik kom.', 'Wat is er?', 'Een momentje.']),
  hug: L(['Oh. Thank you.', 'I needed that.', 'Careful, you will make me cry.'], ['Oh. Dank je.', 'Dat had ik nodig.', 'Pas op, straks ga ik huilen.']),
  hugBad: L(['Personal space, please.', 'Do I know you?', 'Not now.'], ['Houd wat afstand, alsjeblieft.', 'Ken ik jou?', 'Nu niet.']),
  sit: L(['Make yourself comfortable.', 'Rest a while.'], ['Maak het je gemakkelijk.', 'Rust even uit.']),
};
// ---- Colony House rules (earn your bed) as the notice text
export const RULES = L(['COLONY HOUSE RULES', '1. Nobody sleeps here for free: work a shift or earn your bed.', '2. Nobody outside at dusk.', '3. Talismans are checked by Boyd. Do not touch them.', '4. Share the food. Take what you need, not more.', '5. Quiet after dark.'],
                      ['HUISREGELS COLONY HOUSE', '1. Niemand slaapt hier gratis: werk een dienst of verdien je bed.', '2. Niemand buiten bij schemering.', '3. Boyd controleert de talismans. Blijf eraf.', '4. Deel het eten. Neem wat je nodig hebt, niet meer.', '5. Stil na zonsondergang.']);
// ---- Victor's drawings: caption per drawing (readable)
export const DRAWINGS = [
  L('A tall figure in a yellow coat, smiling. Under it, in crayon: "he waits at the bend".', 'Een lange figuur in een gele jas, glimlachend. Eronder, in krijt: "hij wacht bij de bocht".'),
  L('A house with a round sun on the door. Nine circles around it. "Do not count them twice".', 'Een huis met een ronde zon op de deur. Negen cirkels eromheen. "Tel ze niet twee keer".'),
  L('A girl in white holding a bottle. The bottle sings, said the note.', 'Een meisje in het wit met een fles. De fles zingt, stond er bij.'),
  L('A family of stick figures. One is crossed out in red crayon.', 'Een gezin van stokfiguren. Eentje is met rode krijt doorgestreept.'),
  L('A tree with bottles hanging from it. A violin underneath. "Music keeps them away?"', 'Een boom met flessen eraan. Een viool eronder. "Muziek houdt ze weg?"'),
  L('The whole town from above, every door marked with a star. One door is open.', 'De hele stad van boven, elke deur met een ster. Eén deur staat open.'),
];
// ---- helpers
const total = o => Object.values(o).reduce((s, v) => s + (Array.isArray(v.en) ? v.en.reduce((q, x) => q + (Array.isArray(x) ? x.length : 1), 0) : 0), 0);
export const poolSize = lang => {   // number of distinct spoken lines per language (used by the test)
  let n = 0; const add = o => { if (!o) return; if (typeof o === 'string') n++; else if (Array.isArray(o)) o.forEach(add); else if (o.en) add(o[lang]); else Object.values(o).forEach(add); };
  [IDLE, CHAT, GOSSIP, GOSSIP_REPLY, ARGUE, MAKEUP, HUG, JEALOUS, SERMON, SUNDAY, MOURN, SHOUT, ROUTINE, REACT].forEach(add); return n;
};
const used = new Map();   // day -> Set of line keys already said that day
const lc = g => (g && g.lang) === 'nl' ? 'nl' : 'en';
export const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
// pick an index of a category that was not used today (no repeats within a day; when everything is used, the pool resets for that category)
export function pickFresh(g, key, count, rnd = Math.random) {
  const day = g && g.clock ? g.clock.day : 0; let set = used.get(day); if (!set) { used.clear(); set = new Set(); used.set(day, set); }
  const free = []; for (let i = 0; i < count; i++) if (!set.has(key + ':' + i)) free.push(i);
  if (!free.length) { for (let i = 0; i < count; i++) set.delete(key + ':' + i); for (let i = 0; i < count; i++) free.push(i); }
  const i = free[Math.floor(rnd() * free.length)]; set.add(key + ':' + i); return i;
}
export const resetUsed = () => used.clear();
// context for idle talk: tags in priority with weights
export function idleTags(g, n) {
  const m = g.clock.min, c = g.pack.clock, tags = [], t = n.trust || 0;
  if (n.afraid || n.mood === 'afraid' || (n.fear || 0) > 3) tags.push(['afraid', 3]);
  if ((g.tension || 0) > 0.55) tags.push(['tense', 2]);
  const wt = g.weather && g.weather.type; if (wt === 'rain') tags.push(['rain', 2.5]); else if (wt === 'fog') tags.push(['fog', 2.5]); else if (!g.isNight() && (g.weather ? g.weather.type === 'clear' : true)) tags.push(['clear', 1]);
  if (g.flags && g.flags.hunger) tags.push(['hungry', 2]);
  if (g.isNight()) tags.push(['night', 3]); else if (m >= c.sunset - 70) tags.push(['evening', 3]); else if (m < c.sunrise + 150) tags.push(['morning', 2]); else tags.push(['day', 1.5]);
  if (n.cast && (n.cast.look && n.cast.look.small || /boy|child/.test(n.cast.role || ''))) tags.push(['child', 3]);
  if (n.job) tags.push(['work', 1.5]);
  if (t >= 2) tags.push(['friend', 2]); else if (t <= -1.5) tags.push(['distrust', 2.5]); else if (!(g.flags && g.flags['met_' + n.id])) tags.push(['stranger', 1.2]); else tags.push(['happy', 0.6]);
  if (g.world && g.world.placeAt(n.x, n.z) && (g.world.placeAt(n.x, n.z).kind === 'church')) tags.push(['church', 4]);
  return tags;
}
export function idleLine(g, n, rnd = Math.random) {
  const tags = idleTags(g, n); let tot = 0; for (const [, w] of tags) tot += w; let x = rnd() * tot, cat = tags[0][0]; for (const [k, w] of tags) { x -= w; if (x <= 0) { cat = k; break; } }
  const pool = IDLE[cat], lang = lc(g), i = pickFresh(g, 'idle:' + cat, pool.en.length, rnd); return { cat, i, text: pool[lang][i] };
}
export const T = { IDLE, CHAT, GOSSIP, GOSSIP_REPLY, ARGUE, MAKEUP, HUG, JEALOUS, SERMON, SUNDAY, MOURN, SHOUT, ROUTINE, REACT, RULES, DRAWINGS };
export const line = (g, o, i) => { const lang = lc(g), a = o[lang]; return Array.isArray(a) ? a[i ?? Math.floor(Math.random() * a.length)] : a; };
