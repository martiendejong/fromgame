// Round 2 places and routines: children playing (tag, hopscotch, swing) with Victor's pinned drawings, funerals and sermons at the chapel ('from:hymn' window event),
// the Colony House rules and roster board (earn your bed), Boyd's flashlight rounds and Donna's keys, and visible NPC routines
// (sleep in beds under blankets, wash and brush teeth at sinks, cook at stoves, pray at the altar, read the notice board).
import * as THREE from 'three';
import * as M from './models.js';
import * as FA from './life2_face.js';
import * as TX from './life2_text.js';
import { CAP } from './life2.js';

const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); m.position.set(x, y, z); m.castShadow = true; return m; };
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const rot = (dir, px, pz) => dir === 0 ? [px, pz] : dir === 1 ? [pz, -px] : dir === 2 ? [-px, -pz] : [-pz, px];
const toW = (pl, lx, lz) => { const c = Math.cos(pl.a), s = Math.sin(pl.a); return [pl.at[0] + lx * c + lz * s, pl.at[1] - lx * s + lz * c]; };
const dirW = (pl, lx, lz) => { const c = Math.cos(pl.a), s = Math.sin(pl.a); return [lx * c + lz * s, -lx * s + lz * c]; };
const KIDS_TXT = { en: ['Tag! You are it!', 'Look, I can hop all the way to eight!', 'Higher! Push me higher!', 'Do you want to play?', 'I am not scared of the dark. Much.', 'Catch me if you can!'], nl: ['Tikkertje! Jij bent het!', 'Kijk, ik kan tot en met acht hinkelen!', 'Hoger! Duw me hoger!', 'Wil je meespelen?', 'Ik ben niet bang in het donker. Niet echt.', 'Vang me als je kan!'] };
const KID_LOOKS = [{ small: true, skin: 0.3, shirt: [0.8, 0.35, 0.3], pants: [0.2, 0.25, 0.4], hair: [0.3, 0.18, 0.08], name: 'Mia' }, { small: true, female: true, skin: 0.6, shirt: [0.3, 0.55, 0.7], pants: [0.35, 0.3, 0.25], hair: [0.08, 0.06, 0.05], name: 'Noor' }, { small: true, skin: 0.45, shirt: [0.85, 0.75, 0.25], pants: [0.25, 0.3, 0.25], hair: [0.55, 0.38, 0.15], name: 'Teun' }, { small: true, female: true, skin: 0.25, shirt: [0.7, 0.4, 0.7], pants: [0.2, 0.2, 0.3], hair: [0.7, 0.35, 0.12], name: 'Lotte' }, { small: true, skin: 0.7, shirt: [0.3, 0.6, 0.4], pants: [0.3, 0.3, 0.35], hair: [0.05, 0.05, 0.05], name: 'Sem' }];

