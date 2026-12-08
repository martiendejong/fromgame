// Skeletal-animated people (the town in the forest, 2020s clothes). CC0 assets by Quaternius: Universal Base Characters (bodies, hair) and Universal Animation Library 1 + 2 (clips).
// Pipeline: load bodies + clips once -> retarget the UAL1 (Rigify) clips to the Unreal-style skeleton of the bodies -> per person: clone the body, add period clothing
// (skinned "shells" cut out of the body mesh by bone weights, so they deform with the skeleton), hair, hat -> AnimationMixer with crossfades, foot speed matched to
// the clip's own stride, turn-in-place, head look at the player, and states (idle, talk, sit, work, carry, drive, die).
// Everything degrades to the old models (engine/models.js) when the files are missing: P.ready stays false.
// ================================================================ PUBLIC API (people)  [polish pass: engine/charfx.js, engine/charprops.js]
// make(look, opts) -> person { group, pose(t, speed, jerk), setState(name, opts), lookAt(p), fire(clip), setHeld(kind), startActivity(kind), impact(dx, dz, how), hitStop(s), ... }
//   states: idle talk sit sittalk seat hammer chop pour kneel plant harvest fold lantern drive die hit push interact pickup throw knockback lean sleep celebrate crouch
//   setState('die', { how: 'fist'|'gun'|'kick'|'car', dir: {x, z} (direction the body is pushed, optional), variant: 'collapse'|'fallback'|'kneel' (optional, else varied) })
//   held items: person.setHeld('pistol'|'rifle'|'torch'|'planks'|'fuel'|'stone'|null); the game's parts.armR.add(gunMesh) / remove() is intercepted and becomes a held weapon.
//   the game hooks: peopleAnim -> person.tick(n, game, sp) / person.tickEnd(n, game); hit -> person.impact(dx, dz, how); player update -> person.syncPlayer(game)
//
// CAR PASSENGERS (the visual part; the gameplay rules live in engine/game.js):
//   seatNpc(vehicle, who, seatIndex = 0) -> boolean
//       vehicle   a game vehicle ({ g: THREE.Object3D, ... }) or the Object3D itself (its local frame: forward = -z, x right)
//       who       an NPC entity (n, with n.h = person), the player entity (game.player) or a person
//       seatIndex 0 = driver (left front, Driving_Loop pose), 1 = front passenger, 2/3 = rear left/right, 4/5 = the two extra rows of a van; seatCount(vehicle) tells how many exist
//   While seated the person is a child of the vehicle mesh (it drives and turns with it, shows through the windows as head and shoulders) and it is always visible.
//   The game may keep calling n.h.group.position.set(...) / rotation.y = ... and n.h.group.visible = ...: those writes are ignored while seated, so placeNpc needs no change.
//   Keep n.x / n.z on the vehicle position yourself (collisions, saves). The person's own idle activity ends on seating.
//   unseatNpc(who) -> { x, y, z, yaw } | null: puts the person back into the scene beside the door of its seat (left seats exit left) and returns that world position so you can set n.x / n.z.
//   seatedIn(who) -> the vehicle mesh or null; seatCount(vehicle) -> number of seats.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';
import { clone as skClone } from '../lib/utils/SkeletonUtils.js';
import * as FXc from './charfx.js';
import { rim } from './charfx.js';
import { startActivity, endActivity, npcTick, npcLook, addAccessories, varyLook, buildOf, creatureVariant, CANON } from './charprops.js';

const BASE = './assets/models/people/', loader = new GLTFLoader(), texLoader = new THREE.TextureLoader();
export const P = { dying: new Set(), lastFrame: performance.now(), ready: false, cam: null, budget: 0, frameNo: 0, maxMixers: 26, fxRange: 45, seated: new Set(), byId: {}, stats: { mixers: 0, skipped: 0 } };
const S = { body: {}, clips: {}, speed: {}, hair: {}, tex: {} };   // shared data
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = seed => { let s = seed >>> 0 || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0, (s & 0xffff) / 65535); };
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// ---------------------------------------------------------------- loading
export async function load() {
  try {
    const L = n => loader.loadAsync(BASE + n);
    const [male, female, ual1, ual2, ...hairs] = await Promise.all([L('male.gltf'), L('female.gltf'), L('ual.glb'), L('ual2.glb'), ...HAIRS.map(h => L(h + '.gltf'))]);
    S.body.male = prepBody(male); S.body.female = prepBody(female);
    HAIRS.forEach((h, i) => { const sm = firstSkinned(hairs[i].scene); S.hair[h] = { geo: sm.geometry, joints: sm.skeleton.bones.map(b => b.name), mat: sm.material }; });
    // UAL2 already uses the Unreal-style skeleton of the bodies; UAL1 is a Rigify rig and is retargeted.
    for (const c of ual2.animations) S.clips[c.name] = c;
    const tpl = S.body.male;
    for (const c of retargetUal1(ual1, tpl)) S.clips[c.name] = c;
    for (const k of ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Walk_Carry_Loop', 'Walk_Formal_Loop']) if (S.clips[k]) S.speed[k] = measureSpeed(S.clips[k], S.body.male) * (/Walk/.test(k) ? 0.83 : 1);   // 0.83: measured stance-foot speed on the flat of the foot is below the heel-to-toe estimate
    FXc.bind(S, P); P.ready = true; P.S = S; P.ual1 = ual1;
    P.debug = { diag: S.diag, clips: Object.keys(S.clips), speed: S.speed };
  } catch (e) { console.warn('people assets unavailable, using the blocky characters', e); P.ready = false; }
  return P.ready;
}
const HAIRS = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_Buns', 'Hair_Beard'];
function firstSkinned(root) { let r = null; root.traverse(o => { if (o.isSkinnedMesh && !r) r = o; }); return r; }
function prepBody(gltf) {
  const scene = gltf.scene; scene.updateMatrixWorld(true);
  const meshes = []; scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const body = meshes.find(m => /Superhero/.test(m.name)) || meshes[meshes.length - 1];
  const bones = body.skeleton.bones, by = {}; for (const b of bones) by[b.name] = b;
  const rest = {}; for (const b of bones) rest[b.name] = { pos: new THREE.Vector3().setFromMatrixPosition(b.matrixWorld), q: b.getWorldQuaternion(new THREE.Quaternion()), inv: b.matrixWorld.clone().invert() };
  // body measurements from the mesh itself
  const g = body.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let top = -9, cx = 0, cz = 0, cn = 0, minY = 9;
  const headIdx = bones.findIndex(b => b.name === 'Head');
  for (let v = 0; v < pos.count; v++) { const y = pos.getY(v); if (y < minY) minY = y; let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(v, k) === headIdx) w += sw.getComponent(v, k); if (w > 0.6) { if (y > top) top = y; cx += pos.getX(v); cz += pos.getZ(v); cn++; } }
  g.computeBoundingBox();
  return { scene, body, meshes, rest, by, shells: new Map(), hat: {}, info: { top, headCx: cx / (cn || 1), headCz: cz / (cn || 1), height: g.boundingBox.max.y - g.boundingBox.min.y, bb: g.boundingBox.clone(), headY: rest.Head.pos.y, waistY: rest.spine_01.pos.y, pelvisY: rest.pelvis.pos.y, kneeY: rest.calf_l.pos.y, neckY: rest.neck_01.pos.y } };
}

