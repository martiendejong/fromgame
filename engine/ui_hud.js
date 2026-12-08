// Polished HUD: slim bars, compass strip with landmark ticks, clock with sun/moon, interaction prompt with key glyph, damage direction indicators.
// It only READS game state (and wraps hurtPlayer); the legacy #hud/#prompt elements stay in the DOM for tests and screen readers.
const $ = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="#f0c36a" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="#f0c36a"/><path d="M12 2.5v2.8M12 18.7v2.8M2.5 12h2.8M18.7 12h2.8M5.3 5.3l2 2M16.7 16.7l2 2M5.3 18.7l2-2M16.7 7.3l2-2"/></svg>';
const MOON = '<svg viewBox="0 0 24 24"><path d="M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.5 9.5z" fill="#cfd8ff" stroke="#9fb0ee" stroke-width="1"/></svg>';

export const initials = name => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
const rgb = c => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
export function skinTone(s) { const t = clamp(s ?? 0.4, 0, 1), a = [241, 211, 179], b = [106, 68, 48]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; }
// procedural portrait (SVG) from the cast look: shirt colour, skin tone, hair colour, initials
export function avatarSVG(n) {
  const look = (n && n.cast && n.cast.look) || {}, shirt = look.shirt || [0.4, 0.4, 0.42], hair = look.hair || (n && n.cast && n.cast.hair) || [0.15, 0.1, 0.08], name = n ? n.name : '?', creature = n && (n.id === 'creature' || n.hostile && n.cast && n.cast.creature);
  if (creature) return `<svg viewBox="0 0 80 80" width="100%" height="100%"><rect width="80" height="80" fill="#10141a"/><ellipse cx="40" cy="90" rx="34" ry="30" fill="#2a2d33"/><ellipse cx="40" cy="38" rx="17" ry="21" fill="#cfd2c8"/><circle cx="33" cy="34" r="3" fill="#ffd25a"/><circle cx="47" cy="34" r="3" fill="#ffd25a"/><path d="M28 47q12 12 24 0" stroke="#111" stroke-width="2.4" fill="none"/></svg>`;
  return `<svg viewBox="0 0 80 80" width="100%" height="100%"><rect width="80" height="80" fill="#1b2027"/><ellipse cx="40" cy="86" rx="30" ry="26" fill="${rgb(shirt)}"/><rect x="34" y="50" width="12" height="12" fill="${skinTone(look.skin)}"/><ellipse cx="40" cy="36" rx="14.5" ry="17" fill="${skinTone(look.skin)}"/><path d="M25 34q0-20 15-20t15 20q-4-10-15-10t-15 10z" fill="${Array.isArray(hair) ? rgb(hair) : '#2a1c12'}"/>${look.female ? `<path d="M24 34q-2 22 4 28M56 34q2 22-4 28" stroke="${Array.isArray(hair) ? rgb(hair) : '#2a1c12'}" stroke-width="5" fill="none"/>` : ''}<circle cx="34.5" cy="38" r="1.5" fill="#222"/><circle cx="45.5" cy="38" r="1.5" fill="#222"/></svg>`;
}

