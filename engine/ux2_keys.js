// Key rebinding (F2). window.__settings.keys = { actionId: physicalCode } holds only the overrides.
// The input layer: a capture-phase keydown/keyup listener translates a physical key into the default code the game logic listens for
// (engine/game.js and play.js read e.code), and swallows the old physical key of a rebound action. Only trusted keyboard events are
// translated, so touch buttons and the gamepad (which synthesise the default codes) keep working.
import { $, esc, keyName, togglePanel, typing, store } from './ux2_util.js';

export const ACTIONS = [
  ['fwd', 'KeyW', 'Move forward / accelerate', 'Vooruit / gas geven'], ['back', 'KeyS', 'Move back / brake', 'Achteruit / remmen'], ['left', 'KeyA', 'Move left / steer left', 'Links / links sturen'], ['right', 'KeyD', 'Move right / steer right', 'Rechts / rechts sturen'],
  ['jump', 'Space', 'Jump / handbrake', 'Springen / handrem'], ['sneak', 'KeyC', 'Sneak', 'Sluipen'], ['use', 'KeyF', 'Use · take · talk · get in', 'Gebruiken · pakken · praten · instappen'],
  ['strengthen', 'KeyR', 'Hold: strengthen a talisman', 'Vasthouden: talisman versterken'], ['putdown', 'KeyX', 'Put a talisman down', 'Talisman neerzetten'], ['attack', 'KeyV', 'Attack', 'Aanvallen'], ['kick', 'KeyK', 'Kick', 'Schoppen'],
  ['w1', 'Digit1', 'Weapon: fists', 'Wapen: vuisten'], ['w2', 'Digit2', 'Weapon: pistol', 'Wapen: pistool'], ['w3', 'Digit3', 'Weapon: rifle', 'Wapen: geweer'], ['shoot', 'KeyG', 'Shoot', 'Schieten'], ['bandage', 'KeyB', 'Use bandages', 'Verband gebruiken'],
  ['shout', 'KeyY', 'Shout', 'Roepen'], ['qshout', 'KeyH', 'Quick shout (in the car: invite people nearby to ride along)', 'Snel roepen (in de auto: mensen uitnodigen om mee te rijden)'], ['sleep', 'KeyZ', 'Sleep', 'Slapen'], ['torch', 'KeyL', 'Torch', 'Zaklamp'], ['type', 'Enter', 'Type what you do', 'Typ wat je doet'],
  ['map', 'KeyM', 'Map', 'Kaart'], ['journal', 'Tab', 'Journal', 'Dagboek'], ['bag', 'KeyI', 'Inventory', 'Rugzak'], ['nav', 'KeyN', 'Navigate to a place', 'Navigeren naar een plek'], ['menu', 'KeyP', 'Actions menu (craft, trade...)', 'Actiemenu (maken, ruilen...)'],
  ['throw', 'KeyT', 'Throw a stone / bottle', 'Steen / fles gooien'], ['drop', 'KeyO', 'Drop off passengers / place a trap', 'Passagiers afzetten / val plaatsen'], ['horn', 'KeyU', 'Horn', 'Claxon'], ['lights', 'KeyJ', 'Headlights', 'Koplampen'],
  ['camL', 'KeyQ', 'Turn camera left', 'Camera naar links'], ['camR', 'KeyE', 'Turn camera right', 'Camera naar rechts'],
];
export const DEFAULT = Object.fromEntries(ACTIONS.map(a => [a[0], a[1]]));
// codes that belong to other systems and cannot be bound
const RESERVED = new Set(['Escape', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'Backquote', 'Comma', 'Period', 'MetaLeft', 'MetaRight', 'ContextMenu']);
const FORBID_MOD = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'CapsLock']);

export const bound = (S, id) => (S.keys && S.keys[id]) || DEFAULT[id];
export const nameOf = (S, id) => keyName(bound(S, id));
// who owns this physical code right now (other than `except`)?
export function owner(S, code, except) { for (const [id] of ACTIONS) if (id !== except && bound(S, id) === code) return id; return null; }
// apply a binding with conflict handling: returns { ok, conflict?:actionId }
export function setBinding(S, id, code, swap) {
  if (RESERVED.has(code) || FORBID_MOD.has(code)) return { ok: false, reserved: true };
  const o = owner(S, code, id);
  if (o && !swap) return { ok: false, conflict: o };
  const old = bound(S, id);
  if (o) S.keys[o] = old;                       // swap: the other action takes this one's old key
  S.keys[id] = code;
  for (const a of [id, o]) if (a && S.keys[a] === DEFAULT[a]) delete S.keys[a];
  return { ok: true, swapped: o };
}
// translation tables rebuilt from the settings: physical -> default code (for rebound actions), and default codes that are now unbound
export function tables(S) {
  const phys = {}, dead = new Set();
  for (const [id, def] of ACTIONS) { const b = bound(S, id); if (b !== def) phys[b] = def; }
  for (const [id, def] of ACTIONS) { if (bound(S, id) !== def && !(def in phys)) dead.add(def); }
  return { phys, dead };
}