// ---------------------------------------------------------------- retarget UAL1 (Rigify DEF- bones, T-pose) to the Unreal-style skeleton (also T-pose)
function boneMap() {
  const m = { pelvis: 'DEF-hips', spine_01: 'DEF-spine.001', spine_02: 'DEF-spine.002', spine_03: 'DEF-spine.003', neck_01: 'DEF-neck', Head: 'DEF-head' };
  for (const [s, S2] of [['l', 'L'], ['r', 'R']]) {
    Object.assign(m, { ['clavicle_' + s]: 'DEF-shoulder.' + S2, ['upperarm_' + s]: 'DEF-upper_arm.' + S2, ['lowerarm_' + s]: 'DEF-forearm.' + S2, ['hand_' + s]: 'DEF-hand.' + S2, ['thigh_' + s]: 'DEF-thigh.' + S2, ['calf_' + s]: 'DEF-shin.' + S2, ['foot_' + s]: 'DEF-foot.' + S2, ['ball_' + s]: 'DEF-toe.' + S2 });
    for (const f of ['index', 'middle', 'ring', 'pinky']) for (const i of [1, 2, 3]) m[`${f}_0${i}_${s}`] = `DEF-f_${f}.0${i}.${S2}`;
    for (const i of [1, 2, 3]) m[`thumb_0${i}_${s}`] = `DEF-thumb.0${i}.${S2}`;
  }
  for (const k of Object.keys(m)) m[k] = THREE.PropertyBinding.sanitizeNodeName(m[k]);   // GLTFLoader strips dots from node names
  return m;
}
function retargetUal1(gltf, tpl) {
  const map = boneMap(), src = gltf.scene; src.updateMatrixWorld(true);
  const sb = {}; src.traverse(o => { if (o.isBone) sb[o.name] = o; });
  const tb = tpl.body.skeleton.bones;                                   // parents come before children
  const srcRest = {}; for (const [t, s] of Object.entries(map)) if (sb[s]) srcRest[t] = sb[s].getWorldQuaternion(new THREE.Quaternion());
  const tgtRest = tpl.rest, kHip = (tgtRest.pelvis.pos.y) / (sb[map.pelvis].getWorldPosition(new THREE.Vector3()).y || 1), srcHip0 = sb[map.pelvis].position.clone(), tgtHip0 = tpl.by.pelvis.position.clone();
  const mixer = new THREE.AnimationMixer(src), out = [], FPS = 30;
  const parentIdx = tb.map(b => tb.indexOf(b.parent));
  const restLocal = tb.map(b => b.quaternion.clone()), restParentQ = tb.map(() => new THREE.Quaternion());
  const MAPPED = new Set(Object.keys(map));
  for (const clip of gltf.animations) {
    if (/^A_TPose$/.test(clip.name)) continue;
    const n = Math.max(2, Math.round(clip.duration * FPS)), times = new Float32Array(n), qv = {}, hv = new Float32Array(n * 3);
    for (const b of tb) if (MAPPED.has(b.name)) qv[b.name] = new Float32Array(n * 4);
    mixer.stopAllAction(); const act = mixer.clipAction(clip); act.play();
    const worldAnim = tb.map(() => new THREE.Quaternion());
    for (let f = 0; f < n; f++) {
      const t = f * clip.duration / (n - 1); times[f] = t; act.time = t; mixer.update(0); src.updateMatrixWorld(true);
      for (let i = 0; i < tb.length; i++) {
        const b = tb[i], pw = parentIdx[i] >= 0 ? worldAnim[parentIdx[i]] : b.parent.getWorldQuaternion(restParentQ[i]);
        if (MAPPED.has(b.name) && sb[map[b.name]]) {
          const ws = sb[map[b.name]].getWorldQuaternion(_q), delta = _q2.copy(ws).multiply(_q3.copy(srcRest[b.name]).invert());   // world rotation change since rest
          const wt = new THREE.Quaternion().copy(delta).multiply(tgtRest[b.name].q);                                                // same change applied to the target's rest orientation
          worldAnim[i].copy(wt);
          const local = _q3.copy(pw).invert().multiply(wt); local.toArray(qv[b.name], f * 4);
        } else { const local = restLocal[i]; worldAnim[i].copy(pw).multiply(local); }
      }
      const h = sb[map.pelvis].position; _v.copy(h).sub(srcHip0).multiplyScalar(kHip).add(tgtHip0).toArray(hv, f * 3);
    }
    const tracks = [new THREE.VectorKeyframeTrack('pelvis.position', times, hv)];
    for (const [name, vals] of Object.entries(qv)) tracks.push(new THREE.QuaternionKeyframeTrack(name + '.quaternion', times, vals));
    out.push(new THREE.AnimationClip(clip.name, clip.duration, tracks));
  }
  mixer.stopAllAction();
  return out;
}
// forward speed (m/s) a locomotion clip covers, from each foot sliding backwards under the pelvis during its stance phase (median over stance runs)
function measureSpeed(clip, tpl) {
  const root = skClone(tpl.scene), mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(clip); act.play();
  let fl, fr, pel; root.traverse(o => { if (o.name === 'foot_l') fl = o; if (o.name === 'foot_r') fr = o; if (o.name === 'pelvis') pel = o; });
  const N = 90, T = clip.duration, rec = [[], []]; let ymin = 9;
  for (let i = 0; i < N; i++) {
    act.time = (i / N) * T; mixer.update(0); root.updateMatrixWorld(true); const pp = pel.getWorldPosition(new THREE.Vector3());
    [fl, fr].forEach((f, k) => { const p = f.getWorldPosition(new THREE.Vector3()); rec[k].push({ t: (i / N) * T, z: p.z - pp.z, y: p.y }); if (p.y < ymin) ymin = p.y; });
  }
  const v = [];
  for (const r of rec) {   // the stance foot travels back by (peak-to-peak foot excursion) while it is on the ground for (stance fraction * cycle time)
    const zs = r.map(p => p.z), ptp = Math.max(...zs) - Math.min(...zs); /* runners land on the toes: the ankle never gets that low, so fall back to a typical stance fraction */ let frac = r.filter(p => p.y < ymin + 0.05).length / N; if (frac < 0.2) frac = /Sprint/.test(clip.name) ? 0.3 : 0.36; (S.diag = S.diag || {})[clip.name + (r === rec[0] ? 'L' : 'R')] = [+ptp.toFixed(2), +frac.toFixed(2), +T.toFixed(2), +ymin.toFixed(3)]; if (frac > 0.05) v.push(ptp / (frac * T));
  }
  mixer.stopAllAction(); const med = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 1.4; return Math.max(0.4, med);
}

