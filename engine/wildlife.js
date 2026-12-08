// W1 wildlife: deer that graze and bolt when you come near, rabbits that sit and hop away, birds that sit in tree crowns and burst out in flocks.
// Nothing here can hurt the player. Animals are spawned around the camera at runtime (never part of the loop-seam content), tier-gated, and removed when far away.
import * as THREE from 'three';
import * as M from './models.js';
import { rng, smoothstep, fbm } from './util.js';

const TIERS = { low: { deer: 2, rabbit: 2, flocks: 1 }, medium: { deer: 4, rabbit: 4, flocks: 2 }, high: { deer: 6, rabbit: 7, flocks: 3 }, ultra: { deer: 8, rabbit: 10, flocks: 4 } };
const TWO_PI = Math.PI * 2, angTo = (dx, dz) => Math.atan2(dx, dz), wrap = a => { while (a > Math.PI) a -= TWO_PI; while (a < -Math.PI) a += TWO_PI; return a; };

function deerKit() {
  const body = new M.Builder(), brown = M.col(0x8a6238), light = M.col(0xc9ab80), dark = M.col(0x4a3524), leg = new M.Builder();
  body.ball(0.42, 0, 1.0, 0, brown, 1.5, 0.78, 0.72, 8); body.ball(0.3, 0.45, 0.98, 0, light, 1, 0.8, 0.8, 6);   // chest, belly
  body.add(new THREE.CylinderGeometry(0.1, 0.17, 0.75, 6), brown, 0.62, 1.38, 0, 0, 0, -0.55);                    // neck
  body.ball(0.15, 0.95, 1.7, 0, brown, 1.6, 0.9, 0.9, 6); body.add(new THREE.ConeGeometry(0.05, 0.12, 5), dark, 1.17, 1.66, 0, 0, 0, -1.57);   // head, nose
  for (const sz of [-1, 1]) { body.add(new THREE.ConeGeometry(0.04, 0.2, 4), brown, 0.86, 1.88, sz * 0.1, 0, 0, sz * 0.2); body.ball(0.025, 1.05, 1.74, sz * 0.12, dark, 1, 1, 1, 4); }
  body.add(new THREE.ConeGeometry(0.07, 0.22, 4), light, -0.62, 1.1, 0, 0, 0, 1.2);                                    // tail
  leg.add(new THREE.CylinderGeometry(0.05, 0.035, 0.95, 5), dark, 0, -0.47, 0);
  return { body: body.geometry(), leg: leg.geometry() };
}
function rabbitKit() { const b = new M.Builder(), fur = M.col(0x9a8468), pale = M.col(0xd8cdb8);
  b.ball(0.15, 0, 0.16, 0, fur, 1.4, 0.9, 1, 7); b.ball(0.09, 0.19, 0.25, 0, fur, 1, 1, 1, 6); for (const sz of [-1, 1]) b.add(new THREE.CapsuleGeometry(0.02, 0.1, 2, 4), fur, 0.2, 0.4, sz * 0.04, 0, 0, -0.2 + sz * 0.05); b.ball(0.05, -0.22, 0.18, 0, pale, 1, 1, 1, 5); return b.geometry(); }
function birdKit() { const body = new M.Builder(), wing = new THREE.BufferGeometry();
  body.ball(0.09, 0, 0, 0, M.col(0x1c1c20), 1.6, 0.8, 0.8, 5); body.ball(0.05, 0.14, 0.03, 0, M.col(0x1c1c20), 1, 1, 1, 4);
  // one wing = a flat triangle strip along +z, hinged at the body (z = 0)
  wing.setAttribute('position', new THREE.Float32BufferAttribute([-0.07, 0, 0, 0.09, 0, 0, -0.14, 0, 0.45, 0.02, 0, 0.5], 3)); wing.setIndex([0, 1, 2, 2, 1, 3, 0, 2, 1, 2, 3, 1]); wing.computeVertexNormals();
  return { body: body.geometry(), wing }; }

