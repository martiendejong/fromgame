// Settings store (window.__settings, persisted in localStorage 'from.settings') and the settings panel.
// Shape: { quality:'auto|low|medium|high|ultra', sens:0.2..3, fov:50..95, volume:{master,music,sfx,voice}(0..1), subtitles:bool,
//          lang:'en|nl', reducedMotion:bool, colorblind:bool, textScale:1|1.15|1.3, difficulty:'relaxed|normal|hard|permadeath',
//          touch:'auto|on|off', gamepad:bool, invertY:bool }
// Other agents: read window.__settings.<key> at use time (it is mutated in place) or listen to the 'from:settings' window event (detail = settings).
import { extendSettings, settingsRows } from './ux2_settings.js';
const KEY = 'from.settings';
const rm0 = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
export const DEFAULTS = { quality: 'auto', sens: 1, fov: 62, volume: { master: 1, music: 0.8, sfx: 1, voice: 1 }, subtitles: true, lang: 'en', reducedMotion: rm0, colorblind: false, textScale: 1, difficulty: 'normal', touch: 'auto', gamepad: true, invertY: false };
const clone = o => JSON.parse(JSON.stringify(o));
const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v)) ? Math.min(hi, Math.max(lo, v)) : d;

export function loadSettings() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { s = {}; }
  const S = clone(DEFAULTS), v = s.volume || {};
  Object.assign(S, { quality: ['auto', 'low', 'medium', 'high', 'ultra'].includes(s.quality) ? s.quality : S.quality, sens: num(s.sens, 0.2, 3, 1), fov: num(s.fov, 50, 95, 62), subtitles: s.subtitles !== false,
    lang: s.lang === 'nl' ? 'nl' : s.lang === 'en' ? 'en' : null, reducedMotion: typeof s.reducedMotion === 'boolean' ? s.reducedMotion : rm0, colorblind: !!s.colorblind, textScale: [1, 1.15, 1.3].includes(s.textScale) ? s.textScale : 1,
    difficulty: ['relaxed', 'normal', 'hard', 'permadeath'].includes(s.difficulty) ? s.difficulty : 'normal', touch: ['auto', 'on', 'off'].includes(s.touch) ? s.touch : 'auto', gamepad: s.gamepad !== false, invertY: !!s.invertY });
  for (const k of ['master', 'music', 'sfx', 'voice']) S.volume[k] = num(v[k], 0, 1, DEFAULTS.volume[k]);
  try { extendSettings(S, s); } catch { /* round 2 settings keep their defaults */ }
  window.__settings = S; return S;
}
export function saveSettings() { const S = window.__settings; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked */ } window.dispatchEvent(new CustomEvent('from:settings', { detail: S })); }

// push the settings into the running game (called on load and after every change)
export function applySettings(g) {
  const S = window.__settings, de = document.documentElement;
  if (S.lang) { if (g.lang !== S.lang) { g.lang = S.lang; try { localStorage.setItem('from.lang2', S.lang); } catch { /* */ } g.ui.refreshText(); } } else S.lang = g.lang;
  if (g.fx && S.quality !== g.fx.setting && !g.fx.urlForced) { try { g.fx.setQuality(S.quality); } catch (e) { console.warn(e); } } else if (g.fx) S.quality = g.fx.setting;
  de.classList.toggle('cb', S.colorblind); de.classList.toggle('rm', S.reducedMotion); de.style.setProperty('--ts', S.textScale);
  if (g.audio && g.audio.applyVolume) g.audio.applyVolume();
  if (g.camera && !g.inCar && g.state !== 'dead') { /* game.js eases the camera fov towards window.__settings.fov */ }
}

