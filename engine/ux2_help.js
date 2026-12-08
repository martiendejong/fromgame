// Help overlay (F1): context sensitive controls (on foot / in the car / talking / menus), searchable, shows the player's own key bindings.
import { esc, togglePanel } from './ux2_util.js';
import { nameOf } from './ux2_keys.js';

// [contexts, key (action id from ux2_keys or literal text), EN, NL]; contexts: foot car talk all
const H = [
  ['foot', '@fwd/@left/@back/@right', 'Walk (hold C to sneak, Space to jump)', 'Lopen (houd C voor sluipen, spatie om te springen)'],
  ['foot car talk', 'Mouse', 'Look around (click the game first to capture the mouse)', 'Rondkijken (klik eerst op het spel om de muis vast te zetten)'],
  ['foot', '@use', 'Use, take, open a door, talk to whoever is close', 'Gebruiken, pakken, deur openen, praten met wie dichtbij is'],
  ['foot', 'Hold @strengthen', 'Strengthen the talisman of the house you are in', 'Talisman van het huis waar je in staat versterken'],
  ['foot', '@putdown', 'Put a carried talisman down', 'Een gedragen talisman neerzetten'],
  ['foot', '@attack / Click', 'Attack with the equipped weapon (fists, pistol, rifle)', 'Aanvallen met het uitgeruste wapen (vuisten, pistool, geweer)'],
  ['foot', '@kick', 'Kick', 'Schoppen'], ['foot', '@w1 @w2 @w3', 'Switch weapon: fists, pistol, rifle', 'Van wapen wisselen: vuisten, pistool, geweer'],
  ['foot', '@shoot / Right mouse', 'Shoot a gun', 'Een vuurwapen afvuren'], ['foot', '@bandage', 'Use bandages (heals)', 'Verband gebruiken (genezen)'],
  ['foot', '@shout / @qshout', 'Shout (type what) / quick shout', 'Roepen (typ wat) / snel roepen'], ['foot', '@sleep', 'Sleep: indoors, in the dark, near a talisman', 'Slapen: binnen, in het donker, bij een talisman'],
  ['foot car', '@torch', 'Torch on / off', 'Zaklamp aan / uit'], ['foot', '@throw', 'Throw a stone or bottle (Shift = far)', 'Een steen of fles gooien (Shift = ver)'], ['foot', '@drop', 'Place a trap (tripwire, bell alarm)', 'Een val plaatsen (struikeldraad, belalarm)'],
  ['foot', '@menu', 'Actions menu: craft, gather, trade, repair', 'Actiemenu: maken, verzamelen, ruilen, repareren'],
  ['car', '@fwd/@back', 'Accelerate / brake and reverse', 'Gas geven / remmen en achteruit'], ['car', '@left/@right', 'Steer', 'Sturen'], ['car', '@jump + steer', 'Handbrake drift at speed', 'Handrem-drift op snelheid'],
  ['car', '@horn', 'Horn', 'Claxon'], ['car', '@lights', 'Headlights: auto / on / off', 'Koplampen: auto / aan / uit'], ['car', '@drop', 'Drop passengers off', 'Passagiers afzetten'], ['car', '@use', 'Get out (stop first) or talk to someone next to the car', 'Uitstappen (eerst stoppen) of praten met iemand naast de auto'],
  ['car', '@menu', 'Invite a passenger, ask someone to drive, trunk', 'Passagier uitnodigen, iemand laten rijden, kofferbak'],
  ['talk', 'Enter', 'Send your sentence', 'Je zin versturen'], ['talk', 'Esc', 'End the conversation', 'Gesprek beëindigen'], ['talk', 'Click a chip', 'Pick a ready made question', 'Een kant-en-klare vraag kiezen'], ['talk', 'J', 'Conversation history', 'Gespreksgeschiedenis'],
  ['all', '@map', 'Map (+ / - zoom, click to place markers)', 'Kaart (+ / - zoom, klik om markeringen te plaatsen)'], ['all', '@journal', 'Journal', 'Dagboek'], ['all', '@bag', 'Inventory', 'Rugzak'], ['all', '@nav', 'Navigate to a place', 'Navigeren naar een plek'],
  ['all', '@type', 'Type what you do (free text for the game master)', 'Typ wat je doet (vrije tekst voor de game master)'], ['all', '@camL/@camR', 'Turn the camera', 'Camera draaien'], ['all', 'Esc', 'Pause menu / close a window', 'Pauzemenu / venster sluiten'],
  ['all', 'F1', 'This help', 'Deze hulp'], ['all', 'F2', 'Key bindings', 'Toetsenbinding'], ['all', 'F10', 'Statistics', 'Statistieken'], ['all', 'F11', 'Full screen (browser)', 'Beeldvullend (browser)'],
];
export function context(g) { return g.state !== 'play' ? 'menu' : g.talking ? 'talk' : g.inCar ? 'car' : 'foot'; }

