// Props, activities, accessories, palettes and car seats for the animated people (engine/characters.js).
//  * NPC idle activities (sit, read, eat, lean, chop wood, smoke) chosen by role + time of day, with small procedural props that are children of the person
//  * accessories: hoods, beanies, flat caps, backpacks, satchels, scarves, glasses, ponytails; per-person colour palettes and body build
//  * car seats: seatNpc / unseatNpc put a person inside a vehicle mesh (see the API note at the top of characters.js)
import * as THREE from 'three';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';
import { Z, setHeld, hitStop, pitch, roll, yawB, axes } from './charfx.js';

const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = seed => { let s = seed >>> 0 || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0, (s & 0xffff) / 65535); };
const hex = c => new THREE.Color(c[0], c[1], c[2]).convertSRGBToLinear();

// ---------------------------------------------------------------- merged vertex-coloured props (local space: y up, the person faces -z, so "behind" is +z)
const PM = {};
const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
function bld(parts) {
  const geos = parts.map(([w, h, d, x, y, z, c, ry = 0]) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; });
  const m = new THREE.Mesh(mergeGeometries(geos, false), vmat); m.castShadow = true; m.receiveShadow = true; return m;
}
const WOOD = 0x6b4a2c, DARK = 0x3a2a1c, RAIL = 0x7a5a38;
export function prop(kind) {
  if (!PM[kind]) PM[kind] = ({
    chair: () => bld([[0.44, 0.05, 0.44, 0, 0.46, 0, WOOD], [0.04, 0.44, 0.04, -0.19, 0.22, -0.19, DARK], [0.04, 0.44, 0.04, 0.19, 0.22, -0.19, DARK], [0.04, 0.44, 0.04, -0.19, 0.22, 0.19, DARK], [0.04, 0.44, 0.04, 0.19, 0.22, 0.19, DARK], [0.44, 0.42, 0.04, 0, 0.72, 0.21, WOOD], [0.04, 0.42, 0.04, -0.19, 0.7, 0.21, DARK], [0.04, 0.42, 0.04, 0.19, 0.7, 0.21, DARK]]),
    stool: () => bld([[0.42, 0.06, 0.42, 0, 0.46, 0, 0x7a5a38], [0.36, 0.06, 0.36, 0, 0.4, 0, 0x6b4a2c], [0.05, 0.4, 0.05, -0.14, 0.2, -0.14, DARK], [0.05, 0.4, 0.05, 0.14, 0.2, -0.14, DARK], [0.05, 0.4, 0.05, -0.14, 0.2, 0.14, DARK], [0.05, 0.4, 0.05, 0.14, 0.2, 0.14, DARK]]),
    table: () => bld([[0.95, 0.05, 0.7, 0, 0.74, 0, 0x7a5a38], [0.05, 0.72, 0.05, -0.43, 0.36, -0.3, DARK], [0.05, 0.72, 0.05, 0.43, 0.36, -0.3, DARK], [0.05, 0.72, 0.05, -0.43, 0.36, 0.3, DARK], [0.05, 0.72, 0.05, 0.43, 0.36, 0.3, DARK], [0.22, 0.02, 0.22, 0, 0.78, 0.03, 0xe8e4da], [0.12, 0.03, 0.12, 0, 0.8, 0.03, 0xa0623a], [0.08, 0.1, 0.08, 0.3, 0.83, -0.12, 0xcfd3d8], [0.1, 0.02, 0.2, -0.28, 0.77, 0.0, 0x8a8a8a]]),
    rail: () => bld([[0.1, 1.05, 0.1, -1.0, 0.52, 0, RAIL], [0.1, 1.05, 0.1, 1.0, 0.52, 0, RAIL], [2.2, 0.08, 0.1, 0, 1.0, 0, RAIL], [2.0, 0.07, 0.08, 0, 0.62, 0, RAIL]]),
    stump: () => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.44, 10), new THREE.MeshLambertMaterial({ color: 0x6a5238 })), t = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.02, 10), new THREE.MeshLambertMaterial({ color: 0xb59870 })); c.position.y = 0.22; t.position.y = 0.45; c.castShadow = true; g.add(c, t, bld([[0.9, 0.18, 0.2, 0.75, 0.09, 0.55, 0x4a3a2a, 0.5], [0.8, 0.18, 0.2, 0.95, 0.27, 0.62, 0x5a4630, 0.3], [0.06, 0.04, 0.12, -0.35, 0.02, -0.2, 0xb59870, 0.9], [0.05, 0.04, 0.1, 0.35, 0.02, -0.33, 0xb59870, 0.2]])); return g; },
  })[kind]();
  return PM[kind].clone();
}

