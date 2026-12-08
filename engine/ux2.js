// Round 2 UX layer entry point: installUX2(g, X) is called once from installUIPlus (engine/ui_plus.js) after the menus exist.
// Everything lives in engine/ux2_*.js; this file wires the modules together, owns the hotkeys F1 (help), F2 (key bindings), F10 (statistics),
// the per-frame tick list and the Dutch translation hooks (live language switch). window.__ux2 exposes the pieces for tests.
import { CSS } from './ux2_css.js';
import { applyUx2 } from './ux2_settings.js';
import { typing } from './ux2_util.js';
import { initBoot } from './ux2_boot.js';
import { initNotify } from './ux2_notify.js';
import { initSound } from './ux2_sound.js';
import { initKeys, ACTIONS, bound } from './ux2_keys.js';
import { initHelp } from './ux2_help.js';
import { initStats } from './ux2_stats.js';
import { initA11y } from './ux2_a11y.js';
import { initMinimap } from './ux2_minimap.js';
import { initMobile } from './ux2_mobile.js';
import { initFlow } from './ux2_flow.js';
import { initPerf } from './ux2_perf.js';
import { translate, setNames } from './ux2_nl.js';

export function installUX2(g, X) {
  const U = window.__ux2 = { X };
  const st = document.createElement('style'); st.id = 'ux2-css'; st.textContent = CSS; document.head.appendChild(st);
  const S = () => window.__settings; applyUx2(S()); window.addEventListener('from:settings', () => applyUx2(S()));
  const safe = (name, fn) => { try { return fn(); } catch (e) { console.warn('ux2 ' + name, e); } };

  // ---- modules (the order matters for the g.say wrapper chain: notify wraps first, the translation wrapper below wraps last = outermost)
  safe('boot', () => initBoot(g, X)); safe('notify', () => initNotify(g, X)); safe('sound', () => { U.sound = initSound(g, X); });
  safe('keys', () => { U.keys = initKeys(g, X); }); safe('help', () => { U.help = initHelp(g, X); }); safe('stats', () => { U.stats = initStats(g, X); });
  safe('a11y', () => initA11y(g, X)); safe('minimap', () => { U.minimap = initMinimap(g, X); }); safe('mobile', () => initMobile(g, X)); safe('flow', () => { U.flow = initFlow(g, X); });
  safe('perf', () => initPerf(g, X));
  U.openKeys = () => X.keysPanel && X.keysPanel(); U.openHelp = () => X.helpPanel && X.helpPanel(); U.openStats = () => X.statsPanel && X.statsPanel(); U.ACTIONS = ACTIONS; U.bound = id => bound(S(), id);

  // ---- Dutch for the hard coded English sentences (live: checked at the moment of use, so switching language takes effect at once)
  safe('i18n', () => {
    setNames(g.pack.places);
    const tr = t => g.lang === 'nl' ? translate(t, 'nl') : t; U.tr = tr;
    const say = g.say.bind(g); g.say = (kind, text, who) => say(kind, typeof text === 'string' ? tr(text) : text, who);
    const sp = g.npcSpeak.bind(g); g.npcSpeak = (n, text) => sp(n, typeof text === 'string' ? tr(text) : text);
    const ob = g.setObjective.bind(g); g.setObjective = t => ob(typeof t === 'string' ? tr(t) : t);
    const ci = g.computeInteract.bind(g); g.computeInteract = (...a) => { const r = ci(...a); if (g.lang === 'nl' && g.interact && typeof g.interact.label === 'string') g.interact.label = tr(g.interact.label); return r; };
    if (g.play && g.play.menu) { const m = g.play.menu.bind(g.play); g.play.menu = (title, rows, foot) => m(tr(title), (rows || []).map(r => ({ ...r, label: r.label && tr(r.label), sub: r.sub && tr(r.sub), head: r.head && tr(r.head) })), foot && tr(foot)); }
  });

  // ---- hotkeys: F1 help, F2 key bindings, F10 statistics (capture phase so the browser defaults for F1/F10 are suppressed)
  addEventListener('keydown', e => {
    if (e.repeat || (typing(e) && !(e.target.closest && e.target.closest('.ux2p'))) || e.ctrlKey || e.altKey || e.metaKey) return;
    const f = e.code === 'F1' ? X.helpPanel : e.code === 'F2' ? X.keysPanel : e.code === 'F10' ? X.statsPanel : null; if (!f) return;
    if (g.state === 'dead' || X.onbOpen) return; e.preventDefault(); e.stopImmediatePropagation(); f();
  }, true);

  // ---- per-frame ticks
  const tick = () => { const now = performance.now(), dt = Math.min(0.1, (now - (U.last || now)) / 1000); U.last = now; const run = (n, f) => { try { f && f(dt); } catch (e) { if (!U['w' + n]) { U['w' + n] = 1; console.warn('ux2 tick ' + n, e); } } };
    run('stats', X.tickStats); run('sound', X.tickSound); run('a11y', X.tickA11y); run('map', X.tickMinimap); run('perf', X.tickPerf); run('promptkey', promptKey); };
  // the prompt shows the default key letter; show the player's own binding instead
  const promptKey = () => { const k = document.querySelector('#promptx kbd.k'); if (!k || !S().keys || !Object.keys(S().keys).length) return; const a = ACTIONS.find(x => x[1] === 'Key' + k.textContent); if (a && bound(S(), a[0]) !== a[1]) { const n = bound(S(), a[0]).replace(/^Key|^Digit/, ''); if (k.dataset.ux2 !== n) { k.dataset.ux2 = n; k.textContent = n; } } };
  const loop = () => { requestAnimationFrame(loop); tick(); }; requestAnimationFrame(loop);
  return U;
}
