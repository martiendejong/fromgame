// Offline fallback for the game master: simple in-character replies and action keywords, so the game is playable without an LLM.
// The real depth comes from the LLM game master (server/gm.js). Keep these short and consistent with the pack's cast traits.
const has = (s, re) => re.test(s.toLowerCase());
const L = {
  nl: {
    thomas_intro: 'Ik ben Thomas. Ik bezorg medische apparatuur. Ik dacht dat ik op weg was naar Millbrook, maar mijn navigatie doet het niet meer. Ik zou omkeren. Vijf kilometer terug zag ik een afslag.',
    who: n => `Ik ben ${n.name}.`, where: 'Dit is een dorp waar je niet meer weg komt. Wie hier komt, blijft hier.', night: 'Als de zon ondergaat moet je binnen zijn, bij een talisman. Buiten overleef je de nacht niet.',
    talisman: 'De talismans houden ze buiten. Raak ze niet aan zonder reden, en zorg dat ze heel blijven.', tree: 'De boom op de weg? Daar kom je niet langs. Ik heb het geprobeerd.', tunnels: 'De wezens slapen overdag onder de grond. Niemand heeft ze durven opzoeken.',
    help: 'Blijf bij de anderen en wees voor zonsondergang binnen. Morgen praten we verder.', default: ['Hmm.', 'Dat weet ik niet.', 'Daar wil ik nu niet over praten.', 'Vraag het me morgen, bij daglicht.'],
    boyd_warn: 'Jullie moeten naar binnen. Nu. We hebben niet veel tijd meer.', boyd_night: 'Hou de deuren dicht en het licht laag. Wat je ook hoort.',
    victor: 'Praat niet met haar. Beloof haar nooit iets.', jade: 'Ik wil eerst weten wat regel is en wat bedoeling.', girl: 'Hallo. Je mag één vraag stellen.', girl2: 'Tot vanavond.',
    afraidLines: ['Blijf uit mijn buurt! Je hebt ze vermoord!', 'Alsjeblieft... doe me niets. Ik zeg niets.', 'Ga weg! Ga weg van me!'], hostileLines: ['Jij bent er geweest. Jullie allemaal.', 'Ga weg, moordenaar.', 'Boyd had gelijk over vreemden.'], wary: ['Ik weet niet wat je bent. Blijf uit mijn buurt.', 'Na wat ik gehoord heb... nee. Nu niet.'],
    shoutDefault: 'Hé! Hierzo!', shoutReply: ['"We horen je."', '"Harder. Zeg het harder."', '"Ja... kom naar buiten en praat."'], hearShout: ['"Wat is er?! Wat gebeurt er?"', '"Zachter praten!"', '"Gaat het wel?"'], pleased: ['"Je voedt ons goed."', '"Meer. Breng ons meer."', '"Jij bent niet zoals de anderen."'],
    yellow: ['"Ah. Jij bent degene die eerst het einde leest."', '"Ik vraag maar iets kleins. Alles heeft hier een prijs, zelfs de uitgang."', '"Je bent erg dapper. Het maakt niet uit, maar het is charmant."'],
    fGun: 'Kogels houden ze niet tegen. Bewaar ze voor mensen.', fVoice: 'Antwoord nooit op een stem bij de deur. Ze kopieren degenen die we kwijt zijn.', fCave: 'Overdag slapen ze onder het dorp. Daar gaat niemand heen.', fLight: 'Licht jaagt ze geen angst aan. Het laat je alleen zien waar ze staan.', fTal: 'Controleer de talismans elke dag. Als er een nacht lang veel bij een deur staan, slijt de steen.', fRules: 'Binnen voor het donker. Nooit antwoorden op een stem bij de deur. Geen kogels verspillen. De talismans heel houden. Niemand gaat in de nacht naar buiten.',
    stop: 'Hou op! Help!', scared: 'Alsjeblieft, nee! Doe niemand iets aan!', greet: ['Het wezen glimlacht. "Daar ben je."', '"We hebben op je gewacht."', '"Ren niet. We willen alleen praten."'], demand: ['"Stap uit de auto."', '"Kom naar buiten. We willen alleen praten."', '"Stap uit... of we komen naar binnen."'],
    hit1: 'Hé! Blijf van me af!', hit2: 'Zo is het genoeg. Jij bent erbij!', witness: 'Handen waar ik ze kan zien!', creature: ['Het wezen glimlacht. "Laat ons binnen. Het is koud buiten."', '"Je klinkt als iemand die ik kende."', '"Doe open. Een stukje maar."', 'Het wezen kantelt zijn hoofd. "Waarom ren je?"'], notebook: 'Het notitieboek van Boyd: data, namen, een lijst van nachten. Tabitha van de vuurtoren geduwd. Jims dood. Een regel drie keer onderstreept: ze kunnen de talismans niet over.', radio_use: 'De radio sist. Tussen de ruis door zegt een kalme stem bijna je naam.',
    noGM: '(De game master is offline. Het dorp reageert alleen met vaste regels.)', nothing: 'Er gebeurt niets bijzonders.', pray: 'Je legt je handen op de steen en concentreert je.', listen: 'Je luistert. Wind in de bomen. Verder niets.', look: 'Je kijkt rond.',
  },
  en: {
    thomas_intro: 'I\'m Thomas. I deliver medical equipment. I thought I was headed to Millbrook but my GPS died. I\'d turn back. I saw a turn-off about five kilometres back.',
    who: n => `I'm ${n.name}.`, where: 'This is a town you cannot leave. Whoever arrives, stays.', night: 'When the sun goes down you must be indoors, by a talisman. You will not survive outside.',
    talisman: 'The talismans keep them out. Do not touch them without reason, and keep them whole.', tree: 'The tree on the road? You will not get past it. I tried.', tunnels: 'They sleep underground by day. Nobody has dared to look.',
    help: 'Stay with the others and be inside before sunset. Tomorrow we talk more.', default: ['Hmm.', 'I do not know.', 'I do not want to talk about that now.', 'Ask me tomorrow, in daylight.'],
    boyd_warn: 'You need to get inside. Now. We do not have much time left.', boyd_night: 'Keep the doors shut and the lights low. Whatever you hear.',
    victor: 'Do not talk to her. Never promise her anything.', jade: 'First I want to know what is rule and what is intention.', girl: 'Hello. You may ask one question.', girl2: 'See you tonight.',
    afraidLines: ['Stay away from me! You killed them!', 'Please... do not hurt me. I will not tell anyone.', 'Get away! Get away from me!'], hostileLines: ['You are done. All of you are done.', 'Get away from me, murderer.', 'Boyd was right about strangers.'], wary: ['I do not know what you are. Keep your distance.', 'After what I heard... no. Not now.'],
    shoutDefault: 'Hey! Over here!', shoutReply: ['"We hear you."', '"Louder. Say it louder."', '"Yes... come out and talk."'], hearShout: ['"What is it?! What happened?"', '"Keep your voice down!"', '"Are you alright?"'], pleased: ['"You feed us well."', '"More. Bring us more."', '"You are not like the others."'],
    yellow: ['"Ah. You are the one who reads the ending first."', '"I only ask for a small thing. Everything has a price here, even the exit."', '"You are very brave. It does not matter, but it is charming."'],
    fGun: 'Bullets do not stop them. Save them for people.', fVoice: 'Never answer a voice at the door. They copy the ones we have lost.', fCave: 'They sleep under the town by day. Nobody goes down there.', fLight: 'Light does not scare them. It only shows you where they stand.', fTal: 'Check the talismans every day. If many of them stand at one door all night, the stone wears thin.', fRules: 'Inside before dark. Never answer a voice at the door. Do not waste bullets on them. Keep the talismans whole. Nobody goes out at night.',
    stop: 'Stop that! Somebody help!', scared: 'Please, no! Do not hurt anyone!', greet: ['It smiles. "There you are."', '"We have been waiting for you."', '"Do not run. We only want to talk."'], demand: ['"Get out of the car."', '"Come out. We just want to talk."', '"Get out... or we will come in."'],
    hit1: 'Hey! Back off!', hit2: 'That is it. You are done!', witness: 'Hands where I can see them!', creature: ['It smiles. "Let us in. It is cold out here."', '"You sound like someone I used to know."', '"Open the door. Just a little."', 'The creature tilts its head. "Why do you run?"'], notebook: "Boyd's notebook: dates, names, a list of nights. Tabitha pushed from the lighthouse. Jim's death. One line underlined three times: they cannot cross the talismans.", radio_use: 'The radio hisses. Between the static a calm voice almost says your name.',
    noGM: '(The game master is offline. The town only responds with fixed rules.)', nothing: 'Nothing in particular happens.', pray: 'You put your hands on the stone and concentrate.', listen: 'You listen. Wind in the trees. Nothing else.', look: 'You look around.',
  },
};
export function npcReply(game, npc, text) {
  const l = L[game.lang] || L.nl, s = text || '';
  if (npc.hostile && npc.id !== 'creature') { const a = npc.afraid ? l.afraidLines : l.hostileLines; return a[Math.floor(Math.random() * a.length)]; }
  if (npc.saw && npc.saw.length && npc.id !== 'creature') return l.wary[Math.floor(Math.random() * l.wary.length)];
  if (!npc.met && npc.cast && (npc.cast.intro || npc.id === 'thomas')) { npc.met = true; return npc.cast.intro || l.thomas_intro; }
  if (npc.cast && npc.cast.veteran) { if (has(s, /rules|survive|regels|overleven|how do i|hoe overleef/)) return l.fRules; if (has(s, /gun|shoot|bullet|rifle|schiet|kogel|geweer/)) return l.fGun; if (has(s, /voice|knock|stem|klop/)) return l.fVoice; if (has(s, /cave|tunnel|sleep|grot|slaap/)) return l.fCave; if (has(s, /light|lamp|torch|licht|zaklamp/)) return l.fLight; if (has(s, /talisman/)) return l.fTal; }
  if (npc.id === 'girl') return l.girl;
  if (npc.id === 'boy') return ['Do you hear them? The bottles are talking.', 'I can show you where they sleep. Come.', 'Mum says I should not talk to you. I talk to everyone.', 'The man in yellow is not as tall as he looks.'][Math.floor(Math.random() * 4)];
  if (npc.id === 'yellowman') return l.yellow[Math.floor(Math.random() * l.yellow.length)];
  if (npc.id === 'creature') return l.creature[Math.floor(Math.random() * l.creature.length)];
  if (has(s, /wie ben|who are|naam|name/)) return l.who(npc);
  if (has(s, /waar|where|dorp|town|hier/)) return l.where;
  if (has(s, /nacht|night|donker|dark|zonsondergang|sunset|wezens|creature|monster/)) return npc.id === 'boyd' ? l.boyd_night : l.night;
  if (has(s, /talisman|steen|stone/)) return l.talisman;
  if (has(s, /boom|tree|weg|road/)) return l.tree;
  if (has(s, /tunnel|grot|cave|slap|sleep/)) return l.tunnels;
  if (has(s, /help|doen|what should|wat nu|advies|advice/)) return l.help;
  if (has(s, /meisje|girl|geel|yellow|jongen|boy in/)) return npc.id === 'victor' ? l.victor : l.jade;
  return l.default[Math.floor(Math.random() * l.default.length)];
}
// free-text action while the GM is offline: returns narration text and may trigger engine actions
export function offlineAct(game, text) {
  const l = L[game.lang] || L.nl, s = text || '';
  if (has(s, /radio/)) return l.radio_use; if (has(s, /notebook|notitieboek/)) return l.notebook;
  { const m = s.toLowerCase().match(/examine the (.+?)\.?$/); if (m) { const pl = (game.lastExamine && game.lastExamine.name.en.toLowerCase() === m[1].trim() ? game.lastExamine : null) || Object.values(game.world.places).find(p => p.name && p.name.en.toLowerCase() === m[1].trim()); return pl && !pl.hidden && pl.desc ? pl.desc : l.look; } }
  if (has(s, /altar/)) return l.pray;
  if (has(s, /slaap|sleep|wacht|wait|rust|rest/)) { game.trySleep(); return null; }
  if (has(s, /bid|pray|talisman|hand/)) { const ok = game.nearTalisman(); if (ok) { game.prayAt = 1.2; return l.pray; } return l.nothing; }
  if (has(s, /luister|listen|hoor|hear/)) return l.listen;
  if (has(s, /kijk|look|zoek|search|observe|onderzoek/)) return l.look + ' ' + game.describeSurroundings();
  return l.noGM;
}
export { L as OFFLINE_TEXT };