// ---------------------------------------------------------------- activities
// off: where the body sits relative to the standing position (holder space), applied to inner.position
const ACT = {
  sit:   { state: 'sit',  props: [['chair', 0, 0, 0.12]], off: [0, 0, 0.12] },
  read:  { state: 'sit',  props: [['chair', 0, 0, 0.12]], off: [0, 0, 0.12], held: 'book' },
  eat:   { state: 'sit',  props: [['chair', 0, 0, 0.12], ['table', 0, 0, -0.62]], off: [0, 0, 0.12], burst: 'Consume', every: [3, 6] },
  eatstand: { state: 'idle', held: 'plate', burst: 'Consume', every: [3, 6] },
  lean:  { state: 'lean', props: [['rail', 0, 0, -0.42]] },
  chop:  { state: 'chop', props: [['stump', 0, 0, -0.75]], held: 'axe' },
  smoke: { state: 'fold', cig: true, burst: 'Consume', every: [5, 9] },
};
const SIT_Y = -0.05;   // body offset for the seated pose on the chair (calibrated against the Sitting_Idle_Loop clip)
const OUTDOOR = new Set(['lean', 'chop', 'smoke']);
export function pickActivity(p, n, game) {
  const role = ((n.cast && n.cast.role) || '').toLowerCase(), skill = n.cast && n.cast.skill, hr = game.clock.min / 60, hh = Math.floor(hr), rr = rnd(hashStr(String(n.id) + ':' + hh)), x = rr();
  const pl = game.world.placeAt(n.x, n.z), night = game.isNight(), meal = (hr >= 7 && hr < 8.5) || (hr >= 12 && hr < 13.5) || (hr >= 17.5 && hr < 19);
  if (pl) {   // indoors: seats at the free spots of the building; the diner serves lunch
    const id = pl.id || (pl.def && pl.def.id) || pl.key; if (id === 'diner') return meal || x < 0.4 ? 'eatstand' : null;
    return night ? (x < 0.35 ? 'read' : x < 0.7 ? 'sit' : null) : (x < 0.25 ? 'sit' : x < 0.42 ? 'read' : meal && x < 0.6 ? 'eat' : null);
  }
  if (night) return null;
  if (meal && x < 0.5) return 'eat';
  const chopper = skill === 'repair' || skill === 'mechanic' || /wood|worker|handy|logger|builder|labou?r/.test(role), guard = skill === 'guard' || /sheriff|deputy/.test(role);
  const y = rr();
  if (chopper && y < 0.5 && hr < 17) return 'chop';
  if (guard) return y < 0.4 ? 'lean' : y < 0.62 ? 'smoke' : y < 0.75 ? 'sit' : null;
  if (/boy|teen|child/.test(role) || (n.cast.look && n.cast.look.small)) return y < 0.5 ? 'sit' : null;
  return y < 0.28 ? 'sit' : y < 0.42 ? 'read' : y < 0.56 ? 'lean' : y < 0.68 ? 'smoke' : null;
}
export function endActivity(p, now) {
  const A = p._actv; if (!A) return; for (const m of A.meshes) m.parent && m.parent.remove(m); if (A.cig) { A.cig.parent && A.cig.parent.remove(A.cig); } if (A.def.held) setHeld(p, null); p._actv = null; p._off = { x: 0, y: 0, z: 0 }; p._cool = now + 25; p._fold = 0;
  if (p.state !== 'die') p.setState('idle');
}
const CIG = (() => { const g = new THREE.Group(), w = new THREE.MeshLambertMaterial({ color: 0xf0ece0 }), e = new THREE.MeshBasicMaterial({ color: 0xff5a1a }); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 5), w); a.rotation.x = Math.PI / 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 5, 4), e); b.position.z = -0.036; g.add(a, b); g.userData.ember = b; return g; })();
export function startActivity(p, kind, now) {
  const def = ACT[kind]; if (!def) return false; const meshes = [];
  for (const [k, x, y, z] of def.props || []) { const m = prop(k); m.position.set(x, y, z); p.group.add(m); meshes.push(m); }
  const A = { kind, def, meshes, t0: now, nextB: now + 2 + Math.random() * 3 }; p._actv = A;
  if (def.held) setHeld(p, def.held);
  if (def.cig) { const T = Z.S.body[p.gender], I = T.info, c = CIG.clone(true); c.userData.ember = c.children[1]; const wrap = new THREE.Group(); wrap.matrixAutoUpdate = false; wrap.matrix.copy(T.rest.Head.inv); c.position.set(I.headCx - 0.012, I.top - 0.158, I.headCz + 0.1); wrap.add(c); p.bones.Head.add(wrap); A.cig = wrap; A.ember = c.children[1]; }
  const o = def.off || [0, 0, 0]; p._off = { x: o[0], y: (def.state === 'sit' ? SIT_Y : 0) + o[1], z: o[2] };
  p.setState(def.state); return true;
}

