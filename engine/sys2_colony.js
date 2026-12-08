// Systems II: colony building. Village projects (reinforce walls, watchtower, garden, well) on top of settlement.js projects: visible construction stages,
// villagers (carpenters) build them over the days, you can start them, bring planks and work on them yourself. The whole settlement state is saved here
// (settlement.js itself is not saved by the base game), so projects survive a reload.
import * as THREE from 'three';
import { PROJECTS } from './sys2_data.js';
const mat = c => new THREE.MeshLambertMaterial({ color: c });
const C = { wood: mat(0x6a4f36), dark: mat(0x3a2b20), stone: mat(0x77766e), soil: mat(0x4a3626), green: mat(0x4f7a34), flower: mat(0xd8a0c8), water: mat(0x2a4a6a), black: mat(0x080808) };
const box = (g, w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); g.add(q); return q; };

export class Colony {
  constructor(S) {
    this.S = S; const set = S.g.settlement, self = this;
    const paint = set.paintProject.bind(set); set.paintProject = pr => { if (PROJECTS[pr.kind] && pr.kind !== 'watchtower') return self.paint(pr); paint(pr); if (pr.kind === 'watchtower') self.towerLadder(pr); };
    const fin = set.finishProject.bind(set); set.finishProject = (pr, n) => { fin(pr, n); self.finished(pr); };
    const sp = set.startProject.bind(set); set.startProject = kind => { const pr = sp(kind); if (pr) pr.start = S.g.clock.abs; return pr; };
  }
  reset() { /* settlement.init() resets the project list on its own */ }
  // ---- stages (0..4, thresholds as in settlement.js: 10, 35, 65, 100)
  paint(pr) {
    const st = pr.progress >= 100 ? 4 : pr.progress >= 65 ? 3 : pr.progress >= 35 ? 2 : pr.progress >= 10 ? 1 : 0; if (st === pr.stage) return; pr.stage = st; while (pr.g.children.length) pr.g.remove(pr.g.children[0]); const g = pr.g;
    box(g, 4.4, 0.14, 4.4, 0, 0.05, 0, C.dark);
    if (pr.kind === 'walls') { const n = 7; for (let i = 0; i < n; i++) { const x = -3 + i; if (st >= 1) box(g, 0.22, 2.0 + (st >= 3 ? 0.6 : 0), 0.22, x, (2.0 + (st >= 3 ? 0.6 : 0)) / 2, 0, C.wood); } if (st >= 2) { box(g, 6.2, 0.18, 0.1, 0, 0.7, 0.08, C.wood); box(g, 6.2, 0.18, 0.1, 0, 1.3, 0.08, C.wood); } if (st >= 3) { box(g, 6.2, 0.18, 0.1, 0, 0.7, -0.08, C.wood); box(g, 6.2, 0.18, 0.1, 0, 1.3, -0.08, C.wood); box(g, 6.2, 0.18, 0.1, 0, 1.9, 0, C.wood); } if (st >= 4) for (let i = 0; i < n; i++) box(g, 0.1, 0.4, 0.1, -3 + i, 2.8, 0, C.stone); }
    else if (pr.kind === 'garden') { if (st >= 1) box(g, 4, 0.22, 3, 0, 0.15, 0, C.soil); if (st >= 2) for (let i = 0; i < 12; i++) box(g, 0.14, 0.3, 0.14, -1.6 + (i % 6) * 0.65, 0.4, -0.9 + Math.floor(i / 6) * 1.5, C.green); if (st >= 3) for (let i = 0; i < 12; i++) box(g, 0.2, 0.7, 0.2, -1.6 + (i % 6) * 0.65, 0.6, -0.9 + Math.floor(i / 6) * 1.5, C.green); if (st >= 4) { for (let i = 0; i < 6; i++) box(g, 0.2, 0.2, 0.2, -1.6 + i * 0.65, 1.05, -0.9, C.flower); box(g, 4.2, 0.5, 0.08, 0, 0.3, 1.8, C.wood); } }
    else if (pr.kind === 'well') { if (st >= 1) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.5, 10), C.stone); ring.position.y = 0.3; g.add(ring); } if (st >= 2) { const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.52, 10), C.black); hole.position.y = 0.31; g.add(hole); const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.02, 10), C.water); wt.position.y = 0.2; g.add(wt); } if (st >= 3) { box(g, 0.14, 1.9, 0.14, -0.95, 1.2, 0, C.wood); box(g, 0.14, 1.9, 0.14, 0.95, 1.2, 0, C.wood); box(g, 2.2, 0.12, 0.14, 0, 2.15, 0, C.wood); } if (st >= 4) { box(g, 2.5, 0.1, 1.6, 0, 2.35, 0, C.dark); box(g, 0.3, 0.3, 0.3, 0, 1.5, 0, C.wood); } }
  }
  towerLadder(pr) { /* the ladder appears with the finished tower (sys2_world.platformsFromProjects) */ }
  finished(pr) {
    const S = this.S, g = S.g; if (pr.kind === 'garden' && !pr.plotDone) { pr.plotDone = true; g.settlement.plots.push(g.settlement.makePlot(pr.x, pr.z, 0, 10)); }
    if (pr.kind === 'walls') { for (const id in g.world.places) { const p = g.world.places[id]; if (p.size && p.protected) { p.integrity = Math.min(100, (p.integrity ?? 100) + 15); g.settlement.paintDamage(p); } } g.flags.walls_reinforced = true; }
    if (pr.kind === 'well' && !pr.wellDone) { pr.wellDone = true; if (g.world.addCircle) g.world.addCircle(pr.x, pr.z, 1.1); S.world.addWell(pr.x + 0, pr.z + 0); }
    S.emit('project', { kind: pr.kind }); S.skills.gain('repair', 5);
  }
  // ---- player actions
  active(kind) { return this.S.g.settlement.projects.find(p => p.kind === kind && p.progress < 100); }
  isDone(kind) { return this.S.g.settlement.projects.some(p => p.kind === kind && p.progress >= 100); }
  start(kind) {
    const S = this.S, set = S.g.settlement, def = PROJECTS[kind]; if (!def) return null; if (this.active(kind)) { S.say('That is already being built.'); return null; } if (this.isDone(kind) && kind !== 'garden') { S.say('The village already has that.'); return null; }
    if (set.materials < def.cost) { S.say(`The village needs ${def.cost} materials first (${Math.round(set.materials)} in stock). Bring planks or ask the carpenter.`); return null; }
    const pr = set.startProject(kind); if (!pr) { S.say('There is no room left to build.'); return null; } set.materials -= def.cost; S.say(`Work begins: ${def.name}.`, 'narrator'); S.emit('project-start', { kind }); return pr;
  }
  nearWork(cx, cz) { for (const pr of this.S.g.settlement.projects) if (pr.progress < 100 && Math.hypot(pr.x - cx, pr.z - cz) < 6) return pr; return null; }
  work(pr) {
    const S = this.S, g = S.g; if (S.body.stamina < 20) { S.say('You are too tired to work.'); return; }
    S.bar(`Working on the ${pr.kind}`, 4, () => { const plank = S.have('Planks'), add = 4 + (plank ? 8 : 0) + S.skills.lv('repair') * 1.2; if (plank) S.take('Planks'); pr.progress = Math.min(100, pr.progress + add); S.body.stamina = Math.max(0, S.body.stamina - 15 * S.d('stam')); g.settlement.paintProject(pr); if (pr.progress >= 100) g.settlement.finishProject(pr, null); S.skills.gain('repair', 3); S.say(`${pr.kind}: ${Math.round(pr.progress)}%${plank ? ' (planks used)' : ''}`); }, { at: pr });
  }
  rows() {
    const S = this.S, rows = [{ head: 'Village projects' }], set = S.g.settlement; for (const k in PROJECTS) { const d = PROJECTS[k], act = this.active(k), done = this.isDone(k) && k !== 'garden'; rows.push({ label: act ? `${d.name} (${Math.round(act.progress)}%)` : done ? `${d.name} (built)` : `${d.name}`, sub: act ? 'being built' : done ? '' : `${d.cost} materials`, dim: done || (!act && set.materials < d.cost), id: 'proj_' + k, fn: () => { if (!act) this.start(k); else S.say(`${d.name}: ${Math.round(act.progress)}%. Go to the site and work on it (F).`); }, keep: () => S.g.play.mainMenu() }); }
    rows.push({ label: `Add planks to the pile (${Math.round(set.materials)} materials)`, dim: !S.have('Planks'), id: 'proj_planks', fn: () => { if (S.take('Planks')) { set.materials += 2; S.say('You add planks to the village stock.'); } }, keep: () => S.g.play.mainMenu() }); return rows;
  }
  // ---- save: the base game does not save the settlement, so we do
  toJSON() {
    const s = this.S.g.settlement; return { food: s.food, meals: s.meals, materials: s.materials, stock: s.stock, done: s.done, lastDay: s.lastDay, plots: s.plots.map(p => p.growth), projects: s.projects.map(p => ({ kind: p.kind, x: p.x, z: p.z, site: p.site, progress: p.progress })), integrity: Object.fromEntries(Object.values(this.S.g.world.places).filter(p => p.size).map(p => [p.id, Math.round(p.integrity ?? 100)])) };
  }
  fromJSON(j) {
    const S = this.S, g = S.g, s = g.settlement; if (!j) return; for (const k of ['food', 'meals', 'materials', 'lastDay']) if (typeof j[k] === 'number') s[k] = j[k]; if (j.stock) s.stock = j.stock; if (j.done) s.done = j.done;
    for (const pr of s.projects) g.scene.remove(pr.g); s.projects = []; for (const q of j.projects || []) { const grp = new THREE.Group(); grp.position.set(q.x, g.world.heightAt(q.x, q.z), q.z); g.scene.add(grp); const pr = { kind: q.kind, x: q.x, z: q.z, site: q.site, progress: q.progress, g: grp, stage: -1 }; s.projects.push(pr); s.paintProject(pr); if (q.progress >= 100) { if (q.kind === 'greenhouse') s.plots.push(s.makePlot(q.x, q.z, 0, 10)); this.finished(pr); } }
    (j.plots || []).forEach((gr, i) => { if (s.plots[i]) { s.plots[i].growth = gr; s.paintPlot(s.plots[i]); } });
    for (const id in j.integrity || {}) { const p = g.world.places[id]; if (p && p.size) { p.integrity = j.integrity[id]; s.paintDamage(p); } }
  }
}
