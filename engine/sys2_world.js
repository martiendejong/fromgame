// Systems II: things in the world you can search, climb and use. Searchable furniture with a progress bar, secret doors (bookcases), cellar hatches under rugs,
// loose floorboards, hidden stashes, stoves, wells, ladders and lookout platforms, foraging and water. All data driven from `things`; state is saved per id.
import * as THREE from 'three';
import { rng } from './util.js';
import { ITEMS } from './sys2_data.js';
const mat = c => new THREE.MeshLambertMaterial({ color: c });
const M = { wood: mat(0x6a4f36), dark: mat(0x2f2218), light: mat(0x8d6e4a), rug: mat(0x7a2d2a), metal: mat(0x55575a), black: mat(0x050505), stone: mat(0x77766e) };
const box = (w, h, d, x, y, z, m, parent) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); parent && parent.add(q); return q; };

export class SWorld {
  constructor(S) { this.S = S; this.things = []; this.platforms = []; this.groups = []; this.state = {}; this.foraged = {}; this.noticeT = {}; }
  reset() { for (const gp of this.groups) this.S.g.scene.remove(gp); this.groups = []; this.things = []; this.platforms = []; this.state = {}; this.foraged = {}; this.noticeT = {}; }
  toJSON() { return { state: this.state, foraged: this.foraged }; }
  fromJSON(j) { this.state = (j && j.state) || {}; this.foraged = (j && j.foraged) || {}; this.build(); }
  // ---------------------------------------------------------------- building the things (deterministic from the run seed)
  build() {
    const S = this.S, g = S.g, W = g.world; for (const gp of this.groups) g.scene.remove(gp); this.groups = []; this.things = []; this.platforms = []; for (const pr of (g.settlement && g.settlement.projects) || []) pr.platform = null;
    const seed = (g.story && g.story.seed) || 1, r = rng(seed * 7919 + 13), places = Object.values(W.places).filter(p => p.size && p.doorIn && p.at && p.group).sort((a, b) => a.id < b.id ? -1 : 1);
    const secretKinds = ['bookcase', 'hatch', 'plank'], pool = places.filter(p => !/lighthouse/.test(p.id)); let si = 0;
    const picks = {}; const shuffled = pool.map(p => [r(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]); for (const p of shuffled.slice(0, Math.min(9, shuffled.length))) picks[p.id] = secretKinds[si++ % 3];
    for (const p of places) {
      const hw = p.size[0] / 2, hd = p.size[1] / 2, a = p.a || 0, ca = Math.cos(a), sa = Math.sin(a), toW = (lx, lz) => [p.at[0] + lx * ca + lz * sa, p.at[1] - lx * sa + lz * ca], fy = p.group.position.y + 0.1;
      const grp = new THREE.Group(); grp.position.set(0, 0, 0); g.scene.add(grp); this.groups.push(grp);
      const place = (id, kind, lx, lz, extra = {}) => { const [x, z] = toW(lx, lz), t = { id: p.id + ':' + id, kind, place: p.id, x, z, y: fy, r: extra.r || 1.9, lx, lz, a, state: this.state[p.id + ':' + id] || extra.state0 || 'idle', ...extra }; t.mesh = extra.mesh ? extra.mesh(grp, x, fy, z, a, t) : null; this.things.push(t); return t; };
      const side = r() < 0.5 ? -1 : 1;
      place('cupboard', 'search', side * (hw - 0.9), -hd * 0.3 + r() * hd * 0.5, { r: 1.7, label: 'Search the cupboard', mesh: (gr, x, y, z, ang) => { const m = new THREE.Group(); box(0.6, 1.2, 1.0, 0, 0.6, 0, M.light, m); box(0.62, 0.05, 1.02, 0, 1.22, 0, M.dark, m); m.position.set(x, y, z); m.rotation.y = ang + (side < 0 ? -Math.PI / 2 : Math.PI / 2); gr.add(m); return m; } });
      place('crate', 'search', -side * (hw * 0.5), -hd + 1.0, { r: 1.7, label: 'Search the crates', mesh: (gr, x, y, z, ang) => { const m = new THREE.Group(); box(0.8, 0.7, 0.8, 0, 0.35, 0, M.wood, m); box(0.7, 0.5, 0.7, 0.2, 0.95, 0.1, M.light, m); m.position.set(x, y, z); m.rotation.y = ang + 0.3; gr.add(m); return m; } });
      if (/diner|colony|house|cabin|mansion/.test(p.id) || p.kind === 'diner') place('stove', 'stove', hw * 0.35, -hd + 1.1, { r: 2.0, label: 'Cook at the stove', mesh: (gr, x, y, z, ang) => { const m = new THREE.Group(); box(0.9, 0.9, 0.7, 0, 0.45, 0, M.metal, m); box(0.8, 0.04, 0.6, 0, 0.92, 0, M.dark, m); box(0.1, 1.3, 0.1, 0.35, 0.65, -0.2, M.metal, m); m.position.set(x, y, z); m.rotation.y = ang; gr.add(m); return m; } });
      const sk = picks[p.id];
      if (sk === 'bookcase') place('bookcase', 'secret', -hw * 0.4, -hd + 0.45, { r: 2.0, sk, label: 'Search the bookshelf', photo: 'a hidden room behind a bookcase', mesh: (gr, x, y, z, ang, t) => { const m = new THREE.Group(); const hinge = new THREE.Group(); box(1.8, 2.2, 0.4, 0.9, 1.1, 0, M.wood, hinge); for (let i = 0; i < 4; i++) { box(1.7, 0.05, 0.42, 0.9, 0.3 + i * 0.55, 0, M.dark, hinge); for (let j = 0; j < 6; j++) box(0.13, 0.4, 0.3, 0.2 + j * 0.27, 0.52 + i * 0.55, 0.02, mat([0x7a2d2a, 0x2d4a6a, 0x3a5a3a, 0x6a5a2a][(i + j) % 4]), hinge); } m.add(hinge); box(1.7, 2.1, 0.5, 0.9, 1.05, -0.5, M.black, m); const crate = box(0.6, 0.4, 0.5, 0.9, 0.2, -0.5, M.light, m); crate.visible = false; t.crate = crate; t.hinge = hinge; m.position.set(x - 0.9 * Math.cos(ang), y, z + 0.9 * Math.sin(ang)); m.rotation.y = ang; gr.add(m); return m; } });
      if (sk === 'hatch') place('hatch', 'secret', hw * 0.1, -hd * 0.4, { r: 1.9, sk, label: 'Look under the rug', photo: 'a cellar hatch under a rug', mesh: (gr, x, y, z, ang, t) => { const m = new THREE.Group(); box(1.0, 0.04, 1.0, 0, 0.0, 0, M.black, m); const lid = new THREE.Group(); box(0.95, 0.06, 0.95, 0, 0.02, 0, M.dark, lid); box(0.18, 0.05, 0.05, 0, 0.07, 0.3, M.metal, lid); t.lid = lid; m.add(lid); const rug = box(1.5, 0.03, 1.2, 0, 0.04, 0, M.rug, m); t.rug = rug; m.position.set(x, y, z); m.rotation.y = ang; gr.add(m); return m; } });
      if (sk === 'plank') place('plank', 'secret', -hw * 0.2, hd * 0.2, { r: 1.5, sk, label: 'Pry up the loose floorboard', hidden: true, photo: 'a loose floorboard', mesh: (gr, x, y, z, ang, t) => { const m = new THREE.Group(); box(1.1, 0.03, 0.2, 0, 0.0, 0, mat(0x8d6e4a), m); t.hole = box(1.0, 0.02, 0.14, 0, -0.02, 0, M.black, m); t.hole.visible = false; m.position.set(x, y + 0.01, z); m.rotation.y = ang; gr.add(m); return m; } });
    }
    this.buildLookout(r); this.applyStates(); this.platformsFromProjects();
  }
  applyStates() {
    for (const t of this.things) { if (t.kind !== 'secret') continue; const st = this.state[t.id]; if (st === 'open' || st === 'looted') this.openMesh(t, true); }
  }
  openMesh(t, instant) {
    if (t.sk === 'bookcase' && t.hinge) { t.hinge.rotation.y = -1.7; t.crate.visible = this.state[t.id] !== 'looted'; }
    if (t.sk === 'hatch' && t.lid) { t.rug.rotation.z = 0; t.rug.position.x = 1.2; t.rug.scale.set(0.3, 1, 1); t.lid.rotation.x = -1.6; t.lid.position.z = -0.45; }
    if (t.sk === 'plank' && t.hole) { t.hole.visible = true; t.mesh.children[0].rotation.x = 0.5; }
  }
  // a hunting stand (platform + ladder) near the village, so there is always something to climb
  buildLookout(r) {
    const g = this.S.g, W = g.world, base = W.places.colony || W.places.sheriff || Object.values(W.places).find(p => p.at); if (!base) return;
    for (let i = 0; i < 24; i++) {
      const ang = r() * 6.283, d = 38 + r() * 30, x = base.at[0] + Math.cos(ang) * d, z = base.at[1] + Math.sin(ang) * d; if (W.placeAt(x, z) || W.heightAt(x, z) < 0.2) continue; const q = W.collide(x, z, 4); if (q[2]) continue;
      let ok = true; for (const id in W.places) { const p = W.places[id]; if (p.at && p.size && Math.hypot(p.at[0] - x, p.at[1] - z) < Math.max(...p.size) / 2 + 8) ok = false; } if (!ok) continue;
      this.lookout = this.makePlatform(x, z, 3.3, 1.3, 'Lookout'); return;
    }
  }
  makePlatform(x, z, h, half, name) {
    const g = this.S.g, W = g.world, grp = new THREE.Group(), y0 = W.heightAt(x, z); grp.position.set(x, y0, z); g.scene.add(grp); this.groups.push(grp);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(0.2, h, 0.2, sx * half, h / 2, sz * half, M.wood, grp); if (W.addCircle) W.addCircle(x + sx * half, z + sz * half, 0.22); }
    box(half * 2 + 0.3, 0.14, half * 2 + 0.3, 0, h, 0, M.light, grp); box(half * 2, 0.7, 0.06, 0, h + 0.42, -half, M.wood, grp); box(0.06, 0.7, half * 2, -half, h + 0.42, 0, M.wood, grp); box(0.06, 0.7, half * 2, half, h + 0.42, 0, M.wood, grp);
    const lz = half + 0.45; this.ladderMesh(grp, 0, lz, h); const top = y0 + h + 0.1, plat = { x, z, hx: half + 0.15, hz: half + 0.15, y: top, name }; this.platforms.push(plat);
    this.addLadder(`ladder:${name}:${Math.round(x)}:${Math.round(z)}`, x, z + lz, x, z + half - 0.3, top, name, plat); return plat;
  }
  ladderMesh(grp, x, z, h) { for (const s of [-0.28, 0.28]) box(0.06, h + 0.9, 0.06, x + s, (h + 0.9) / 2, z, M.wood, grp); for (let i = 0; i < Math.floor(h / 0.32); i++) box(0.56, 0.05, 0.05, x, 0.3 + i * 0.32, z, M.wood, grp); }
  addLadder(id, bx, bz, tx, tz, top, name, plat) { const g = this.S.g; this.things.push({ id, kind: 'ladder', x: bx, z: bz, bx, bz, tx, tz, top, y: g.world.heightAt(bx, bz), r: 2.1, state: 'idle', label: 'Climb the ladder', plat, name }); }
  platformsFromProjects() {
    const g = this.S.g, set = g.settlement; if (!set) return; for (const pr of set.projects) if (pr.kind === 'watchtower' && pr.progress >= 100 && !pr.platform) { const half = 1.5; pr.platform = { x: pr.x, z: pr.z, hx: half + 0.2, hz: half + 0.2, y: g.world.heightAt(pr.x, pr.z) + 4.3, name: 'Watchtower' }; this.platforms.push(pr.platform); const lz = half + 0.5; this.ladderMesh(pr.g, 0, lz, 4.2); this.addLadder(`ladder:tower:${Math.round(pr.x)}:${Math.round(pr.z)}`, pr.x, pr.z + lz, pr.x, pr.z + half - 0.3, pr.platform.y, 'Watchtower', pr.platform); }
  }
  floorY(x, z) { const g = this.S.g, p = g.world.placeAt(x, z); return p ? p.group.position.y + 0.1 : g.world.heightAt(x, z); }
  platformAt(x, z) { for (const p of this.platforms) if (Math.abs(x - p.x) < p.hx && Math.abs(z - p.z) < p.hz) return p; return null; }
  // ---------------------------------------------------------------- interaction
  visible(t) { return !(t.hidden && !this.state[t.id + ':seen'] && this.state[t.id] !== 'open' && this.state[t.id] !== 'looted'); }
  candidates(cand, cx, cz) {
    const S = this.S, g = S.g, P = g.player; if (g.inCar || (P.level || 0) !== 0) return;
    const pl = this.platformAt(P.x, P.z);
    for (const t of this.things) {
      if (!this.visible(t)) continue; const d = Math.hypot(t.x - cx, t.z - cz);
      if (t.kind === 'ladder') { const onDeck = pl && pl === t.plat && P.y > pl.y - 0.8; if (onDeck) { const dd = Math.hypot(t.tx - cx, t.tz - cz); if (dd < 2.4) cand(dd, { kind: 'sys2', thing: t, label: 'Climb down (F)' }); } else if (d < t.r && Math.abs(P.y - t.y) < 1.5) cand(d, { kind: 'sys2', thing: t, label: 'Climb the ladder (F)' }); continue; }
      if (d > t.r || (pl && t.kind !== 'work')) { if (d > t.r) continue; }
      cand(d + 0.15, { kind: 'sys2', thing: t, label: this.labelOf(t) });
    }
    for (const f of this.S.fire.fires) { const d = Math.hypot(f.x - cx, f.z - cz); if (d < 2.8) cand(d, { kind: 'sys2', thing: { kind: 'fire', f, id: 'fire' + f.id, x: f.x, z: f.z }, label: f.kind === 'campfire' ? (f.lit ? 'Campfire: cook or add wood (F)' : 'Cold campfire (F)') : 'Lantern (F)' }); }
    { const bk = this.S.fire.nearBurning(8); if (bk) { const p = g.world.places[bk]; cand(2, { kind: 'sys2', thing: { kind: 'burn', id: 'burn:' + bk, x: p.at[0], z: p.at[1], place: bk }, label: 'Fight the fire (F)' }); } }
    const w = this.S.colony && this.S.colony.nearWork(cx, cz); if (w) cand(Math.hypot(w.x - cx, w.z - cz), { kind: 'sys2', thing: { kind: 'work', pr: w, id: 'work:' + w.site, x: w.x, z: w.z }, label: `Work on the ${w.kind} (F) · ${Math.round(w.progress)}%` });
  }
  labelOf(t) {
    const st = this.state[t.id]; if (t.kind === 'secret') return st === 'open' ? (t.sk === 'bookcase' ? 'Take what is behind the bookcase (F)' : 'Take what is hidden (F)') : st === 'looted' ? 'Empty hiding place' : t.label + ' (F)';
    if (t.kind === 'stove') return t.label + ' (F)'; const day = this.S.g.clock.day, d0 = this.state[t.id + ':day']; if (t.kind === 'search' && d0 && day - d0 < 3) return 'Already searched (F)'; return t.label + ' (F)';
  }
  use(t) {
    const S = this.S, g = S.g, P = g.player;
    switch (t.kind) {
      case 'ladder': { const p = this.platformAt(P.x, P.z), down = p && P.y > p.y - 0.8; if (down) return S.body.startClimb({ lx: t.tx, lz: t.tz, ex: t.bx, ez: t.bz + 0.3, y1: t.y, face: Math.PI, dur: 1.8 }); return S.body.startClimb({ lx: t.bx, lz: t.bz - 0.05, ex: t.tx, ez: t.tz, y1: t.top, face: 0, dur: 2.2 }); }
      case 'stove': return S.menu('Stove', S.fire.cookRows(null), 'Esc closes.');
      case 'search': { const d0 = this.state[t.id + ':day']; if (d0 && g.clock.day - d0 < 3) { S.say('You already went through this. Maybe later.'); return; } S.bar(t.label.replace('Search', 'Searching').replace('Pry', 'Prying'), 4 / (1 + 0.08 * S.skills.lv('foraging')), () => this.finishSearch(t), { at: t }); return; }
      case 'secret': { const st = this.state[t.id]; if (st === 'looted') { S.say('Nothing else here.'); return; } if (st === 'open') { this.takeStash(t); return; } S.bar(t.label.replace('Search', 'Searching').replace('Look', 'Looking').replace('Pry', 'Prying'), 4.5, () => this.reveal(t), { at: t }); return; }
      case 'well': { S.bar('Drawing water', 3, () => { const n = S.take('Empty bottle'); if (n) { S.give('Water bottle'); S.say('You fill the bottle with clean water.'); } if (S.body.thirst < 95) { S.body.thirst = Math.min(100, S.body.thirst + 40); S.say('You drink your fill. The water is clean and cold.'); } }, { at: t }); return; }
      case 'work': return S.colony && S.colony.work(t.pr);
      case 'fire': { const f = t.f, rows = S.fire.cookRows(f); if (f.kind === 'lantern') rows.unshift({ label: 'Pick up the lantern', fn: () => S.fire.pickUp(f) }); return S.menu(f.kind === 'campfire' ? 'Campfire' : 'Lantern', rows, 'Esc closes.'); }
      case 'burn': { const it = ['Water bucket', 'Water bottle'].find(n => S.have(n)); if (!it) { S.say('You need a bucket or a bottle of water to fight it.'); return; } return S.fire.douseNearest(it); }
    }
  }
  finishSearch(t) {
    const S = this.S, g = S.g, lv = S.skills.lv('foraging'), pid = t.place, day = g.clock.day; this.state[t.id + ':day'] = day; S.skills.gain('foraging', 2);
    const roll = Math.random() - 0.04 * lv - (S.d('loot') - 1) * 0.3; if (roll > 0.6) { S.say('Dust and old paper. Nothing useful.', 'narrator'); return; }
    const n = S.items.lootAt(pid), extra = lv >= 3 && Math.random() < 0.3 ? S.items.lootAt(pid) : null; for (const i of [n, extra]) if (i) { S.give(i); S.say(`You find: ${i}.`, 'narrator'); }
    S.emit('search', { id: t.id, item: n });
  }
  reveal(t) {
    const S = this.S; this.state[t.id] = 'open'; this.state[t.id + ':seen'] = true; this.openMesh(t); S.skills.gain('foraging', 4);
    S.say(t.sk === 'bookcase' ? 'Behind the books, a click. The bookcase swings open on a hidden alcove.' : t.sk === 'hatch' ? 'Under the rug is a trapdoor. Something is stored down there.' : 'The board comes up. There is something wrapped in cloth underneath.', 'narrator');
    S.g.dir.note('secret', `found a secret: ${t.sk} in ${t.place}`); S.emit('secret', { id: t.id, kind: t.sk, place: t.place });
  }
  takeStash(t) {
    const S = this.S, items = [S.items.lootAt(t.place), S.items.lootAt(t.place)]; const rare = ['Antibiotics', 'Lantern', 'Repair kit', 'Radio', 'Splint', 'Gun oil', 'Lamp oil']; items.push(rare[Math.floor(Math.random() * rare.length)]); this.state[t.id] = 'looted'; if (t.crate) t.crate.visible = false;
    for (const i of items) { S.give(i); S.say(`In the stash: ${i}.`, 'narrator'); } S.emit('stash', { id: t.id, items });
  }
  // plank noticing: walking over a loose floorboard
  update(dt) {
    const S = this.S, P = S.g.player; if (S.g.inCar) return; for (const t of this.things) { if (!t.hidden || this.state[t.id + ':seen']) continue; const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < 2.4) { this.noticeT[t.id] = (this.noticeT[t.id] || 0) + dt * (1 + 0.3 * S.skills.lv('foraging')); if (this.noticeT[t.id] > 2.2) { this.state[t.id + ':seen'] = true; S.say('A floorboard gives under your foot. It is loose.', 'narrator'); } } }
    this.platformsFromProjects();
  }
  // ---------------------------------------------------------------- water and foraging
  nearWater() { const g = this.S.g, P = g.player, W = g.world; for (let a = 0; a < 8; a++) { const x = P.x + Math.cos(a * 0.785) * 1.8, z = P.z + Math.sin(a * 0.785) * 1.8; if (W.heightAt(x, z) < -0.45) return true; } return W.heightAt(P.x, P.z) < -0.45; }
  fillBottle() {
    const S = this.S; if (!this.nearWater()) { S.say('There is no water close enough.'); return false; } if (!S.have('Empty bottle')) { S.say('You have no empty bottle. You cup your hands and drink.'); S.bar('Drinking', 2.5, () => { S.body.thirst = Math.min(100, S.body.thirst + 20); if (Math.random() < 0.4) { S.body.sickT = 80; S.say('The water tastes of mud. Your stomach does not agree.'); } }); return true; }
    S.bar('Filling the bottle', 2.5, () => { if (S.take('Empty bottle')) { S.give('Dirty water'); S.say('You fill the bottle. The water is cloudy. Boil it at a fire first.'); } }); return true;
  }
  forage() {
    const S = this.S, g = S.g, P = g.player; if (g.inCar || g.world.placeAt(P.x, P.z)) { S.say('Go outside, on foot, to forage.'); return false; } const key = Math.round(P.x / 30) + ':' + Math.round(P.z / 30), day = g.clock.day;
    if (this.foraged[key] && day - this.foraged[key] < 3) { S.say('You have picked this place clean. Try somewhere else.'); return false; }
    S.bar('Foraging', 6 / (1 + 0.08 * S.skills.lv('foraging')), () => {
      this.foraged[key] = day; const lv = S.skills.lv('foraging'), night = g.isNight(), roll = Math.random(), out = []; if (night) g.makeNoise && g.makeNoise(P.x, P.z, 10);
      out.push('Firewood'); if (roll < 0.6 + lv * 0.06) out.push(Math.random() < 0.7 ? 'Berries' : Math.random() < 0.5 ? 'Mushrooms' : 'Apple'); if (roll < 0.15 + lv * 0.05) out.push('Berries'); if (Math.random() < 0.12) out.push('Raw meat');
      for (const i of out) { S.give(i); S.say(`You gather: ${i}.`); } S.skills.gain('foraging', 3); S.emit('forage', { items: out });
    }); return true;
  }
  addWell(x, z) { const g = this.S.g; this.things.push({ id: 'well:' + Math.round(x) + ':' + Math.round(z), kind: 'well', x, z, y: g.world.heightAt(x, z), r: 2.6, state: 'idle', label: 'Draw water' }); }
}