// start hook for the game's peopleAnim(n, sp): returns true when this module owns the animation state for the frame
export function npcTick(p, n, game, sp) {
  const now = performance.now() / 1000; p.speaking = n.say > 0; const A = p._actv;
  const P = game.player, d2 = (P.x - n.x) ** 2 + (P.z - n.z) ** 2, talking = game.talking === n;
  if (p._seat) return true;
  if (A) {
    const seated = A.def.state === 'sit', bad = sp > 0.15 || (n.wp && n.wp.length) || n.hostile || n.afraid || d2 > 75 * 75 || (n.job && Math.hypot(n.job.x - n.x, n.job.z - n.z) < 3.4 && !game.isNight()) || (talking && !seated) || (OUTDOOR.has(A.kind) && game.world.placeAt(n.x, n.z)) || (!game.world.placeAt(n.x, n.z) && game.isNight());
    if (bad || !n.alive || p.state === 'die' || p.state === 'hit') { endActivity(p, now); return false; }
    const st = talking && seated ? 'sittalk' : A.def.state; if (p.state !== st) p.setState(st);
    if (A.def.burst && now > A.nextB && !talking) { A.nextB = now + A.def.every[0] + Math.random() * (A.def.every[1] - A.def.every[0]); p.fire(A.def.burst, { speed: 1, fade: 0.25 }); if (A.ember) A.emberUntil = now + 1.3; }
    if (A.ember) { const on = A.emberUntil > now; A.ember.scale.setScalar(on ? 2.2 : 1); }
    p.lookAtRaw = talking ? P : null; return true;
  }
  // start: idle for a moment, near the player, once in a while
  if (!n.alive || sp > 0.1 || (n.wp && n.wp.length) || talking || n.hostile || n.afraid || p.state !== 'idle' || game.inCar === undefined) { p._idleAt = now; return false; }
  if (now < (p._cool || 0) || now - (p._idleAt || now) < 3.5 || d2 > 55 * 55 || now < (p._nextPick || 0)) return false;
  p._nextPick = now + 1.5 + Math.random(); const kind = pickActivity(p, n, game);
  if (kind && game.world.collide) { const r = game.world.collide(n.x + Math.sin(n.a) * 0.45, n.z + Math.cos(n.a) * 0.45, 0.3); if (Math.hypot(r[0] - (n.x + Math.sin(n.a) * 0.45), r[1] - (n.z + Math.cos(n.a) * 0.45)) > 0.05 && ACT[kind].props) return false; }   // something solid right behind the person
  if (kind) startActivity(p, kind, now); return !!kind;
}
// end hook: where the head looks (the player, the speaker, a passer-by) and glances
const TG = { x: 0, y: 0, z: 0 };
export function npcLook(p, n, game) {
  const now = performance.now() / 1000, P = game.player, talking = game.talking === n, d = Math.hypot(P.x - n.x, P.z - n.z);
  if (p._seat) { p.lookAt(null); return; }
  if (n._lookAt && n._lookAt.until > now) { p.lookAt(n._lookAt); return; }   // round 2: emotes and group reactions steer the gaze (engine/life2.js)
  if (talking) { p.lookAt(P); return; }
  if (game.talking && game.talking !== n && game.talking.alive && p.state !== 'die') { const s = game.talking, ds = Math.hypot(s.x - n.x, s.z - n.z); if (ds < 7 && d < 30) { TG.x = s.x; TG.z = s.z; TG.y = s.gy || 0; p.lookAt(TG); return; } }   // listening to the conversation
  if (!game.inCar && d < 9 && p.state !== 'die' && !(n.hostile && !n.afraid)) {   // a passer-by notices you now and then
    const g = p._gz || (p._gz = { until: 0, next: now + (p._seed % 5) });
    if (now > g.next) { g.until = now + 1.4 + (p._seed % 3) * 0.5; g.next = g.until + 3 + ((p._seed >> 3) % 6); }
    if (now < g.until || (p.state === 'idle' && d < 4.5)) { p.lookAt(P); return; }
  }
  p.lookAt(p._actv && p._actv.def.held === 'book' ? null : null);
}

