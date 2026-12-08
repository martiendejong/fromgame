// World II item 3: a small rowing boat on the lake you can get into and row (simple physics: thrust, drag, turning that depends on speed, bobbing,
// shore bounce). W/S row, A/D turn. F at the boat gets in and out. window.__game.world2.boat
import * as THREE from 'three';
import { Builder, col, propMat, G, clamp, lerp, reduced } from './w2_util.js';

export function createBoat(X) {
  const { g, W, group } = X, L = g.pack.lake, hh = (x, z) => W.heightAt(x, z), B = { x: 0, z: 0, h: 0, v: 0, w: 0, aboard: false, ok: false, bob: 0 };
  // spawn: walk from the shore (towards the village) into the water
  { const a0 = Math.atan2(30 - L.at[1], 0 - L.at[0]); let found = null; for (let k = 0; k < 30 && !found; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.12; for (let d = 1.15; d > 0.5; d -= 0.02) { const x = L.at[0] + Math.cos(a) * L.r * d, z = L.at[1] + Math.sin(a) * L.r * d; if (hh(x, z) < -1.2) { found = [x, z, a]; break; } } }
    if (!found) return B; B.x = found[0]; B.z = found[1]; B.h = found[2] + Math.PI / 2; B.ok = true; }
  const b = new Builder(), wood = col(0x7a5a3a), dark = col(0x4a3426), paint = col(0x2a5a7a);
  b.box(1.3, 0.12, 3.0, 0, 0.08, 0, dark); for (const s of [-1, 1]) { b.box(0.1, 0.45, 2.9, s * 0.65, 0.3, 0, paint, 0, 0, -s * 0.18); b.box(0.1, 0.1, 2.9, s * 0.78, 0.55, 0, wood, 0, 0, 0); } b.cone(0.65, 0.9, 4, 0, 0.35, 1.8, paint, Math.PI / 2, Math.PI / 4, 0); b.box(0.6, 0.06, 1.3, 0, 0.62, -0.2, wood); b.box(1.5, 0.06, 0.3, 0, 0.5, 0.5, wood); b.box(0.06, 0.06, 2.2, -0.9, 0.7, 0.3, wood, 0, 0.5, 0.6); b.box(0.06, 0.06, 2.2, 0.9, 0.7, 0.3, wood, 0, -0.5, -0.6);
  const boat = new THREE.Group(); boat.add(b.mesh(propMat())); boat.position.set(B.x, -0.9, B.z); boat.rotation.y = B.h; group.add(boat); B.mesh = boat;
  const spots = []; for (let i = 0; i < 2; i++) spots.push(new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdde8ec, transparent: true, opacity: 0.0, depthWrite: false }))); for (const s of spots) { s.userData.noAO = true; group.add(s); }
  const it = { id: 'w2:boat', kind: 'w2', x: B.x, z: B.z, r: 3.6, get label() { return B.aboard ? 'Step out of the boat · W/S row, A/D turn' : 'Get into the rowing boat'; }, onUse() { B.aboard ? B.leave() : B.board(); } }; W.interactables.push(it);
  B.board = () => { const p = g.player; if (g.inCar || g.underground || g.dead) return; B.aboard = true; B.v = 0; p.x = B.x; p.z = B.z; g.say('narrator', 'You push off from the mud. The oars are heavier than they look.'); };
  B.leave = () => { const p = g.player; for (let r = 2.4; r < 12; r += 1.2) for (let k = 0; k < 16; k++) { const a = B.h + k * 0.3927, x = B.x + Math.cos(a) * r, z = B.z + Math.sin(a) * r; if (hh(x, z) > 0.0 && !W.collide(x, z, 0.4)[2]) { p.x = x; p.z = z; B.aboard = false; B.v = 0; g.say('narrator', 'You climb out onto the bank.'); return; } } g.say('system', 'The bank is too far away to climb out.'); };
  B.tick = (dt, now) => {
    const k = g.keys || {}, p = g.player; if (B.aboard && (g.inCar || g.underground || g.dead || g.state !== 'play')) B.aboard = false;
    if (B.aboard && !g.talking && !g.sleeping) { const thr = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 0.6 : 0), st = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
      B.v += thr * 2.6 * dt; B.v *= Math.pow(0.55, dt); B.w += st * (0.9 + Math.abs(B.v) * 0.3) * dt * 2.2; B.w *= Math.pow(0.04, dt); B.h += B.w * dt * (B.v >= 0 ? 1 : -1) * clamp(Math.abs(B.v) * 0.8 + 0.25, 0, 1.4);
      const nx = B.x + Math.sin(B.h) * B.v * dt, nz = B.z + Math.cos(B.h) * B.v * dt; if (hh(nx, nz) < -0.55 && !W.collide(nx, nz, 0.7)[2]) { B.x = nx; B.z = nz; } else { B.v *= -0.35; if (Math.abs(B.v) > 0.4 && g.audio && g.audio.thump) g.audio.thump(0.15, 110); } }
    B.bob = reduced() ? 0 : Math.sin(now * 1.6) * 0.03; boat.position.set(B.x, -0.9 + B.bob, B.z); boat.rotation.set(reduced() ? 0 : Math.sin(now * 1.1) * 0.03, B.h, reduced() ? 0 : Math.sin(now * 1.4) * 0.04); it.x = B.x; it.z = B.z;
    if (B.aboard) { p.x = B.x - Math.sin(B.h) * 0.2; p.z = B.z - Math.cos(B.h) * 0.2; p.y = -0.9 + 0.45 + B.bob; p.a = B.h + Math.PI; p.h.group.position.set(p.x, p.y, p.z); p.h.group.rotation.y = p.a; p.speed = 0; if (p.vy !== undefined) p.vy = 0; if (p.h.pose) p.h.pose(p.t || 0, 0); }
    // wake rings behind a moving boat
    spots.forEach((s, i) => { const t = (now * 0.7 + i * 0.5) % 1, mov = clamp(Math.abs(B.v) / 1.5, 0, 1); s.position.set(B.x - Math.sin(B.h) * (1.6 + t * 2.2), -0.86, B.z - Math.cos(B.h) * (1.6 + t * 2.2)); s.scale.setScalar(0.5 + t * 1.6); s.material.opacity = (1 - t) * 0.35 * mov; s.visible = mov > 0.05; });
  };
  return B;
}