// ---------------------------------------------------------------- clothing shells
const REGION = n => /^(pelvis|root)$/.test(n) ? 'pelvis' : /^spine|^clavicle/.test(n) ? 'torso' : /^neck/.test(n) ? 'neck' : /^Head/i.test(n) ? 'head' : /^upperarm/.test(n) ? 'uarm' : /^lowerarm/.test(n) ? 'larm' : /^(hand|index|middle|ring|pinky|thumb)/.test(n) ? 'hand' : /^thigh/.test(n) ? 'thigh' : /^calf/.test(n) ? 'calf' : /^(foot|ball)/.test(n) ? 'foot' : 'other';
function shellGeo(tpl, spec) {
  const key = JSON.stringify(spec, (k, v) => typeof v === 'function' ? v.toString() : v); if (tpl.shells.has(key)) return tpl.shells.get(key);
  const g = tpl.body.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = tpl.body.skeleton.bones, reg = bones.map(b => REGION(b.name)), n = pos.count;
  const want = new Set(spec.regions), inc = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    let w = 0; for (let k = 0; k < 4; k++) if (want.has(reg[si.getComponent(v, k)])) w += sw.getComponent(v, k); if (w < (spec.minW ?? 0.55)) continue;
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v); if (spec.yMin !== undefined && y < spec.yMin) continue; if (spec.yMax !== undefined && y > spec.yMax) continue; if (spec.maxX !== undefined && Math.abs(x) > spec.maxX) continue;
    if (spec.filter && !spec.filter(x, y, z, nor.getX(v), nor.getY(v), nor.getZ(v))) continue; inc[v] = 1;
  }
  const map = new Int32Array(n).fill(-1); let m = 0; const idx = g.index.array, tris = [];
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (inc[a] && inc[b] && inc[c]) { for (const t of [a, b, c]) if (map[t] < 0) map[t] = m++; tris.push(map[a], map[b], map[c]); } }
  // soften the muscle relief of the body mesh before the cloth is pushed out (clothes hang, they do not hug); neighbours come from the triangle list
  const B = new Float32Array(m * 3), nb = Array.from({ length: m }, () => []);
  for (let v = 0; v < n; v++) { const j = map[v]; if (j >= 0) { B[j * 3] = pos.getX(v); B[j * 3 + 1] = pos.getY(v); B[j * 3 + 2] = pos.getZ(v); } }
  for (let t = 0; t < tris.length; t += 3) { const a = tris[t], b = tris[t + 1], c = tris[t + 2]; nb[a].push(b, c); nb[b].push(a, c); nb[c].push(a, b); }
  { // weld duplicated (UV seam) vertices so the smoothing moves them together, otherwise cracks open along the seams
    const key = new Map(), w = new Int32Array(m); let ng = 0; for (let j = 0; j < m; j++) { const k = Math.round(B[j * 3] * 2000) + ',' + Math.round(B[j * 3 + 1] * 2000) + ',' + Math.round(B[j * 3 + 2] * 2000); let g = key.get(k); if (g === undefined) { g = ng++; key.set(k, g); } w[j] = g; }
    const G = new Float64Array(ng * 3), gn = Array.from({ length: ng }, () => []); for (let j = 0; j < m; j++) { const g = w[j]; G[g * 3] = B[j * 3]; G[g * 3 + 1] = B[j * 3 + 1]; G[g * 3 + 2] = B[j * 3 + 2]; for (const q of nb[j]) gn[g].push(w[q]); }
    for (let it = 0, K = spec.smooth ?? 3; it < K; it++) { const C0 = G.slice(); for (let g = 0; g < ng; g++) { const L = gn[g]; if (!L.length) continue; let x = 0, y = 0, z = 0; for (const q of L) { x += C0[q * 3]; y += C0[q * 3 + 1]; z += C0[q * 3 + 2]; } const k = 0.6 / L.length; G[g * 3] = C0[g * 3] * 0.4 + x * k; G[g * 3 + 1] = C0[g * 3 + 1] * 0.4 + y * k; G[g * 3 + 2] = C0[g * 3 + 2] * 0.4 + z * k; } }
    for (let j = 0; j < m; j++) { const g = w[j]; B[j * 3] = G[g * 3]; B[j * 3 + 1] = G[g * 3 + 1]; B[j * 3 + 2] = G[g * 3 + 2]; }
  }
  const puff = spec.puff ?? 1;
  const P2 = new Float32Array(m * 3), N2 = new Float32Array(m * 3), SI = new Uint16Array(m * 4), SW = new Float32Array(m * 4), C = new Float32Array(m * 3), inf = spec.infl ?? 0.012, rr = rnd(hashStr(key));
  for (let v = 0; v < n; v++) { const j = map[v]; if (j < 0) continue; const nx = nor.getX(v), ny = nor.getY(v), nz = nor.getZ(v); let k2 = inf; if (spec.inflFn) k2 = spec.inflFn(pos.getY(v), inf);
    P2[j * 3] = B[j * 3] * puff + nx * k2; P2[j * 3 + 1] = B[j * 3 + 1] + ny * k2; P2[j * 3 + 2] = B[j * 3 + 2] * puff + nz * k2; N2[j * 3] = nx; N2[j * 3 + 1] = ny; N2[j * 3 + 2] = nz;
    for (let k = 0; k < 4; k++) { SI[j * 4 + k] = si.getComponent(v, k); SW[j * 4 + k] = sw.getComponent(v, k); }
    const sh = 0.93 + 0.07 * Math.sin(pos.getY(v) * 90 + pos.getX(v) * 40) * Math.cos(pos.getZ(v) * 70) + (rr() - 0.5) * 0.04; C[j * 3] = C[j * 3 + 1] = C[j * 3 + 2] = sh; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P2, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N2, 3)); out.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); out.setAttribute('color', new THREE.BufferAttribute(C, 3)); out.setIndex(tris);
  out.computeBoundingSphere(); tpl.shells.set(key, out); return out;
}
// a rigid skirt (lathe) skinned to the pelvis: floor-length skirts do not split along the legs
function skirtGeo(tpl, hemY, flare, waistR) {
  const key = 'skirt' + hemY + flare + waistR; if (tpl.shells.has(key)) return tpl.shells.get(key); const i = tpl.info, pts = [], y0 = i.waistY + 0.05, steps = 7;
  for (let k = 0; k <= steps; k++) { const t = k / steps, y = y0 + (hemY - y0) * t; pts.push(new THREE.Vector2(waistR + (flare - waistR) * Math.pow(t, 0.8) + 0.02 * Math.sin(t * Math.PI), y)); }
  const g = new THREE.LatheGeometry(pts, 20), n = g.attributes.position.count, pi = tpl.body.skeleton.bones.findIndex(b => b.name === 'pelvis'), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4), C = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) { SI[v * 4] = pi; SW[v * 4] = 1; const y = g.attributes.position.getY(v); C[v * 3] = C[v * 3 + 1] = C[v * 3 + 2] = 0.95 + 0.05 * Math.sin(Math.atan2(g.attributes.position.getZ(v), g.attributes.position.getX(v)) * 9) * (y > hemY + 0.05 ? 1 : 0.5); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); tpl.shells.set(key, g); return g;
}
// hats, built in rest space (y up, front = +z) then baked into the head bone's local space
function hatGeo(tpl, kind) {
  if (tpl.hat[kind]) return tpl.hat[kind]; const i = tpl.info, top = i.top + 0.035, cx = i.headCx, cz = i.headCz, parts = [];
  const lathe = (pts, y) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 18); g.translate(cx, y, cz); return g; };
  const R = 0.098;   // head radius at hat height
  if (kind === 'cap') { parts.push(lathe([[0.001, 0.07], [0.05, 0.068], [0.1, 0.045], [R + 0.014, 0.0], [R + 0.014, -0.012], [0.0, -0.008]], top - 0.075 + 0.02)); const peak = new THREE.BoxGeometry(0.15, 0.006, 0.075); peak.rotateX(0.18); peak.translate(cx, top - 0.05, cz + R + 0.06); parts.push(peak); }
  else if (kind === 'beret') { parts.push(lathe([[0.001, 0.05], [0.07, 0.048], [0.13, 0.02], [0.145, -0.004], [R + 0.01, -0.02], [R, -0.02]], top - 0.07)); }
  else if (kind === 'bowler') { parts.push(lathe([[0.001, 0.1], [0.055, 0.092], [0.092, 0.055], [R + 0.008, 0.0], [R + 0.008, -0.03]], top - 0.1)); parts.push(lathe([[R, -0.01], [0.135, -0.002], [0.14, 0.008], [R, 0.004]], top - 0.075)); }
  else if (kind === 'fedora') { parts.push(lathe([[0.001, 0.115], [0.04, 0.112], [0.085, 0.1], [R + 0.01, 0.0], [R + 0.01, -0.03]], top - 0.095)); parts.push(lathe([[R, -0.01], [0.15, -0.012], [0.157, 0.0], [0.15, 0.006], [R, 0.004]], top - 0.075)); }
  else if (kind === 'boater') { parts.push(lathe([[0.001, 0.085], [R, 0.085], [R + 0.004, 0.0]], top - 0.1)); parts.push(lathe([[R, 0.0], [0.17, -0.002], [0.17, 0.006], [R, 0.008]], top - 0.1)); }
  else if (kind === 'campaign') { parts.push(lathe([[0.001, 0.105], [0.05, 0.1], [0.09, 0.07], [R + 0.01, 0.0], [R + 0.01, -0.03]], top - 0.09)); parts.push(lathe([[R, -0.01], [0.17, -0.014], [0.18, -0.004], [0.17, 0.004], [R, 0.004]], top - 0.075)); }
  else if (kind === 'cloche') { parts.push(lathe([[0.001, 0.12], [0.07, 0.11], [R + 0.02, 0.03], [R + 0.055, -0.07], [R + 0.075, -0.085], [R + 0.03, -0.09]], top - 0.07)); }
  else if (kind === 'scarf') { parts.push(lathe([[0.001, 0.08], [0.08, 0.07], [R + 0.012, 0.0], [R + 0.012, -0.05], [R - 0.01, -0.05]], top - 0.08)); }
  else if (kind === 'collar') { parts.push(lathe([[0.056, 0.02], [0.062, 0.02], [0.062, -0.03], [0.056, -0.03]], i.neckY + 0.025)); }
  const geos = parts.map(g => g.toNonIndexed ? g : g); tpl.hat[kind] = geos; return geos;
}