// ---------------------------------------------------------------- accessories, palettes
const SHIRTS = [[0.55, 0.2, 0.18], [0.2, 0.35, 0.5], [0.75, 0.7, 0.55], [0.3, 0.42, 0.28], [0.7, 0.45, 0.2], [0.35, 0.3, 0.45], [0.8, 0.8, 0.78], [0.15, 0.15, 0.17], [0.5, 0.5, 0.52], [0.62, 0.3, 0.38], [0.25, 0.5, 0.5], [0.45, 0.32, 0.22], [0.82, 0.62, 0.2], [0.2, 0.28, 0.4]];
const PANTS = [[0.18, 0.24, 0.36], [0.2, 0.2, 0.22], [0.38, 0.32, 0.24], [0.3, 0.3, 0.26], [0.12, 0.14, 0.2], [0.42, 0.38, 0.3], [0.25, 0.22, 0.2], [0.3, 0.36, 0.3]];
const HAIRC = [[0.1, 0.07, 0.05], [0.25, 0.16, 0.08], [0.45, 0.3, 0.14], [0.05, 0.05, 0.06], [0.6, 0.45, 0.22], [0.32, 0.2, 0.1], [0.55, 0.52, 0.5], [0.7, 0.3, 0.12]];
const ACCC = [[0.2, 0.25, 0.3], [0.5, 0.22, 0.18], [0.3, 0.4, 0.25], [0.15, 0.15, 0.16], [0.55, 0.5, 0.35], [0.6, 0.55, 0.5], [0.25, 0.3, 0.5], [0.7, 0.55, 0.2]];
const jit = (c, r, a) => c.map(v => Math.max(0, Math.min(1, v * (1 - a + 2 * a * r()))));
export const CANON = new Set(['boyd', 'kenny', 'donna', 'jade', 'tabitha', 'victor', 'sara', 'jim', 'julie', 'ethan', 'fatima', 'kristi', 'thomas', 'yellowman', 'player']);
export function varyLook(look, id, r, female) {
  const canon = CANON.has(id); const L = { ...look };
  if (canon) { for (const k of ['shirt', 'pants', 'hair']) if (L[k]) L[k] = jit(L[k], r, 0.05); return L; }   // iconic cast keeps its colours
  if (!L.shirt || r() < 0.65) L.shirt = jit(SHIRTS[Math.floor(r() * SHIRTS.length)], r, 0.12); else L.shirt = jit(L.shirt, r, 0.14);
  if (!L.pants || r() < 0.6) L.pants = jit(PANTS[Math.floor(r() * PANTS.length)], r, 0.12); else L.pants = jit(L.pants, r, 0.12);
  if (!L.hair || r() < 0.6) L.hair = jit(HAIRC[Math.floor(r() * HAIRC.length)], r, 0.1); L.hat = jit(ACCC[Math.floor(r() * ACCC.length)], r, 0.1);
  return L;
}
export const buildOf = (id, r) => CANON.has(id) ? { w: 0.98 + r() * 0.05, h: 1 } : { w: 0.9 + r() * 0.22, h: 0.95 + r() * 0.1 };   // width and height factors

