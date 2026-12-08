// Round 2 settings: extra keys on window.__settings (backwards compatible: older saves just get the defaults) and the extra rows in the settings panel.
// Shape added: keys:{action:code}, minimap:bool, minimapRotate:bool, minimapSize:'s|m|l', toasts:bool, toastCats:{system,item,achievement,save,hint},
// soundCaptions:bool, highContrast:bool, outlines:bool, largePrompt:bool, dyslexia:bool, screenReader:bool, uiScale:0.8..1.4, haptics:bool, perfPreset:'auto|phone|desktop'
import { clamp } from './ux2_util.js';
export const UX2_DEFAULTS = { keys: {}, minimap: false, minimapRotate: true, minimapSize: 'm', toasts: true, toastCats: { system: true, item: true, achievement: true, save: true, hint: true },
  soundCaptions: false, highContrast: false, outlines: false, largePrompt: false, dyslexia: false, screenReader: false, uiScale: 1, haptics: true, perfPreset: 'auto' };
const CATS = Object.keys(UX2_DEFAULTS.toastCats);
const bool = (v, d) => typeof v === 'boolean' ? v : d;

export function extendSettings(S, raw) {
  const r = raw || {}, D = UX2_DEFAULTS;
  S.keys = {}; if (r.keys && typeof r.keys === 'object') for (const [a, c] of Object.entries(r.keys)) if (typeof c === 'string' && /^[A-Za-z0-9]{2,20}$/.test(a) && /^[A-Za-z0-9]{2,20}$/.test(c)) S.keys[a] = c;
  S.minimap = bool(r.minimap, D.minimap); S.minimapRotate = bool(r.minimapRotate, D.minimapRotate); S.minimapSize = ['s', 'm', 'l'].includes(r.minimapSize) ? r.minimapSize : D.minimapSize;
  S.toasts = bool(r.toasts, D.toasts); S.toastCats = {}; for (const c of CATS) S.toastCats[c] = !(r.toastCats && r.toastCats[c] === false);
  for (const k of ['soundCaptions', 'highContrast', 'outlines', 'largePrompt', 'dyslexia', 'screenReader']) S[k] = bool(r[k], D[k]);
  S.uiScale = typeof r.uiScale === 'number' && isFinite(r.uiScale) ? clamp(r.uiScale, 0.8, 1.4) : 1; S.haptics = bool(r.haptics, true); S.perfPreset = ['auto', 'phone', 'desktop'].includes(r.perfPreset) ? r.perfPreset : 'auto';
}

// classes and CSS variables on <html>; called on load and on every 'from:settings'
export function applyUx2(S) {
  const de = document.documentElement; de.classList.toggle('hc', !!S.highContrast); de.classList.toggle('ol', !!S.outlines); de.classList.toggle('lp', !!S.largePrompt); de.classList.toggle('dys', !!S.dyslexia);
  de.style.setProperty('--us', String(S.uiScale || 1));
}

// extra rows appended to the settings panel (called from ui_settings.js settingsPanel with its row helpers)
export function settingsRows(ctx) {
  const { h, slider, toggle, select, L, body, g } = ctx, S = window.__settings;
  h(L('Minimap', 'Minikaart')); toggle(L('Show minimap (corner)', 'Minikaart tonen (hoek)'), 'minimap'); toggle(L('Rotate with the camera', 'Meedraaien met de camera'), 'minimapRotate');
  select(L('Minimap size', 'Grootte minikaart'), 'minimapSize', [['s', L('Small', 'Klein')], ['m', L('Medium', 'Middel')], ['l', L('Large', 'Groot')]]);
  h(L('Notifications', 'Meldingen')); toggle(L('Pop-up notifications', 'Pop-upmeldingen'), 'toasts');
  for (const [c, en, nl] of [['system', 'System messages', 'Systeemmeldingen'], ['item', 'Items found', 'Gevonden spullen'], ['achievement', 'Achievements', 'Prestaties'], ['save', 'Saving', 'Opslaan'], ['hint', 'Hints', 'Tips']]) toggle('  ' + L(en, nl), 'toastCats.' + c);
  h(L('Accessibility +', 'Toegankelijkheid +')); toggle(L('Sound captions [growl left]', 'Geluidsondertitels [gegrom links]'), 'soundCaptions'); toggle(L('High contrast', 'Hoog contrast'), 'highContrast');
  toggle(L('Outline what you can use', 'Omlijn wat je kunt gebruiken'), 'outlines'); toggle(L('Larger prompt text', 'Grotere prompttekst'), 'largePrompt'); toggle(L('Dyslexia friendly font', 'Dyslexievriendelijk lettertype'), 'dyslexia'); toggle(L('Screen reader announcements', 'Schermlezer-meldingen'), 'screenReader');
  slider(L('Interface scale', 'Interfaceschaal'), 'uiScale', 0.8, 1.4, 0.05, x => Math.round(x * 100) + '%');
  h(L('Devices', 'Apparaat')); toggle(L('Vibration on hit (phones)', 'Trilling bij een klap (telefoon)'), 'haptics'); select(L('Performance preset', 'Prestatieprofiel'), 'perfPreset', [['auto', 'Auto'], ['phone', L('Phone (light)', 'Telefoon (licht)')], ['desktop', L('Desktop', 'Desktop')]]);
  h(L('Keys', 'Toetsen')); const r = document.createElement('div'); r.className = 'rowx'; r.innerHTML = `<label>${L('Key bindings', 'Toetsenbinding')}</label><button class="btn" type="button">${L('Rebind keys (F2)', 'Toetsen aanpassen (F2)')}</button>`; r.querySelector('button').onclick = () => { window.__ux2 && window.__ux2.openKeys && window.__ux2.openKeys(); }; body.appendChild(r);
  void S;
}
