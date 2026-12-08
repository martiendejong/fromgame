// Story round 2: evidence and clue system (#11). A clue inventory (g.story.clues for the UI), relations between clues, photo clues.
// Hook for the phone camera (systems agent): window event 'from:photo' with detail { subject } (a place id, an npc id, 'creature', 'tree', 'door', ...).
// Each clue: { id, title, text, kind, day, from, links:[{to,rel}] } where links only list clues you also have.

export const CLUES = {
  grave_1864: { title: 'Grave of Eliza Marrow', kind: 'place', text: 'A gravestone reading "Eliza Marrow, 1864". The year again.', digits: '1864' },
  year_1864: { title: 'The year 1864', kind: 'testimony', text: 'People say everything here begins in 1864: the oldest stone, the chapel register, Victor\'s drawings.', digits: '1864' },
  ruin_1864: { title: 'Cross of the ruined church', kind: 'place', text: 'A rotted cross at the ruined church, carved with 1864.', digits: '1864' },
  church_register: { title: 'Chapel register', kind: 'item', text: 'The chapel register lists names from 1864. Several match people in town today.', digits: '1864' },
  symbols_talisman: { title: 'Talisman carvings', kind: 'testimony', text: 'Every talisman carries the same symbols with one line different. A serial, or a signature.' },
  melody_heard: { title: 'Eight notes', kind: 'testimony', text: 'A melody of eight notes, and then a gap where a ninth would be.' },
  melody_notes: { title: 'The melody, in order', kind: 'puzzle', text: 'The bottle tree sang it back: A, C, E, D, C, G, A, E. Then silence for the ninth.', digits: 'ACEDCGAE-' },
  ninth_silent: { title: 'The silent ninth', kind: 'testimony', text: 'The ninth note never sounds. Whoever tries to sing it gets answered from underground.' },
  ninth_bottle: { title: 'The missing ninth bottle', kind: 'place', text: 'One bottle is missing from the bottle tree. The eighth is the last that sings.' },
  children_game: { title: 'Ethan\'s hopscotch', kind: 'testimony', text: 'A rhyme with nine squares; nobody steps on the ninth.' },
  victor_drawing: { title: 'Victor\'s drawing', kind: 'item', text: 'A yellow circle and nine dark figures, one crossed out.' },
  altars_seven: { title: 'Seven altars', kind: 'place', text: 'Seven altar stones in a ring under the town. The count matters.', digits: '7' },
  three_terminals: { title: 'Three terminals', kind: 'testimony', text: 'OBSERVER, CARETAKER, ARCHITECT. Three terminals in a room under the hill.', digits: '3' },
  hatch_hint: { title: 'Hatch under the inverted tree', kind: 'testimony', text: 'A hatch with nine dials under a tree growing downward, north-east of the chapel.' },
  hatch_seen: { title: 'The hatch', kind: 'place', text: 'Under the inverted tree: a steel hatch with nine dials. Each dial turns through A to G and a blank.' },
  hatch_open: { title: 'The hatch is open', kind: 'puzzle', text: 'The melody opened it. A ladder runs down into the hum.' },
  bunker_door_heard: { title: 'Nine-dial door', kind: 'testimony', text: 'A steel door in the tunnels has nine round dials. Plenty of people tried numbers.' },
  bunker_door_seen: { title: 'Steel door with nine dials', kind: 'place', text: 'A sealed steel door in the tunnels. Nine dials, each 0 to 9, worn smooth.' },
  bunker_open: { title: 'The door opened', kind: 'puzzle', text: 'The digits opened the steel door. Behind it the hum is louder.' },
  numbers_heard: { title: 'Numbers on the radio', kind: 'radio', text: 'A calm voice read groups of nine digits.' },
  numbers_pattern: { title: 'The numbers are shifted', kind: 'testimony', text: 'The digits are shifted by the same amount every night. Someone wrote the shift down.' },
  logbook_hint: { title: 'Keeper\'s log', kind: 'testimony', text: 'The lighthouse keeper wrote the radio shift on the inside cover of the log.' },
  lighthouse_log: { title: 'Lighthouse log', kind: 'place', text: 'The keeper\'s log lists the radio shift in a margin: the number to subtract from each digit.' },
  radio_shift: { title: 'Radio shift', kind: 'puzzle', text: 'Subtract the shift from each broadcast digit and you get the door code.' },
  bunker_code: { title: 'The door code', kind: 'puzzle', text: 'Nine digits, decoded from the radio: 1 8 6 4 7 3 8 9 0.', digits: '186473890' },
  roots_point: { title: 'Roots point north-east', kind: 'place', text: 'Tree roots lean strongly north-east.' },
  hand_map: { title: 'Hand-drawn map', kind: 'item', text: 'A map shows a tree growing downward, north-east of the chapel.' },
  footprints_trees: { title: 'Footprints to the trees', kind: 'place', text: 'Bare footprints lead from a house to the treeline and do not come back.' },
  well_note: { title: 'Note from the well', kind: 'item', text: '"Eight are enough to leave. Nine are enough to stay."' },
  bell_no_rope: { title: 'The bell without a rope', kind: 'place', text: 'The chapel bell rang at dawn; it has no rope.' },
  clocks_differ: { title: 'Clocks that drift', kind: 'testimony', text: 'Jade\'s clocks drift on a nine-night cycle.' },
  tape_voice: { title: 'Tape from the camp', kind: 'item', text: 'A tape: a voice counts digits, hums eight notes and apologises for the ninth.' },
  autopsy_offer: { title: 'Autopsy', kind: 'testimony', text: 'Fatima and Jade will open a creature sample if you bring one in daylight.' },
  autopsy_1: { title: 'Autopsy: the body', kind: 'autopsy', text: 'No blood, no stomach contents. The skin sits on the muscle like a glove too large by a size.' },
  autopsy_2: { title: 'Autopsy: the mouth', kind: 'autopsy', text: 'The smile is a set muscle, not an expression. Dental work matches a missing-persons record from 1864.' },
  autopsy_3: { title: 'Autopsy: the chest', kind: 'autopsy', text: 'Where a heart would sit is a small sealed unit stamped with a serial number and a word: CARETAKER.' },
  control_observer: { title: 'OBSERVER terminal', kind: 'puzzle', text: 'The town is observed, not guarded. Everything you did is written down.' },
  control_caretaker: { title: 'CARETAKER terminal', kind: 'puzzle', text: 'Talismans are permission tokens. Creatures are previous residents, rebuilt each night.' },
  control_architect: { title: 'ARCHITECT terminal', kind: 'puzzle', text: 'The town is a managed place. Three switches: ACCESS, OBSERVATION, RESET.' },
  storm_aftermath: { title: 'Storm damage pattern', kind: 'place', text: 'The storm only broke things that were already marked. It left the talismans alone.' },
  outbreak_source: { title: 'Where the fever began', kind: 'place', text: 'The fever started at the well and spread house to house along the water line.' },
  fire_cause: { title: 'The fire started inside', kind: 'place', text: 'The burned house had its talisman removed an hour before the fire started.' },
  power_cause: { title: 'The power cut', kind: 'place', text: 'The outage began at the tower and ran down the line, one pole at a time, never faster than a walking pace.' },
  bottle_notes: { title: 'Notes at the bottle tree', kind: 'item', text: 'Notes tied among the bottles: some prayers, some written by someone who knows what you did.' },
  creature_sample: { title: 'Creature sample', kind: 'item', text: 'A scrap of a night creature, cold and dry. Fatima or Jade could open it.' },
  confessional: { title: 'The booth carries sound', kind: 'place', text: 'You can hear a confession in the chapel from the second pew. Somebody uses that.' },
  yellow_deal: { title: 'The yellow man\'s offer', kind: 'testimony', text: 'He offers a way out, a night back or a field that never fails. The price is in the small print.' },
};
// relations between clues: [a, b, relation]. A relation shows once you hold both ends.
export const RELATIONS = [
  ['grave_1864', 'year_1864', 'confirms'], ['ruin_1864', 'year_1864', 'confirms'], ['church_register', 'grave_1864', 'confirms'],
  ['melody_heard', 'melody_notes', 'explained by'], ['children_game', 'melody_heard', 'echoes'], ['tape_voice', 'melody_heard', 'echoes'], ['ninth_silent', 'melody_notes', 'completes'], ['ninth_bottle', 'ninth_silent', 'echoes'], ['well_note', 'ninth_silent', 'echoes'],
  ['melody_notes', 'hatch_seen', 'opens'], ['roots_point', 'hatch_hint', 'points to'], ['hand_map', 'hatch_hint', 'points to'], ['hatch_hint', 'hatch_seen', 'leads to'], ['hatch_seen', 'hatch_open', 'becomes'], ['victor_drawing', 'ninth_silent', 'shows'],
  ['numbers_heard', 'numbers_pattern', 'explained by'], ['numbers_pattern', 'logbook_hint', 'key in'], ['logbook_hint', 'lighthouse_log', 'leads to'], ['lighthouse_log', 'radio_shift', 'gives'], ['radio_shift', 'bunker_code', 'decodes'],
  ['bunker_door_heard', 'bunker_door_seen', 'leads to'], ['bunker_code', 'bunker_door_seen', 'opens'], ['bunker_door_seen', 'bunker_open', 'becomes'], ['year_1864', 'bunker_code', 'first four digits'], ['altars_seven', 'bunker_code', 'fifth digit'], ['three_terminals', 'bunker_code', 'sixth digit'],
  ['autopsy_2', 'year_1864', 'matches'], ['autopsy_3', 'control_caretaker', 'confirmed by'], ['control_observer', 'control_caretaker', 'pairs with'], ['control_caretaker', 'control_architect', 'unlocks'], ['symbols_talisman', 'control_caretaker', 'explained by'], ['footprints_trees', 'roots_point', 'same direction'],
  ['storm_aftermath', 'control_observer', 'consistent with'], ['power_cause', 'control_architect', 'consistent with'], ['outbreak_source', 'autopsy_1', 'compare'], ['fire_cause', 'control_caretaker', 'consistent with'],
];
const PHOTO = { creature: 'creature_photo', tree: 'roots_photo', bottletree: 'bottles_photo', invertedtree: 'hatch_photo', lighthouse: 'lighthouse_photo', radiotower: 'tower_photo', door: 'door_photo', cemetery: 'grave_photo', church: 'church_photo', altars: 'altars_photo', sealed: 'steel_photo' };
const PHOTO_TEXT = {
  creature_photo: ['Photo of a creature', 'In the photo the smile is slightly too even; the eyes catch the flash in two colours.'], roots_photo: ['Photo of roots', 'The roots in the photo all lean the same way.'], bottles_photo: ['Photo of the bottle tree', 'Eight bottles hang in a ring; one loop of wire hangs empty.'],
  hatch_photo: ['Photo of the hatch', 'Nine dials in a grid, each with letters A to G and a dash.'], lighthouse_photo: ['Photo of the lighthouse', 'The lamp is lit in the photo although it was off when you took it.'], tower_photo: ['Photo of the radio tower', 'A single cable runs from the tower to the hill, not to the town.'],
  door_photo: ['Photo of a door', 'The door and the talisman are in focus; behind it the room is a blur.'], grave_photo: ['Photo of a grave', 'The oldest stone looks newer in the picture than in person.'], church_photo: ['Photo of the chapel', 'The belfry has no rope.'], altars_photo: ['Photo of the altars', 'Seven altars, one bowl cleaner than the rest.'], steel_photo: ['Photo of the steel door', 'Nine dials, worn smooth, in a three by three grid.'],
};
const ITEM_CLUE = { "Victor's drawing": 'victor_drawing', 'Bottle note': 'well_note', 'Hand-drawn map': 'hand_map', 'Tape recorder': 'tape_voice', "Julie's notes": 'symbols_talisman', "Jade's log": 'clocks_differ', 'Creature sample': 'creature_sample' };