export function initKeys(g, X) {
  const S = () => window.__settings; let T = tables(S()), injecting = false;
  window.addEventListener('from:settings', () => { T = tables(S()); });
  const handler = e => {
    if (injecting || !e.isTrusted || typing(e) || !S().keys || !Object.keys(S().keys).length) return;
    const to = T.phys[e.code];
    if (to) { e.stopImmediatePropagation(); e.preventDefault(); injecting = true; try { (e.target || window).dispatchEvent(new KeyboardEvent(e.type, { code: to, key: to, bubbles: true, cancelable: true, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, repeat: e.repeat })); } finally { injecting = false; } }
    else if (T.dead.has(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); }
  };
  addEventListener('keydown', handler, true); addEventListener('keyup', handler, true);

  const L = (en, nl) => g.lang === 'nl' ? nl : en;
  let listening = null, msg = '';
  const render = () => {
    const s = S(); return `<p class="dim" style="font-size:13px;margin:0 0 8px">${L('Click a key, then press the new key. Esc cancels. Conflicts are shown before anything changes.', 'Klik op een toets en druk dan op de nieuwe toets. Esc annuleert. Conflicten zie je voordat er iets verandert.')}</p>
      ${msg ? `<div class="ux2warn" role="alert">${msg}</div>` : ''}<div class="kgrid">${ACTIONS.map(([id, def, en, nl]) => { const on = s.keys[id] && s.keys[id] !== def; return `<span>${esc(L(en, nl))}</span><button class="btn kb ${listening === id ? 'listen' : ''} ${on ? 'changed' : ''}" data-id="${id}">${listening === id ? L('press a key...', 'druk een toets...') : `<kbd class="k">${esc(keyName(bound(s, id)))}</kbd>`}</button>`; }).join('')}</div>
      <div class="btnrow" style="margin-top:12px"><button class="btn" data-x="reset">${L('Reset all to default', 'Alles terugzetten')}</button></div>`;
  };
  const saveAll = () => { try { localStorage.setItem('from.settings', JSON.stringify(S())); } catch { /* */ } window.dispatchEvent(new CustomEvent('from:settings', { detail: S() })); };
  const panelEl = () => document.getElementById('ux2-keys');
  const setListening = id => { listening = id; const m = panelEl(); if (m) m.close = id ? () => { listening = null; m.close = m.ux2.realClose; m.ux2.render(); } : m.ux2.realClose; };
  const nm = a => (ACTIONS.find(x => x[0] === a) || [])[g.lang === 'nl' ? 3 : 2];
  const after = (body, m) => {
    body.querySelectorAll('.kb').forEach(b => b.onclick = () => { msg = ''; setListening(b.dataset.id); m.ux2.render(); });
    body.querySelector('[data-x=reset]').onclick = () => { S().keys = {}; msg = ''; setListening(null); saveAll(); };
    const sw = body.querySelector('[data-swap]'); if (sw) sw.onclick = () => { const [, code, act] = sw.dataset.swap.split('|'); setBinding(S(), act, code, true); msg = ''; saveAll(); };
  };
  addEventListener('keydown', e => {
    if (!listening) return; e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape') { setListening(null); panelEl() && panelEl().ux2.render(); return; }
    const id = listening, r = setBinding(S(), id, e.code, false);
    if (r.reserved) msg = L(`${keyName(e.code)} is reserved by the game and cannot be used.`, `${keyName(e.code)} is gereserveerd door het spel.`);
    else if (r.conflict) { const c = r.conflict; msg = `${esc(L(`${keyName(e.code)} is already used for "${nm(c)}".`, `${keyName(e.code)} wordt al gebruikt voor "${nm(c)}".`))} <button class="btn" data-swap="x|${e.code}|${id}">${L('Swap the two', 'Wissel de twee')}</button>`; setListening(null); }
    else { msg = ''; setListening(null); saveAll(); return; }
    panelEl() && panelEl().ux2.render();
  }, true);

  X.keysPanel = () => { listening = null; msg = ''; return togglePanel(g, X, 'keys', { title: () => L('Key bindings', 'Toetsenbinding'), render, after, cls: 'wide' }); };
  void $; void store;
  return { handler };
}
