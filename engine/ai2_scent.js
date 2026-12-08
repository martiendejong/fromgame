// AI II · item 2: scent and tracks. The player leaves a scent trail (stronger when wounded or running, weaker when sneaking, almost nothing
// from a car); rain washes it out. Idle creatures that cross the trail follow it towards you. Footprints (yours in the mud, theirs after
// a night) stay on the ground by day as clues.
import * as THREE from 'three';

const MAXP = 260, MAXPRINT = 240;

export class Scent {
  constructor(a) {
    this.a = a; this.g = a.g; this.pts = []; this.last = null; this.prints = []; this.pn = 0; this.clueDay = -1; this.clueT = 0;
    const geo = new THREE.PlaneGeometry(0.2, 0.42); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x1b1712, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAXPRINT); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.g.scene.add(this.mesh);
    this.dummy = new THREE.Object3D(); this.col = new THREE.Color();
  }
  rain() { return this.g.rain || 0; }
  // add a trail point behind the player
  drop(dt) {
    const g = this.g, P = g.player, car = g.inCar, x = car ? g.car.x : P.x, z = car ? g.car.z : P.z;
    if (!this.last || Math.hypot(x - this.last[0], z - this.last[1]) > (car ? 6 : 1.6)) {
      const sp = car ? 0 : (P.speed || 0), run = sp > 5 ? 1.6 : sp < 2.5 ? 0.5 : 1, hurt = 1 + Math.max(0, (100 - P.hp) / 100) * 1.4, bleed = P.hp < 40 ? 1.3 : 1;
      this.pts.push({ x, z, t: g.time, s: (car ? 0.25 : 1) * run * hurt * bleed * (1 - 0.55 * this.rain()), car, bleed: P.hp < 60 }); if (this.pts.length > MAXP) this.pts.shift(); this.last = [x, z];
      if (!car && !g.underground) { const mud = (this.rain() > 0.2 || g.world.heightAt(x, z) < 0.15) ? 1 : 0.35; if (Math.random() < mud) this.print(x, z, P.a, 'you'); }
    }
    const k = 0.012 + 0.07 * this.rain(); for (const p of this.pts) p.s -= k * dt; while (this.pts.length && this.pts[0].s <= 0) this.pts.shift();
  }
  print(x, z, a, who) {
    const g = this.g, i = this.pn++ % MAXPRINT, y = g.world.heightAt(x, z) + 0.03; this.dummy.position.set(x + (Math.random() - 0.5) * 0.12, y, z + (Math.random() - 0.5) * 0.12); this.dummy.rotation.set(0, a + (Math.random() - 0.5) * 0.3, 0); this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix); this.mesh.setColorAt(i, this.col.setHex(who === 'you' ? 0x3a3027 : 0x6d6a60)); this.mesh.count = Math.min(MAXPRINT, this.pn); this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.prints[i] = { x, z, a, who, day: g.clock.day };
  }
  // a creature that walks at night leaves prints (called from the creature tick)
  creatureStep(c) { if (c.ug || c.sleeping || c.down > 0) return; if (!c.lp) c.lp = [c.x, c.z]; if (Math.hypot(c.x - c.lp[0], c.z - c.lp[1]) > 3.2 && !this.g.world.placeAt(c.x, c.z)) { c.lp = [c.x, c.z]; this.print(c.x, c.z, c.a, 'creature'); } }
  // a point to walk to for a creature that has found the trail, or null
  follow(c) {
    const g = this.g, sense = g.ai2.diff('sense'), range = 14 * sense; let bi = -1, bd = 1e9;
    for (let i = 0; i < this.pts.length; i++) { const p = this.pts[i]; if (p.car || p.s < 0.14) continue; const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < range * (0.5 + Math.min(1.4, p.s)) && d < bd) { bd = d; bi = i; } }
    if (bi < 0) return null; let j = bi; while (j < this.pts.length - 1 && j < bi + 4 && !this.pts[j + 1].car) j++; if (j === bi && bi === this.pts.length - 1) return null; const t = this.pts[j]; return [t.x, t.z];
  }
  // by day: stand near a cluster of creature prints and the game tells you where they came from
  clues(dt) {
    const g = this.g; if (g.isNight() || g.inCar || g.underground) return; this.clueT -= dt; if (this.clueT > 0) return; this.clueT = 1.5; const P = g.player; let n = 0, ax = 0, az = 0;
    for (const p of this.prints) if (p && p.who === 'creature' && Math.hypot(p.x - P.x, p.z - P.z) < 7) { n++; ax += Math.sin(p.a); az += Math.cos(p.a); }
    if (n >= 3 && this.clueDay !== g.clock.day) { this.clueDay = g.clock.day; const dx = -ax / n, dz = -az / n, card = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
      g.say('narrator', `Prints in the dirt, bare and long-toed, a lot of them. Whatever walked here last night was heading ${card}. They were hunting, not wandering.`); g.dir.note('clue', 'found creature footprints'); window.dispatchEvent(new CustomEvent('from:clue', { detail: { kind: 'footprints', n } })); g.flags.found_prints = true; }
  }
  update(dt) { this.drop(dt); this.clues(dt); }
}
