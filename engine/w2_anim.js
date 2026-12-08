// World II item 11: ambient world animation. Swaying signs and swings (X.swing), flapping flags, windmill rotors, hanging lanterns that swing in the
// wind, dripping gutters in rain, and chimney smoke by occupancy (W.occupied, read by ambient_world.js). All of it tier gated, off for reducedMotion,
// frozen by window.__freezeFx, and only runs near the camera.
import * as THREE from 'three';
import * as S from './scenery.js';
import { Builder, col, propMat, cvs, ctex, tierN, reduced, frozen, DOC, G, clamp, lerp, hash2 } from './w2_util.js';

export function createAnim(X) {
  const { g, W, group } = X, A = { flags: [], lanterns: [], drips: null, occ: new Set() }, wind = () => clamp(0.3 + (g.rain || 0) * 0.5 + Math.abs(S.WIND.g.value.z || 0) * 2.2 + (g.weather && g.weather.type === 'rain' ? 0.2 : 0), 0, 1.4);
  // ---- flags on poles at the sheriff station and Colony House
  const flagTex = (a, b) => { const c = cvs(128, 80), x = c.getContext('2d'); x.fillStyle = a; x.fillRect(0, 0, 128, 80); x.fillStyle = b; x.fillRect(0, 30, 128, 20); x.beginPath(); x.arc(30, 40, 16, 0, 6.3); x.fill(); return ctex(c); };
  for (const [id, dx, dz, c1, c2] of [['sheriff', 13.8, -3, '#2c4a3a', '#e8e2c8'], ['colony', 0, 22, '#7a2a24', '#e8d8a8'], ['clinic', -13.6, 9, '#e8e8e0', '#b02a2a']]) { const p = W.places[id]; if (!p) continue; const x = p.at[0] + dx, z = p.at[1] + dz, y = W.heightAt(x, z), pb = new Builder(); pb.cyl(0.05, 0.08, 7, 6, 0, 3.5, 0, col(0xb8b8b4)); pb.ball(0.1, 0, 7.05, 0, col(0xd0b040)); const pole = pb.mesh(propMat()); pole.position.set(x, y, z); group.add(pole); W.addCircle(x, z, 0.2);
    const geo = new THREE.PlaneGeometry(1.8, 1.1, 10, 5), cloth = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: flagTex(c1, c2), side: THREE.DoubleSide })); cloth.userData.ownMat = true; cloth.userData.noAO = true; cloth.position.set(x + 0.95, y + 6.3, z); group.add(cloth); A.flags.push({ cloth, base: Float32Array.from(geo.attributes.position.array), x, z, ph: hash2(x | 0, z | 0, 3) * 6 }); }
  // ---- lanterns that hang under porches (S.lantern groups): collect them once
  const K = S.lanternKit && S.lanternKit(); if (K) W.group.traverse(o => { if (o.isGroup && o.children.length === 2 && o.children[1].isSprite && o.children[1].material === K.glow) A.lanterns.push({ o, x: o.position.x, z: o.position.z, ph: Math.random() * 6 }); });
  // ---- gutter drips (a small points system near houses, only in rain)
  if (DOC) { const N = 120, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, color: 0xc8dce8, transparent: true, opacity: 0.7, depthWrite: false })); pts.frustumCulled = false; pts.visible = false; pts.userData.noAO = true; group.add(pts); A.drips = { pts, pos, N, emit: [], t: 0 }; }
  let occT = 0, dripT = 0, lastDrips = null;
  A.tick = (dt, now) => {
    const cam = g.camera.position, tn = tierN(), still = reduced() || frozen(), wd = wind();
    // swing registry (signs, swings, gate): only those within 60 m
    for (const s of X.swing) { if (!s.o.parent) continue; const d = Math.hypot(s.o.position.x - cam.x, s.o.position.z - cam.z); if (d > 70 || tn === 0 && d > 30) continue; const a = still ? 0 : Math.sin(now * s.f * 2 + s.ph) * s.amp * (s.wind ? 0.35 + wd : 0.5 + wd * 0.8); if (s.axis === 'x') s.o.rotation.x = a; else if (s.axis === 'z') s.o.rotation.z = a; else s.o.rotation.y = (s.base || 0) + a; }
    for (const r of X.rotors) r.o.rotation.z += still ? 0 : dt * r.speed * (0.4 + wd);
    // flags
    if (tn >= 1 && !still) for (const F of A.flags) { if (Math.hypot(F.x - cam.x, F.z - cam.z) > 90) continue; const p = F.cloth.geometry.attributes.position, b = F.base; for (let i = 0; i < p.count; i++) { const u = (b[i * 3] + 0.9) / 1.8; p.array[i * 3 + 2] = Math.sin(u * 6 - now * (3 + wd * 4) + F.ph) * 0.18 * u * (0.4 + wd); p.array[i * 3 + 1] = b[i * 3 + 1] - u * u * 0.12; } p.needsUpdate = true; F.cloth.geometry.computeVertexNormals(); F.cloth.rotation.y = 0.3 + Math.sin(now * 0.2 + F.ph) * 0.2; }
    // lanterns swing
    if (tn >= 1 && !still) for (const L of A.lanterns) { if (!L.o.parent) continue; L.o.position.x = L.x + Math.sin(now * 1.7 + L.ph) * 0.05 * (0.4 + wd); L.o.position.z = L.z + Math.cos(now * 1.3 + L.ph) * 0.035 * (0.4 + wd); }
    // chimney smoke by occupancy: recompute every 4 s
    occT -= dt; if (occT <= 0) { occT = 4; A.occ.clear(); for (const n of g.npcs || []) { if (!n.alive) continue; const home = n.cast && n.cast.home; if (home && !(g.away)) { const hp = W.places[home]; if (hp && hp.kind !== 'diner') A.occ.add(home); } const pl = W.placeAt(n.x, n.z); if (pl) A.occ.add(pl.id); } const pp = W.placeAt(g.player.x, g.player.z); if (pp) A.occ.add(pp.id); if (g.flags && g.flags.hunger) for (const id of ['colony', 'diner']) A.occ.add(id); }
    // drips
    const D = A.drips; if (D) { const rainy = (g.rain || 0) > 0.3 && tn >= 1 && !still && !g.underground; D.pts.visible = rainy; if (rainy) { dripT -= dt; if (dripT <= 0) { dripT = 2; D.emit = []; const near = Object.values(W.places).filter(p => p.size && p.fp && Math.hypot(p.at[0] - cam.x, p.at[1] - cam.z) < 50).sort((a, b) => Math.hypot(a.at[0] - cam.x, a.at[1] - cam.z) - Math.hypot(b.at[0] - cam.x, b.at[1] - cam.z)).slice(0, 4); for (const p of near) { const hw = p.size[0] / 2 + 0.3, hd = p.size[1] / 2 + 0.3, y = (p.group ? p.group.position.y : 0) + 2.9; for (let i = 0; i < 6; i++) for (const sg of [-1, 1]) { const lx = -hw + (i + 0.5) * (hw * 2 / 6), lz = hd * sg; D.emit.push([p.at[0] + lx * p.fp.c + lz * p.fp.s, y, p.at[1] - lx * p.fp.s + lz * p.fp.c, hash2(i, sg, 3)]); } } if (D.emit.length > D.N) D.emit.length = D.N; }
        for (let i = 0; i < D.N; i++) { const e = D.emit[i % Math.max(1, D.emit.length)]; if (!e) { D.pos[i * 3 + 1] = -999; continue; } const t = (now * 0.9 + e[3] * 3 + Math.floor(i / Math.max(1, D.emit.length)) * 0.37) % 1, ground = W.heightAt(e[0], e[2]); D.pos[i * 3] = e[0]; D.pos[i * 3 + 1] = lerp(e[1], ground + 0.05, t * t); D.pos[i * 3 + 2] = e[2]; } D.pts.geometry.attributes.position.needsUpdate = true; } }
  };
  W.occupied = p => A.occ.size === 0 ? true : A.occ.has(p.id);
  return A;
}
