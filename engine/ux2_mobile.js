// Mobile polish: orientation hint (and a landscape lock attempt), safe-area insets (CSS in ux2_css.js), vibration on hit and death, UI scale (setting uiScale),
// tap-to-interact (tap the prompt, or tap the look area without dragging), pinch to zoom the big map. The phone performance preset lives in ux2_perf.js.
export function initMobile(g, X) {
  const S = () => window.__settings, touchy = () => document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches;
  // ---- orientation
  const hint = document.createElement('div'); hint.id = 'ux2rot'; hint.hidden = true; hint.setAttribute('role', 'note'); X.root.appendChild(hint);
  let dismissed = false; hint.onclick = () => { dismissed = true; hint.hidden = true; };
  const orient = () => { const portrait = innerHeight > innerWidth * 1.05, show = portrait && touchy() && g.state === 'play' && !dismissed; hint.textContent = g.lang === 'nl' ? 'Draai je telefoon voor een beter beeld (tik om te sluiten)' : 'Rotate your phone for a better view (tap to dismiss)'; if (hint.hidden === show) hint.hidden = !show; document.documentElement.classList.toggle('portrait', portrait); };
  addEventListener('resize', orient); addEventListener('orientationchange', orient); setInterval(orient, 1500); orient();
  let locked = false; const tryLock = () => { if (locked || !touchy()) return; locked = true; try { const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); p && p.catch && p.catch(() => {}); } catch { /* needs fullscreen on most browsers */ } };
  addEventListener('pointerdown', tryLock, { once: true, passive: true });
  // ---- haptics
  const vib = p => { try { if (S().haptics && navigator.vibrate) navigator.vibrate(p); } catch { /* not allowed */ } };
  const oh = g.hurtPlayer.bind(g); g.hurtPlayer = (dmg, ...a) => { const r = oh(dmg, ...a); if (dmg > 0) vib(dmg > 25 ? [60, 40, 90] : dmg > 8 ? 45 : 20); return r; };
  const od = g.die.bind(g); g.die = (...a) => { const was = g.dead; const r = od(...a); if (!was) vib([200, 80, 300]); return r; };
  X.vibrate = vib;
  // ---- tap to interact: the prompt pill, and a short tap on the look pad
  const tapF = () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f', bubbles: true })), 60); };
  const pr = document.getElementById('promptx'); if (pr) pr.addEventListener('pointerdown', e => { if (!touchy() || !g.interact) return; e.preventDefault(); vib(15); tapF(); });
  const look = document.querySelector('#touch .look');
  if (look) { let t0 = 0, x0 = 0, y0 = 0, id = null; look.addEventListener('pointerdown', e => { if (id === null) { id = e.pointerId; t0 = performance.now(); x0 = e.clientX; y0 = e.clientY; } }, true);
    look.addEventListener('pointerup', e => { if (e.pointerId !== id) return; id = null; if (performance.now() - t0 < 260 && Math.hypot(e.clientX - x0, e.clientY - y0) < 9 && g.interact && !g.talking) { vib(15); tapF(); } }, true); look.addEventListener('pointercancel', () => { id = null; }, true); }
  // ---- pinch zoom on the big map
  const mc = g.ui.map.querySelector('canvas'), pts = new Map(); let d0 = 0, span0 = 0;
  const dist = () => { const a = [...pts.values()]; return Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); };
  mc.style.touchAction = 'none';
  mc.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { d0 = dist(); span0 = g.mapSpan; e.stopImmediatePropagation(); } }, true);
  mc.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && d0 > 10) { g.mapSpan = Math.min(14000, Math.max(900, span0 * d0 / Math.max(10, dist()))); g.drawMap(); } }, true);
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) d0 = 0; }; mc.addEventListener('pointerup', up, true); mc.addEventListener('pointercancel', up, true);
  mc.addEventListener('wheel', e => { if (!e.ctrlKey && !g.ui.map.hidden) { e.preventDefault(); g.mapSpan = Math.min(14000, Math.max(900, g.mapSpan * (e.deltaY > 0 ? 1.12 : 0.89))); g.drawMap(); } }, { passive: false });
  return { vib, orient };
}
