// Polished UI layer on top of ui.js: title/pause/save slots/difficulty, settings, HUD, dialogue, journal/map, touch + gamepad, accessibility.
// One entry point: installUIPlus(game) is called from the Game constructor (before setupTitle). It wraps methods on the game INSTANCE
// (hurtPlayer, say, openDialog, toggleJournal, drawMap, showSummary, escape, update, ...) so engine/game.js stays almost untouched.
// Settings live in window.__settings (see ui_settings.js for the shape); window.__uiplus exposes helpers for tests.
import { CSS } from './ui_style.js';
import { loadSettings, applySettings, saveSettings } from './ui_settings.js';
import { initHud } from './ui_hud.js';
import { initDialog } from './ui_dialog.js';
import { initJournal } from './ui_journal.js';
import { initInput } from './ui_input.js';
import { initMenus } from './ui_menus.js';
import { installUX2 } from './ux2.js';   // round 2 UX layer (help, key rebinding, stats, toasts, minimap, a11y, ...)

export function installUIPlus(g) {
  const had = (() => { try { return !!localStorage.getItem('from.settings'); } catch { return false; } })();
  const S = loadSettings();
  if (!had && g.fx) S.quality = g.fx.setting;
  const st = document.createElement('style'); st.id = 'uiplus-css'; st.textContent = CSS; document.head.appendChild(st);
  const root = document.getElementById('ui'), X = { root }; window.__uiplus = X;
  initHud(g, X); initDialog(g, X); initJournal(g, X); initInput(g, X); initMenus(g, X);
  try { installUX2(g, X); } catch (e) { console.warn('ux2 install failed', e); }
  for (const m of ['newGame', 'continueGame']) { const o = g[m].bind(g); g[m] = (...a) => { X.resetHistory(); return o(...a); }; }
  applySettings(g); saveSettings();
  let last = performance.now(); const loop = now => { requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000); last = now; try { X.tickHud(dt); X.tickInput(dt); } catch (e) { if (!X.warned) { X.warned = true; console.warn('uiplus tick', e); } } };
  requestAnimationFrame(loop);
  if (window.__boot) window.__boot.ready();
  return X;
}