export function createWildlife(W, group) {
  const kit = { deer: null, rabbit: null, bird: null }, root = new THREE.Group(); root.name = 'wildlife'; group.add(root);
  const matBody = new THREE.MeshLambertMaterial({ vertexColors: true }), matWing = new THREE.MeshBasicMaterial({ color: 0x15151a, side: THREE.DoubleSide });
  const deer = [], rabbits = [], flocks = []; let birdsMesh = null, wingL = null, wingR = null, spawnT = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), s = new THREE.Vector3(), R = rng(Date.now() & 0xffff);
  const MAXB = 48;

  const spot = (cx, cz, rmin, rmax, G, wet = false) => {   // a free spot on dry land in the wild, away from town and roads
    for (let tr = 0; tr < 8; tr++) { const a = R() * TWO_PI, d = rmin + R() * (rmax - rmin), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (Math.hypot(x, (z - 30) * 0.8) < 300) continue; const y = W.heightAt(x, z); if (y < -0.2 || y > 13 || W.roadDist(x, z) < 6) continue; if (W.collide(x, z, 0.6)[2]) continue; return [x, z, y]; }
    return null; };
  const flat = (x, z, ry) => { // body pitch from the ground ahead/behind
    const a = W.heightAt(x + Math.sin(ry) * 0.6, z + Math.cos(ry) * 0.6), b = W.heightAt(x - Math.sin(ry) * 0.6, z - Math.cos(ry) * 0.6); return Math.atan2(b - a, 1.2); };

  function makeDeer(x, z, lead) {
    kit.deer = kit.deer || deerKit(); const g = new THREE.Group(), body = new THREE.Mesh(kit.deer.body, matBody), legs = [];
    body.castShadow = true; g.add(body); for (const [lx, lz] of [[0.5, -0.17], [0.5, 0.17], [-0.5, -0.17], [-0.5, 0.17]]) { const l = new THREE.Mesh(kit.deer.leg, matBody); l.position.set(lx, 0.95, lz); g.add(l); legs.push(l); }
    const sc = 0.85 + R() * 0.3; g.scale.setScalar(sc); root.add(g);
    return { g, body, legs, x, z, ry: R() * TWO_PI, st: 'graze', t: 2 + R() * 6, ph: R() * 6, v: 0, head: 0, lead, sc, tgt: null, kind: 'deer' }; }
  function makeRabbit(x, z) { kit.rabbit = kit.rabbit || rabbitKit(); const g = new THREE.Mesh(kit.rabbit, matBody); root.add(g); return { g, x, z, ry: R() * TWO_PI, st: 'sit', t: 1 + R() * 4, hop: 0, v: 0, kind: 'rabbit' }; }
  function ensureBirds() { if (birdsMesh) return; kit.bird = birdKit(); birdsMesh = new THREE.InstancedMesh(kit.bird.body, matBody, MAXB); wingL = new THREE.InstancedMesh(kit.bird.wing, matWing, MAXB); wingR = new THREE.InstancedMesh(kit.bird.wing, matWing, MAXB);
    for (const m of [birdsMesh, wingL, wingR]) { m.frustumCulled = false; m.count = 0; m.userData.noAO = true; root.add(m); } }
  const treeSpot = (cx, cz, rmin, rmax) => { for (let tr = 0; tr < 8; tr++) { const a = R() * TWO_PI, d = rmin + R() * (rmax - rmin), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, t = W.treeNear ? W.treeNear(x, z, 12) : null; if (t) return t; } return null; };

  function spawnFlock(cx, cz, G, tier) {
    const t = treeSpot(cx, cz, 30, 110); if (!t) return; ensureBirds(); const n = 4 + Math.floor(R() * 4), used = flocks.reduce((a, f) => a + f.birds.length, 0); if (used + n > MAXB) return; const gy = W.heightAt(t[0], t[1]), top = gy + 8 + R() * 5, birds = [];
    for (let i = 0; i < n; i++) birds.push({ x: t[0] + (R() - 0.5) * 2.2, y: top + (R() - 0.5) * 1.4, z: t[1] + (R() - 0.5) * 2.2, ph: R() * 6.28, dx: (R() - 0.5), dz: (R() - 0.5), off: R() });
    flocks.push({ st: 'perch', birds, cx: t[0], cz: t[1], top, t: 0, hd: R() * TWO_PI, life: 0, turn: (R() < 0.5 ? -1 : 1) * (0.25 + R() * 0.25) }); }
  function scare(f, away) { f.st = 'fly'; f.t = 0; f.life = 16 + R() * 14; f.hd = away; f.turn = (R() < 0.5 ? -1 : 1) * (0.2 + R() * 0.25); for (const b of f.birds) { b.vx = Math.sin(away) * 4; b.vz = Math.cos(away) * 4; b.vy = 2 + R() * 2; b.ph += R(); } }

  const remove = (arr, i) => { root.remove(arr[i].g); arr.splice(i, 1); };

  return {
    tick(dt, cam, G, E) {
      const T = TIERS[(G.fx && G.fx.tier) || 'low'] || TIERS.low, px = G.inCar ? G.car.x : G.player.x, pz = G.inCar ? G.car.z : G.player.z, cx = cam.position.x, cz = cam.position.z, day = E.f > 0.18 && !E.under, sprint = !G.inCar && G.keys && G.keys.ShiftLeft, speed = G.inCar ? Math.abs(G.car.v || 0) : 0;
      root.visible = !E.under; if (E.under) return; const noisy = (sprint ? 1.7 : 1) * (G.inCar ? 1 + speed * 0.12 : 1);
      // ---- spawn / despawn around the camera
      spawnT -= dt; if (spawnT <= 0) { spawnT = 1.2;
        if (day && E.rain < 0.6) {
          if (deer.length < T.deer) { const sp = spot(cx, cz, 38, 95, G); if (sp) { const d = makeDeer(sp[0], sp[1], true); deer.push(d); if (R() < 0.5 && deer.length < T.deer) { const d2 = makeDeer(sp[0] + 3 + R() * 2, sp[1] + 2, false); d2.ry = d.ry; deer.push(d2); } } }
          if (rabbits.length < T.rabbit) { const sp = spot(cx, cz, 22, 70, G); if (sp) rabbits.push(makeRabbit(sp[0], sp[1])); }
          if (flocks.length < T.flocks) spawnFlock(cx, cz, G, T);
        } }
      for (let i = deer.length - 1; i >= 0; i--) { const d = deer[i], far = Math.hypot(d.x - cx, d.z - cz); if (far > 130 || (!day && far > 30)) remove(deer, i); }
      for (let i = rabbits.length - 1; i >= 0; i--) { const d = rabbits[i], far = Math.hypot(d.x - cx, d.z - cz); if (far > 100 || (!day && far > 25)) remove(rabbits, i); }
      // ---- deer
      for (const d of deer) { const dx = px - d.x, dz = pz - d.z, dist = Math.hypot(dx, dz), seen = dist < 38 * noisy;
        d.t -= dt;
        if (d.st === 'graze') { d.head += (1 - d.head) * Math.min(1, dt * 2); if (seen && dist < 30 * noisy) { d.st = 'alert'; d.t = 2.5 + R() * 2; } else if (d.t <= 0) { d.st = 'walk'; d.t = 2 + R() * 3; d.ry += (R() - 0.5) * 2; } d.v *= 0.9; }
        else if (d.st === 'walk') { d.head += (0.4 - d.head) * Math.min(1, dt * 2); d.v += (0.9 - d.v) * Math.min(1, dt * 2); if (seen && dist < 30 * noisy) { d.st = 'alert'; d.t = 2 + R() * 2; } else if (d.t <= 0) { d.st = 'graze'; d.t = 4 + R() * 8; } }
        else if (d.st === 'alert') { d.head += (-0.6 - d.head) * Math.min(1, dt * 4); d.v *= 0.8; d.ry += wrap(angTo(dx, dz) - d.ry) * Math.min(1, dt * 3); if (dist < 17 * noisy || dist < 9) { d.st = 'bolt'; d.t = 6 + R() * 3; d.ry = angTo(-dx, -dz) + (R() - 0.5) * 0.8; } else if (!seen || d.t <= 0) { d.st = dist > 40 ? 'graze' : 'alert'; d.t = 3; } }
        else if (d.st === 'bolt') { d.head += (-0.8 - d.head) * Math.min(1, dt * 4); d.v += (9.5 - d.v) * Math.min(1, dt * 3); const away = angTo(-dx, -dz); d.ry += wrap(away - d.ry) * Math.min(1, dt * 0.8); if (d.t <= 0 && dist > 55) { d.st = 'walk'; d.t = 3; } }
        // move, slide around trees, stay on dry land
        const step = d.v * dt; if (step > 0.001) { let nx = d.x + Math.sin(d.ry) * step, nz = d.z + Math.cos(d.ry) * step; const r = W.collide(nx, nz, 0.7); nx = r[0]; nz = r[1]; const ny = W.heightAt(nx, nz); if (ny < -0.25 || W.roadDist(nx, nz) < 3) { d.ry += 1.3; } else { d.x = nx; d.z = nz; } if (r[2]) d.ry += 0.4 * (R() - 0.3); }
        const y = W.heightAt(d.x, d.z), bound = d.st === 'bolt' ? Math.abs(Math.sin(E.now * 9 + d.ph)) * 0.45 : 0, gait = E.now * (d.st === 'bolt' ? 11 : 4.2) + d.ph, amp = Math.min(1, d.v / 3) * (d.st === 'bolt' ? 0.9 : 0.5);
        d.g.position.set(d.x, y + bound, d.z); d.g.rotation.set(0, d.ry - Math.PI / 2, flat(d.x, d.z, d.ry) * 0.6);
        d.legs.forEach((l, k) => { l.rotation.z = Math.sin(gait + (k === 0 || k === 3 ? 0 : Math.PI)) * amp; });
        // grazing: lower the front end by rotating the whole body down about the hind legs (cheap head-down pose)
        d.g.rotation.z += d.head > 0 ? d.head * 0.28 : 0; }
      // ---- rabbits
      for (const d of rabbits) { const dx = px - d.x, dz = pz - d.z, dist = Math.hypot(dx, dz); d.t -= dt;
        if (d.st === 'sit') { d.hop = 0; if (dist < 9 * noisy) { d.st = 'run'; d.t = 2.5; d.ry = angTo(-dx, -dz) + (R() - 0.5) * 1.2; } else if (d.t <= 0) { d.st = 'hop'; d.t = 0.5 + R() * 1.5; d.ry = R() * TWO_PI; } }
        else if (d.st === 'hop') { d.hop += dt * 5; if (dist < 9 * noisy) { d.st = 'run'; d.t = 2.5; d.ry = angTo(-dx, -dz) + (R() - 0.5) * 1.2; } else if (d.t <= 0) { d.st = 'sit'; d.t = 2 + R() * 5; } }
        else { d.hop += dt * 9; if (d.t <= 0 && dist > 22) d.st = 'sit'; if (Math.sin(E.now * 3 + d.x) > 0.9) d.ry += (R() - 0.5) * 1.6; }
        const sp = d.st === 'run' ? 6.5 : d.st === 'hop' ? 1.4 : 0; if (sp) { let nx = d.x + Math.sin(d.ry) * sp * dt, nz = d.z + Math.cos(d.ry) * sp * dt; const r = W.collide(nx, nz, 0.3); if (W.heightAt(r[0], r[1]) < -0.25) d.ry += 2; else { d.x = r[0]; d.z = r[1]; } }
        const arc = d.st === 'sit' ? 0 : Math.abs(Math.sin(d.hop)) * (d.st === 'run' ? 0.28 : 0.14); d.g.position.set(d.x, W.heightAt(d.x, d.z) + arc, d.z); d.g.rotation.set(0, d.ry - Math.PI / 2, d.st === 'sit' ? 0 : Math.cos(d.hop) * 0.25); }
      // ---- birds: perched in a crown until you come close (or drive by fast), then out they burst, circle, and later land elsewhere or vanish
      for (let fi = flocks.length - 1; fi >= 0; fi--) { const f = flocks[fi], dist = Math.hypot(px - f.cx, pz - f.cz);
        if (f.st === 'perch') { if (dist < 22 * noisy || (sprint && dist < 34) || (G.inCar && speed > 8 && dist < 40)) scare(f, angTo(f.cx - px, f.cz - pz)); else if (dist > 150 || !day) { flocks.splice(fi, 1); continue; } }
        else { f.t += dt; f.hd += f.turn * dt * 0.5; const far = Math.hypot(cam.position.x - f.birds[0].x, cam.position.z - f.birds[0].z);
          for (const b of f.birds) { const tx = Math.sin(f.hd) * 6, tz = Math.cos(f.hd) * 6; b.vx += (tx - b.vx) * dt * 0.9; b.vz += (tz - b.vz) * dt * 0.9; const tvy = f.t < 3 ? 2.2 : (f.t > f.life * 0.6 ? 0.2 : 0.7 * Math.sin(f.t * 0.4 + b.off * 3)); b.vy += (tvy - b.vy) * dt; b.x += b.vx * dt + Math.sin(f.t * 1.3 + b.ph) * 0.3 * dt; b.z += b.vz * dt + Math.cos(f.t * 1.1 + b.ph) * 0.3 * dt; b.y += b.vy * dt; const gy = W.heightAt(b.x, b.z) + 9; if (b.y < gy) b.y += (gy - b.y) * dt * 2; if (b.y > gy + 40) b.vy -= 1; }
          if (f.t > f.life || far > 220) flocks.splice(fi, 1); } }
      if (birdsMesh) { let n = 0; for (const f of flocks) for (const b of f.birds) { if (n >= MAXB) break; let hx, hz, flap = 0, lift = 0;
          if (f.st === 'perch') { hx = f.birds.indexOf(b) * 0.7 + f.hd; hz = 0; b.px = b.x; b.py = b.y; b.pz = b.z; q.setFromEuler(e.set(0, hx, 0)); }
          else { hx = Math.atan2(b.vx, b.vz); flap = Math.sin(E.now * 16 + b.ph) * 0.9 + 0.2; lift = Math.sin(E.now * 4 + b.ph) * 0.1; q.setFromEuler(e.set(0, hx - Math.PI / 2, 0)); }
          // bird geometry points along +x: wings hinge on +/- z
          v.set(b.x, b.y + lift, b.z); m4.compose(v, q, one); birdsMesh.setMatrixAt(n, m4);
          const wq = new THREE.Quaternion(); for (const [mesh, sg] of [[wingL, -1], [wingR, 1]]) { wq.setFromEuler(e.set(sg * flap * (f.st === 'perch' ? 0 : 1) + (f.st === 'perch' ? sg * 1.25 : 0), 0, 0)); const qq = q.clone().multiply(wq); s.set(1, 1, sg); m4.compose(v, qq, s); mesh.setMatrixAt(n, m4); }
          n++; }
        birdsMesh.count = wingL.count = wingR.count = n; for (const m of [birdsMesh, wingL, wingR]) m.instanceMatrix.needsUpdate = true; }
    },
    counts: () => ({ deer: deer.length, rabbits: rabbits.length, flocks: flocks.length, birds: flocks.reduce((a, f) => a + f.birds.length, 0) }),
    _debug: { deer, rabbits, flocks, makeDeer, makeRabbit, spawnFlock },
  };
}