const $ = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
export function settingsPanel(g, onClose) {
  const S = window.__settings, T = g.lang === 'nl';
  const L = (en, nl) => T ? nl : en;
  const el = $(`<div class="modal upx" id="setp"><div class="panel" role="dialog" aria-label="Settings"><h2>${L('Settings', 'Instellingen')}</h2><div class="body"></div><div class="btnrow"><button class="btn pri" data-x="close">${L('Back', 'Terug')}</button></div></div></div>`);
  const body = el.querySelector('.body'); const get = p => p.split('.').reduce((o, k) => o[k], S), set = (p, v) => { const ks = p.split('.'); const l = ks.pop(); ks.reduce((o, k) => o[k], S)[l] = v; saveSettings(); applySettings(g); };
  const h = t => body.appendChild($(`<h3>${t}</h3>`));
  const slider = (label, path, lo, hi, st, fmt) => { const r = $(`<div class="rowx"><label>${label}</label><input type="range" min="${lo}" max="${hi}" step="${st}"><span class="v"></span></div>`), i = r.querySelector('input'), v = r.querySelector('.v'); i.value = get(path); v.textContent = fmt(+i.value); i.oninput = () => { v.textContent = fmt(+i.value); set(path, +i.value); }; body.appendChild(r); return i; };
  const toggle = (label, path) => { const r = $(`<div class="rowx"><label>${label}</label><span class="sw"><input type="checkbox"><i></i></span></div>`), i = r.querySelector('input'); i.checked = !!get(path); i.onchange = () => set(path, i.checked); body.appendChild(r); };
  const select = (label, path, opts, conv = x => x) => { const r = $(`<div class="rowx"><label>${label}</label><select></select></div>`), s = r.querySelector('select'); for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; s.appendChild(o); } s.value = String(get(path)); s.onchange = () => set(path, conv(s.value)); body.appendChild(r); };
  const pc = x => Math.round(x * 100) + '%';
  h(L('Graphics', 'Beeld')); select(L('Quality', 'Kwaliteit'), 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]);
  if (g.fx && g.fx.urlForced) { const q = body.querySelector('select'); q.disabled = true; q.title = L('Set by ?q= in the address', 'Ingesteld door ?q= in het adres'); }
  slider(L('Field of view', 'Beeldhoek'), 'fov', 50, 95, 1, x => x + '°');
  h(L('Controls', 'Besturing')); slider(L('Mouse / stick sensitivity', 'Muis-/stickgevoeligheid'), 'sens', 0.2, 3, 0.05, x => x.toFixed(2) + 'x'); toggle(L('Invert vertical look', 'Verticaal omkeren'), 'invertY'); toggle(L('Gamepad', 'Gamepad'), 'gamepad');
  select(L('Touch controls', 'Touchbesturing'), 'touch', [['auto', 'Auto'], ['on', L('Always on', 'Altijd aan')], ['off', L('Off', 'Uit')]]);
  h(L('Audio', 'Geluid')); for (const [k, en, nl] of [['master', 'Master', 'Algemeen'], ['music', 'Music', 'Muziek'], ['sfx', 'Effects', 'Effecten'], ['voice', 'Voices', 'Stemmen']]) slider(L(en, nl), 'volume.' + k, 0, 1, 0.01, pc);
  h(L('Language and text', 'Taal en tekst')); select(L('Language', 'Taal'), 'lang', [['en', 'English'], ['nl', 'Nederlands']]); toggle(L('Subtitles', 'Ondertitels'), 'subtitles');
  select(L('Text size', 'Tekstgrootte'), 'textScale', [['1', L('Normal', 'Normaal')], ['1.15', L('Large', 'Groot')], ['1.3', L('Larger', 'Groter')]], Number);
  h(L('Accessibility', 'Toegankelijkheid')); toggle(L('Colour-blind safe HUD', 'Kleurenblind-veilige HUD'), 'colorblind'); toggle(L('Reduced motion', 'Minder beweging'), 'reducedMotion');
  try { settingsRows({ g, body, h, slider, toggle, select, L }); } catch (e) { console.warn('ux2 settings rows', e); }
  const close = () => { el.remove(); onClose && onClose(); }; el.querySelector('[data-x=close]').onclick = close; el.addEventListener('keydown', e => { if (e.code === 'Escape') { e.stopPropagation(); close(); } }, true);
  el.close = close; setTimeout(() => el.querySelector('select,input,button')?.focus(), 30); return el;
}