export function installClues(R) {
  const g = R.g, C = {
    has(id) { return !!R.s.clues[id]; },
    // add a clue by catalogue id or a dynamic one ({text,title,kind}); idempotent; announces once
    add(id, o = {}) {
      const s = R.s; if (!id || s.clues[id]) return false; const cat = CLUES[id] || {}, text = o.text || cat.text; if (!text) return false;
      s.clues[id] = { id, title: o.title || cat.title || String(id).replace(/^(gm_|ev_|photo_|secret_)/, '').replace(/_/g, ' '), text: String(text).slice(0, 240), kind: o.kind || cat.kind || 'note', day: R.day, from: o.from || null, digits: cat.digits || null };
      if (g.state === 'play') R.say('system', `Clue: ${s.clues[id].title}`); R.mem.add('clue', s.clues[id].title); R.event('clue', { id });
      if (id === 'melody_notes') C.add('ninth_silent'); if (id === 'lighthouse_log') C.add('radio_shift'); return true;
    },
    // journal data for the UI: newest first, each with links to other clues you hold
    list() {
      const s = R.s, have = s.clues, out = Object.values(have).map(c => ({ ...c, links: [] }));
      for (const [a, b, rel] of RELATIONS) { if (have[a] && have[b]) { out.find(c => c.id === a).links.push({ to: b, rel }); out.find(c => c.id === b).links.push({ to: a, rel: 'see ' + rel }); } }
      return out.sort((x, y) => y.day - x.day);
    },
    graph() { const s = R.s; return { nodes: Object.keys(s.clues), edges: RELATIONS.filter(r => s.clues[r[0]] && s.clues[r[1]]) }; },
    // 'from:photo' { subject }: the subject is a place id, an npc id, or a keyword. The clue depends on what the camera saw.
    onPhoto(d) {
      let subj = String(d.subject || '').toLowerCase().replace(/[^\w:.-]/g, '').slice(0, 40), id = PHOTO[subj];
      if (!id) { const near = Object.values(g.world.places).filter(p => p.at && !p.hidden && Math.hypot(p.at[0] - g.player.x, p.at[1] - g.player.z) < 30).sort((a, b) => Math.hypot(a.at[0] - g.player.x, a.at[1] - g.player.z) - Math.hypot(b.at[0] - g.player.x, b.at[1] - g.player.z))[0]; if (!subj && near) subj = near.id; id = PHOTO[subj]; }
      if (id && PHOTO_TEXT[id]) { const [title, text] = PHOTO_TEXT[id]; C.add(id, { title, text, kind: 'photo' }); if (id === 'hatch_photo') C.add('hatch_seen'); if (id === 'steel_photo') C.add('bunker_door_seen'); if (id === 'altars_photo') C.add('altars_seven'); return; }
      const n = R.npc(subj); if (n) { C.add('photo_' + n.id, { title: 'Photo of ' + n.name, text: `${n.name}, ${n.cast && n.cast.role}, on day ${R.day}. ${n.alive ? 'In the photo ' + (n.cast && n.cast.traits ? n.cast.traits.split('.')[0].toLowerCase() : 'they look away') + '.' : ''}`, kind: 'photo', from: n.id }); return; }
      if (subj) C.add('photo_' + subj.slice(0, 20), { title: 'Photo: ' + subj.replace(/[_:-]/g, ' ').slice(0, 24), text: `A photograph of ${subj.replace(/[_:-]/g, ' ')} taken on day ${R.day}.`, kind: 'photo' });
    },
    onMinute(m) {
      if (m % 10 !== 3) return; const s = R.s; for (const it of g.items) { const id = ITEM_CLUE[it]; if (id && !s.clues[id]) C.add(id, { from: 'item' }); }
      for (const k of ['stragglers_found']) if (g.flags[k]) { /* reserved */ }
    },
  };
  return C;
}