// ---------------------------------------------------------------- outfits
const hex = c => new THREE.Color(c[0], c[1], c[2]).convertSRGBToLinear();
const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const OUTFIT = {   // function(look, rnd, info) -> garments [{ t: garment, c: colour }]
  sheriff: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.2, 0.22, 0.25] }, { t: 'shirtsleeves', c: L.shirt || [0.25, 0.3, 0.2] }, { t: 'vest', c: dim(L.shirt || [0.25, 0.3, 0.2], 0.55) }, { t: 'shoes', c: [0.07, 0.06, 0.05] }, { t: 'hat:campaign', c: L.hat || [0.35, 0.28, 0.2] }],
  deputy: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.2, 0.22, 0.25] }, { t: 'shirtsleeves', c: L.shirt || [0.3, 0.32, 0.25] }, { t: 'vest', c: dim(L.shirt || [0.3, 0.32, 0.25], 0.55) }, { t: 'shoes', c: [0.07, 0.06, 0.05] }],
  jacket: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.18, 0.24, 0.36] }, { t: 'tee', c: [0.78, 0.78, 0.74] }, { t: 'jacket', c: L.shirt || [0.3, 0.35, 0.4] }, { t: 'shoes', c: [0.12, 0.12, 0.13] }, { t: 'hat:cap', c: L.hat || [0.2, 0.25, 0.3], skip: r() < 0.7 }],
  tee: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.18, 0.24, 0.36] }, { t: 'tee', c: L.shirt || [0.4, 0.5, 0.45] }, { t: 'shoes', c: [0.55, 0.52, 0.48] }, { t: 'hat:cap', c: L.hat || [0.3, 0.3, 0.3], skip: r() < 0.6 }],
  coat: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.22, 0.25, 0.3] }, { t: 'tee', c: [0.5, 0.6, 0.62] }, { t: 'jacket', c: L.shirt || [0.85, 0.85, 0.86] }, { t: 'skirt', c: L.shirt || [0.85, 0.85, 0.86], knee: true, flare: 0.36 }, { t: 'shoes', c: [0.9, 0.9, 0.9] }],
  cardigan: (L, r, i) => [{ t: 'tee', c: [0.8, 0.78, 0.74] }, { t: 'jacket', c: L.shirt || [0.35, 0.3, 0.45] }, { t: 'skirt', c: L.pants || [0.2, 0.2, 0.25], knee: true }, { t: 'shoes', c: [0.1, 0.08, 0.08] }],
  apron: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.2, 0.2, 0.25] }, { t: 'tee', c: L.shirt || [0.65, 0.4, 0.3] }, { t: 'apron', c: [0.9, 0.9, 0.86] }, { t: 'shoes', c: [0.1, 0.1, 0.1] }, { t: 'hat:scarf', c: [0.7, 0.3, 0.3], skip: r() < 0.5 }],
  child: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.25, 0.28, 0.4] }, { t: 'tee', c: L.shirt || [0.55, 0.5, 0.35] }, { t: 'shoes', c: [0.8, 0.3, 0.25] }, { t: 'hat:cap', c: L.hat || [0.3, 0.25, 0.2], skip: r() < 0.6 }],
  coverall: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.3, 0.3, 0.32] }, { t: 'smock', c: L.shirt || [0.3, 0.3, 0.32] }, { t: 'shoes', c: [0.15, 0.12, 0.1] }, { t: 'hat:cap', c: L.hat || [0.2, 0.2, 0.22], skip: r() < 0.4 }],
  creature: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.12, 0.11, 0.1] }, { t: 'tee', c: L.shirt || [0.22, 0.2, 0.18] }],
  yellow: (L, r, i) => [{ t: 'trousers', c: L.pants || [0.9, 0.75, 0.12] }, { t: 'jacket', c: L.shirt || [0.95, 0.8, 0.1] }, { t: 'shoes', c: [0.9, 0.75, 0.12] }],
};
// the cast of the FROM world (anything else is picked by hash)
const STYLE = { boyd: 'sheriff', kenny: 'deputy', donna: 'jacket', jade: 'jacket', tabitha: 'tee', victor: 'child', sara: 'cardigan', jim: 'coverall', julie: 'tee', ethan: 'child', fatima: 'coat', kristi: 'apron', thomas: 'jacket', yellowman: 'yellow', player: 'jacket' };
const garmentSpec = (t, i, tpl) => {
  const neckline = (x, y) => Math.abs(x) > 0.1 || y < i.neckY - 0.012;
  const hem = i.pelvisY - 0.11, wst = i.waistY + 0.015, ytop = i.neckY + 0.005;
  switch (t) {
    case 'trousers': return { regions: ['pelvis', 'thigh', 'calf'], yMax: wst, yMin: 0.115, infl: 0.03, smooth: 4 };
    case 'shoes': return { regions: ['foot', 'calf'], yMax: 0.115, infl: 0.014 };
    case 'jacket': return { regions: ['torso', 'pelvis', 'uarm', 'larm', 'neck'], yMin: hem - 0.02, yMax: ytop + 0.08, maxX: 0.64, infl: 0.05, puff: 1.06, minW: 0.35, filter: (x, y, z, nx) => neckline(x, y) && !(z > 0.03 && Math.abs(x) < 0.04 + (y - i.waistY) * 0.12 && y > i.waistY + 0.06) };
    case 'smock': return { regions: ['torso', 'pelvis', 'uarm', 'larm', 'neck'], yMin: hem - 0.09, yMax: ytop + 0.08, filter: neckline, maxX: 0.63, infl: 0.05, puff: 1.06, minW: 0.35 };
    case 'shirt': case 'shirtsleeves': return { regions: ['torso', 'pelvis', 'uarm', 'larm', 'neck'], yMin: hem - 0.02, yMax: i.neckY + 0.04, filter: (x, y) => Math.abs(x) > 0.1 || y < i.neckY + 0.02, maxX: 0.64, infl: 0.036, puff: 1.04, minW: 0.35 };
    case 'vest': return { regions: ['torso', 'pelvis'], yMin: hem, yMax: ytop - 0.02, maxX: 0.2, infl: 0.06, puff: 1.08, minW: 0.4, filter: (x, y, z) => z > -0.05 || Math.abs(x) > 0.1 };
    case 'tee': return { regions: ['torso', 'pelvis', 'uarm', 'neck'], yMin: hem + 0.02, yMax: i.neckY + 0.03, filter: (x, y) => Math.abs(x) > 0.1 || y < i.neckY + 0.015, maxX: 0.44, infl: 0.035, puff: 1.04, minW: 0.4 };
    case 'coat': return { regions: ['torso', 'pelvis', 'uarm', 'larm', 'neck', 'thigh'], yMin: i.kneeY + 0.05, yMax: ytop + 0.08, filter: neckline, maxX: 0.63, infl: 0.036, minW: 0.35 };
    case 'bodice': return { regions: ['torso', 'pelvis', 'uarm', 'larm', 'neck'], yMin: i.waistY - 0.1, yMax: ytop + 0.08, filter: neckline, maxX: 0.5, infl: 0.024, minW: 0.35 };
    case 'apron': return { regions: ['torso', 'pelvis', 'thigh'], yMin: i.kneeY - 0.15, yMax: i.waistY + 0.32, maxX: 0.17, infl: 0.04, filter: (x, y, z, nx, ny, nz) => nz > 0.05 };
    default: return null;
  }
};
const MATS = new Map(), EYE = new Map();
const EYEGLOW = new THREE.MeshBasicMaterial({ color: 0xfff6d8 }), SMILE = new THREE.MeshBasicMaterial({ color: 0x120608 });
function cloth(color, side) { const k = color.getHexString() + (side || ''); let m = MATS.get(k); if (!m) { m = rim(new THREE.MeshLambertMaterial({ color, vertexColors: true, side: side || THREE.FrontSide })); MATS.set(k, m); } return m; }
function plainMat(color, side) { const k = 'p' + color.getHexString() + (side || ''); let m = MATS.get(k); if (!m) { m = rim(new THREE.MeshLambertMaterial({ color, side: side || THREE.FrontSide })); MATS.set(k, m); } return m; }