function lathe(pts, cx, y, cz, seg = 16) { const g = new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), seg); g.translate(cx, y, cz); return g; }
const accMat = new Map();
function amat(color, dbl) { const k = color.getHexString() + (dbl ? 'd' : ''); let m = accMat.get(k); if (!m) { m = new THREE.MeshLambertMaterial({ color, side: dbl ? THREE.DoubleSide : THREE.FrontSide }); accMat.set(k, m); } return m; }
function bake(p, geos, color, boneName, T, dbl = true) {
  const bone = p.bones[boneName]; for (const g of geos) { const m = new THREE.Mesh(g, amat(color, dbl)); m.matrixAutoUpdate = false; m.matrix.copy(T.rest[boneName].inv); m.userData.noShadow = true; bone.add(m); }
}
export function addAccessories(p, T, look, r, o) {
  const I = T.info, top = I.top + 0.035, cx = I.headCx, cz = I.headCz, R = 0.098, col = () => hex(ACCC[Math.floor(r() * ACCC.length)]), female = o.female;
  if (o.canon || o.pale) return;
  const hatRoll = r(), pick = r(), acc = [];
  if (!o.hasHat) {
    if (hatRoll < 0.2) bake(p, [lathe([[0.001, 0.085], [0.07, 0.078], [R + 0.014, 0.02], [R + 0.018, -0.045], [R + 0.03, -0.05], [R + 0.03, -0.012]], cx, top - 0.06, cz)], hex(look.hat || ACCC[0]), 'Head', T), acc.push('beanie');
    else if (hatRoll < 0.34) { const sp = new THREE.SphereGeometry(R + 0.04, 14, 10, Math.PI / 2 + 1.0, Math.PI * 2 - 2.0, 0, Math.PI * 0.72); sp.translate(cx, top - 0.098, cz - 0.012); const cowl = new THREE.CylinderGeometry(R + 0.012, R + 0.075, 0.14, 14, 1, true); cowl.translate(cx, I.neckY + 0.0, cz - 0.015); bake(p, [sp, cowl], hex(look.shirt ? look.shirt.map(v => v * 0.8) : [0.3, 0.3, 0.3]), 'Head', T), acc.push('hood'); }
    else if (hatRoll < 0.45) { const peak = new THREE.BoxGeometry(0.15, 0.006, 0.07); peak.rotateX(0.2); peak.translate(cx, top - 0.052, cz + R + 0.05); bake(p, [lathe([[0.001, 0.045], [0.08, 0.044], [0.13, 0.02], [R + 0.022, -0.01], [R + 0.0, -0.025]], cx, top - 0.06, cz), peak], hex(look.hat || ACCC[1]), 'Head', T), acc.push('flatcap'); }
  }
  if (pick < 0.22) { const b = new THREE.BoxGeometry(0.3, 0.4, 0.14), q = T.rest.spine_03.pos; b.translate(0, q.y - 0.02, q.z - 0.2); const pk = new THREE.BoxGeometry(0.22, 0.14, 0.05); pk.translate(0, q.y - 0.12, q.z - 0.3); const st1 = new THREE.BoxGeometry(0.035, 0.34, 0.02), st2 = st1.clone(); st1.translate(0.1, q.y + 0.02, q.z + 0.09); st2.translate(-0.1, q.y + 0.02, q.z + 0.09); const c = col(); bake(p, [b, pk], c, 'spine_03', T, false); bake(p, [st1, st2], c.clone().multiplyScalar(0.6), 'spine_03', T, false); acc.push('backpack'); }
  else if (pick < 0.32) { const q = T.rest.spine_02.pos, b = new THREE.BoxGeometry(0.07, 0.2, 0.26); b.translate(0.27, q.y - 0.22, q.z); const s = new THREE.BoxGeometry(0.02, 0.56, 0.025); s.rotateZ(-0.55); s.translate(0.06, q.y + 0.0, q.z + 0.12); const c = col(); bake(p, [b], c, 'spine_02', T, false); bake(p, [s], c.clone().multiplyScalar(0.7), 'spine_03', T, false); acc.push('satchel'); }
  if (r() < 0.18) { const c = col(); bake(p, [lathe([[0.072, 0.05], [0.105, 0.04], [0.11, -0.035], [0.082, -0.045]], 0, I.neckY + 0.02, I.headCz - 0.005, 14), (() => { const g = new THREE.BoxGeometry(0.07, 0.2, 0.025); g.translate(0.05, I.neckY - 0.1, I.headCz + 0.1); return g; })()], c, 'neck_01', T, true); acc.push('scarf'); }
  if (r() < 0.15) { const ey = I.top - 0.1, fz = cz + 0.1, geos = []; for (const sx of [-0.036, 0.036]) { const t = new THREE.TorusGeometry(0.026, 0.0035, 5, 14); t.translate(cx + sx, ey, fz); geos.push(t); } const br = new THREE.BoxGeometry(0.02, 0.004, 0.004); br.translate(cx, ey + 0.008, fz); geos.push(br); for (const sx of [-0.066, 0.066]) { const tp = new THREE.BoxGeometry(0.004, 0.004, 0.1); tp.translate(cx + sx, ey + 0.005, fz - 0.05); geos.push(tp); } bake(p, geos, new THREE.Color(0.05, 0.05, 0.05), 'Head', T, false); acc.push('glasses'); }
  if (female && r() < 0.25 && !acc.includes('hood')) { const g = new THREE.CapsuleGeometry(0.03, 0.2, 4, 8); g.translate(cx, I.top - 0.19, cz - 0.115); bake(p, [g], hex(look.hair || [0.2, 0.1, 0.05]), 'Head', T, false); acc.push('ponytail'); }
  p.accessories = acc;
}