export function initHud(g, X) {
  const root = X.root, ui = g.ui;
  const hud = $(`<div id="hudx" class="upx" hidden><div class="tl zoomable">
    <div class="clock"><span class="ic"></span><div><span class="tm"></span><span class="sub"></span></div></div>
    <div class="brow hp"><span class="n">HP</span><div class="bar hpbar"><i></i></div><span class="x"></span></div>
    <div class="brow tor"><span class="n">Torch</span><div class="bar torch"><i></i></div><span class="x"></span></div>
    <div class="brow amm" hidden><span class="n">Ammo</span><div class="pips"></div><span class="x"></span></div>
    <div class="brow fue" hidden><span class="n">Fuel</span><div class="bar fuel"><i></i></div><span class="x"></span></div>
    <div class="brow tal" hidden><span class="n">Charm</span><div class="bar tal"><i></i></div><span class="x"></span></div>
    <div class="objx"></div></div><canvas id="compassx" aria-label="compass"></canvas></div>`);
  const prompt = $(`<div id="promptx" class="zoomable" hidden></div>`), hurt = $(`<div id="hurtx"><div class="vig"></div></div>`);
  root.append(hud, prompt, hurt);
  const q = s => hud.querySelector(s), icon = q('.ic'), tm = q('.tm'), sub = q('.sub'), hpBar = q('.hp .bar'), cv = q('#compassx'), cx = cv.getContext('2d');
  let lastIcon = '', acc = 0, dpr = 1;

  // ---- damage direction
  const origHurt = g.hurtPlayer.bind(g);
  g.hurtPlayer = (dmg, by, why) => {
    const D = { relaxed: 0.5, normal: 1, hard: 1.4, permadeath: 1.25 }[window.__settings.difficulty] ?? 1;
    try { flashHurt(by, dmg); } catch { /* */ }
    return origHurt(dmg * D, by, why);
  };
  function flashHurt(by, dmg) {
    const P = g.player, cy = g.camYaw; if (by && typeof by.x === 'number' && !window.__settings.reducedMotion) {
      const dx = by.x - P.x, dz = by.z - P.z, fx = -Math.sin(cy), fz = -Math.cos(cy), ang = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz) * 180 / Math.PI;
      const w = $(`<div class="w"><i style="transform:rotate(${ang.toFixed(0)}deg)"></i></div>`); hurt.appendChild(w); setTimeout(() => w.remove(), 1500);
    }
    const v = hurt.querySelector('.vig'); v.classList.add('on'); setTimeout(() => v.classList.remove('on'), 350);
  }

  // ---- compass strip
  const places = () => g.pack.places.filter(p => !p.hidden && !p.id.startsWith('house_') && (p.canon === 'high' || p.canon === 'med' || p.protected));
  function drawCompass() {
    const W = cv.clientWidth, H = cv.clientHeight; if (!W) return; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const head = ((-g.camYaw * 180 / Math.PI) % 360 + 360) % 360, SPAN = 150, ppd = W / SPAN, mid = W / 2;
    const gr = c.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.18, 'rgba(0,0,0,.5)'); gr.addColorStop(.82, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 20, W, 42);
    const X = b => mid + ((((b - head) % 360) + 540) % 360 - 180) * ppd; c.textAlign = 'center'; c.textBaseline = 'middle';
    const fade = x => clamp(1 - Math.abs(x - mid) / (W / 2), 0, 1);
    for (let d = 0; d < 360; d += 5) { const x = X(d); if (x < -4 || x > W + 4) continue; const f = fade(x), card = d % 90 === 0, m15 = d % 15 === 0; c.strokeStyle = `rgba(232,226,212,${(card ? .9 : m15 ? .55 : .28) * f})`; c.lineWidth = card ? 1.6 : 1; c.beginPath(); c.moveTo(x, 46); c.lineTo(x, 46 + (card ? 6 : m15 ? 4 : 2)); c.stroke();
      const L = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[d]; if (L) { c.font = (d % 90 === 0 ? '600 14px' : '11px') + ' Georgia,serif'; c.fillStyle = d === 0 ? `rgba(255,138,92,${f})` : `rgba(232,226,212,${f * (d % 90 === 0 ? 1 : .6)})`; c.fillText(L, x, 56); } }
    const P = g.player, items = [];
    if (!g.underground) {
      const nt = g.world.places[g.navTarget];
      for (const p of places()) { const dx = p.at[0] - P.x, dz = p.at[1] - P.z, dist = Math.hypot(dx, dz); if (dist < 12 || dist > 900) continue; items.push({ b: Math.atan2(dx, -dz) * 180 / Math.PI, n: p.name[g.lang] || p.name.en, dist, col: nt && nt.id === p.id ? '#ffd27a' : '#cfe0c8', nav: nt && nt.id === p.id }); }
      for (const m of g.flags.markers || []) { const dx = m.x - P.x, dz = m.z - P.z; items.push({ b: Math.atan2(dx, -dz) * 180 / Math.PI, n: m.label || 'Marker', dist: Math.hypot(dx, dz), col: MCOL[m.type] || '#fff', mk: true }); }
    }
    items.sort((a, b) => b.dist - a.dist);
    let near = null, nd = 1e9; for (const it of items) { const x = X(it.b); it.x = x; const d = Math.abs(x - mid); if (d < nd && x > 6 && x < W - 6) { nd = d; near = it; } }
    for (const it of items) { const x = it.x; if (x < 6 || x > W - 6) continue; const f = fade(x), y = 37; c.globalAlpha = .35 + .65 * f; c.fillStyle = it.col; c.beginPath(); c.moveTo(x, y + 6); c.lineTo(x - 4.5, y); c.lineTo(x, y - 6); c.lineTo(x + 4.5, y); c.closePath(); c.fill();
      if ((it === near && nd < 70) || (it.nav && (!near || near === it || Math.abs(x - near.x) > 90))) { c.font = '10.5px Georgia,serif'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 4; c.fillText((it.n.length > 18 ? it.n.slice(0, 17) + '.' : it.n) + (it.nav ? ' ' + Math.round(it.dist) + 'm' : ''), x, 27); c.shadowBlur = 0; } c.globalAlpha = 1; }
    c.fillStyle = '#ffb870'; c.beginPath(); c.moveTo(mid, 21); c.lineTo(mid - 5, 12); c.lineTo(mid + 5, 12); c.closePath(); c.fill();
    c.font = '600 11px system-ui,sans-serif'; c.fillStyle = 'rgba(232,226,212,.9)'; c.fillText(String(Math.round(head) % 360).padStart(3, '0') + '°', mid, 5);
  }
  const MCOL = { pin: '#ffd27a', danger: '#ff6a5a', safe: '#8fd6a0', supply: '#7fb2d6' };

  function updateText() {
    const t = g.S(), c = g.clock, ss = g.pack.clock.sunset, night = g.isNight(), left = ss - c.min, pl = g.world.placeAt(g.player.x, g.player.z), nm = pl && pl.name ? pl.name[g.lang] : '';
    const ic = night ? 'moon' : 'sun'; if (ic !== lastIcon) { lastIcon = ic; icon.innerHTML = night ? MOON : SUN; }
    const hh = Math.floor(c.min / 60) % 24, mm = Math.floor(c.min % 60); tm.innerHTML = `${esc(t.day)} ${c.day} · <b>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</b>`;
    sub.innerHTML = night ? `<span class="nt">${esc(t.night)}</span>${pl && pl.protected ? ` · <span class="sf">${esc(t.safe)}</span>` : ` · <span class="nt">${esc(t.outside)}</span>`}${nm ? ' · ' + esc(nm) : ''}` : (left > 0 && left < 180 ? `${esc(t.sunsetIn)} <b>${Math.round(left)}</b> ${esc(t.min)}` : '') + (pl && pl.protected ? ` <span class="sf">${esc(t.safe)}</span>` : '') + (nm ? ' · ' + esc(nm) : '');
    const hp = clamp(g.player.hp, 0, 100); q('.hp i').style.width = hp + '%'; q('.hp .x').textContent = Math.round(hp); hpBar.classList.toggle('low', hp < 30 && !window.__settings.reducedMotion); q('.hp .n').textContent = g.lang === 'nl' ? 'Leven' : 'Health';
    q('.tor i').style.width = g.torchOn ? '100%' : '0'; q('.tor .x').textContent = g.torchOn ? 'ON' : 'OFF'; q('.tor .n').textContent = g.lang === 'nl' ? 'Lamp' : 'Torch';
    const gun = g.weapon && g.weapon !== 'fists' ? g.weapon : null, am = q('.amm'); am.hidden = !gun; if (gun) { const n = g.ammos[gun] || 0, p = q('.amm .pips'); const want = clamp(n, 0, 24); if (p.dataset.n !== String(n)) { p.dataset.n = String(n); p.innerHTML = '<b></b>'.repeat(want) + (n === 0 ? '<b class="e"></b>' : ''); } q('.amm .x').textContent = n; q('.amm .n').textContent = gun[0].toUpperCase() + gun.slice(1, 4); }
    const near = g.inCar || (Math.hypot(g.car.x - g.player.x, g.car.z - g.player.z) < 14), fu = q('.fue'); fu.hidden = !near; if (near) { q('.fue i').style.width = clamp(g.car.fuel * 100, 0, 100) + '%'; q('.fue .x').textContent = Math.round(g.car.fuel * 100) + '%'; q('.fue .n').textContent = t.fuel.slice(0, 5); }
    const ta = q('.tal'); ta.hidden = !g.carried; if (g.carried) { q('.tal i').style.width = clamp(g.carried.hp, 0, 100) + '%'; q('.tal .x').textContent = Math.round(g.carried.hp); }
    q('.objx').textContent = g.objective ? t.objective + ': ' + g.objective : '';
    // prompt with key glyph
    const raw = ui.prompt.textContent || '', m = raw.match(/\(([A-Z0-9])\)/);
    if (!raw || g.talking || g.dead) prompt.hidden = true; else { prompt.hidden = false; const key = m ? m[1] : (g.interact ? 'F' : ''); const text = raw.replace(/\s*\([A-Z0-9]\)/, ''); const html = (key ? `<kbd class="k">${key}</kbd>` : '') + `<span>${esc(text)}</span>`; prompt.classList.toggle('plain', !key); if (prompt.dataset.h !== html) { prompt.dataset.h = html; prompt.innerHTML = html; } }
  }

  X.tickHud = dt => {
    const show = (g.state === 'play' || g.state === 'dead') && !ui.hud.hidden && !g.dead; if (hud.hidden === show) hud.hidden = !show; if (!show) { prompt.hidden = true; return; }
    acc -= dt; if (acc <= 0) { acc = 0.1; updateText(); } drawCompass();
    if (window.__settings.difficulty === 'relaxed' && !g.dead && g.player.hp < 100 && g.time - (g.hurtAt || -99) > 6 && !g.paused) g.player.hp = Math.min(100, g.player.hp + 0.9 * dt);
  };
}