export function initHelp(g, X) {
  const S = () => window.__settings, L = (en, nl) => g.lang === 'nl' ? nl : en; let q = '', ctx = 'foot';
  const keys = spec => spec.split(/(\s*\/\s*|\s+)/).map(p => { if (/^\s*\/\s*$/.test(p)) return '<span class="dim"> / </span>'; if (/^\s+$/.test(p) || !p) return ' '; if (p === '+') return '+'; if (p[0] === '@') { const id = p.slice(1); return `<kbd class="k">${esc(nameOf(S(), id))}</kbd>`; } return /^(Hold|Click|Right|mouse|Mouse|Shift|to|a|the|steer)$/.test(p) ? esc(p) : `<kbd class="k">${esc(p)}</kbd>`; }).join('');
  const NAMES = { foot: ['On foot', 'Te voet'], car: ['In the car', 'In de auto'], talk: ['Talking', 'In gesprek'], menu: ['Menus', 'Menu\'s'], all: ['Always', 'Altijd'] };
  const render = () => {
    const cur = ctx = context(g), ql = q.trim().toLowerCase();
    const rows = H.filter(r => { const txt = (r[2] + ' ' + r[3] + ' ' + r[1].replace(/@(\w+)/g, (_, i) => nameOf(S(), i))).toLowerCase(); return ql ? txt.includes(ql) : (r[0].split(' ').includes(cur) || r[0] === 'all' || (cur === 'menu')); });
    const order = ['foot', 'car', 'talk', 'all'];
    const groups = order.map(c => [c, rows.filter(r => (ql || cur === 'menu' ? r[0].split(' ')[0] : r[0].split(' ').includes(cur) ? cur : r[0].split(' ')[0]) === c)]).filter(x => x[1].length);
    return `<div class="hsearch"><input type="search" id="hq" value="${esc(q)}" placeholder="${L('Search controls (for example: map, shoot, sleep)', 'Zoek besturing (bijvoorbeeld: kaart, schieten, slapen)')}" aria-label="${L('Search', 'Zoeken')}"></div>
      <div class="dim" style="font-size:12px;margin:6px 0">${ql ? L('Showing all matching controls', 'Alle passende toetsen') : L('Now: ', 'Nu: ') + esc(NAMES[cur][g.lang === 'nl' ? 1 : 0])}</div>
      ${groups.map(([c, rs]) => `<h3>${esc(NAMES[c][g.lang === 'nl' ? 1 : 0])}</h3><div class="hgrid">${rs.map(r => `<span class="hk">${keys(r[1])}</span><span>${esc(g.lang === 'nl' ? r[3] : r[2])}</span>`).join('')}</div>`).join('') || `<p class="dim">${L('Nothing matches.', 'Niets gevonden.')}</p>`}`;
  };
  const after = (body, m) => { const i = body.querySelector('#hq'); i.oninput = () => { q = i.value; const pos = i.selectionStart; m.ux2.render(); const n = m.querySelector('#hq'); n.focus(); n.setSelectionRange(pos, pos); }; };
  X.helpPanel = () => { q = ''; return togglePanel(g, X, 'help', { title: () => L('Help · controls', 'Hulp · besturing'), render, after, cls: 'wide' }); };
  return { rows: H };
}
