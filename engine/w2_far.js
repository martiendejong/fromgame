// World II item 13: distant scenery. The scene fog is heavy, so everything here is drawn with fog:false and its own haze colour taken from the fog colour:
//  - two rings of mountain silhouettes (shape depends only on the bearing, so it is identical on both sides of the loop seam)
//  - a band of far forest impostors (instanced cone silhouettes, beyond the streamed forest, deterministic from folded coordinates, filled a few per frame)
//  - a thin smoke plume far away
// Cost: 3-4 draw calls, no per-frame geometry work except the colour tint and 40 impostor matrices per frame while refilling. Tier gated.
import * as THREE from 'three';
import * as S from './scenery.js';
import { tierN, reduced, frozen, DOC, G, hash2, fbm, smoothstep, lerp, clamp, instanced } from './w2_util.js';

export function createFar(X) {
  const { g, W, group } = X, LP = W.loop, F = { rings: [], band: null, plume: null }, fogC = () => g.scene.fog.color;
  const ring = (R, seg, hmin, hmax, seed, k0, k1) => {
    const pos = [], colr = [], idx = [], H = i => { const a = (i % seg) / seg * 6.2832; return hmin + (hmax - hmin) * Math.pow(Math.abs(fbm(Math.cos(a) * 2.2 + 10, Math.sin(a) * 2.2 + 10, seed, 5) * 2 - 0.95), 1.25) * (0.55 + 0.45 * Math.sin(a * 3 + seed)); };
    for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, c = Math.cos(a), s = Math.sin(a), h = Math.max(hmin * 0.5, H(i)); pos.push(c * R, -80, s * R, c * R * 0.99, h, s * R * 0.99); colr.push(k0, k0, k0, k1, k1, k1); if (i) { const q = (i - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, color: 0x8a9a9a })); m.frustumCulled = false; m.renderOrder = -900; m.userData.noAO = true; m.userData.noShadow = true; return m; };
  if (DOC) { const far = ring(1130, 220, 40, 330, 3, 1.0, 0.52), near = ring(1050, 160, 14, 120, 8, 1.0, 0.7); F.rings = [far, near]; for (const m of F.rings) group.add(m); }
  // far forest band: jittered grid of world cells beyond the streamed forest radius around the camera
  const CELL = 34, NMAX = [0, 700, 1300, 2000][tierN()] || 0;
  let cone = null, lastKey = '', fill = 0, list = [];
  const wilder = (x, z) => ({ dens: fbm(x / 210, z / 210, 77), meadow: smoothstep(0.62, 0.72, fbm(x / 260, z / 260, 41)) });
  const ensureBand = () => { const n = [0, 700, 1300, 2000][tierN()]; if (!n) { if (F.band) F.band.visible = false; return false; } if (F.band && F.band.count === n) return true; if (F.band) { group.remove(F.band); F.band.dispose(); } const geo = new THREE.ConeGeometry(2.6, 13, 6).translate(0, 6.5, 0), mat = new THREE.MeshBasicMaterial({ color: 0x20302a, fog: false }); F.band = new THREE.InstancedMesh(geo, mat, n); F.band.frustumCulled = false; F.band.userData.noAO = true; F.band.userData.noShadow = true; for (let i = 0; i < n; i++) F.band.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); group.add(F.band); lastKey = ''; return true; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const rebuild = (cx, cz) => { // collect candidate cells in the ring 470..1050 m from the camera, nearest first, folded for the loop
    list = []; const R0 = 470, R1 = 1050, c0x = Math.floor((cx - R1) / CELL), c1x = Math.floor((cx + R1) / CELL), c0z = Math.floor((cz - R1) / CELL), c1z = Math.floor((cz + R1) / CELL);
    for (let ix = c0x; ix <= c1x; ix++) for (let iz = c0z; iz <= c1z; iz++) { const z0 = iz * CELL, off = z0 >= LP.zc ? LP.P : 0, fz = (iz * CELL - off); const jx = hash2(ix, iz - off / CELL, 71), jz = hash2(ix, iz - off / CELL, 72), x = ix * CELL + jx * CELL, zz = fz + jz * CELL, z = zz + off, d = Math.hypot(x - cx, z - cz); if (d < R0 || d > R1) continue; if (hash2(ix, iz - off / CELL, 73) > 0.55) continue;
      if (Math.hypot(x, (zz - 30) * 0.8) < 300) continue; const w = wilder(x, zz); if (w.meadow > 0.55 || w.dens < 0.32) continue; list.push([d, x, z, hash2(ix, iz - off / CELL, 74)]); }
    list.sort((a, b) => a[0] - b[0]); if (list.length > F.band.count) list.length = F.band.count; fill = 0; };
  const fillStep = n => { for (let k = 0; k < n && fill < F.band.count; k++, fill++) { const c = list[fill]; if (!c) { F.band.setMatrixAt(fill, m4.makeScale(0, 0, 0)); continue; } const y = W.heightAt(c[1], c[2]); if (y < -0.4 || y > 22) { F.band.setMatrixAt(fill, m4.makeScale(0, 0, 0)); continue; } const sc = 0.8 + c[3] * 1.3; m4.compose(v.set(c[1], y - 0.5, c[2]), q.identity(), s.set(sc, sc * (0.9 + c[3] * 0.6), sc)); F.band.setMatrixAt(fill, m4); } F.band.instanceMatrix.needsUpdate = true; };
  // smoke plume: a chain of soft sprites that sways, far away, daytime only
  if (DOC) { const grp = new THREE.Group(), tex = S.glowTex(), SP = [];
    for (let i = 0; i < 16; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x6b6f72, transparent: true, opacity: 0.2, depthWrite: false, fog: false })); sp.userData.noAO = true; grp.add(sp); SP.push(sp); } grp.position.set(0, 0, 0); group.add(grp); F.plume = { grp, SP, at: [-640, -520], t: 0 }; }
  F.tick = (dt, now) => {
    const cam = g.camera.position, fc = fogC(), night = clamp(1 - (g.f ?? 1) * 1.4, 0, 1), under = g.underground; for (const m of F.rings) { m.visible = !under; m.position.set(cam.x, 0, cam.z); m.material.color.copy(fc).multiplyScalar(0.78 - 0.08 * night).lerp(new THREE.Color(0x6f8aa8), 0.12 * (1 - night)); } if (F.rings[1]) F.rings[1].material.color.copy(fc).multiplyScalar(0.7).lerp(new THREE.Color(0x4a6a58), 0.15);
    if (ensureBand()) { F.band.visible = !under && !frozen(); F.band.material.color.copy(fc).multiplyScalar(0.55).lerp(new THREE.Color(0x1a2c22), 0.4);
      const key = Math.floor(cam.x / 70) + ':' + Math.floor(cam.z / 70); if (key !== lastKey && fill >= F.band.count) { lastKey = key; rebuild(cam.x, cam.z); } else if (lastKey === '') { lastKey = key; rebuild(cam.x, cam.z); } if (fill < F.band.count) fillStep(60); }
    const P = F.plume; if (P) { const day = (g.f ?? 1) > 0.25 && !under && tierN() >= 1, wz = S.WIND.g.value; P.grp.visible = day; if (day) { const [px, pz] = P.at, y0 = W.heightAt(px, pz); P.SP.forEach((sp, i) => { const t = (i / P.SP.length + now * 0.012) % 1, h = t * 260, lean = (0.35 + (wz.z || 0) * 2) * h * 0.6; sp.position.set(px + lean * 0.7 + Math.sin(now * 0.3 + i) * 5 * t, y0 + h + 6, pz + lean * 0.3); const sc = 22 + t * 60; sp.scale.set(sc, sc * 1.3, 1); sp.material.opacity = 0.2 * Math.sin(t * Math.PI) * (0.8 + 0.2 * Math.sin(now + i)); }); } }
  };
  return F;
}