// ---------------------------------------------------------------- creature variants (all keep the pale skin, glowing eyes and smile: the silhouette stays readable)
const CV = {
  plain:   { sx: 0.9, sy: 1.1, h: 1.0, hunch: 1.0, eye: 1 },
  lanky:   { sx: 0.78, sy: 1.26, h: 1.0, hunch: 0.8, eye: 1 },
  hunched: { sx: 0.95, sy: 1.0, h: 1.0, hunch: 2.0, eye: 1.1 },
  child:   { sx: 0.82, sy: 0.9, h: 0.72, hunch: 1.2, eye: 1.3 },
  alpha:   { sx: 1.12, sy: 1.22, h: 1.1, hunch: 0.7, eye: 1.5 },
};
export function creatureVariant(id) { const names = Object.keys(CV); const k = Z.P.cn = (Z.P.cn || 0) + 1; const name = id ? names[hashStr(String(id)) % names.length] : names[(k * 7 + (Math.random() * 3 | 0)) % names.length]; return { name, ...CV[name] }; }

// ---------------------------------------------------------------- car seats
// Seat layout in the vehicle mesh's local frame: x (left negative, the car faces -z), seat height y, z (negative forward). Index 0 = driver.
const mkSeats = (zf, y = 1.05, rear = 0.95, wx = 0.42) => [[-wx, y, zf], [wx, y, zf], [-wx, y, zf + rear], [wx, y, zf + rear], [-wx, y, zf + 2 * rear], [wx, y, zf + 2 * rear]];
// side-window position of each Kenney car model (the cabin windows are painted on the texture; these put head and shoulders in the window)
const MODEL_SEATS = { sedan: mkSeats(0.7), 'hatchback-sports': mkSeats(0.02, 0.78), suv: mkSeats(-0.2, 1.1), taxi: mkSeats(-0.2), truck: mkSeats(-0.3, 1.0, 0.0), van: mkSeats(-0.5, 1.05, 1.0) };
const SEAT_SETS = { car: mkSeats(-0.2).slice(0, 4), van: mkSeats(-0.5, 1.05, 1.0) };
const vehMesh = v => (v && (v.g || v.group || v.mesh)) || v;
function seatSet(v) { const m = vehMesh(v); if (v && v.seatLayout) return v.seatLayout; if (m && m.userData && m.userData.seats) return m.userData.seats; const nm = m && m.userData && m.userData.model; if (nm && MODEL_SEATS[nm]) return nm === 'truck' ? MODEL_SEATS[nm].slice(0, 2) : nm === 'van' ? MODEL_SEATS[nm] : MODEL_SEATS[nm].slice(0, 4); const b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3()); return sz.z > 4.9 ? SEAT_SETS.van : SEAT_SETS.car; }