export class Places {
  constructor(L) { this.L = L; this.built = false; this.reset(); }
  get g() { return this.L.g; }
  reset() {
    const g = this.g; for (const o of this.objs || []) o.parent && o.parent.remove(o); for (const k of this.kids || []) { k.h.group.parent && k.h.group.parent.remove(k.h.group); }
    for (const o of this.dyn || []) o.parent && o.parent.remove(o); for (const it of this.inter || []) { const i = g.world.interactables.indexOf(it); if (i >= 0) g.world.interactables.splice(i, 1); }
    this.objs = []; this.dyn = []; this.inter = []; this.kids = []; this.benches = []; this.pots = []; this.play = null; this.built = false; this.service = null; this.svcDay = 0; this.routines = new Map(); this.sleepers = new Map(); this.rtAt = 0; this.stats = { kids: 0, services: 0, sleeping: 0, washes: 0, cooks: 0, prayers: 0, reads: 0, hymns: 0, drawings: 0 }; this.boardAt = 0; this.dayMark = 0; this.minMark = -1; this.paperMeshes = []; this.victorAt = 0;
  }
  // ---------------------------------------------------------------- build the static props once the world exists
  build() {
    const g = this.g, W = g.world; if (this.built || !W.places.church) return; this.built = true;
    this.buildPlay(); this.buildColonyBoard(); this.buildPots();
  }
  free2(x, z, r) { const W = this.g.world; if (W.placeAt(x, z) || W.roadDist(x, z) < 7) return false; for (let a = 0; a < 8; a++) { const q = W.collide(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r, 0.5); if (q[2] || Math.hypot(q[0] - (x + Math.cos(a * 0.785) * r), q[1] - (z + Math.sin(a * 0.785) * r)) > 0.05) return false; } return true; }
  buildPlay() {
    const g = this.g, W = g.world, ch = W.places.church, cl = W.places.clinic; const base = [[ch.at[0] - 24, ch.at[1] + 6], [ch.at[0] - 24, ch.at[1] - 14], [ch.at[0] - 8, ch.at[1] + 34], [ch.at[0] + 8, ch.at[1] + 36], [cl.at[0] - 26, cl.at[1] + 2], [cl.at[0] + 26, cl.at[1] + 4], [-14, 70], [14, 70], [-45, 60], [60, 20]];
    let spot = null; for (const [x, z] of base) { if (this.free2(x, z, 7)) { spot = [x, z]; break; } } if (!spot) { for (let r = 22; r < 90 && !spot; r += 6) for (let a = 0; a < 12; a++) { const x = ch.at[0] + Math.cos(a * 0.52) * r, z = ch.at[1] + Math.sin(a * 0.52) * r; if (this.free2(x, z, 7)) { spot = [x, z]; break; } } }
    if (!spot) spot = [ch.at[0] - 24, ch.at[1] + 6]; const [cx, cz] = spot, cy = W.heightAt(cx, cz), grp = new THREE.Group(); grp.position.set(cx, cy, cz); g.scene.add(grp); this.objs.push(grp); this.play = { x: cx, z: cz, y: cy, g: grp };
    // swing set (frame, bar, two ropes, a seat on a pivot)
    const sw = new THREE.Group(); sw.position.set(4.2, 0, -1.5); grp.add(sw); const wood = 0x6a4a2c;
    for (const sx of [-1.1, 1.1]) for (const sz of [-0.7, 0.7]) { const l = box(0.09, 2.3, 0.09, sx, 1.1, sz * 0.9, wood); l.rotation.z = -sz * 0.0; sw.add(l); } sw.add(box(2.5, 0.1, 0.1, 0, 2.2, 0, wood)); const piv = new THREE.Group(); piv.position.set(0, 2.2, 0); sw.add(piv); for (const sx of [-0.28, 0.28]) piv.add(box(0.025, 1.6, 0.025, sx, -0.8, 0, 0x8a8a8a)); piv.add(box(0.7, 0.05, 0.3, 0, -1.62, 0, 0x7a3b3b)); this.swing = { piv, sw };
    // hopscotch on the ground (chalk)
    const hop = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.6), new THREE.MeshBasicMaterial({ map: canvasTex(128, 360, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(245,245,235,.92)'; x.lineWidth = 4; x.font = 'bold 30px sans-serif'; x.fillStyle = 'rgba(245,245,235,.95)'; x.textAlign = 'center'; const sq = [[0, 0], [0, 1], [-0.5, 2], [0.5, 2], [0, 3], [-0.5, 4], [0.5, 4], [0, 5]]; for (let i = 0; i < 8; i++) { const [px, py] = sq[i]; const X = w / 2 + px * 62 - 31, Y = h - (py + 1) * 44; x.strokeRect(X + 3, Y + 3, 56, 40); x.fillText(String(i + 1), X + 31, Y + 34); } }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); hop.rotation.x = -Math.PI / 2; hop.position.set(-3.2, 0.04, 1.0); hop.userData.noShadow = true; grp.add(hop); this.hop = hop;
    // a bench and Victor's wall of drawings
    this.addBench(grp, -0.2, 4.4, 0); this.buildWall(grp, -4.5, -4.2, 0.4);
  }
  addBench(grp, lx, lz, ry) {
    const b = new THREE.Group(); b.position.set(lx, 0, lz); b.rotation.y = ry; b.add(box(1.7, 0.07, 0.42, 0, 0.45, 0, 0x7a5a38), box(1.7, 0.4, 0.05, 0, 0.72, -0.2, 0x6b4a2c), box(0.07, 0.45, 0.4, -0.75, 0.22, 0, 0x4a3626), box(0.07, 0.45, 0.4, 0.75, 0.22, 0, 0x4a3626)); grp.add(b);
    grp.updateMatrixWorld(true); const seats = []; for (const o of [-0.45, 0.45]) { const v = new THREE.Vector3(o, 0, 0).applyMatrix4(b.matrixWorld), fw = new THREE.Vector3(0, 0, 1).transformDirection(b.matrixWorld); seats.push({ x: v.x, z: v.z, a: Math.atan2(-fw.x, -fw.z), kind: 'bench', y: v.y }); } this.benches.push({ g: b, seats });
  }
  buildWall(grp, lx, lz, ry) {
    const L = this.L, w = new THREE.Group(); w.position.set(lx, 0, lz); w.rotation.y = ry; grp.add(w); w.add(box(0.12, 2.0, 0.12, -1.1, 1.0, 0, 0x5a3a20), box(0.12, 2.0, 0.12, 1.1, 1.0, 0, 0x5a3a20), box(2.4, 1.2, 0.06, 0, 1.4, 0, 0x8a6a42)); this.wall = w; this.paperMeshes = [];
    const spots = [[-0.7, 1.75], [0, 1.75], [0.7, 1.75], [-0.7, 1.1], [0, 1.1], [0.7, 1.1]];
    for (let i = 0; i < 6; i++) { const t = canvasTex(160, 200, (x, cw, ch) => this.drawCrayon(x, cw, ch, i)), m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.68), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); m.position.set(spots[i][0] + (i % 2 ? 0.02 : -0.02), spots[i][1] - 0.1, 0.04); m.rotation.z = (i % 3 - 1) * 0.05; m.visible = i < (L.S.drawings || 2); m.userData.noShadow = true; w.add(m); this.paperMeshes.push(m); }
    w.updateMatrixWorld(true); const wp = new THREE.Vector3(0, 0, 0.9).applyMatrix4(w.matrixWorld), self = this;
    const it = { id: 'l2:victorwall', kind: 'look', place: undefined, x: wp.x, z: wp.z, r: 2.6, get label() { return L.lang() === 'nl' ? 'Bekijk de tekeningen' : 'Look at the drawings'; }, get name() { return L.lang() === 'nl' ? 'Tekeningen van Victor' : "Victor's drawings"; }, get desc() { return self.drawingsText(); } }; this.g.world.interactables.push(it); this.inter.push(it); this.wallPos = { x: wp.x, z: wp.z, ry: ry + 0 };
  }
  drawCrayon(x, w, h, i) {
    x.fillStyle = '#efe6cc'; x.fillRect(0, 0, w, h); x.lineCap = 'round'; x.lineJoin = 'round'; const col = ['#c33', '#36a', '#3a4', '#d90', '#852', '#639'];
    const S = (c, lw, f) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); f(); x.stroke(); };
    if (i === 0) { S('#d9a800', 7, () => { x.moveTo(80, 60); x.lineTo(80, 130); x.moveTo(80, 75); x.lineTo(50, 115); x.moveTo(80, 75); x.lineTo(110, 115); }); S('#222', 4, () => x.arc(80, 45, 14, 0, 7)); S('#c33', 3, () => { x.moveTo(72, 50); x.quadraticCurveTo(80, 60, 88, 50); }); S('#222', 4, () => { x.moveTo(80, 130); x.lineTo(65, 175); x.moveTo(80, 130); x.lineTo(95, 175); }); }
    else if (i === 1) { S('#852', 5, () => { x.rect(35, 80, 90, 80); x.moveTo(30, 80); x.lineTo(80, 40); x.lineTo(130, 80); }); S('#d90', 5, () => x.arc(80, 130, 14, 0, 7)); for (let k = 0; k < 9; k++) S('#36a', 3, () => x.arc(30 + (k % 5) * 25, 20 + (k > 4 ? 170 : 0), 7, 0, 7)); }
    else if (i === 2) { S('#fff', 9, () => { x.moveTo(80, 60); x.lineTo(80, 130); }); S('#999', 2, () => x.rect(74, 55, 12, 75)); S('#3a4', 5, () => { x.rect(95, 100, 16, 36); x.moveTo(103, 100); x.lineTo(103, 88); }); S('#222', 3, () => x.arc(80, 48, 12, 0, 7)); }
    else if (i === 3) { for (let k = 0; k < 4; k++) { const X = 30 + k * 32; S(k === 2 ? '#c33' : '#222', 4, () => { x.arc(X, 60, 9, 0, 7); x.moveTo(X, 69); x.lineTo(X, 115); x.moveTo(X - 14, 85); x.lineTo(X + 14, 85); x.moveTo(X, 115); x.lineTo(X - 10, 150); x.moveTo(X, 115); x.lineTo(X + 10, 150); }); } S('#c33', 6, () => { x.moveTo(50, 40); x.lineTo(110, 160); }); }
    else if (i === 4) { S('#852', 7, () => { x.moveTo(80, 190); x.lineTo(80, 70); }); S('#3a4', 5, () => { x.arc(80, 50, 38, 0, 7); }); for (let k = 0; k < 5; k++) S('#36a', 3, () => { x.moveTo(50 + k * 15, 70); x.lineTo(50 + k * 15, 100); }); S('#c33', 4, () => { x.rect(60, 150, 40, 14); x.moveTo(60, 157); x.lineTo(100, 157); }); }
    else { S('#555', 3, () => { for (let k = 0; k < 4; k++) { x.rect(25 + (k % 2) * 60, 30 + (k > 1 ? 60 : 0), 45, 45); } x.rect(25, 150, 110, 30); }); for (let k = 0; k < 5; k++) S(col[k], 5, () => { x.moveTo(40 + k * 22, 120); x.lineTo(40 + k * 22 + 3, 128); }); S('#d90', 6, () => { x.moveTo(120, 20); x.lineTo(140, 40); x.moveTo(140, 20); x.lineTo(120, 40); }); }
    x.fillStyle = 'rgba(0,0,0,.35)'; x.font = '12px sans-serif'; x.fillText(String(i + 1), 8, 16);
  }
  drawingsText() { const L = this.L, n = L.S.drawings || 2, lang = L.lang(); return (lang === 'nl' ? 'Aan de plank hangen ' + n + ' tekeningen, in krijt en stift. ' : n + ' drawings are pinned to the board, crayon and felt tip. ') + TX.T.DRAWINGS.slice(0, n).map((d, i) => (i + 1) + '. ' + d[lang]).join(' '); }
  // ---------------------------------------------------------------- the Colony House rules and roster board
  buildColonyBoard() {   // the existing wall board of the great hall gets the rules and the roster painted on it
    const g = this.g, pl = g.world.places.colony; if (!pl || !pl.size || !pl.plan) return; const hd = pl.size[1] / 2, L = this.L;
    const items = pl.plan.levels[0].items.filter(i => i.t === 'board'), it0 = items.find(i => i.z > -hd + 3) || items[0] || { x: -3.4, z: -hd + 0.14, len: 2.0 }, len = it0.len || 2.0, [wx, wz] = toW(pl, it0.x, it0.z + 0.17);
    const grp = new THREE.Group(); grp.position.set(wx, pl.group.position.y + 0.09, wz); grp.rotation.y = pl.a; g.scene.add(grp); this.objs.push(grp);
    this.boardCv = document.createElement('canvas'); this.boardCv.width = 640; this.boardCv.height = Math.round(640 * 0.9 / (len - 0.2)); this.boardTex = new THREE.CanvasTexture(this.boardCv); this.boardTex.colorSpace = THREE.SRGBColorSpace; this.boardTex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.2, 0.9), new THREE.MeshBasicMaterial({ map: this.boardTex })); face.position.set(0, 1.5, 0.0); face.userData.noShadow = true; grp.add(face); this.board = { grp, pl };
    const [ix, iz] = toW(pl, it0.x, it0.z + 1.5), self = this, it = { id: 'l2:colonyboard', kind: 'look', place: 'colony', x: ix, z: iz, r: 2.6, get label() { return L.lang() === 'nl' ? 'Lees het huisbord' : 'Read the house board'; }, get name() { return L.lang() === 'nl' ? 'Huisregels en rooster' : 'House rules and roster'; }, get desc() { return self.boardText(); } }; g.world.interactables.push(it); this.inter.push(it); this.board.front = [ix, iz]; this.drawBoard();
  }
  residents() { const g = this.g, ids = new Set(), out = []; for (const n of g.npcs) if (n.alive && (n.cast.home === 'colony' || (g.story.shelter && g.story.shelter[n.id] && g.story.shelter[n.id].id === 'colony'))) { ids.add(n.id); out.push(n); } return out; }
  bedStatus(n) { const E = this.L.S.colony.earn[n.id] || 0, lost = this.L.S.colony.lost.includes(n.id); return { shifts: E, ok: E >= 1 || !lost }; }
  boardText() { const L = this.L, lang = L.lang(), R = TX.T.RULES[lang], res = this.residents(); return R.join(' ') + ' ' + (lang === 'nl' ? 'Rooster: ' : 'Roster: ') + res.map(n => `${n.name.split(' ')[0]} ${this.bedStatus(n).ok ? (lang === 'nl' ? 'heeft een bed' : 'has a bed') : (lang === 'nl' ? 'moet nog werken' : 'must work first')} (${(L.S.colony.earn[n.id] || 0).toFixed(1)} ${lang === 'nl' ? 'uur' : 'h'})`).join('; ') + '.'; }
  drawBoard() {
    if (!this.boardCv) return; const L = this.L, cv = this.boardCv, x = cv.getContext('2d'), lang = L.lang(), R = TX.T.RULES[lang], res = this.residents(), W = cv.width, H = cv.height; x.fillStyle = '#e6dcb8'; x.fillRect(0, 0, W, H); x.strokeStyle = '#4a6a4a'; x.lineWidth = 8; x.strokeRect(4, 4, W - 8, H - 8);
    x.fillStyle = '#3a2a1c'; x.font = 'bold 30px Georgia'; x.textAlign = 'center'; x.fillText(R[0], W / 2, 46); x.textAlign = 'left'; x.font = '17px Georgia';
    const wrap = (t, mx) => { const w = t.split(' '), out = []; let l = ''; for (const q of w) { if ((l + ' ' + q).length > mx) { out.push(l); l = q; } else l = l ? l + ' ' + q : q; } if (l) out.push(l); return out; };
    let y = 78; for (const rule of R.slice(1)) for (const line of wrap(rule, 33)) { x.fillText(line, 22, y); y += 22; } y += 2;
    x.beginPath(); x.moveTo(W / 2 + 4, 62); x.lineTo(W / 2 + 4, H - 20); x.stroke(); x.font = 'bold 20px Georgia'; x.fillText(lang === 'nl' ? 'ROOSTER' : 'ROSTER', W / 2 + 22, 84); x.font = '19px Georgia';
    res.slice(0, 8).forEach((n, i) => { const st = this.bedStatus(n), yy = 116 + i * 28; x.fillStyle = '#3a2a1c'; x.fillText(`${n.name.split(' ')[0]}`, W / 2 + 22, yy); x.fillText(`${(L.S.colony.earn[n.id] || 0).toFixed(1)} ${lang === 'nl' ? 'u' : 'h'}`, W / 2 + 130, yy); x.fillStyle = st.ok ? '#2a6a2a' : '#8a2a2a'; x.fillText(st.ok ? (lang === 'nl' ? 'bed verdiend' : 'bed earned') : (lang === 'nl' ? 'geen bed' : 'no bed'), W / 2 + 190, yy); });
    this.boardTex.needsUpdate = true; this.boardLang = lang;
  }
  // ---------------------------------------------------------------- stove pots with steam
  buildPots() {
    const g = this.g, W = g.world; for (const id of ['diner', 'colony']) { const pl = W.places[id]; if (!pl || !pl.plan) continue; for (const it of pl.plan.levels[0].items) { if (it.t !== 'stove') continue; const [x, z] = toW(pl, it.x, it.z), pot = new THREE.Group(); pot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.17, 10), lam(0x3a3d40)), box(0.3, 0.02, 0.02, 0, 0.1, 0, 0x2a2a2a)); pot.children[0].position.y = 0.09; const steam = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0xe8e8ec, transparent: true, opacity: 0 })); steam.position.y = 0.4; steam.userData.noShadow = true; pot.add(steam); pot.position.set(x + 0.0, pl.group.position.y + 0.09 + 0.93, z); g.scene.add(pot); this.objs.push(pot); this.pots.push({ pot, steam, place: id, x, z, it, on: 0 }); } }
  }
  // ---------------------------------------------------------------- per-frame
  update(dt) {
    const g = this.g, L = this.L, tier = L.tier(); if (!this.built) { this.build(); } if (!this.built) return;
    this.kidsUpdate(dt, tier); this.serviceUpdate(dt); this.routineUpdate(dt); this.visuals(dt); this.minuteTick();
    const lang = L.lang(); if (this.boardCv && this.boardLang !== lang) this.drawBoard(); for (const p of this.pots) { p.on = Math.max(0, p.on - dt * 0.3); p.steam.material.opacity = Math.min(0.5, p.on * 0.5) * (L.reduced() ? 0.5 : 1); p.steam.position.y = 0.4 + (L.reduced() ? 0 : (g.time * 0.15 % 0.3)); }
  }
  minuteTick() {
    const g = this.g, L = this.L, m = Math.floor(g.clock.min); if (m === this.minMark) return; this.minMark = m; const C = L.S.colony, rise = g.pack.clock.sunrise;
    if (C.day !== g.clock.day && m >= rise + 20) { C.lost = this.residents().filter(n => (C.earn[n.id] || 0) < 1).map(n => n.id).filter(() => C.day > 0); C.day = g.clock.day; for (const k of Object.keys(C.earn)) C.earn[k] = 0; this.drawBoard(); }
    for (const n of g.npcs) { if (!n.alive || !n.job || g.isNight()) continue; if (Math.hypot(n.job.x - n.x, n.job.z - n.z) < 5) C.earn[n.id] = (C.earn[n.id] || 0) + 1 / 60 * 1.0; }
    C.earn.player = (g.play && g.play.stats && g.play.stats.chores) || 0; if (m % 30 === 0 && this.boardCv) this.drawBoard();
    // Boyd's rounds (flashlight, pointing at the talisman) and Donna's keys + rules
    const b = g.npcs.find(n => n.id === 'boyd'); if (b && b.alive && b.h && b.h.people) { if (b.round && !b.h._l2light) FA.holdFlashlight(b.h, true); else if (!b.round && b.h._l2light) FA.holdFlashlight(b.h, false); }
  }
  visuals(dt) {
    const g = this.g, b = g.npcs.find(n => n.id === 'boyd'); if (b && b.alive && b.h && b.h.people) { if (b.round && !b.h._l2light) FA.holdFlashlight(b.h, true); else if (!b.round && b.h._l2light) FA.holdFlashlight(b.h, false); }
    if (b && b.alive && b.round && b.h && b.h._f2 && Math.hypot(b.round.list[b.round.i] ? b.round.list[b.round.i].doorOut[0] - b.x : 99, 0) < 5 && b.round.t > 0.5 && !FA.gesturing(b.h)) FA.gesture(b.h, 'point', 1.6);
  }
  loc(pl, lx, lz) { return toW(pl, lx, lz); }
  // ---------------------------------------------------------------- children
  kidsUpdate(dt, tier) {
    const g = this.g, L = this.L, hr = g.clock.min / 60, rain = g.rain || 0, want = !g.isNight() && hr >= 8 && g.clock.min < g.pack.clock.sunset - 70 && rain < 0.5 && this.play && !g.flags.rampage && g.tension < 0.8;
    const N = CAP.kids[tier], P = g.player, c = this.play; if (!c) return; const near = Math.hypot(P.x - c.x, P.z - c.z) < 120;
    if (want && near && !this.kids.length) this.spawnKids(N); if ((!want || !near) && this.kids.length && this.kids.some(k => k.h.group.visible)) { for (const k of this.kids) k.h.group.visible = false; return; }
    if (!want || !near) return; const t = g.time, nowS = performance.now() / 1000;
    for (const k of this.kids) { if (!k.h.group.visible && k.idx < N) k.h.group.visible = true; if (!k.h.group.visible) continue; this.kidStep(k, dt, t); }
    // they chat when you stand near
    if (this.kids.length && !this.kidSay) this.kidSay = 6; this.kidSay -= dt; if (this.kidSay <= 0) { this.kidSay = 7 + rnd() * 8; const k = this.kids.filter(q => q.h.group.visible && Math.hypot(q.x - P.x, q.z - P.z) < 9)[0]; if (k) { const txt = pick(KIDS_TXT[L.lang()]); g.say('npc', txt, k.name); g.audio.npcSpeak({ id: k.id, x: k.x, z: k.z }, txt, g.lang); this.stats.kidLines = (this.stats.kidLines || 0) + 1; } }
  }
  spawnKids(N) {
    const g = this.g, c = this.play; for (let i = 0; i < Math.min(5, N); i++) { const look = { ...KID_LOOKS[i] }, h = M.makeHuman(look, { id: 'kid' + i, female: look.female, canon: false }); if (!h || !h.pose) continue; g.scene.add(h.group); if (h.people) { FA.dress(h, { id: 'kid' + i, cast: { look }, look }, g); }
      const k = { idx: i, id: 'kid' + i, name: look.name, h, x: c.x + (i - 2) * 1.5, z: c.z + 2, a: 0, vx: 0, vz: 0, game: ['tag', 'tag', 'swing', 'hop', 'bench'][i], t: 0, pause: 0, it: i === 0, step: 0, sp: 0 }; this.kids.push(k); this.placeKid(k); h.group.visible = i < N; }
    this.stats.kids = this.kids.length;
  }
  placeKid(k, yoff = 0) { const W = this.g.world; k.h.group.position.set(k.x, W.heightAt(k.x, k.z) + yoff, k.z); k.h.group.rotation.y = k.a; }
  kidStep(k, dt, t) {
    const g = this.g, c = this.play, h = k.h, red = this.L.reduced(); let sp = 0, yoff = 0;
    if (k.game === 'tag') {
      const o = this.kids.find(q => q !== k && q.game === 'tag'); if (!o) return; k.pause = Math.max(0, k.pause - dt);
      if (k.pause <= 0) { let tx, tz, v; if (k.it) { tx = o.x; tz = o.z; v = red ? 1.2 : 3.3; } else { const dx = k.x - o.x, dz = k.z - o.z, d = Math.hypot(dx, dz) || 1; tx = k.x + dx / d * 4 + Math.sin(t * 0.7 + k.idx) * 3; tz = k.z + dz / d * 4 + Math.cos(t * 0.9 + k.idx) * 3; v = red ? 1.1 : 3.0; }
        const rx = tx - c.x, rz = tz - c.z, rr = Math.hypot(rx, rz); if (rr > 8) { tx = c.x + rx / rr * 7.5; tz = c.z + rz / rr * 7.5; }
        const dx = tx - k.x, dz = tz - k.z, d = Math.hypot(dx, dz) || 1, vx = dx / d * v, vz = dz / d * v; k.x += vx * dt; k.z += vz * dt; k.a += angDiff(k.a, Math.atan2(-vx, -vz)) * Math.min(1, dt * 8); sp = v;
        if (k.it && Math.hypot(k.x - o.x, k.z - o.z) < 0.8) { k.it = false; o.it = true; o.pause = 2.4; k.pause = 0; FA.gesture(o.h, 'cheer', 1.2); this.stats.tags = (this.stats.tags || 0) + 1; }
      }
    } else if (k.game === 'hop') {
      const sq = [[0, 0], [0, 1], [-0.5, 2], [0.5, 2], [0, 3], [-0.5, 4], [0.5, 4], [0, 5]], hp = this.hop, s = sq[k.step % 8], tx = hp.position.x + c.x + s[0] * 0.4 + 0.0, tz = hp.position.z + c.z - (s[1] - 2.5) * 0.45; k.pause = Math.max(0, k.pause - dt);
      const dx = tx - k.x, dz = tz - k.z, d = Math.hypot(dx, dz); if (k.pause <= 0) { if (d > 0.12) { const v = red ? 0.7 : 1.5; k.x += dx / d * v * dt; k.z += dz / d * v * dt; sp = v; k.a += angDiff(k.a, Math.atan2(-dx, -dz)) * Math.min(1, dt * 8); yoff = red ? 0 : Math.abs(Math.sin(t * 9)) * 0.14; } else { k.step++; k.pause = 0.5; } }
    } else if (k.game === 'swing') {
      const sw = this.swing; if (h.state !== 'sit') h.setState('sit'); const ang = red ? 0.12 : Math.sin(t * 1.6) * 0.55; sw.piv.rotation.x = ang; const v = new THREE.Vector3(0, -1.62, 0); sw.piv.updateWorldMatrix(true, false); v.applyMatrix4(sw.piv.matrixWorld); k.x = v.x; k.z = v.z; k.a = c.g.rotation.y + Math.PI; h.group.position.set(v.x, v.y - 0.5, v.z); h.group.rotation.set(0, Math.PI, 0); h._off = { x: 0, y: 0.03, z: 0.1 }; h.pose(t, 0, 0); return;
    } else if (k.game === 'bench') { const b = this.benches[0]; if (b) { const s = b.seats[1]; k.x = s.x; k.z = s.z; k.a = s.a; if (h.state !== 'sit') h.setState('sit'); h._off = { x: 0, y: -0.02, z: 0.12 }; h.group.position.set(s.x, s.y, s.z); h.group.rotation.y = s.a; h.pose(t, 0, 0); return; } }
    this.placeKid(k, yoff); h.pose(t, sp, 0);
  }
  // ---------------------------------------------------------------- funerals and sermons
  churchSeats() {
    const pl = this.g.world.places.church; if (!pl || !pl.plan) return []; const out = []; for (const it of pl.plan.levels[0].items) { if (it.t !== 'pew') continue; const len = it.len || 2.4, n = Math.max(1, Math.floor(len / 0.8)); for (let k = 0; k < n; k++) { const off = (k - (n - 1) / 2) * 0.8, [rx, rz] = rot(it.dir || 0, off, 0.0), [x, z] = toW(pl, it.x + rx, it.z + rz), aisle = toW(pl, Math.sign(it.x) * 0.9, it.z + rz); out.push({ x, z, ax: aisle[0], az: aisle[1], row: it.z, a: pl.a }); } }
    return out.sort((a, b) => a.row - b.row);
  }
  startService(kind = 'funeral', deadId = null) {
    const g = this.g, L = this.L, pl = g.world.places.church; if (!pl || this.service) return false; const tier = L.tier(), max = [4, 6, 8, 10][tier];
    const dead = deadId ? g.npcs.find(n => n.id === deadId) : null; const pool = g.npcs.filter(n => L.free(n) && n !== dead && Math.hypot(n.x - pl.at[0], n.z - pl.at[1]) < 260).sort((a, b) => Math.hypot(a.x - pl.at[0], a.z - pl.at[1]) - Math.hypot(b.x - pl.at[0], b.z - pl.at[1]));
    if (pool.length < 2) return false; const pref = ['donna', 'sara', 'fatima', 'boyd', 'tabitha']; const preacher = pool.find(n => pref.includes(n.id)) || pool[0]; const att = pool.filter(n => n !== preacher).slice(0, max);
    const seats = this.churchSeats(), S = { kind, dead, deadName: dead ? dead.name.split(' ')[0] : '', preacher, att, state: 'gather', t: 0, line: 0, hymns: 0, props: [], seats, taken: new Map(), said: 0 };
    L.lock(preacher, 'service'); const lect = toW(pl, -3.2, -pl.size[1] / 2 + 2.6); L.move(preacher, lect[0], lect[1], 60);
    att.forEach((n, i) => { L.lock(n, 'service'); L.endAct(n); const s = seats[i % Math.max(1, seats.length)]; if (s) { S.taken.set(n, s); L.move(n, s.ax, s.az, 60); } else L.move(n, pl.at[0], pl.at[1], 60); });
    if (kind === 'funeral') { const [cx, cz] = toW(pl, 0, -pl.size[1] / 2 + 3.2), cg = new THREE.Group(); cg.add(box(0.7, 0.5, 1.9, 0, 0.45, 0, 0x5a3a20), box(0.74, 0.06, 1.94, 0, 0.72, 0, 0x6a4a2c), box(0.3, 0.06, 0.4, 0, 0.78, -0.4, 0xd8d8d0), box(0.2, 0.08, 0.2, 0.1, 0.8, 0.5, 0x9a2f3a), box(0.16, 0.08, 0.16, -0.1, 0.8, 0.3, 0xd8b64a)); cg.position.set(cx, pl.group.position.y + 0.09, cz); cg.rotation.y = pl.a; g.scene.add(cg); S.props.push(cg); this.dyn.push(cg); }
    this.service = S; this.svcDay = g.clock.day; this.stats.services++; L.note(`${kind === 'funeral' ? 'funeral' : 'sermon'} at the chapel`); return true;
  }
  serviceUpdate(dt) {
    const g = this.g, L = this.L, S = this.service, m = g.clock.min, pl = g.world.places.church;
    if (!S) {   // schedule: the morning after a death, and every seventh day
      this.svcT = (this.svcT || 0) - dt; if (this.svcT > 0 || !pl) return; this.svcT = 3; if (g.isNight() || m < 600 || m > 660 || g.tension > 0.6 || g.flags.rampage || this.L.social.panic.size) return; const F = L.S.funerals;
      const dead = g.npcs.find(n => !n.alive && !F.some(f => f.id === n.id) && (n.diedAt === undefined || g.clock.abs - n.diedAt > 600)); if (dead && this.svcDay !== g.clock.day) { this.startService('funeral', dead.id); return; }
      if (g.clock.day % 7 === 0 && this.svcDay !== g.clock.day) this.startService('sunday'); return;
    }
    S.t += dt; const alive = [S.preacher, ...S.att].filter(n => n.alive);
    if (S.preacher.hostile || alive.some(n => n.afraid || n.hostile) || g.tension > 0.9 || this.L.social.panic.size) return this.endService(true);
    if (S.state === 'gather') {
      let ready = 0; for (const n of S.att) { const s = S.taken.get(n); if (!s) { ready++; continue; } if (n._seated) { ready++; continue; } if (Math.hypot(n.x - s.ax, n.z - s.az) < 1.3 || S.t > 45) { n.x = s.x; n.z = s.z; L.hold(n); n.a = s.a; L.setAct(n, 'service', { state: 'sit', off: [0, 0, 0.12] }); n._seated = true; g.placeNpc(n); ready++; } }
      const lect = toW(pl, -3.2, -pl.size[1] / 2 + 2.6), pr = S.preacher; if (!S.pReady && (Math.hypot(pr.x - lect[0], pr.z - lect[1]) < 1.2 || S.t > 45)) { S.pReady = true; L.hold(pr); pr.a = pl.a + Math.PI; L.setAct(pr, 'preach', { state: 'idle' }); g.placeNpc(pr); }
      if (ready >= S.att.length && S.pReady) { S.state = 'rite'; S.t = 0; this.hymn(S, 'start'); }
      if (S.t > 70) { S.state = 'rite'; S.t = 0; this.hymn(S, 'start'); } return;
    }
    if (S.state === 'rite') {
      const pr = S.preacher, lang = L.lang(), pool = S.kind === 'funeral' ? TX.T.SERMON : TX.T.SUNDAY; if (pr.h._f2 && !FA.gesturing(pr.h) && S.t % 7 > 4) FA.gesture(pr.h, 'nod', 1.2);
      for (const n of S.att) if (n.alive && n.h._f2 && !FA.gesturing(n.h) && rnd() < dt * 0.15) FA.gesture(n.h, S.kind === 'funeral' ? 'hunch' : 'pray', 3); S.att.forEach(n => FA.feel(n, S.kind === 'funeral' ? 'sad' : 'neutral', 2));
      const due = Math.floor((S.t - 5) / 6); while (S.line <= due && S.line < pool.en.length) { const tx = TX.fill(pool[lang][S.line], { d: S.deadName }); pr.h && (S.pReady && L.setAct && null); L.say(pr, tx, true); pr.say = Math.max(pr.say, 4); if (pr.h._actv && pr.h._actv.l2) pr.h._actv.def.state = 'talk'; S.line++; }
      if (S.kind === 'funeral' && !S.mourned && S.t > 20) { S.mourned = true; const w = S.att.filter(n => n.alive).slice(0, 2); w.forEach((n, i) => setTimeout(() => this.g.state === 'play' && L.say(n, pick(TX.T.MOURN[lang]), true), i * 1400)); }
      if (S.t > 30 && S.hymns < 2) this.hymn(S, 'end'); if (S.t > 40 + pool.en.length * 0.0) return this.endService(false);
    }
  }
  hymn(S, which) { const g = this.g, pl = g.world.places.church; S.hymns++; this.stats.hymns++; const P = g.player, near = Math.hypot(P.x - pl.at[0], P.z - pl.at[1]) < 40; try { window.dispatchEvent(new CustomEvent('from:hymn', { detail: { place: 'church', x: pl.at[0], z: pl.at[1], day: g.clock.day, kind: S.kind, which, near, singers: S.att.length + 1 } })); } catch { /* */ } this.lastHymn = { which, kind: S.kind, day: g.clock.day }; }
  endService(aborted) {
    const g = this.g, L = this.L, S = this.service; if (!S) return; this.service = null; const P = g.player, pl = g.world.places.church;
    const people = [S.preacher, ...S.att]; const present = people.filter(n => n.alive && n._seated !== undefined || n === S.preacher).map(n => n.id);
    if (!aborted) { const attended = Math.hypot(P.x - pl.at[0], P.z - pl.at[1]) < 16 && !g.inCar; if (S.kind === 'funeral' && S.dead) L.S.funerals.push({ id: S.dead.id, name: S.dead.name, day: g.clock.day, attendees: present, preacher: S.preacher.id, player: attended }); else L.S.funerals.length < 30 && S.kind === 'sunday' && null;
      if (attended) { g.flags.attended_service = true; for (const n of S.att) n.trust = Math.min(6, (n.trust || 0) + 0.3); g.say('narrator', L.lang() === 'nl' ? 'Je woont de dienst bij. Het geeft de mensen iets terug.' : 'You attend the service. It means something to the people here.'); }
      if (S.kind === 'funeral') for (const n of S.att) { n._grief = true; setTimeout(() => { n._grief = false; }, 200000); } }
    for (const n of people) { delete n._seated; L.unlock(n); } for (const o of S.props) o.parent && o.parent.remove(o); this.dyn = this.dyn.filter(o => !S.props.includes(o));
    this.lastService = { kind: S.kind, aborted, attendees: S.att.length, dead: S.deadName };
  }
  // ---------------------------------------------------------------- routines
  anchors(pl, type) { if (!pl || !pl.plan) return []; return pl.plan.levels[0].items.filter(i => i.t === type).map(it => { const dir = it.dir || 0, [fx, fz] = rot(dir, 0, 1), [x, z] = toW(pl, it.x, it.z), [fxw, fzw] = dirW(pl, fx, fz); return { it, x, z, fx: fxw, fz: fzw, pl }; }); }
  routineUpdate(dt) {
    const g = this.g, L = this.L; this.rtAt -= dt; for (const [id, R] of [...this.routines]) this.stepRoutine(R, dt); if (this.rtAt > 0) return; this.rtAt = 1.5; if (this.service || L.social.panic.size) return;
    const c = g.npcs.filter(n => L.freeLoose(n) && L.dP(n) < 45 && !this.routines.has(n.id) && !L.social.active(n) && !L.cooling(n, 'routine')); if (!c.length || this.routines.size >= 6) return; const n = pick(c), k = this.chooseRoutine(n); if (k) this.startRoutine(n, k);
  }
  chooseRoutine(n) {
    const g = this.g, L = this.L, m = g.clock.min, pc = g.pack.clock, pl = L.placeOf(n), night = g.isNight(), hr = m / 60, meal = [[7, 8.5], [12, 13.5], [17.5, 19]].some(([a, b]) => hr >= a - 0.4 && hr < b);
    if (night && pl && (m >= pc.sunset + 60 || m < pc.sunrise - 10) && g.tension < 0.7 && !g.creatures.some(c => Math.hypot(c.x - n.x, c.z - n.z) < 30)) { return 'sleep'; }
    if (night && pl && m >= pc.sunset + 15 && m < pc.sunset + 100 && this.anchors(pl, 'sink').length && rnd() < 0.5) return 'brush';
    if (!night && pl && m >= pc.sunrise - 5 && m < pc.sunrise + 100 && this.anchors(pl, 'sink').length && rnd() < 0.4) return 'wash';
    if (!night && n.cast.skill === 'cooking' && meal && ['diner', 'colony'].includes(pl && pl.id) && this.anchors(pl, 'stove').length) return 'cook';
    if (!night && (['tabitha', 'sara', 'fatima'].includes(n.id) || rnd() < 0.05) && rnd() < 0.2 && g.world.places.church && Math.hypot(n.x - g.world.places.church.at[0], n.z - g.world.places.church.at[1]) < 160) return 'pray';
    if (!night && (n.cast.home === 'colony' || n.id === 'donna') && this.board && rnd() < 0.25 && Math.hypot(n.x - this.board.pl.at[0], n.z - this.board.pl.at[1]) < 120) return 'board';
    if (!night && n.id === 'victor' && hr > 9 && hr < 16 && this.wallPos && !L.cooling(n, 'draw') && Math.hypot(n.x - this.wallPos.x, n.z - this.wallPos.z) < 200) return 'draw';
    return null;
  }
  startRoutine(n, kind, keep) {
    const g = this.g, L = this.L, pl = L.placeOf(n); const R = { n, kind, state: 'go', t: 0, dur: 14 + rnd() * 8, keep }; L.lock(n, 'routine'); L.endAct(n);
    if (kind === 'sleep') { const beds = this.anchors(pl, 'bed').concat(this.anchors(pl, 'cotbed'), this.anchors(pl, 'cot')).filter(b => !this.sleepers.has(b.pl.id + b.it.x + ':' + b.it.z)); const b = beds.sort((a, c) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(c.x - n.x, c.z - n.z))[0]; if (b) { R.bed = b; this.sleepers.set(b.pl.id + b.it.x + ':' + b.it.z, n.id); R.key = b.pl.id + b.it.x + ':' + b.it.z; const [hx, hz] = rot(b.it.dir || 0, 0, -1), [hwx, hwz] = dirW(pl, hx, hz); R.head = [hwx, hwz]; R.spot = [b.x - hwx * 1.6 + b.fx * 0.0, b.z - hwz * 1.6]; } else { R.spot = [n.x, n.z]; R.roll = true; } L.move(n, R.spot[0], R.spot[1], 40); R.dur = 1e9; }
    else if (kind === 'wash' || kind === 'brush') { const s = this.anchors(pl, 'sink')[0]; R.sink = s; R.spot = [s.x + s.fx * 0.75, s.z + s.fz * 0.75]; L.move(n, R.spot[0], R.spot[1], 40); }
    else if (kind === 'cook') { const s = this.anchors(pl, 'stove')[0]; R.stove = s; R.spot = [s.x + s.fx * 0.75, s.z + s.fz * 0.75]; L.move(n, R.spot[0], R.spot[1], 40); R.dur = 24; }
    else if (kind === 'pray') { const cp = g.world.places.church, al = g.world.interactables.find(o => o.id === 'church:altar') || { x: cp.at[0], z: cp.at[1] }, dx = cp.doorIn[0] - al.x, dz = cp.doorIn[1] - al.z, d = Math.hypot(dx, dz) || 1; R.spot = [al.x + dx / d * 1.5, al.z + dz / d * 1.5]; R.face = [al.x, al.z]; L.move(n, R.spot[0], R.spot[1], 60); R.dur = 18; }
    else if (kind === 'board') { const f = this.board.front; R.spot = [f[0], f[1]]; R.face = [this.board.grp.position.x, this.board.grp.position.z]; L.move(n, f[0], f[1], 60); R.dur = 12; }
    else if (kind === 'draw') { const w = this.wallPos; R.spot = [w.x, w.z]; R.face = [w.x - Math.sin(w.ry) * 2, w.z - Math.cos(w.ry) * 2]; L.move(n, w.x, w.z, 80); R.dur = 24; }
    this.routines.set(n.id, R); this.lastRoutine = { id: n.id, kind }; return R;
  }
  stepRoutine(R, dt) {
    const g = this.g, L = this.L, n = R.n; R.t += dt; const end = () => { if (R.key) this.sleepers.delete(R.key); this.routines.delete(n.id); if (R.mesh) { R.mesh.parent && R.mesh.parent.remove(R.mesh); this.dyn = this.dyn.filter(o => o !== R.mesh); } FA.lie(n.h, false); n.h._off = { x: 0, y: 0, z: 0 }; L.unlock(n); L.cooldown(n, 'routine', 60 + rnd() * 120); };
    if (!n.alive || n.hostile || n.afraid || g.talking === n || !n._l2 || n._l2.tag !== 'routine' || (R.kind !== 'sleep' && R.t > 60 && R.state === 'go')) { if (n._l2 && n._l2.tag === 'routine' || !n._l2) end(); else this.routines.delete(n.id); return; }
    if (R.state === 'go') {
      const d = Math.hypot(n.x - R.spot[0], n.z - R.spot[1]); if (d > 1.5 && R.t < 30) return; R.state = 'do'; R.t = 0; L.hold(n);
      if (R.kind === 'sleep') { if (R.bed) { const b = R.bed, cx = b.x - R.head[0] * 0.85, cz = b.z - R.head[1] * 0.85; n.x = cx; n.z = cz; n.a = Math.atan2(R.head[0], R.head[1]); const top = 0.51 + 0.13; L.setAct(n, 'sleep', { state: 'idle' }); n.h._off = { x: 0, y: top, z: 0 }; FA.lie(n.h, true); L.hold(n); g.placeNpc(n); } else { n.a = (n.h._seed % 6.28); const top = 0.13; L.setAct(n, 'sleep', { state: 'idle' }); n.h._off = { x: 0, y: top, z: 0 }; FA.lie(n.h, true); const mat = new THREE.Group(); mat.add(box(0.95, 0.04, 2.0, 0, 0.02, 0.85, 0x5a4a3a)); mat.position.set(n.x, g.world.heightAt(n.x, n.z) + (L.placeOf(n) ? L.placeOf(n).group.position.y + 0.09 - g.world.heightAt(n.x, n.z) : 0), n.z); mat.rotation.y = n.a; g.scene.add(mat); R.mesh = mat; this.dyn.push(mat); L.hold(n); g.placeNpc(n); }
        const bl = box(0.9, 0.1, 1.0, 0, 0.62 + (R.bed ? 0 : -0.45) + 0.03, 0.55, [0x8c4a4a, 0x46607a, 0x4f6a4a][n.h._seed % 3]); n.h.group.add(bl); n.h._actv.meshes.push(bl); R.lie = true; this.stats.sleeping++; L.say(n, pick(TX.T.ROUTINE.sleep[L.lang()])); return; }
      const f = R.face || (R.sink ? [R.sink.x, R.sink.z] : R.stove ? [R.stove.x, R.stove.z] : null); if (f) L.faceTo(n, f[0], f[1]);
      const def = R.kind === 'pray' ? { state: 'idle' } : R.kind === 'board' ? { state: 'idle', held: 'book' } : R.kind === 'draw' ? { state: 'kneel' } : { state: 'idle' }; L.setAct(n, R.kind, def);
      if (R.kind === 'cook') { const p = this.pots.find(q => q.it === R.stove.it); if (p) R.pot = p; this.stats.cooks++; L.say(n, pick(TX.T.ROUTINE.cook[L.lang()])); } if (R.kind === 'wash' || R.kind === 'brush') { this.stats.washes++; L.say(n, pick(TX.T.ROUTINE.wash[L.lang()])); }
      if (R.kind === 'pray') { this.stats.prayers++; L.say(n, pick(TX.T.ROUTINE.pray[L.lang()])); } if (R.kind === 'board') { this.stats.reads++; L.say(n, pick(TX.T.ROUTINE.notice[L.lang()])); } return;
    }
    if (R.kind === 'sleep') {   // wake up: morning, danger, noise next to the bed, or the activity was dropped (far away)
      const pc = g.pack.clock, m = g.clock.min, awake = (!R.keep && (!g.isNight() || (m > pc.sunrise - 10 && m < pc.sunset - 60))) || g.tension > 0.85 || g.creatures.some(c => Math.hypot(c.x - n.x, c.z - n.z) < 14) || (L.dP(n) < 1.8 && g.keys.KeyF);
      if (!L.actOf(n) || awake) { if (R.bed) { const b = R.bed; n.x = b.x + b.fx * 1.0 - 0.0; n.z = b.z + b.fz * 1.0; } end(); } return;
    }
    if (!L.actOf(n)) { end(); return; }
    const f = R.face || (R.sink ? [R.sink.x, R.sink.z] : R.stove ? [R.stove.x, R.stove.z] : null); if (f && R.kind !== 'draw') L.faceTo(n, f[0], f[1]);
    if (!FA.gesturing(n.h)) FA.gesture(n.h, { wash: 'wash', brush: 'brush', cook: 'stir', pray: 'pray' }[R.kind] || 'nod', 3);
    if (R.pot) R.pot.on = 1;
    if (R.t > R.dur) { if (R.kind === 'wash' || R.kind === 'brush') FA.wash(n.h, 0.8); if (R.kind === 'draw') { const S = L.S; if (S.drawings < 6) { S.drawings++; this.paperMeshes[S.drawings - 1] && (this.paperMeshes[S.drawings - 1].visible = true); this.stats.drawings++; L.cooldown(n, 'draw', 600); L.say(n, L.lang() === 'nl' ? 'Klaar. Dit is een nieuwe.' : 'Finished. This one is new.'); } } end(); }
  }
}
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