// ---------------------------------------------------------------- textures / materials shared
function skinTex(g, tone) {
  const k = g + tone; if (S.tex[k]) return S.tex[k]; const t = texLoader.load(`${BASE}${g}_skin${tone}.jpg`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (S.tex[k] = t);
}
function hairTex(n) { const k = 'h' + n; if (S.tex[k]) return S.tex[k]; const t = texLoader.load(`${BASE}hair${n}.png`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return (S.tex[k] = t); }
function skinMat(g, tone, pale) { const k = 'skin' + g + tone + (pale ? 'pale' : ''); let m = MATS.get(k); if (!m) { m = rim(new THREE.MeshLambertMaterial({ map: skinTex(g, tone), color: pale ? 0xd2dad4 : 0xffffff })); MATS.set(k, m); } return m; }
function hairMat(color, texN) { const k = 'hair' + color.getHexString() + texN; let m = MATS.get(k); if (!m) { m = rim(new THREE.MeshLambertMaterial({ map: hairTex(texN), color, alphaTest: 0.45, side: THREE.DoubleSide })); MATS.set(k, m); } return m; }

// ---------------------------------------------------------------- a person
const LOCO = { idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', carry: 'Walk_Carry_Loop' };
const IS_LOCO = new Set(Object.values(LOCO));
const STATE_CLIP = { idle: 'Idle_Loop', talk: 'Idle_Talking_Loop', sit: 'Sitting_Idle_Loop', sittalk: 'Sitting_Talking_Loop', seat: 'Sitting_Idle_Loop', hammer: 'TreeChopping_Loop', chop: 'TreeChopping_Loop', pour: 'Farm_Watering', kneel: 'Fixing_Kneeling', plant: 'Farm_PlantSeed', harvest: 'Farm_Harvest', fold: 'Idle_FoldArms_Loop', lantern: 'Idle_Lantern_Loop', drive: 'Driving_Loop', die: 'Death01', hit: 'Hit_Chest', push: 'Push_Loop', interact: 'Interact', pickup: 'PickUp_Table', throw: 'OverhandThrow', knockback: 'Hit_Knockback', lean: 'Idle_Rail_Loop', sleep: 'LayToIdle', celebrate: 'Dance_Loop', crouch: 'Crouch_Idle_Loop' };
const ONCE = new Set(['die', 'hit', 'pickup', 'interact', 'throw', 'knockback']);   // play once, then hold the last frame (die) or return to idle
const NOLOCO = ['die', 'sit', 'sittalk', 'seat', 'drive', 'sleep', 'hammer', 'chop', 'pour', 'kneel', 'plant', 'harvest', 'hit', 'knockback'];
const FADE = 0.22, ZERO = { x: 0, y: 0, z: 0 };

export function make(look = {}, opts = {}) {
  const female = !!(opts.female ?? look.female), g = female ? 'female' : 'male', tpl = S.body[g], I = tpl.info, seed = hashStr(String(opts.id || JSON.stringify([look.shirt, look.pants, look.hair]))), r = rnd(seed);
  const canon = CANON.has(opts.id) || !!opts.canon; look = opts.pale ? look : varyLook(look, opts.id, r, female);
  const root = skClone(tpl.scene), holder = new THREE.Group(), inner = new THREE.Group(); inner.add(root); holder.add(inner);
  const meshes = []; root.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); }); const body = meshes.find(m => /Superhero/.test(m.name)) || meshes[meshes.length - 1], skel = body.skeleton, bones = {}; for (const b of skel.bones) bones[b.name] = b;
  const tone = (look.skin ?? 0.45) < 0.46 ? 0 : (look.skin ?? 0.45) < 0.8 ? 1 : 2;
  for (const m of meshes) { m.frustumCulled = false; if (m === body) m.material = skinMat(g, tone, opts.pale); else if (/Eye/i.test(m.name) && !/brow/i.test(m.name)) { const old = m.material; m.material = EYE.get(old.uuid) || (EYE.set(old.uuid, rim(new THREE.MeshLambertMaterial({ map: old.map, color: 0xffffff }))), EYE.get(old.uuid)); } else if (/brow/i.test(m.name)) m.material = hairMat(hex(dim(look.hair || [0.15, 0.1, 0.08], 0.8)), female ? 2 : 1); }
  const attach = (geo, mat, sk = true) => { const sm = new THREE.SkinnedMesh(geo, mat); sm.frustumCulled = false; body.parent.add(sm); sm.bind(skel, body.bindMatrix); return sm; };
  // hair
  const hairCol = hex(look.hair || [0.15, 0.1, 0.08]), hairKind = opts.hair || (female ? (r() < 0.5 ? 'Hair_Long' : 'Hair_Buns') : (look.small ? 'Hair_Buzzed' : r() < 0.7 ? 'Hair_SimpleParted' : 'Hair_Buzzed')), hd = S.hair[hairKind];
  const hairBone = new Map(); skel.bones.forEach((b, i) => hairBone.set(b.name, i));
  const addHair = (kind, col, texN) => { const hh = S.hair[kind]; if (!hh) return; let geo = hh.geo; if (hh.joints.some((n, i) => skel.bones[i]?.name !== n)) { geo = hh.geo.clone(); const a = geo.attributes.skinIndex; for (let v = 0; v < a.count; v++) for (let k = 0; k < 4; k++) a.setComponent(v, k, hairBone.get(hh.joints[a.getComponent(v, k)]) ?? 0); } const sm = attach(geo, hairMat(col, texN)); return sm; };
  if (hd && !opts.pale) addHair(hairKind, hairCol, female ? 2 : 1);
  if (!female && (opts.beard || (!canon && !look.small && !opts.pale && r() < 0.14))) addHair('Hair_Beard', hairCol, 1);
  // clothes
  const style = opts.pale ? 'creature' : opts.outfit || look.outfit || STYLE[opts.id] || (look.small ? 'child' : female ? 'tee' : ['jacket', 'tee', 'coverall'][seed % 3]), build = OUTFIT[style] || OUTFIT.worker, garments = build(look, r, I), hats = [];
  for (const gm of garments) {
    if (gm.skip) continue; const col = hex(gm.c);
    if (gm.t === 'skirt') { const sm = attach(skirtGeo(tpl, gm.knee ? I.kneeY - 0.04 : 0.16 + r() * 0.06, gm.knee ? (gm.flare || 0.3) : 0.42 + r() * 0.04, 0.2), cloth(col, THREE.DoubleSide)); sm.castShadow = false; continue; }
    if (gm.t.startsWith('hat:') || gm.t === 'collar') { const kind = gm.t === 'collar' ? 'collar' : gm.t.slice(4), geos = hatGeo(tpl, kind), headBone = bones.Head, neckBone = bones.neck_01, bb = kind === 'collar' ? neckBone : headBone;
      for (const ge of geos) { const mesh = new THREE.Mesh(ge, plainMat(col, THREE.DoubleSide)); mesh.matrixAutoUpdate = false; mesh.matrix.copy(tpl.rest[bb.name].inv); bb.add(mesh); hats.push(mesh); } continue; }
    const spec = garmentSpec(gm.t, I, tpl); if (!spec) continue; attach(shellGeo(tpl, spec), cloth(col));
  }
  // build variation (width, height) so no two villagers share a silhouette
  const bf = opts.pale ? { w: 1, h: 1 } : buildOf(opts.id, r), cv = opts.pale ? creatureVariant(opts.id) : null;
  const H = (opts.height || (female ? 1.64 : 1.76)) * (look.small ? 0.74 : 1) * (0.97 + r() * 0.06) * (opts.scale || 1) * bf.h * (cv ? cv.h : 1), k = H / I.height;
  inner.scale.set(k * bf.w, k, k * bf.w); inner.rotation.y = Math.PI; holder.updateMatrixWorld(true);
  if (look.small) bones.Head.scale.setScalar(1.12); if (cv && cv.name === 'child') bones.Head.scale.setScalar(1.15);
  if (opts.pale) {   // the creature: taller, thinner, glowing eyes, a wide painted smile (rest-space geometry baked into the head bone like the hats); the variant (lanky, hunched, child, alpha) changes the build
    inner.scale.set(k * cv.sx, k * cv.sy, k * cv.sx);
    const top = I.top, cx = I.headCx, cz = I.headCz, ey = top - 0.1, fz = cz + 0.092, parts2 = [];
    for (const sx of [-0.036, 0.036]) { const e = new THREE.SphereGeometry(0.0125 * cv.eye, 8, 6); e.scale(1.5, 0.8, 1); e.translate(cx + sx, ey, fz); parts2.push([e, EYEGLOW]); }
    const sm = new THREE.TorusGeometry(0.046, 0.0035, 4, 14, Math.PI); sm.rotateZ(Math.PI); sm.translate(cx, top - 0.158, fz - 0.004); parts2.push([sm, SMILE]);
    for (const [ge, mat] of parts2) { const mesh = new THREE.Mesh(ge, mat); mesh.matrixAutoUpdate = false; mesh.matrix.copy(tpl.rest.Head.inv); bones.Head.add(mesh); mesh.userData.noShadow = true; }
  }
  const mixer = new THREE.AnimationMixer(root);
  const parts = {}; for (const n of ['armR', 'armL', 'head', 'torso', 'legR', 'legL']) parts[n] = new THREE.Object3D();
  const person = { creature: !!opts.pale, variant: cv && cv.name, _hunch: cv ? cv.hunch : 1, group: holder, inner, parts, glb: true, people: true, bones, mixer, gender: g, style, height: H, state: 'idle', carrying: false, lookTarget: null, speaking: false, held: null, _seed: seed, _acts: {}, _cur: null, _curName: null, _acc: 0, _last: performance.now(), _vis: 0, _vyaw: null, _turn: 0, _lookY: 0, _lookP: 0, _once: 0 };
  addAccessories(person, tpl, look, r, { female, canon, pale: !!opts.pale, hasHat: hats.some(m => m.parent === bones.Head) });
  if (opts.id) (P.byId = P.byId || {})[opts.id] = person;
  const act = name => { const c = S.clips[name]; if (!c) return null; return person._acts[name] || (person._acts[name] = mixer.clipAction(c)); };
  const play = (name, { loop = true, speed = 1, fade = FADE } = {}) => {
    const a = act(name) || act('Idle_Loop'); if (!a) return null; const nameUsed = a.getClip().name;
    if (person._curName !== nameUsed) {
      const old = person._cur, oldName = person._curName; a.reset(); a.enabled = true; a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop;
      const locoSwap = loop && old && IS_LOCO.has(oldName) && IS_LOCO.has(nameUsed) && oldName !== 'Idle_Loop' && nameUsed !== 'Idle_Loop';
      a.fadeIn(locoSwap ? 0.3 : fade).play(); if (old) old.fadeOut(locoSwap ? 0.3 : fade); person._cur = a; person._curName = nameUsed;
      if (loop) a.time = locoSwap ? (old.time / old.getClip().duration) * a.getClip().duration : r() * a.getClip().duration;   // keep the stride phase when changing gait: no foot pop
    }
    person._cur.timeScale = speed; return person._cur;
  };
  person.setState = (st, o = {}) => {
    if (st === 'die' && person.state === 'die') return;
    person.state = st; person._once = 0; person._stateOpt = o; if (ONCE.has(st)) person._curName = null;
    if (st === 'hit') person._hitClip = (person._hn = (person._hn || 0) + 1) % 3 === 0 ? 'Hit_Head' : 'Hit_Chest';
    if (st === 'die') { FXc.dieStart(person, o); P.dying.add(person); person.lookTarget = null; } else P.dying.delete(person);
  };
  person.lookAt = v => { person.lookTarget = v; };
  person.clearState = () => { person.state = 'idle'; };
  person.fire = (name, o = {}) => FXc.slotPlay(person, 'burst', name, { once: true, ...o });   // one-shot upper-body gesture over whatever the legs do ('Consume', 'Yes', 'Idle_No_Loop', 'Punch_Jab', ...)
  person.setHeld = k => { person._gunKind = (k === 'pistol' || k === 'rifle') ? k : person._gunKind; FXc.setHeld(person, k); };
  person.startActivity = kind => { if (person._actv) endActivity(person, 0); return startActivity(person, kind, performance.now() / 1000); };   // sit, read, eat, eatstand, lean, chop, smoke (the game picks them itself by role and time of day)
  person.endActivity = () => endActivity(person, performance.now() / 1000);
  person.hitStop = s => FXc.hitStop(person, s);
  person.impact = (dx, dz, how) => FXc.impact(person, dx, dz, how);
  person.tick = (n, game, sp) => npcTick(person, n, game, sp);
  person.tickEnd = (n, game) => { if (!person._actv) { const want = person._gunKind || (n.carrying ? (/fuel/i.test(String(n.carrying)) ? 'fuel' : 'planks') : null); if (person._heldKind !== want && (person._heldKind === null || ['planks', 'fuel', 'pistol', 'rifle'].includes(person._heldKind) || !person._heldKind)) FXc.setHeld(person, want); } npcLook(person, n, game); };
  // the game keeps the old blocky-model contract: it adds a gun mesh to parts.armR when the player equips one. Here that becomes a real held weapon in the hand.
  parts.armR.add = function (o) { const L = o && o.geometry && o.geometry.parameters ? o.geometry.parameters.depth : 0.3; person._gunKind = L > 0.5 ? 'rifle' : 'pistol'; FXc.setHeld(person, person._gunKind); return this; };
  parts.armR.remove = function () { person._gunKind = null; FXc.setHeld(person, person.torchOn ? 'torch' : null); return this; };
  if (opts.armed) { person._gunKind = opts.armed === 'rifle' ? 'rifle' : 'pistol'; FXc.setHeld(person, person._gunKind); }
  // the player: weapon, torch, carried talisman, head follows the camera (call once per frame after the movement)
  person.syncPlayer = game => {
    const want = person._gunKind || (game.torchOn ? 'torch' : game.carried ? 'stone' : null); person.torchOn = !!game.torchOn; person.carrying = !!game.carried && !person._gunKind && !game.torchOn;
    if (person._heldKind !== want) FXc.setHeld(person, want);
    const pl = game.player, cy = game.camYaw || 0; person.lookTarget = game.inCar ? null : { x: pl.x - Math.sin(cy) * 6, z: pl.z - Math.cos(cy) * 6, y: (pl.y || 0) + 0.0, eye: 1.5 + Math.sin((game.camPitch || 0)) * -2 };
  };
  const rest = new Map();
  person.pose = (t, speed = 0, jerk = 0) => {
    person._poseFrame = P.frameNo; const now = performance.now(), nowS = now / 1000; let dt = P.fixedDt || Math.min(0.1, Math.max(0, (now - person._last) / 1000)); person._last = now; person._acc += dt; person._jerk = jerk;
    if (person.state === 'die' && person._die) return;   // the death sequence runs in frame()
    if (person._hs > nowS) { person._acc = 0; return; }   // hit-stop: a few frames of freeze on impact
    // level of detail: how far from the camera decides how often the mixer runs
    let upd = true, near = true; if (P.cam) { holder.getWorldPosition(_v); const d2 = _v.distanceToSquared(P.cam); person._d2 = d2; near = d2 < P.fxRange * P.fxRange; if (d2 > 140 * 140) upd = false; else if (d2 > 60 * 60) upd = ((P.frameNo + (seed & 3)) & 3) === 0; else if (d2 > 28 * 28) upd = ((P.frameNo + (seed & 1)) & 1) === 0; }
    if (upd && P.budget <= 0) upd = false; if (!upd && person._cur && person._everPosed) { P.stats.skipped++; return; }
    P.budget--; P.stats.mixers++; const adt = Math.max(1e-3, person._acc), seated = !!person._seat;
    // choose the clip
    const st = person.state, sp = Math.max(speed, person.speedOverride || 0), vW = S.speed.Walk_Loop || 1.4, vJ = S.speed.Jog_Fwd_Loop || 3.4, vS = S.speed.Sprint_Loop || 5.2, vC = S.speed.Walk_Carry_Loop || 1.3;
    const locomote = sp > 0.22 && !seated && !NOLOCO.includes(st);
    if (near) FXc.pre(person, adt, sp, t); else if (person._lay) FXc.layersOff(person);
    if (locomote) {
      let gt = person._gait || 'walk'; const up1 = vW * 1.4, dn1 = vW * 1.2, up2 = (vJ + vS) / 2 * 1.05, dn2 = (vJ + vS) / 2 * 0.92;   // hysteresis: no flicker between gaits near a threshold
      if (gt === 'walk' && sp > up1) gt = 'jog'; else if (gt === 'jog') { if (sp < dn1) gt = 'walk'; else if (sp > up2) gt = 'sprint'; } else if (gt === 'sprint' && sp < dn2) gt = 'jog'; person._gait = gt;
      if (person.carrying) play(LOCO.carry, { speed: THREE.MathUtils.clamp(sp / vC, 0.5, 2.3) });
      else if (gt === 'walk') play(LOCO.walk, { speed: THREE.MathUtils.clamp(sp / vW, 0.5, 1.5) });
      else if (gt === 'jog') play(LOCO.jog, { speed: THREE.MathUtils.clamp(sp / vJ, 0.7, 1.4) });
      else play(LOCO.sprint, { speed: THREE.MathUtils.clamp(sp / vS, 0.7, 1.35) });
    } else if (ONCE.has(st)) {
      const a = play(st === 'hit' ? person._hitClip : STATE_CLIP[st], { loop: false, fade: 0.12 }); if (a && st !== 'die' && a.time >= a.getClip().duration - 0.05) person.state = 'idle';
    } else if (st === 'idle' && person._turn > 0 && !seated) play(LOCO.walk, { speed: 0.55 });   // turn in place: shuffle the feet
    else play(STATE_CLIP[st] || 'Idle_Loop', { speed: person._stateOpt?.speed || 1 });
    mixer.update(person._acc); person._acc = 0; person._everPosed = true;
    // turn in place: the visual yaw follows the heading with a lag (the game sets holder.rotation.y directly)
    const want = holder.rotation.y; if (person._vyaw === null) person._vyaw = want;
    if (seated) { person._vyaw = want; inner.rotation.y = Math.PI; }
    else if (person.state !== 'die') {
      const d = angDiff(want, person._vyaw);
      if (sp > 0.22 || Math.abs(d) < 0.02) person._vyaw = want; else person._vyaw += Math.sign(d) * Math.min(Math.abs(d), Math.max(1.6 * adt, Math.abs(d) * 6 * adt));
      person._turn = sp <= 0.22 && Math.abs(angDiff(want, person._vyaw)) > 0.25 ? 1 : (Math.abs(angDiff(want, person._vyaw)) < 0.08 ? 0 : person._turn);
      inner.rotation.y = Math.PI + angDiff(person._vyaw, want);
    }
    // procedural layers on top: lean, bank, fidgets, talk gestures, kick, recoil, creature hunch
    const glance = FXc.post(person, adt, t, sp, near) || 0;
    if (person._x2) person._x2(adt, t, sp, near);   // round 2 (engine/life2_face.js): posture, gait sway, expressions' body language, gestures
    if (near) { FXc.heldTick(person, t); if (!seated && sp > 0.8) FXc.footsteps(person, sp, nowS); }
    // body offset (seated on a chair, hit slide)
    { const off = person._off || ZERO, sl = FXc.slideOffset(person, adt), k = 1 - Math.exp(-9 * adt), ip = inner.position; ip.x += (off.x + (sl ? sl.x : 0) - ip.x) * k; ip.y += (off.y - ip.y) * k; ip.z += (off.z + (sl ? sl.z : 0) - ip.z) * k; }
    // head and eyes look at the target (clamped), plus idle glances
    const lt = person.lookTarget; let tyaw = glance, tpit = 0;
    if (lt && person.state !== 'die') { holder.updateWorldMatrix(true, false); bones.Head.getWorldPosition(_v); const dx = lt.x - _v.x, dz = lt.z - _v.z, dy = (lt.y !== undefined ? lt.y + (lt.eye ?? 1.55) : _v.y) - _v.y, hor = Math.hypot(dx, dz); if (hor < 14) { tyaw += THREE.MathUtils.clamp(angDiff(Math.atan2(-dx, -dz), person._vyaw), -1.05, 1.05); tpit = THREE.MathUtils.clamp(Math.atan2(dy, hor), -0.35, 0.4); } }
    person._lookY += (tyaw - person._lookY) * Math.min(1, adt * 6); person._lookP += (tpit - person._lookP) * Math.min(1, adt * 6);
    if (Math.abs(person._lookY) > 0.01 || Math.abs(person._lookP) > 0.01) {
      for (const [bn, kf] of [['spine_03', 0.15], ['neck_01', 0.35], ['Head', 0.5]]) { const b = bones[bn]; b.parent.getWorldQuaternion(_q); _q2.setFromAxisAngle(Y, person._lookY * kf).multiply(_q3.setFromAxisAngle(X, -person._lookP * kf * 0.8)); b.quaternion.premultiply(_q3.copy(_q).invert().multiply(_q2).multiply(_q)); b.updateMatrixWorld(true); }
    }
    if (opts.pale && jerk) inner.rotation.z = jerk * 0.08;
  };
  person.dispose = () => { mixer.stopAllAction(); };
  person.setState('idle'); const a0 = play('Idle_Loop', {}); mixer.update(r() * 2);
  return person;
}
// call once per rendered frame (camera position for the level-of-detail, and the per-frame mixer budget)
export function frame(camPos) {
  const now = performance.now(), dt = Math.min(0.1, (now - P.lastFrame) / 1000); P.lastFrame = now;
  for (const p of P.dying) { if (p.state !== 'die') { P.dying.delete(p); continue; } if (FXc.dieTick(p, P.fixedDt || dt)) P.dying.delete(p); }
  // seated people the game does not pose itself (the player while driving, drivers): keep their sitting animation running
  for (const p of P.seated) if (p._poseFrame !== P.frameNo && p._seat) p.pose(now / 1000, 0);
  FXc.rimUpdate(); FXc.decalsUpdate(now / 1000);
  P.cam = camPos || null; P.budget = P.maxMixers; P.frameNo++; P.stats.mixers = 0; P.stats.skipped = 0; }
export { seatNpc, unseatNpc, seatedIn, seatCount } from './charprops.js';