// The Kenney car bodies are one closed mesh with the windows painted on the texture. While somebody sits inside, the triangles that use the window colours are cut out
// (and replaced by a tinted transparent glass mesh), so head and shoulders show through. The split is cached per geometry.
const WIN = new Map(), GLASS = new THREE.MeshStandardMaterial({ color: 0x1c2a34, transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.2, depthWrite: false });
function windowSplit(body) {
  const geo = body.geometry; if (WIN.has(geo.uuid)) return WIN.get(geo.uuid); const mat = Array.isArray(body.material) ? body.material[0] : body.material, img = mat && mat.map && mat.map.image;
  if (!img || !geo.index || !geo.attributes.uv || !img.width) { WIN.set(geo.uuid, null); return null; }
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0); const W = img.width, H = img.height, uv = geo.attributes.uv, ix = geo.index, win = [], rest = [], cache = new Map();
  for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), px = Math.min(W - 1, Math.floor(uv.getX(a) * W)), py = Math.min(H - 1, Math.floor((mat.map.flipY ? 1 - uv.getY(a) : uv.getY(a)) * H)), k = px + ',' + py; let c = cache.get(k); if (!c) { c = cx.getImageData(px, py, 1, 1).data; cache.set(k, c); }
    const isWin = c[2] > 240 && c[1] > 228 && c[0] > 200 && c[2] - c[0] > 8; (isWin ? win : rest).push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)); }
  if (!win.length) { WIN.set(geo.uuid, null); return null; }
  const b = geo.clone(); b.setIndex(rest); const g = geo.clone(); g.setIndex(win); const r = { bodyGeo: b, glassGeo: g }; WIN.set(geo.uuid, r); return r;
}
function cutWindows(m) { m.traverse(o => { if (!o.isMesh || o.userData.glass || o.userData.cut) return; const sp = windowSplit(o); if (!sp) return; o.userData.orig = o.geometry; o.geometry = sp.bodyGeo; const gm = new THREE.Mesh(sp.glassGeo, GLASS); gm.userData.glass = true; gm.renderOrder = 3; o.add(gm); o.userData.cut = gm; }); }
function fillWindows(m) { m.traverse(o => { if (o.userData && o.userData.cut) { o.geometry = o.userData.orig; o.remove(o.userData.cut); o.userData.cut = null; } }); }
const SEATM = new THREE.MeshLambertMaterial({ color: 0x25272b });
export function seatCount(v) { return seatSet(v).length; }
const personOf = x => (x && x.pose && x.bones) ? x : (x && x.h && x.h.bones ? x.h : null);
export function seatNpc(vehicle, who, seatIndex = 0) {
  const p = personOf(who), m = vehMesh(vehicle); if (!p || !m) return false; if (p._seat) unseatNpc(who);
  const seats = seatSet(vehicle), s = seats[Math.max(0, Math.min(seats.length - 1, seatIndex | 0))]; if (!s) return false;
  const pos = p.group.position, rot = p.group.rotation; p._seat = { veh: m, scene: p.group.parent, index: seatIndex | 0, vis: p.group.visible };
  if (p._actv) endActivity(p, performance.now() / 1000); p._off = { x: 0, y: SIT_Y, z: 0.12 };
  const U = m.userData; U._seated = (U._seated || 0) + 1; if (U._seated === 1) cutWindows(m); (U._seatProps = U._seatProps || {})[seatIndex | 0] || ((U._seatProps[seatIndex | 0] = (() => { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.55), SEATM), bk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.1), SEATM); c.position.y = -0.06; bk.position.set(0, 0.28, 0.3); g.add(c, bk); g.position.set(s[0], s[1], s[2] + 0.05); m.add(g); return g; })()));
  m.add(p.group); pos.set(s[0], s[1] - 0.46, s[2]); p.group.quaternion.identity(); p.group.visible = true; p.inner.rotation.y = Math.PI; p._vyaw = 0;
  // the game keeps writing group.position.set / rotation.y every frame (placeNpc): ignore those while seated
  pos.set = function () { return this; }; pos.copy = function () { return this; }; Object.defineProperty(rot, 'y', { get() { return this._y; }, set() { }, configurable: true }); Object.defineProperty(p.group, 'visible', { get() { return true; }, set() { }, configurable: true });
  Z.P.seated.add(p); p.setState(seatIndex === 0 ? 'drive' : 'seat'); p.lookAt(null); p.carrying = false; return true;
}
export function unseatNpc(who) {
  const p = personOf(who); if (!p || !p._seat) return null; const S = p._seat, m = S.veh, pos = p.group.position, rot = p.group.rotation;
  m.updateWorldMatrix(true, false); const side = S.index % 2 === 0 ? -1.7 : 1.7, out = new THREE.Vector3(side, 0, 0.0 + (S.index > 1 ? 0.9 : -0.1)).applyMatrix4(m.matrixWorld);
  delete pos.set; delete pos.copy; delete rot.y; delete p.group.visible; p.group.visible = S.vis; m.remove(p.group); (S.scene || m.parent || Z.P.scene) && (S.scene || m.parent).add(p.group);
  p.group.position.copy(out); const q = m.getWorldQuaternion(new THREE.Quaternion()); p.group.quaternion.copy(q); Z.P.seated.delete(p); p._seat = null; p._off = { x: 0, y: 0, z: 0 }; p.setState('idle'); p._vyaw = null;
  const U = m.userData; U._seated = Math.max(0, (U._seated || 1) - 1); const sp = U._seatProps && U._seatProps[S.index]; if (sp) { m.remove(sp); U._seatProps[S.index] = null; } if (U._seated === 0) fillWindows(m);
  return { x: out.x, y: out.y, z: out.z, yaw: p.group.rotation.y };
}
export const seatedIn = who => { const p = personOf(who); return p && p._seat ? p._seat.veh : null; };
