// Sound captions (#61). The audio events are published as the window event 'from:sound' { name, x, z, power? } (x/z in world metres, absent = on top of the player).
// engine/audio.js stays untouched: this module wraps the public methods of g.audio (growl, knock, creak, doorShut, gun, ...) so every game sound that matters
// also dispatches 'from:sound'. Anyone else (the audio module, tests) may dispatch the same event; the captions listen to the window event only.
import { esc } from './ux2_util.js';

// method -> [event name, EN caption, NL caption, arg parser]
const pos = a => Array.isArray(a) ? [a[0], a[1]] : a && typeof a.x === 'number' ? [a.x, a.z] : null;
const xz = (x, z) => typeof x === 'number' && typeof z === 'number' ? [x, z] : null;
export const SOUNDS = {
  growl: ['creature_growl', 'creature growl', 'wezen gromt', a => pos(a[0])], screech: ['creature_screech', 'creature screech', 'wezen krijst', a => pos(a[0])], whisper: ['whisper', 'whispering', 'gefluister', a => pos(a[0])],
  mimic: ['mimic', 'a voice outside imitates someone', 'een stem buiten bootst iemand na', a => xz(a[0], a[1])], knock: ['knock', 'knocking at a door', 'er wordt op een deur geklopt', a => xz(a[0], a[1])],
  creak: ['door_creak', 'door creaks', 'deur kraakt', a => xz(a[0], a[1])], doorShut: ['door_slam', 'door slams', 'deur valt dicht', a => xz(a[0], a[1])], gun: ['gunshot', 'gunshot', 'schot', a => xz(a[0], a[1])],
  crash: ['crash', 'crash', 'botsing', a => pos(a[0])], horn: ['horn', 'car horn', 'claxon', () => null], squeal: ['tyres', 'tyres squeal', 'banden piepen', () => null], carDoor: ['car_door', 'car door', 'autodeur', () => null],
  thunder: ['thunder', 'thunder rolls', 'donder rolt', () => null], radio: ['radio', 'radio static', 'radioruis', () => null], voice: ['voice', 'a voice, not quite human', 'een stem, niet helemaal menselijk', () => null],
  bell: ['bell', 'a bell tolls', 'een klok luidt', () => null], dawnBell: ['dawn', 'the dawn bell', 'de ochtendklok', () => null], death: ['death', 'a death cry', 'een doodskreet', a => pos(a[0])], grunt: ['grunt', 'someone grunts in pain', 'iemand kreunt van pijn', a => pos(a[1])],
  punch: ['punch', 'a punch lands', 'een klap', a => pos(a[0])], kick: ['kick', 'a kick', 'een schop', a => pos(a[0])],
};
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const DIRW = { en: ['ahead', 'right ahead', 'right', 'right behind', 'behind', 'left behind', 'left', 'left ahead'], nl: ['voor', 'rechtsvoor', 'rechts', 'rechtsachter', 'achter', 'linksachter', 'links', 'linksvoor'] };

export function initSound(g, X) {
  const box = document.createElement('div'); box.id = 'ux2caps'; box.setAttribute('aria-hidden', 'true'); X.root.appendChild(box);
  const last = {}, S = () => window.__settings || {}; let engineOn = false;
  const emit = (name, p, power) => { try { window.dispatchEvent(new CustomEvent('from:sound', { detail: { name, x: p ? p[0] : undefined, z: p ? p[1] : undefined, power } })); } catch { /* */ } };
  const wrapAudio = () => { const A = g.audio; if (!A || A.__ux2wrapped) return; A.__ux2wrapped = true;
    for (const [m, [name, , , parse]] of Object.entries(SOUNDS)) { if (typeof A[m] !== 'function') continue; const o = A[m].bind(A); A[m] = (...a) => { let p = null; try { p = parse(a); } catch { /* */ } emit(name, p, typeof a[1] === 'number' ? a[1] : undefined); return o(...a); }; } };
  wrapAudio();
  // the car engine is a continuous sound: caption it when it starts or when you floor it
  X.tickSound = dt => { void dt; if (!g.audio) return; const on = g.inCar && g.state === 'play' && !g.paused; if (on && !engineOn) { engineOn = true; emit('engine', null); } if (!on) engineOn = false; else if (Math.abs(g.car.v) > 14 && !last._rev) { emit('engine_rev', null); last._rev = 1; setTimeout(() => { last._rev = 0; }, 9000); } };

  const CAP = { engine: ['engine starts', 'motor start'], engine_rev: ['engine roars', 'motor brult'] };
  for (const [, [name, en, nl]] of Object.entries(SOUNDS)) CAP[name] = [en, nl];
  window.addEventListener('from:sound', e => {
    const d = e.detail || {}; if (!S().soundCaptions || g.state !== 'play' || !d.name) return; const now = performance.now();
    if (last[d.name] && now - last[d.name] < 1400) return; last[d.name] = now;
    const cap = CAP[d.name]; const text = cap ? cap[g.lang === 'nl' ? 1 : 0] : d.name.replace(/_/g, ' ');
    let arrow = '', where = '', dist = null;
    if (typeof d.x === 'number' && typeof d.z === 'number') {
      const P = g.inCar ? g.car : g.player, dx = d.x - P.x, dz = d.z - P.z; dist = Math.hypot(dx, dz);
      if (dist > 2) { const yaw = g.camYaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), ang = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz); const i = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8; arrow = ARROWS[i]; where = DIRW[g.lang === 'nl' ? 'nl' : 'en'][i]; }
    }
    if (dist != null && dist > 120) return;   // too far to matter
    const el = document.createElement('div'); el.className = 'cap'; el.innerHTML = `${arrow ? `<i class="ar" aria-hidden="true">${arrow}</i>` : ''}<span>[${esc(text)}${where ? ' · ' + esc(where) : ''}${dist != null && dist > 40 ? (g.lang === 'nl' ? ' · ver' : ' · far') : ''}]</span>`;
    box.appendChild(el); while (box.children.length > 3) box.removeChild(box.firstChild); setTimeout(() => el.remove(), 2600);
    if (S().screenReader && X.announce) X.announce(`${text}${where ? ', ' + where : ''}`, false);
  });
  return { wrapAudio, emit };
}
