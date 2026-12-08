// Loading and error handling inside the running game: WebGL context loss recovery, offline banner when the server cannot be reached,
// asset fallbacks (missing models are replaced by the procedural ones; the player is told once), and the 'ready' flag for the early error overlay.
import { has } from './assets.js';

export function initBoot(g, X) {
  const L = (en, nl) => g.lang === 'nl' ? nl : en, early = () => window.__ux2early;
  early() && early().markReady();
  // ---- WebGL context lost / restored
  const cv = g.canvas, note = document.createElement('div'); note.id = 'ux2gl'; note.hidden = true; note.setAttribute('role', 'alert'); X.root.appendChild(note); let timer = 0, lostAt = 0;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lostAt = performance.now(); try { g.save(); } catch { /* */ } note.hidden = false; note.textContent = L('The graphics context was lost. Trying to recover... (your progress is saved)', 'De grafische context is verloren. Herstellen... (je voortgang is opgeslagen)'); g.paused = true; document.exitPointerLock?.();
    clearTimeout(timer); timer = setTimeout(() => { if (!note.hidden && early()) { early().fail(L('The graphics card stopped responding', 'De videokaart reageert niet meer'), L('The graphics context could not be restored. Reload the page; your last save is kept.', 'De grafische context kon niet hersteld worden. Herlaad de pagina; je laatste save blijft bewaard.'), false); } }, 8000); });
  cv.addEventListener('webglcontextrestored', () => { clearTimeout(timer); note.hidden = true; try { g.resize(); if (g.fx && g.fx.resize) g.fx.resize(g.W, g.H); } catch (e) { console.warn('restore', e); } const m = document.getElementById('ux2err'); if (m) m.remove(); if (!(X.isPaused && X.isPaused()) && !X.onbOpen) g.paused = false; X.toast && X.toast('system', L('Graphics recovered.', 'Beeld hersteld.')); void lostAt; });

  // ---- offline banner (server unreachable); local game master rules keep the game playable
  const bar = document.createElement('div'); bar.id = 'ux2off'; bar.hidden = true; bar.setAttribute('role', 'status'); X.root.appendChild(bar); let fails = 0, was = false;
  const show = on => { if (on === was) return; was = on; bar.hidden = !on; bar.textContent = L('Cannot reach the game server. The game master falls back to local rules and your progress stays on this device. Retrying...', 'De spelserver is niet bereikbaar. De game master gebruikt lokale regels en je voortgang blijft op dit apparaat. Opnieuw proberen...'); if (!on && X.toast) X.toast('system', L('Back online.', 'Weer online.')); };
  const ping = async () => { try { const c = new AbortController(), t = setTimeout(() => c.abort(), 4000); const r = await fetch('/health', { cache: 'no-store', signal: c.signal }); clearTimeout(t); if (!r.ok && r.status >= 500) throw new Error('http ' + r.status); fails = 0; show(false); } catch { fails++; if (fails >= 2 || !navigator.onLine) show(true); } };
  addEventListener('offline', () => { fails = 2; show(true); }); addEventListener('online', ping); setInterval(() => { if (g.state === 'play' || g.state === 'title') ping(); }, 15000); setTimeout(ping, 4000);
  X.pingServer = ping;

  // ---- asset fallbacks
  setTimeout(() => { try { const miss = ['sedan', 'character-a', 'tree_pineTallA'].filter(n => !has(n)); if (miss.length) { X.assetFallback = miss; if (X.toast) X.toast('hint', L('Some 3D models could not be loaded; simple replacements are used. The game still works.', 'Een paar 3D-modellen konden niet geladen worden; er worden simpele vervangers gebruikt. Het spel werkt gewoon.'), 9000); early() && early().note('missing models: ' + miss.join(', ')); } } catch { /* */ } }, 3000);
}
