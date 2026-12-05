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
    noGM: '(De game master is offline. Het dorp reageert alleen met vaste regels.)', nothing: 'Er gebeurt niets bijzonders.', pray: 'Je legt je handen op de steen en concentreert je.', listen: 'Je luistert. Wind in de bomen. Verder niets.', look: 'Je kijkt rond.',
  },
  en: {
    thomas_intro: 'I\'m Thomas. I deliver medical equipment. I thought I was headed to Millbrook but my GPS died. I\'d turn back. I saw a turn-off about five kilometres back.',
    who: n => `I'm ${n.name}.`, where: 'This is a town you cannot leave. Whoever arrives, stays.', night: 'When the sun goes down you must be indoors, by a talisman. You will not survive outside.',
    talisman: 'The talismans keep them out. Do not touch them without reason, and keep them whole.', tree: 'The tree on the road? You will not get past it. I tried.', tunnels: 'They sleep underground by day. Nobody has dared to look.',
    help: 'Stay with the others and be inside before sunset. Tomorrow we talk more.', default: ['Hmm.', 'I do not know.', 'I do not want to talk about that now.', 'Ask me tomorrow, in daylight.'],
    boyd_warn: 'You need to get inside. Now. We do not have much time left.', boyd_night: 'Keep the doors shut and the lights low. Whatever you hear.',
    victor: 'Do not talk to her. Never promise her anything.', jade: 'First I want to know what is rule and what is intention.', girl: 'Hello. You may ask one question.', girl2: 'See you tonight.',
    noGM: '(The game master is offline. The town only responds with fixed rules.)', nothing: 'Nothing in particular happens.', pray: 'You put your hands on the stone and concentrate.', listen: 'You listen. Wind in the trees. Nothing else.', look: 'You look around.',
  },
};
export function npcReply(game, npc, text) {
  const l = L[game.lang] || L.nl, s = text || '';
  if (npc.id === 'thomas' && !npc.met) { npc.met = true; return l.thomas_intro; }
  if (npc.id === 'girl') return l.girl;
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
  if (has(s, /slaap|sleep|wacht|wait|rust|rest/)) { game.trySleep(); return null; }
  if (has(s, /bid|pray|talisman|hand/)) { const ok = game.nearTalisman(); if (ok) { game.prayAt = 1.2; return l.pray; } return l.nothing; }
  if (has(s, /luister|listen|hoor|hear/)) return l.listen;
  if (has(s, /kijk|look|zoek|search|observe|onderzoek/)) return l.look + ' ' + game.describeSurroundings();
  return l.noGM;
}
export { L as OFFLINE_TEXT };
