// Minimap: a round corner map built from the same world data as the big map (terrain height for water, roads, streets, places, markers, goal).
// Rotates with the camera (north marker on the rim) or stays north-up; toggle and size in the settings (minimap, minimapRotate, minimapSize).
// The terrain layer is cached in an offscreen canvas and only rebuilt when you moved; the whole thing redraws at ~8 Hz.
const SIZE = { s: 116, m: 156, l: 212 }, SPAN = 260;   // metres across the visible disc

export function initMinimap(g, X) {
  const S = () => window.__settings, cv = document.createElement('canvas'); cv.id = 'minimapx'; cv.setAttribute('aria-hidden', 'true'); cv.hidden = true; X.root.appendChild(cv);
  const ctx = cv.getContext('2d'), terr = document.createElement('canvas'), tc = terr.getContext('2d'); const G = 44; terr.width = terr.height = G;
  let acc = 0, tx = 1e9, tz = 1e9;
  const buildTerrain = (cx, cz) => {
    const W = g.world, img = tc.createImageData(G, G), cell = (SPAN * 1.45) / G;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = cx + (i - G / 2 + 0.5) * cell, z = cz + (j - G / 2 + 0.5) * cell, h = W.heightAt(x, z), k = (j * G + i) * 4; const t = Math.min(1, Math.max(0, h / 22));
      if (h < -0.9) { img.data[k] = 30; img.data[k + 1] = 62; img.data[k + 2] = 92; } else { img.data[k] = 46 + t * 70; img.data[k + 1] = 78 + t * 50; img.data[k + 2] = 46 + t * 50; } img.data[k + 3] = 255; }
    tc.putImageData(img, 0, 0); tx = cx; tz = cz;
  };
  const draw = () => {
    const s = S(), n = SIZE[s.minimapSize] || SIZE.m, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.style.width !== n + 'px') { cv.style.width = cv.style.height = n + 'px'; }
    if (cv.width !== Math.round(n * dpr)) { cv.width = cv.height = Math.round(n * dpr); }
    const P = g.player, car = g.inCar ? g.car : P, cx = car.x, cz = car.z, W = g.world, R = n / 2, k = n / SPAN, rot = s.minimapRotate ? g.camYaw : 0;
    if (Math.hypot(cx - tx, cz - tz) > 30) buildTerrain(cx, cz);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, n, n); ctx.save(); ctx.beginPath(); ctx.arc(R, R, R - 1, 0, 7); ctx.clip(); ctx.fillStyle = '#080b0e'; ctx.fillRect(0, 0, n, n);
    ctx.translate(R, R); ctx.rotate(rot);
    const ts = (SPAN * 1.45) * k; ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 0.9; ctx.drawImage(terr, (tx - cx) * k - ts / 2, (tz - cz) * k - ts / 2, ts, ts); ctx.globalAlpha = 1;
    const line = (pts, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); let pen = false; for (let i = 0; i < pts.length; i++) { const x = pts[i][0], z = pts[i][1]; if (Math.abs(x - cx) > SPAN || Math.abs(z - cz) > SPAN) { pen = false; continue; } if (!pen) ctx.moveTo((x - cx) * k, (z - cz) * k); else ctx.lineTo((x - cx) * k, (z - cz) * k); pen = true; } ctx.stroke(); };
    line(W.roadPath, '#b9a47a', 2.4); for (const st of W.streets) line(st.pts, '#a08e68', 1.6);
    const nt = W.places[g.navTarget];
    for (const pl of g.pack.places) { if (pl.hidden || pl.id.startsWith('house_')) continue; const dx = pl.at[0] - cx, dz = pl.at[1] - cz; if (Math.abs(dx) > SPAN * 0.7 || Math.abs(dz) > SPAN * 0.7) continue; const x = dx * k, z = dz * k;
      ctx.fillStyle = pl.protected ? '#8fd6a0' : '#cfe0c8'; ctx.fillRect(x - 2, z - 2, 4, 4); if (nt && nt.id === pl.id) { ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, z, 6, 0, 7); ctx.stroke(); } }
    // goal far away: a gold arrow on the rim
    if (nt) { const dx = nt.at[0] - cx, dz = nt.at[1] - cz, d = Math.hypot(dx, dz); if (d > SPAN * 0.45) { const a = Math.atan2(dz, dx), rr = R / 1 - 7; ctx.save(); ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr); ctx.rotate(a); ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill(); ctx.restore(); } }
    const MC = { pin: '#ffd27a', danger: '#ff6a5a', safe: '#8fd6a0', supply: '#7fb2d6' }; for (const m of g.flags.markers || []) { const dx = m.x - cx, dz = m.z - cz; if (Math.abs(dx) > SPAN * 0.7 || Math.abs(dz) > SPAN * 0.7) continue; ctx.fillStyle = MC[m.type] || '#fff'; ctx.beginPath(); ctx.arc(dx * k, dz * k, 3, 0, 7); ctx.fill(); }
    ctx.rotate(-rot);
    // north on the rim, then the player arrow (points where you look when rotating; where you face when north-up)
    const na = -Math.PI / 2 - rot; ctx.fillStyle = '#ff8a5c'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', Math.cos(na) * (R - 9), Math.sin(na) * (R - 9));
    ctx.rotate(rot - (g.inCar ? g.car.a : P.a));
    ctx.fillStyle = '#ff5a3a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore(); ctx.strokeStyle = 'rgba(232,226,212,.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(R, R, R - 1, 0, 7); ctx.stroke();
  };
  X.tickMinimap = dt => {
    const on = !!S().minimap && g.state === 'play' && !g.dead && !g.underground && ui_map_hidden(g); if (cv.hidden === on) cv.hidden = !on; if (!on) return;
    acc += dt; if (acc < 0.125) return; acc = 0; try { draw(); } catch (e) { if (!X.mmWarned) { X.mmWarned = true; console.warn('minimap', e); } }
  };
  const ui_map_hidden = gg => gg.ui.map.hidden;
  X.drawMinimapNow = () => { tx = 1e9; draw(); };
  return { cv };
}
