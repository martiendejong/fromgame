// Systems II: fire and lanterns. Campfires and a held lantern/torch with fuel and light radius, burn out, rain puts them out faster,
// creatures keep away from the light, and a fire next to a wooden building can set it alight.
import * as THREE from 'three';
import { COOK, ITEMS } from './sys2_data.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = { campfire: 9, lantern: 4.8, torch: 6.5, stove: 0 };   // light radius for creature avoidance (metres)
const MAXFUEL = { campfire: 300, lantern: 480, torch: 30 };

export class Fire {
  constructor(S) {
    this.S = S; this.fires = []; this.held = null; this.burning = {}; this.nid = 1; this.reset0 = true;
    const g = S.g; this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa24a, 0, 26, 1.5); g.scene.add(l); return l; });   // created up front so the shaders never recompile
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd68a })); m.visible = false; this.handMesh = m;
    this.flameMat = [new THREE.MeshBasicMaterial({ color: 0xff7a1c, transparent: true, opacity: 0.85, depthWrite: false }), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.9, depthWrite: false })];
    this.logMat = new THREE.MeshLambertMaterial({ color: 0x3b2a1e }); this.ashMat = new THREE.MeshLambertMaterial({ color: 0x2a2a28 });
  }
  reset() { for (const f of this.fires) this.S.g.scene.remove(f.mesh); for (const k in this.burning) this.clearBurn(k); this.fires = []; this.held = null; this.burning = {}; if (this.handMesh) this.handMesh.visible = false; }
  toJSON() { return { fires: this.fires.map(f => ({ kind: f.kind, x: f.x, z: f.z, fuel: f.fuel, lit: f.lit, stove: f.stove })), held: this.held ? { kind: this.held.kind, fuel: this.held.fuel, on: this.held.on } : null, burning: Object.fromEntries(Object.entries(this.burning).map(([k, v]) => [k, v.left])) }; }
  fromJSON(j) { this.reset(); if (!j) return; for (const f of j.fires || []) this.add(f.kind, f.x, f.z, f.fuel, f.lit, f.stove); if (j.held) this.held = { kind: j.held.kind, fuel: j.held.fuel, on: j.held.on }; for (const k in j.burning || {}) this.ignite(k, j.burning[k], true); }
  // ---- meshes
  makeMesh(kind, lit) {
    const grp = new THREE.Group(), logs = new THREE.Group();
    if (kind === 'campfire') { for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 5), this.logMat); l.rotation.z = Math.PI / 2; l.rotation.y = i * Math.PI / 4 + 0.3; l.position.y = 0.1; logs.add(l); } const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 5, 9), new THREE.MeshLambertMaterial({ color: 0x66655e })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; logs.add(ring); }
    else { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.26, 7), new THREE.MeshLambertMaterial({ color: 0x4a4a46 })); b.position.y = 0.13; logs.add(b); }
    grp.add(logs); const flames = new THREE.Group(), s = kind === 'campfire' ? 1 : 0.35;
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.2 * s * (1 - i * 0.2), 0.8 * s * (1 + i * 0.15), 6), this.flameMat[i % 2]); c.position.set((i - 1) * 0.12 * s, 0.45 * s + 0.1, (i % 2) * 0.1 * s); flames.add(c); }
    flames.visible = lit; grp.add(flames); grp.userData.flames = flames; grp.userData.logs = logs; return grp;
  }
  add(kind, x, z, fuel, lit = true, stove = false) {
    const g = this.S.g, f = { id: this.nid++, kind, x, z, fuel: fuel ?? 120, lit, stove, ph: Math.random() * 6, mesh: this.makeMesh(kind, lit), r: R[kind] || 5 }; f.mesh.position.set(x, f.y = stove ? this.S.world.floorY(x, z) : g.world.heightAt(x, z), z); g.scene.add(f.mesh); this.fires.push(f); return f;
  }
  // ---- placing and fuel
  placeCampfire() {
    const S = this.S, g = S.g, P = g.player; if (g.inCar) { S.say('Get out of the car first.'); return false; }
    if (g.world.placeAt(P.x, P.z)) { S.say('Not indoors. You would burn the place down.'); return false; }
    if (S.count('Firewood') < 3) { S.say('You need three pieces of firewood.'); return false; } if (!S.have('Matches') && !S.have('Lighter')) { S.say('You need matches or a lighter.'); return false; }
    if (g.world.heightAt(P.x, P.z) < -0.4) { S.say('The ground is too wet here.'); return false; }
    if (g.weather && g.weather.type === 'rain' && Math.random() < 0.5) { S.take('Matches'); S.say('The rain drowns the flame. Try again, or find cover.'); return false; }
    const x = P.x - Math.sin(P.a) * 1.6, z = P.z - Math.cos(P.a) * 1.6; for (let i = 0; i < 3; i++) S.take('Firewood'); if (!S.take('Matches') && S.have('Lighter')) { /* a lighter lasts */ } else if (S.have('Matches') && false) { /* noop */ }
    const f = this.add('campfire', x, z, 180); S.say('The campfire catches. Warm light, and the dark keeps its distance.', 'narrator'); S.emit('fire', { kind: 'campfire', x, z }); g.makeNoise && g.makeNoise(x, z, 9); return f;
  }
  nearest(r = 3.2, pred) { const P = this.S.g.player; let b = null, bd = r; for (const f of this.fires) { if (pred && !pred(f)) continue; const d = Math.hypot(f.x - P.x, f.z - P.z); if (d < bd) { bd = d; b = f; } } return b; }
  addFuel(f) {
    const S = this.S; if (!f) return false; const max = MAXFUEL[f.kind] || 200; if (f.fuel >= max - 20) { S.say('It is burning well.'); return false; }
    if (S.take('Firewood')) { f.fuel = Math.min(max, f.fuel + 70); if (!f.lit && S.have('Matches')) { f.lit = true; f.mesh.userData.flames.visible = true; S.say('You coax the embers back to life.'); } else S.say('You add a log.'); return true; }
    S.say('You have no firewood.'); return false;
  }
  relight(f) { const S = this.S; if (f.lit) return false; if (f.fuel <= 0 && !S.take('Firewood')) { S.say('Nothing left to burn.'); return false; } if (!S.have('Matches') && !S.have('Lighter')) { S.say('You need matches.'); return false; } if (!S.take('Matches') && S.have('Lighter')) { /* lighter */ } f.fuel = Math.max(f.fuel, 60); f.lit = true; f.mesh.userData.flames.visible = true; S.say('The fire is lit again.'); return true; }
  douse(f) { const S = this.S; if (!f || !f.lit) return false; f.lit = false; f.mesh.userData.flames.visible = false; S.say('The fire hisses out.'); return true; }
  douseNearest(item) {
    const S = this.S, f = this.nearest(4, q => q.lit), b = this.nearBurning(14); if (!f && !b) { S.say('Nothing is burning nearby.'); return false; }
    if (!S.take(item)) return false; if (b) { S.bar('Throwing water on the fire', 2.5, () => { this.clearBurn(b); S.say('The flames die down. You saved it.', 'narrator'); }); return true; } this.douse(f); return true;
  }
  nearBurning(r) { const P = this.S.g.player; for (const k in this.burning) { const p = this.S.g.world.places[k]; if (p && Math.hypot(p.at[0] - P.x, p.at[1] - P.z) < r + Math.max(...(p.size || [0, 0])) / 2) return k; } return null; }
  // ---- held lantern / torch
  toggleHeld(name) {
    const S = this.S, kind = name.toLowerCase(); if (this.held && this.held.on) { if (this.held.kind === kind) { this.held.on = false; S.say('You put the light out.'); return true; } }
    if (kind === 'torch') { if (!S.take('Torch')) return false; this.held = { kind, fuel: 30, on: true }; S.say('The torch burns with a loud hiss. Creatures hate the flame.', 'narrator'); S.g.torchBoost = Math.max(S.g.torchBoost || 0, S.g.time + 120); return true; }
    if (S.items.durOf('Lantern') <= 0) { S.say('The lantern is broken.'); return false; }
    const keep = this.held && this.held.kind === 'lantern' ? this.held.fuel : (this.lanternFuel || 0); if (keep <= 0 && !S.have('Lamp oil') && !S.have('Candle')) { S.say('The lantern is empty. It needs lamp oil or a candle.'); return false; }
    this.held = { kind: 'lantern', fuel: keep, on: true }; if (keep <= 0) this.refuelLantern(S.have('Lamp oil') ? 'Lamp oil' : 'Candle'); S.say('You light the lantern.'); return true;
  }
  refuelLantern(item) {
    const S = this.S, add = item === 'Lamp oil' ? 240 : 60; if (!S.have('Lantern')) { S.say('You have no lantern.'); return false; } const cur = this.held && this.held.kind === 'lantern' ? this.held.fuel : (this.lanternFuel || 0); if (cur > MAXFUEL.lantern - 30) { S.say('The lantern is full.'); return false; }
    if (!S.take(item)) return false; const v = Math.min(MAXFUEL.lantern, cur + add); if (this.held && this.held.kind === 'lantern') this.held.fuel = v; else this.lanternFuel = v; S.say(`You fill the lantern (${Math.round(v)} minutes of light).`); return true;
  }
  setDown() { const S = this.S, h = this.held; if (!h || h.kind !== 'lantern') return false; const P = S.g.player; this.lanternFuel = h.fuel; this.held = null; const f = this.add('lantern', P.x - Math.sin(P.a) * 1.0, P.z - Math.cos(P.a) * 1.0, h.fuel, h.on); S.take('Lantern'); S.say('You set the lantern down. It keeps the dark off.'); return f; }
  pickUp(f) { const S = this.S; if (f.kind !== 'lantern') return false; this.fires = this.fires.filter(q => q !== f); S.g.scene.remove(f.mesh); S.give('Lantern'); this.lanternFuel = f.fuel; if (f.lit) this.held = { kind: 'lantern', fuel: f.fuel, on: true }; S.say('You take the lantern.'); return true; }
  // ---- cooking at a campfire or a stove
  cookRows(f) {
    const S = this.S, rows = [], skill = S.skills.lv('cooking');
    for (const c of COOK) if (c.in.every(n => S.have(n))) rows.push({ label: c.name, sub: c.in.join(' + '), fn: () => this.cook(c, f), id: 'cook_' + c.out });
    if (f && f.kind === 'campfire') { rows.push({ head: 'Fire' }); rows.push({ label: `Add firewood (${Math.round(f.fuel)} min left)`, dim: !S.have('Firewood'), fn: () => this.addFuel(f) }); if (!f.lit) rows.push({ label: 'Relight', fn: () => this.relight(f) }); else rows.push({ label: 'Put it out', fn: () => this.douse(f) }); }
    if (!rows.length) rows.push({ label: 'Nothing to cook. Raw meat, raw fish, dirty water, canned food.', dim: true, fn: () => {} }); return rows;
  }
  cook(c, f) {
    const S = this.S; if (f && f.kind === 'campfire' && !f.lit) { S.say('The fire is out.'); return false; } if (!c.in.every(n => S.have(n))) return false;
    S.bar('Cooking', 3.5 / (1 + 0.1 * S.skills.lv('cooking')), () => { if (!c.in.every(n => S.have(n))) return; for (const n of c.in) S.take(n); for (let i = 0; i < (c.count || 1); i++) S.give(c.out); S.skills.gain('cooking', 3); S.say(`You make: ${c.out}.`); S.emit('cook', { out: c.out }); }, { at: f });
    return true;
  }
  // ---- buildings on fire
  ignite(placeId, left = 30, quiet) {
    const g = this.S.g, p = g.world.places[placeId]; if (!p || !p.size || this.burning[placeId]) return; const grp = new THREE.Group(); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.8, 6), this.flameMat[i % 2]); c.position.set((i - 2) * p.size[0] * 0.18, 2 + (i % 2) * 0.6, p.size[1] / 2 + 0.3); grp.add(c); } p.group.add(grp); this.burning[placeId] = { grp, left };
    if (!quiet) { this.S.say(`Sparks catch ${p.name ? p.name.en : 'the building'}. It is on fire!`, 'narrator'); this.S.emit('fire', { kind: 'building', place: placeId }); const n = g.npcs.find(q => q.alive && Math.hypot(q.x - p.at[0], q.z - p.at[1]) < 70); if (n) g.npcSpeak(n, 'Fire! Somebody bring water!'); }
  }
  clearBurn(k) { const b = this.burning[k]; if (!b) return; if (b.grp.parent) b.grp.parent.remove(b.grp); delete this.burning[k]; }
  // ---- per frame
  update(dt, dm) {
    const S = this.S, g = S.g, P = g.player, t = S.t, rain = g.weather && g.weather.type === 'rain', night = g.isNight();
    if (P.h && this.handMesh.parent !== P.h.group) P.h.group.add(this.handMesh);
    // fuel
    if (dm > 0) {
      for (const f of this.fires) if (f.lit && !f.stove) { const sheltered = g.world.placeAt(f.x, f.z); f.fuel -= dm * (rain && !sheltered ? 3 : 1) * (f.kind === 'lantern' ? 0.35 : 1); if (f.fuel <= 0) { f.fuel = 0; f.lit = false; f.mesh.userData.flames.visible = false; if (Math.hypot(f.x - P.x, f.z - P.z) < 40) S.say(f.kind === 'lantern' ? 'A lantern burns out.' : 'A campfire burns down to ash.'); } else if (rain && !sheltered && f.kind === 'campfire' && Math.random() < 0.004 * dm && f.fuel < 90) { f.lit = false; f.mesh.userData.flames.visible = false; S.say('The rain puts the campfire out.'); } }
      const h = this.held; if (h && h.on) { h.fuel -= dm * (h.kind === 'torch' ? 1 : 1); if (h.kind === 'lantern') S.items.wear('Lantern', dm / 40); if (h.fuel <= 0 || (h.kind === 'lantern' && S.items.durOf('Lantern') <= 0)) { S.say(h.kind === 'torch' ? 'The torch sputters out.' : 'The lantern gutters and dies.'); if (h.kind === 'lantern') this.lanternFuel = 0; this.held = null; } if (rain && !g.world.placeAt(P.x, P.z) && h && h.kind === 'torch' && Math.random() < 0.01 * dm) { this.held = null; S.say('The rain douses your torch.'); } }
      // sparks: a lit campfire close to a building
      for (const f of this.fires) if (f.lit && f.kind === 'campfire') for (const id in g.world.places) { const p = g.world.places[id]; if (!p.size || this.burning[id]) continue; const reach = Math.hypot(p.size[0], p.size[1]) / 2 + 4; if (Math.hypot(p.at[0] - f.x, p.at[1] - f.z) < reach && Math.random() < 0.012 * dm * S.d('fire') * (night ? 1 : 0.7)) this.ignite(id); }
      for (const k of Object.keys(this.burning)) { const b = this.burning[k]; b.left -= dm; g.settlement && g.settlement.damage(k, 1.1 * dm); if (rain && Math.random() < 0.03 * dm) b.left -= 6; if (b.left <= 0) { this.clearBurn(k); S.say('The fire burns itself out. The building is scorched.'); } }
    }
    // visuals and light assignment
    const lit = this.fires.filter(f => f.lit).map(f => ({ x: f.x, z: f.z, y: f.y + 0.7, i: f.kind === 'campfire' ? 230 : 70, r: f.r, ph: f.ph, fuel: f.fuel, f }));
    const h = this.held; if (h && h.on) lit.push({ x: P.x - Math.sin(P.a) * 0.45, z: P.z - Math.cos(P.a) * 0.45, y: (P.y || 0) + 1.15, i: h.kind === 'torch' ? 150 : 95, r: R[h.kind], ph: 1.7, fuel: h.fuel });
    for (const k in this.burning) { const p = g.world.places[k]; if (p) lit.push({ x: p.at[0], z: p.at[1], y: p.group.position.y + 3, i: 200, r: 14, ph: 3.1, fuel: 99 }); }
    lit.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); const day = g.f > 0.6 ? 0.3 : 1;
    this.lights.forEach((l, i) => { const q = lit[i]; if (!q) { l.intensity = 0; return; } l.position.set(q.x, q.y, q.z); const fl = 0.82 + 0.18 * Math.sin(t * 13 + q.ph) * Math.sin(t * 7.3 + q.ph * 2); l.intensity = q.i * day * fl * (q.fuel < 12 ? q.fuel / 12 : 1) * 1.4; l.distance = 12 + q.r * 1.6; });
    for (const f of this.fires) if (f.lit) { const fl = f.mesh.userData.flames, s = 0.85 + 0.25 * Math.sin(t * 11 + f.ph) + 0.1 * Math.sin(t * 23 + f.ph * 3); fl.scale.set(1 + 0.1 * Math.sin(t * 9 + f.ph), s * clamp(f.fuel / 25, 0.35, 1), 1 + 0.1 * Math.cos(t * 8 + f.ph)); }
    for (const k in this.burning) { const b = this.burning[k]; b.grp.children.forEach((c, i) => { c.scale.y = 0.8 + 0.4 * Math.sin(t * 9 + i * 1.7); }); }
    if (this.handMesh) { this.handMesh.visible = !!(h && h.on) && !g.inCar; if (h && h.on) { this.handMesh.position.set(0.32, 0.95, -0.28); this.handMesh.scale.setScalar(h.kind === 'torch' ? 1.6 : 1.2); } }
    // creatures keep away from fire and from a held light
    if (dt > 0) for (const c of g.creatures) { if (c.down > 0 || c.pleased || c.dead) continue; for (const q of lit) { const dx = c.x - q.x, dz = c.z - q.z, d = Math.hypot(dx, dz); if (d < q.r && d > 0.01) { const push = (1 - d / q.r) * 3.6 + 1.2; c.x += dx / d * push * dt; c.z += dz / d * push * dt; c.alertT = 0; c.fireShy = 1; if (c.demand > 3) c.demand -= dt * 2; } } }
  }
  // lit light sources near a point (other systems: stealth, creature sight)
  lightNear(x, z, r) { for (const f of this.fires) if (f.lit && Math.hypot(f.x - x, f.z - z) < r) return true; return false; }
}
