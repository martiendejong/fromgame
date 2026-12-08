// The living village: people with skills do work (grow food, repair and build, fix vehicles, make bandages, cook, fish), buildings can be damaged and get repaired,
// building projects grow day by day, newcomers bring their own skills, and people answer requests (keys, food, bandages, planks, repairs).
import * as THREE from 'three';
import * as M from './models.js';

const ROLE_SKILL = [[/farm|bee/i, 'farming'], [/carpent|builder|construct/i, 'repair'], [/mechanic|truck/i, 'mechanic'], [/nurse|doctor|medic/i, 'medicine'], [/cook|baker|chef/i, 'cooking'], [/fisher/i, 'fishing'], [/soldier|sheriff|deputy/i, 'guard'], [/teach|student/i, 'teaching'], [/pastor|priest/i, 'faith'], [/music/i, 'music']];
export const SKILL_TEXT = { farming: 'grows food', repair: 'repairs and builds', mechanic: 'fixes and refuels vehicles', medicine: 'treats the wounded and makes bandages', cooking: 'turns the harvest into meals', fishing: 'fishes in the lake', guard: 'stands watch', teaching: 'teaches the children', faith: 'keeps the chapel and the burials', music: 'plays and lifts spirits' };
export const skillOf = role => { for (const [re, s] of ROLE_SKILL) if (re.test(role || '')) return s; return null; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PLOTS = [{ place: 'colony', lx: 1.0, lz: 1.0, side: 'e' }, { place: 'colony', lx: -1.0, lz: 1.0, side: 'w' }, { place: 'diner', lx: 1.0, lz: -0.2, side: 'e' }];
const SITES = [[-72, 8], [78, -2], [-76, -66], [80, 92], [-72, 60]];

export class Settlement {
  constructor(g) { this.g = g; this.reset(); }
  reset() { this.food = 20; this.meals = 3; this.materials = 6; this.stock = { Bandages: 2 }; this.projects = []; this.done = []; this.plots = []; this.news = []; this.hungry = false; this.lastDay = 0; this.dmgMeshes = new Map(); }
  say(text) { this.news.push({ t: Math.round(this.g.clock.abs), text }); if (this.news.length > 30) this.news.shift(); }
  init() {
    const g = this.g, W = g.world; this.reset();
    for (const o of this.plots) g.scene.remove(o.g);
    this.plots = [];
    for (const d of PLOTS) { const p = W.places[d.place]; if (!p || !p.size) continue; const hw = p.size[0] / 2, lx = d.lx * (hw + 6.5), lz = d.lz * (p.size[1] * 0.1), x = p.at[0] + lx * p.fp.c + lz * p.fp.s, z = p.at[1] - lx * p.fp.s + lz * p.fp.c; this.plots.push(this.makePlot(x, z, p.a, 20 + Math.random() * 55)); }
    for (const id in W.places) { const p = W.places[id]; if (p.size) p.integrity = 100; }
  }
  makePlot(x, z, a, growth) {
    const g = this.g, grp = new THREE.Group(), soil = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 4.4), new THREE.MeshLambertMaterial({ color: 0x4a3626 })); soil.position.y = 0.05; grp.add(soil); const crops = [], mat = new THREE.MeshLambertMaterial({ color: 0x4f7a34 });
    for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1, 0.34), mat.clone()); m.position.set(-2.6 + c * 0.75, 0.1, -1.6 + r * 0.8); grp.add(m); crops.push(m); }
    grp.position.set(x, g.world.heightAt(x, z) + 0.02, z); grp.rotation.y = a; g.scene.add(grp); const plot = { x, z, g: grp, crops, growth, kind: 'crops' }; this.paintPlot(plot); return plot;
  }
  paintPlot(p) { const k = clamp(p.growth / 100, 0.05, 1); for (const c of p.crops) { c.scale.y = 0.2 + k * 0.9; c.position.y = 0.1 + (0.2 + k * 0.9) / 2; c.material.color.setRGB(0.24 + k * 0.5 * (k > 0.9 ? 1 : 0.2), 0.42 + (k > 0.9 ? 0.1 : 0.12), 0.18); } }
  // ---- damage ----
  damage(placeId, amount) {
    const p = this.g.world.places[placeId]; if (!p || !p.size) return; p.integrity = clamp((p.integrity ?? 100) - amount, 0, 100); this.paintDamage(p); if (amount >= 15) this.say(`${p.name.en} was damaged.`);
  }
  paintDamage(p) {
    let m = this.dmgMeshes.get(p.id); const n = Math.min(6, Math.floor((100 - (p.integrity ?? 100)) / 14));
    if (!m) { const grp = new THREE.Group(), hw = p.size[0] / 2, hd = p.size[1] / 2, mat = new THREE.MeshLambertMaterial({ color: 0x2c2118 }), boards = []; for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.06), mat); b.position.set(-hw * 0.65 + (i % 3) * hw * 0.65, 1.0 + (i % 2) * 0.9, hd + 0.2); b.rotation.z = (i % 2 ? 0.25 : -0.3); grp.add(b); boards.push(b); } p.group.add(grp); m = { grp, boards }; this.dmgMeshes.set(p.id, m); }
    m.boards.forEach((b, i) => { b.visible = i < n; });
  }
  // ---- jobs ----
  workers(skill) { return this.g.npcs.filter(n => n.alive && n.cast.skill === skill && !n.hostile && !n.afraid && !n.inVan); }
  jobTarget(n) {
    const g = this.g, W = g.world, skill = n.cast.skill;
    if (skill === 'farming') { const p = this.plots.slice().sort((a, b) => a.growth - b.growth)[0]; return p && { type: 'farm', x: p.x, z: p.z, ref: p }; }
    if (skill === 'repair') { const d = Object.values(W.places).filter(q => q.size && (q.integrity ?? 100) < 90).sort((a, b) => a.integrity - b.integrity)[0]; if (d) return { type: 'fix', x: d.doorOut[0], z: d.doorOut[1], ref: d }; const pr = this.projects.find(q => q.progress < 100); if (pr) return { type: 'build', x: pr.x, z: pr.z, ref: pr }; const home = W.places[n.cast.home]; return home && { type: 'wood', x: home.doorOut[0] + 4, z: home.doorOut[1] + 3 }; }
    if (skill === 'mechanic') { const v = g.vehicles.find(q => !q.driver && q.fuel < 0.95) || g.vehicles[0]; return v && { type: 'engine', x: v.x + 2.5, z: v.z, ref: v }; }
    if (skill === 'medicine') { const c = W.places.clinic; return c && { type: 'tend', x: c.doorIn[0], z: c.doorIn[1] }; }
    if (skill === 'cooking') { const d = W.places.diner; return d && { type: 'cook', x: d.doorIn[0] + 2, z: d.doorIn[1] - 3 }; }
    if (skill === 'fishing') { const l = W.lakeShore || (W.lakeShore = (() => { const L = g.pack.lake, a = Math.atan2(30 - L.at[1], 0 - L.at[0]), r = L.r * 1.02; return [L.at[0] + Math.cos(a) * r, L.at[1] + Math.sin(a) * r]; })()); return { type: 'fish', x: l[0], z: l[1] }; }
    return null;
  }
  // every in-game hour (daytime): hand out work. Skilled people walk to their task.
  assignJobs() {
    const g = this.g, abs = g.clock.abs; if (g.isNight() || g.clock.min > g.pack.clock.sunset - 50) { for (const n of g.npcs) n.job = null; return; }
    for (const n of g.npcs) { if (!n.alive || !n.cast.skill || n.hostile || n.afraid || n.drive || n.inVan) continue; if (n.override && n.override.until > abs && !n.job) continue; const j = this.jobTarget(n); n.job = j; if (j) { n.override = { pos: [j.x, j.z], until: abs + 55 }; n.destKey = null; } }
  }
  // every in-game minute while the village is awake
  tick(minute) {
    const g = this.g, c = g.pack.clock; if (minute % 60 === 7) this.assignJobs(); if (minute === c.sunrise + 20 && this.lastDay !== g.clock.day) { this.lastDay = g.clock.day; this.dawn(); }
    for (const p of this.plots) { p.growth = Math.min(100, p.growth + 0.04 * (g.weather && g.weather.type === 'rain' ? 1.4 : 1)); }
    for (const n of g.npcs) { const j = n.job; if (!n.alive || !j || Math.hypot(j.x - n.x, j.z - n.z) > 5 || g.isNight()) continue; this.work(n, j); }
    if (minute % 60 === 0) for (const p of this.plots) this.paintPlot(p);
  }
  work(n, j) {
    const g = this.g;
    switch (j.type) {
      case 'farm': { const p = j.ref; p.growth += 0.42; if (p.growth >= 100) { const yieldFood = 9 + Math.floor(Math.random() * 6); this.food += yieldFood; p.growth = 12; this.say(`${n.name} harvested ${yieldFood} portions of vegetables.`); if (Math.hypot(n.x - g.player.x, n.z - g.player.z) < 40) g.say('narrator', `${n.name} pulls a crate of vegetables from the field.`); this.paintPlot(p); } break; }
      case 'fish': this.food += 0.05; break;
      case 'cook': { const take = Math.min(this.food, 0.07); this.food -= take; this.meals += take * 1.6; break; }
      case 'tend': { this.stock.Bandages = (this.stock.Bandages || 0) + 0.012; for (const o of g.npcs) if (o.alive && o.hp < 100 && Math.hypot(o.x - n.x, o.z - n.z) < 12) o.hp = Math.min(100, o.hp + 0.06); break; }
      case 'engine': { const v = j.ref; if (v) v.fuel = Math.min(1, v.fuel + 0.006); break; }
      case 'wood': this.materials += 0.1; break;
      case 'fix': { const p = j.ref; if (this.materials < 0.3) { this.materials += 0.08; break; } p.integrity = Math.min(100, (p.integrity ?? 100) + 0.4); this.materials -= 0.035; if (Math.floor(p.integrity) % 7 === 0) this.paintDamage(p); if (p.integrity >= 99.5) { p.integrity = 100; this.paintDamage(p); this.say(`${n.name} finished repairing ${p.name.en}.`); if (Math.hypot(p.at[0] - g.player.x, p.at[1] - g.player.z) < 60) g.say('narrator', `${n.name} nails the last board back on ${p.name.en}.`); n.job = null; } break; }
      case 'build': { const pr = j.ref; if (this.materials < 0.3) { this.materials += 0.08; break; } pr.progress = Math.min(100, pr.progress + 0.16); this.materials -= 0.04; this.paintProject(pr); if (pr.progress >= 100) this.finishProject(pr, n); break; }
    }
  }
  dawn() {
    const g = this.g, alive = g.npcs.filter(n => n.alive).length, need = alive * 0.4 * (g.play ? g.play.hungerMult() : 1); let left = need; const m = Math.min(this.meals, left); this.meals -= m; left -= m; const f = Math.min(this.food, left); this.food -= f; left -= f;
    this.hungry = left > 0.5; if (this.hungry) { g.flags.hunger = true; for (const n of g.npcs) if (n.alive) n.trust = (n.trust || 0) - 0.3; this.say('There was not enough food for everybody.'); } else g.flags.hunger = false;
    const carp = this.workers('repair').length; if (carp && this.materials >= 8 && this.projects.filter(p => p.progress < 100).length < 2 && g.clock.day >= 2 && Math.random() < 0.5) this.startProject();
  }
  startProject(kind) {
    const g = this.g, kinds = ['greenhouse', 'watchtower', 'woodshed']; kind = kind || (this.workers('farming').length && !this.done.includes('greenhouse') ? 'greenhouse' : kinds[Math.floor(Math.random() * kinds.length)]);
    const used = new Set(this.projects.map(p => p.site)), si = SITES.findIndex((s, i) => !used.has(i)); if (si < 0) return null; const [x, z] = SITES[si], grp = new THREE.Group(); grp.position.set(x, g.world.heightAt(x, z), z); g.scene.add(grp);
    const pr = { kind, x, z, site: si, progress: 4, g: grp, stage: -1 }; this.projects.push(pr); this.paintProject(pr); this.say(`A ${kind} is being built.`); g.dir.note('settlement', `building started: ${kind}`); return pr;
  }
  paintProject(pr) {
    const st = pr.progress >= 100 ? 4 : pr.progress >= 65 ? 3 : pr.progress >= 35 ? 2 : pr.progress >= 10 ? 1 : 0; if (st === pr.stage) return; pr.stage = st; while (pr.g.children.length) pr.g.remove(pr.g.children[0]);
    const wood = new THREE.MeshLambertMaterial({ color: 0x6a4f36 }), dark = new THREE.MeshLambertMaterial({ color: 0x3a2b20 }), box = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); pr.g.add(q); return q; };
    const W = pr.kind === 'watchtower' ? 3 : 5, D = pr.kind === 'watchtower' ? 3 : 4; box(W + 0.4, 0.2, D + 0.4, 0, 0.1, 0, dark);
    if (st >= 1) for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) box(0.2, pr.kind === 'watchtower' ? 5 : 2.4, 0.2, x, (pr.kind === 'watchtower' ? 5 : 2.4) / 2, z, wood);
    if (st >= 2) { if (pr.kind === 'greenhouse') { const gl = new THREE.MeshLambertMaterial({ color: 0xaad8d0, transparent: true, opacity: 0.35 }); box(W, 2.2, 0.06, 0, 1.2, -D / 2, gl); box(W, 2.2, 0.06, 0, 1.2, D / 2, gl); box(0.06, 2.2, D, -W / 2, 1.2, 0, gl); } else if (pr.kind === 'watchtower') box(W, 0.2, D, 0, 4.2, 0, wood); else { box(W, 1.8, 0.1, 0, 1.0, -D / 2, wood); box(0.1, 1.8, D, -W / 2, 1.0, 0, wood); } }
    if (st >= 3) { if (pr.kind === 'greenhouse') { const gl = new THREE.MeshLambertMaterial({ color: 0xaad8d0, transparent: true, opacity: 0.35 }); box(0.06, 2.2, D, W / 2, 1.2, 0, gl); box(W, 0.06, D, 0, 2.4, 0, gl); } else if (pr.kind === 'watchtower') { box(W + 0.6, 0.12, D + 0.6, 0, 5.3, 0, dark); box(W, 0.8, 0.1, 0, 4.7, D / 2, wood); } else box(W + 0.6, 0.14, D + 0.6, 0, 2.5, 0, dark); }
    if (st >= 4) { if (pr.kind === 'watchtower') box(0.3, 0.6, 0.3, 0, 5.6, 0, new THREE.MeshLambertMaterial({ color: 0xe8d890 })); }
  }
  finishProject(pr, n) {
    const g = this.g; this.done.push(pr.kind); this.say(`${n ? n.name + ' finished' : 'Finished'} the ${pr.kind}.`); g.dir.note('settlement', `finished building: ${pr.kind}`); g.flags['built_' + pr.kind] = true;
    if (pr.kind === 'greenhouse') this.plots.push(this.makePlot(pr.x, pr.z, 0, 10)); if (Math.hypot(pr.x - g.player.x, pr.z - g.player.z) < 90) g.say('narrator', `The ${pr.kind} is finished.`);
  }
  // abstract time (the player was away): people did their jobs for part of the time
  simulate(minutes) {
    const g = this.g, hours = Math.min(minutes, 1440 * 4) / 60, workHours = hours * 0.45;
    for (const p of this.plots) { p.growth = Math.min(100, p.growth + 0.04 * 60 * hours); }
    for (const n of g.npcs) { if (!n.alive || !n.cast.skill) continue; const j = this.jobTarget(n); if (!j) continue; n.job = null; const steps = Math.floor(workHours * 60 / 8); for (let i = 0; i < steps; i++) { n.x = j.x; n.z = j.z; this.work(Object.assign(n, { x: j.x, z: j.z }), j); if (j.type === 'fix' && j.ref.integrity >= 100) break; } }
    const days = Math.floor(hours / 24); for (let d = 0; d < days; d++) this.dawn();
    for (const pr of this.projects) this.paintProject(pr); for (const p of this.plots) this.paintPlot(p);
  }
  // ---- snapshot for the game master ----
  summary() { const g = this.g; return { food: Math.round(this.food), meals: Math.round(this.meals), materials: Math.round(this.materials), hungry: this.hungry, damaged: Object.values(g.world.places).filter(p => p.size && (p.integrity ?? 100) < 85).map(p => ({ place: p.id, integrity: Math.round(p.integrity) })).slice(0, 5), projects: this.projects.map(p => ({ kind: p.kind, progress: Math.round(p.progress) })), built: this.done, skills: g.npcs.filter(n => n.alive && n.cast.skill).map(n => ({ id: n.id, skill: n.cast.skill })), news: this.news.slice(-4).map(n => n.text) }; }
}
