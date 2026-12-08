// Character polish layer for engine/characters.js (procedural, runs after the AnimationMixer):
//  * upper-body animation layers (hold a weapon / torch, punch, shoot recoil, one-shot gestures) blended over locomotion
//  * lean / bank, idle fidgets, head glances, talking and listening gestures, kick
//  * held items (pistol, rifle, torch, planks, fuel can, stone), hit-stop and hit slide, death variants with a flat settle
//  * rim light on every person material (stronger at night), footprint decals on wet ground
// All of it is cheap and skipped by distance: `person.pose()` only calls pre/post for people inside P.fxRange.
import * as THREE from 'three';
import { FX } from './shaderfx.js';

export const Z = { S: null, P: null, tpl: null };
const Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _fw = new THREE.Vector3(), _bend = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp, ss = x => x * x * (3 - 2 * x), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
export const bind = (S, P) => { Z.S = S; Z.P = P; };

// ---------------------------------------------------------------- rim light (a fresnel term added to the lit colour; one shared uniform for every person)
const RIM = { u: { value: 0.25 }, col: { value: new THREE.Color(0.42, 0.55, 0.8) } };
export function rim(mat) {
  if (!mat || mat.userData.rim || !mat.isMeshStandardMaterial) return mat; mat.userData.rim = 1;
  mat.onBeforeCompile = function (sh) {
    THREE.Material.prototype.onBeforeCompile.call(this, sh);   // the global fog / wet patch (shaderfx.js)
    sh.uniforms.uRim = RIM.u; sh.uniforms.uRimCol = RIM.col;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uRim; uniform vec3 uRimCol;\nvoid main() {').replace('#include <opaque_fragment>', 'outgoingLight += uRimCol * ( pow( 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) ), 3.0 ) * uRim * ( 1.0 - smoothstep( 0.08, 0.55, dot( outgoingLight, vec3( 0.3, 0.55, 0.15 ) ) ) ) );\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'charrim1'; return mat;
}
export function rimUpdate() { const sy = FX.sunDir.value.y, night = 1 - clamp((sy + 0.08) / 0.3, 0, 1); Z.night = night; RIM.u.value = 0.08 + 0.5 * night; RIM.col.value.setRGB(0.42 - 0.1 * (1 - night), 0.55, 0.8 - 0.25 * (1 - night)); }

// ---------------------------------------------------------------- rotating bones about character axes (after the mixer ran)
// pitch(+) bends forward (torso/head nod down); arms and legs swing FORWARD with a negative angle. roll(+) leans to the character's right. yawB(+) turns left.
function twist(b, axis, ang) { if (!ang) return; b.parent.getWorldQuaternion(_q); _q2.setFromAxisAngle(axis, ang); b.quaternion.premultiply(_q3.copy(_q).invert().multiply(_q2).multiply(_q)); }
function axes(p) { p.group.getWorldQuaternion(_q); _fw.set(0, 0, -1).applyQuaternion(_q).applyAxisAngle(Y, p.inner.rotation.y - Math.PI); _fw.y = 0; _fw.normalize(); _bend.crossVectors(Y, _fw); p.group.updateWorldMatrix(true, false); }
const pitch = (b, a) => twist(b, _bend, a), roll = (b, a) => twist(b, _fw, a), yawB = (b, a) => twist(b, Y, a);
export { pitch, roll, yawB, axes };

// ---------------------------------------------------------------- upper-body layers
const UPPER = /^(spine_0[1-3]|neck_01|Head|clavicle_|upperarm_|lowerarm_|hand_|index_|middle_|ring_|pinky_|thumb_)/;
function upperClip(name) {
  const S = Z.S; S.up = S.up || {}; if (S.up[name] !== undefined) return S.up[name]; const c = S.clips[name]; if (!c) return (S.up[name] = null);
  const tr = c.tracks.filter(t => UPPER.test(t.name.split('.')[0])); return (S.up[name] = tr.length ? new THREE.AnimationClip(name + '_up', c.duration, tr) : null);
}
const slot = () => ({ a: null, name: null, env: 0, tgt: 0, fade: 0.2, t: 0, dur: 0, ts: 1, once: false });
export function slotPlay(p, key, name, o = {}) {
  const L = p._lay || (p._lay = { hold: slot(), burst: slot() }), s = L[key], clip = upperClip(name); if (!clip) return false;
  if (s.name !== name || (o.once && s.tgt === 0)) { if (s.a) { s.a.stop(); } s.a = p.mixer.clipAction(clip); s.a.reset(); s.a.enabled = true; s.a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); s.a.clampWhenFinished = !!o.once; s.a.setEffectiveWeight(0); s.a.play(); s.name = name; s.t = 0; if (!o.once) s.a.time = (p._seed % 7) * 0.13; }
  s.tgt = 1; s.fade = o.fade ?? 0.2; s.ts = o.speed ?? 1; s.once = !!o.once; s.a.timeScale = s.ts; s.dur = clip.duration / s.ts; return true;
}
const slotStop = (p, key, fade) => { const s = p._lay && p._lay[key]; if (s && s.tgt) { s.tgt = 0; if (fade) s.fade = fade; } };
export function layersOff(p) { const L = p._lay; if (!L) return; for (const k of ['hold', 'burst']) { const s = L[k]; if (s.a) { s.a.stop(); s.a = null; } s.name = null; s.env = 0; s.tgt = 0; } }
function layersUpdate(p, dt) {
  const L = p._lay; if (!L) return; const h = L.hold, b = L.burst;
  for (const s of [h, b]) { if (s.once && s.tgt && (s.t += dt) >= s.dur - s.fade * 0.8) s.tgt = 0; s.env = clamp(s.env + (s.tgt ? 1 : -1) * dt / Math.max(0.05, s.fade), 0, 1); }
  const fb = ss(b.env), fh = ss(h.env) * (1 - fb); let sum = fb + fh; const cap = 0.96; if (sum > cap) { const k = cap / sum; sum = cap; p._lw = [fh * k, fb * k]; } else p._lw = [fh, fb];
  const base = 1 - sum;
  for (let i = 0; i < 2; i++) { const s = i ? b : h; if (!s.a) continue; const w = p._lw[i] / base; if (w < 0.002 && !s.tgt && s.env === 0) { if (s.a.isRunning()) s.a.stop(); s.name = null; s.a = null; } else s.a.setEffectiveWeight(w); }
}

// ---------------------------------------------------------------- called by person.pose before the clip is chosen
const NOHOLD = new Set(['die', 'sit', 'sittalk', 'drive', 'sleep', 'hit', 'knockback', 'hammer', 'pour', 'kneel', 'plant', 'harvest', 'lean', 'celebrate', 'crouch', 'interact', 'pickup', 'throw', 'push', 'chop', 'seat']);
export function pre(p, dt, sp, t) {
  const st = p.state, now = performance.now() / 1000, armR = p.parts.armR.rotation.x, legR = p.parts.legR.rotation.x, gun = p.held === 'pistol' || p.held === 'rifle', free = !NOHOLD.has(st);
  // attack edges from the game's arm / leg overrides (it sets parts.armR.rotation.x for aiming, punches and swings; legR for kicks): we replace them with real animation
  const rp = p._rxp ?? 0; p._rxp = armR;
  if (!p.held || !gun) { if (armR < -0.4 && rp >= -0.4 && now - (p._atkT || 0) > 0.22) { p._atkT = now; const k = (p._atkN = (p._atkN || 0) + 1) % 3; const c = [['Punch_Jab', 2.3], ['Punch_Cross', 2.6], ['Melee_Hook', 1.5]][k]; slotPlay(p, 'burst', c[0], { once: true, speed: c[1], fade: 0.07 }); p._swing = now; } }
  else if (armR - rp > 0.06 && armR > -1.42) { slotPlay(p, 'burst', 'Pistol_Shoot', { once: true, speed: 1.5, fade: 0.05 }); p._recoil = 1; }
  if (legR < -0.25 && (p._legp ?? 0) >= -0.25 && now - (p._kickT || -9) > 0.4) p._kickT = now; p._legp = legR;
  // the hold layer: weapon / torch / folded arms
  let hold = null;
  if (free) { if (p.creature && armR < -1.2) hold = 'Zombie_Idle_Loop'; else if (gun) hold = (armR < -1.2 || p.aimed) ? 'Pistol_Aim_Neutral' : 'Pistol_Idle_Loop'; else if (p.held === 'torch' && p.torchOn !== false) hold = 'Idle_Torch_Loop'; else if (p._fold > now) hold = 'Idle_FoldArms_Loop'; }
  if (hold) slotPlay(p, 'hold', hold, { fade: 0.25 }); else slotStop(p, 'hold', 0.25);
  layersUpdate(p, dt);
}

// ---------------------------------------------------------------- called after the mixer: procedural layers
export function post(p, dt, t, sp, near) {
  const B = p.bones, st = p.state, now = performance.now() / 1000; axes(p);
  const moving = sp > 0.22 && st !== 'die', idle = !moving && (st === 'idle' || st === 'talk' || st === 'fold');
  // yaw rate (for banking into turns)
  const vy = p._vyaw ?? 0, yr = p._pvy === undefined ? 0 : angDiff(vy, p._pvy) / Math.max(dt, 1e-3); p._pvy = vy; p._yr = damp(p._yr || 0, clamp(yr, -6, 6), 6, dt);
  // lean into speed, bank into turns, steady head
  const tl = moving && !['sit', 'drive'].includes(st) ? clamp((sp - 0.9) / 4.6, 0, 1) * 0.2 : 0; p._lean = damp(p._lean || 0, tl, 4, dt);
  const bank = clamp(-p._yr * 0.035 * clamp(sp / 3, 0, 1.4), -0.12, 0.12); p._bank = damp(p._bank || 0, bank, 5, dt);
  if (p._lean > 0.004) { pitch(B.spine_01, p._lean * 0.4); pitch(B.spine_02, p._lean * 0.35); pitch(B.neck_01, -p._lean * 0.35); }
  if (Math.abs(p._bank) > 0.004) { roll(B.spine_01, p._bank * 0.6); roll(B.spine_03, p._bank * 0.4); roll(B.Head, -p._bank * 0.7); }
  // creature: hunched, head cocked (variant sets the amounts); kept at any distance so the silhouette stays readable
  if (p.creature && st !== 'die') { const h = p._hunch ?? 1; pitch(B.spine_01, 0.1 * h); pitch(B.spine_03, 0.2 * h); pitch(B.neck_01, 0.12 * h); roll(B.Head, Math.sin(t * 1.7) * 0.18 + (p._jerk || 0) * 0.3); }
  if (!near) return;
  // weight shift + fidgets while standing still
  if (idle && !(p._lay && p._lay.hold.env > 0.3)) {
    p._idleT = (p._idleT || 0) + dt;
    if (p._idleT > (p._nextFid ?? 4)) { const k = (p._fidN = (p._fidN || 0) + 1) + (p._seed & 7); const kinds = st === 'idle' ? ['shift', 'look', 'fold', 'no', 'scratch', 'shift', 'look'] : ['shift']; p._fid = { kind: kinds[k % kinds.length], t0: now, dur: 2.5 + (k % 3) }; p._nextFid = p._idleT + p._fid.dur + 5 + (k * 7 % 9); if (p._fid.kind === 'fold') { p._fold = now + 5; p._fid.dur = 5.5; } if (p._fid.kind === 'no') slotPlay(p, 'burst', 'Idle_No_Loop', { once: true, speed: 1.3, fade: 0.25 }); }
  } else if (!idle) { p._idleT = 0; p._nextFid = 4; p._fid = null; }
  const f = p._fid; let fe = 0, fk = null; if (f) { const u = (now - f.t0) / f.dur; if (u >= 1) p._fid = null; else { fe = Math.sin(Math.PI * u); fk = f.kind; } }
  const shiftTarget = fk === 'shift' ? fe : 0; p._shift = damp(p._shift || 0, shiftTarget, 3, dt); const side = (p._seed & 1) ? 1 : -1;
  if (p._shift > 0.01 && st === 'idle') { roll(B.pelvis, side * 0.07 * p._shift); roll(B.spine_02, -side * 0.06 * p._shift); roll(B.Head, side * 0.03 * p._shift); }
  let glance = 0; if (fk === 'look') glance = Math.sin(((now - f.t0) / f.dur) * Math.PI * 2) * 0.7 * fe;
  if (fk === 'scratch' && fe > 0.01) { const w = ss(Math.min(1, fe * 2.2)); const sc = Math.sin(now * 17) * 0.1 * w; pitch(B.upperarm_r, -1.15 * w); roll(B.upperarm_r, 0.55 * w); pitch(B.lowerarm_r, -2.0 * w + sc); pitch(B.Head, 0.08 * w); roll(B.Head, 0.1 * w); }
  // talking and listening
  p._speak = damp(p._speak || 0, p.speaking ? 1 : 0, 6, dt);
  if (st === 'talk' || st === 'sittalk') {
    const sp1 = p._speak, ph = (p._seed % 100) * 0.1;
    // speaking: head bobs with the rhythm of speech, small turns, both forearms gesture; listening: a slow nod now and then and a small head tilt
    const nodS = Math.sin(t * 5.1 + ph) * 0.045 + Math.max(0, Math.sin(t * 1.3 + ph)) * 0.08, ct = Math.max(0, Math.sin(t * 0.55 + ph * 2));
    const nodL = Math.pow(Math.max(0, Math.sin(t * 1.15 + ph)), 6) * 0.17;
    pitch(B.Head, sp1 * nodS + (1 - sp1) * nodL); yawB(B.Head, sp1 * Math.sin(t * 1.7 + ph) * 0.1); roll(B.Head, (1 - sp1) * 0.06 + sp1 * Math.sin(t * 2.2 + ph) * 0.04);
    if (sp1 > 0.02) { const g1 = Math.sin(t * 3.3 + ph) * 0.5 + 0.5, g2 = Math.sin(t * 2.7 + ph + 1.7) * 0.5 + 0.5; pitch(B.lowerarm_r, -(0.35 + 0.45 * g1 * ct + 0.2 * g1) * sp1); pitch(B.upperarm_r, -0.25 * g1 * ct * sp1); pitch(B.lowerarm_l, -(0.2 + 0.4 * g2 * (1 - ct)) * sp1); roll(B.spine_03, Math.sin(t * 1.9 + ph) * 0.03 * sp1); }
  }
  // kick (the game animates parts.legR.rotation.x for a kick; the leg is rotated here instead)
  const kt = now - (p._kickT || -9);
  if (kt >= 0 && kt < 0.4) { const u = kt / 0.4, k = Math.sin(Math.PI * u); pitch(B.thigh_r, -1.25 * k); pitch(B.calf_r, -0.55 * k * k); pitch(B.spine_02, -0.18 * k); pitch(B.spine_03, -0.1 * k); roll(B.pelvis, -0.12 * k); }
  // melee swing: add a body twist behind the punch
  const sw = now - (p._swing || -9); if (sw >= 0 && sw < 0.35) { const k = Math.sin(Math.PI * sw / 0.35); yawB(B.spine_02, 0.28 * k * (p._atkN % 2 ? 1 : -1)); pitch(B.spine_03, 0.08 * k); }
  // gun recoil: the whole upper body kicks back
  if (p._recoil > 0.01) { p._recoil = damp(p._recoil, 0, 9, dt); pitch(B.spine_03, -0.09 * p._recoil); pitch(B.Head, 0.05 * p._recoil); pitch(B.upperarm_r, 0.12 * p._recoil); }
  return glance;
}

// ---------------------------------------------------------------- hit-stop and hit slide
export function hitStop(p, secs) { p._hs = Math.max(p._hs || 0, performance.now() / 1000 + secs); }
export function impact(p, dx, dz, how) {
  const Pp = Z.P, power = how === 'gun' ? 1 : how === 'kick' ? 0.9 : how === 'car' ? 1.5 : 0.6, L = Math.hypot(dx, dz) || 1;
  hitStop(p, 0.05 + 0.04 * power); const pl = Pp.byId && Pp.byId.player; if (pl && pl !== p && how !== 'car') hitStop(pl, 0.045 + 0.03 * power);
  p._slide = { x: dx / L * 0.25 * power, z: dz / L * 0.25 * power, t: 0 }; p._flinch = 1; p._hitDir = { x: dx / L, z: dz / L, t: performance.now() / 1000, how };
}
// local (holder space) offset for the slide, applied to inner.position by pose
export function slideOffset(p, dt) {
  const s = p._slide; if (!s) return null; s.t += dt; const k = Math.max(0, 1 - s.t / 0.35); if (k <= 0) { p._slide = null; return { x: 0, z: 0 }; }
  const w = Math.sin(Math.PI * Math.min(1, s.t / 0.35)) * 0.6 + 0.2 * k, yaw = p.group.rotation.y, c = Math.cos(-yaw), sn = Math.sin(-yaw);
  return { x: (s.x * c + s.z * sn) * w, z: (-s.x * sn + s.z * c) * w };
}

// ---------------------------------------------------------------- death variants (procedural: a paused base pose, bent joints, then the whole body topples about the feet and settles flat)
//  collapse = knees give way, then topples; fallback = hit hard, arms flung, slides back; kneel = sinks to the knees, bows, then falls.
// The old Death01 clip pivots rigidly about the feet and ends propped up, so it is only used as a fallback when a clip is missing.
const DIE_VARIANTS = ['collapse', 'fallback', 'kneel'];
const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, easeIn = u => { u = clamp(u, 0, 1); return u * u; }, easeOut = u => { u = clamp(u, 0, 1); return 1 - (1 - u) * (1 - u); };
export function dieStart(p, o = {}) {
  const P = Z.P; P.dieN = (P.dieN || 0) + 1; const hd = p._hitDir && performance.now() / 1000 - p._hitDir.t < 4 ? p._hitDir : null; if (hd && !o.dir) o = { ...o, dir: hd, how: o.how || hd.how };
  const how = o.how || 'fist', variant = o.variant || (how === 'gun' && (P.dieN + p._seed) % 4 === 0 ? 'fallback' : DIE_VARIANTS[(P.dieN + p._seed) % 3]);
  axes(p); const fwd = _fw.clone();
  let dir = o.dir ? new THREE.Vector3(o.dir.x, 0, o.dir.z).normalize() : fwd.clone().negate(); if (!(dir.lengthSq() > 0.5)) dir = fwd.clone().negate();
  p._die = { t: 0, variant, dir, fb: dir.dot(fwd), side: ((P.dieN + p._seed) & 1) ? 1 : -1, yaw0: p.inner.rotation.y - Math.PI, plant: 0 };
  if (p._lay) layersOff(p); if (p._cur) p._cur.fadeOut(0.1);
  // never timeScale 0 on the base pose: the mixer skips writing unchanged values and our twists would pile up
  const base = variant === 'fallback' ? (p._die.fb > 0.3 ? ['Hit_Chest', 0.2] : ['Hit_Knockback', 0.3]) : ['Idle_Loop', 0.4], c = Z.S.clips[base[0]]; if (c) { const a = p._acts[base[0]] || (p._acts[base[0]] = p.mixer.clipAction(c)); a.reset(); a.enabled = true; a.setLoop(THREE.LoopRepeat, Infinity); a.time = base[1]; a.timeScale = variant === 'fallback' ? 0.04 : 1; a.fadeIn(0.12).play(); p._cur = a; p._curName = base[0]; }
  hitStop(p, variant === 'fallback' ? 0.08 : 0.05); p._ox = p._oz = 0; p.inner.position.set(0, 0, 0);
}
const GROUND = ['pelvis', 'spine_03', 'Head', 'hand_l', 'hand_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'upperarm_l', 'upperarm_r'];
export function dieTick(p, dt) {
  const d = p._die; if (!d) return true; if ((p._hs || 0) > performance.now() / 1000) return false; d.t += dt; const t = d.t, B = p.bones, V = d.variant, S = d.side;
  p.mixer.update(dt); p.inner.rotation.set(0, Math.PI + d.yaw0, 0); p.inner.position.set(0, 0, 0); axes(p);
  // timeline: bend (a) -> topple (tilt) -> settle
  let a = 0, tilt = 0, slide = 0, T1, T2;
  if (V === 'collapse') { T1 = 0.65; a = ease(t / T1); tilt = easeIn((t - 0.55) / 0.85); slide = easeOut((t - 0.55) / 1.0) * 0.4; T2 = 1.9; }
  else if (V === 'fallback') { T1 = 0.001; a = 1; tilt = easeIn(t / 0.62); slide = easeOut(t / 0.9) * 0.95; T2 = 1.5; }
  else { T1 = 0.85; a = ease(t / T1); tilt = easeIn((t - 1.45) / 0.95); slide = easeOut((t - 1.45) / 1.1) * 0.3; T2 = 2.7; }
  const fb = d.fb, front = fb > 0.2, lim = ease((t - (V === 'fallback' ? 0.25 : V === 'collapse' ? 1.0 : 1.8)) / 0.5);   // limpness after the fall
  if (V === 'collapse') { pitch(B.thigh_l, -0.75 * a); pitch(B.thigh_r, -0.55 * a); pitch(B.calf_l, 1.35 * a); pitch(B.calf_r, 1.1 * a); pitch(B.spine_01, 0.3 * a); pitch(B.spine_03, 0.25 * a); pitch(B.Head, 0.25 * a); roll(B.upperarm_l, 0.25 * a); roll(B.upperarm_r, -0.25 * a); pitch(B.lowerarm_l, -0.4 * a); }
  if (V === 'kneel') { pitch(B.thigh_l, -0.1 * a); pitch(B.thigh_r, 0.1 * a); pitch(B.calf_l, 2.45 * a); pitch(B.calf_r, 2.3 * a); pitch(B.spine_01, 0.15 * a); pitch(B.spine_03, 0.3 * a + 0.04 * Math.sin(t * 3) * a); pitch(B.Head, 0.5 * a); pitch(B.upperarm_l, 0.12 * a); pitch(B.upperarm_r, 0.1 * a); roll(B.spine_02, Math.sin(t * 2.3) * 0.05 * a); }
  if (V === 'fallback') { const k = ease(t / 0.35); roll(B.upperarm_l, -0.9 * k); roll(B.upperarm_r, 0.9 * k); pitch(B.lowerarm_l, -0.3 * k); pitch(B.lowerarm_r, -0.3 * k); pitch(B.Head, (front ? 0.3 : -0.45) * k); pitch(B.spine_03, (front ? 0.2 : -0.25) * k); pitch(B.thigh_l, -0.35 * k); pitch(B.calf_l, 0.5 * k); }
  // limp: head lolls, one arm sprawls, a knee drops sideways
  if (lim > 0) { yawB(B.Head, S * 0.5 * lim); roll(B.Head, S * 0.3 * lim); roll(B.upperarm_l, -0.5 * lim * S); pitch(B.lowerarm_r, -0.5 * lim); roll(B.thigh_r, S * 0.2 * lim); }
  // keep the feet (or, kneeling, the knees) planted while the legs bend
  p.group.updateWorldMatrix(true, true); p.group.getWorldPosition(_v2); const gy = _v2.y;
  if (a > 0 && tilt <= 0) { const names = V === 'kneel' && a > 0.5 ? ['calf_l', 'calf_r'] : ['foot_l', 'foot_r'], want = V === 'kneel' && a > 0.5 ? 0.08 : 0.086; let low = 9; for (const n of names) { B[n].getWorldPosition(_v); low = Math.min(low, _v.y); } d.plant = want - (low - gy); }
  p.inner.position.y = d.plant;
  // topple: the whole body rotates about the feet along the fall direction (axis = up x dir), landing on its back/front, then a small bounce
  if (tilt > 0) {
    const bounce = tilt >= 1 ? Math.exp(-(t - (V === 'collapse' ? 1.4 : V === 'fallback' ? 0.62 : 2.4)) * 7) * Math.sin((t - (V === 'collapse' ? 1.4 : V === 'fallback' ? 0.62 : 2.4)) * 18) * 0.07 : 0;
    const ang = (1.5 * (front ? 1 : 1)) * tilt - bounce; _v.crossVectors(Y, d.dir).normalize(); p.group.getWorldQuaternion(_q); _q2.setFromAxisAngle(_v, ang); _q3.copy(_q).invert().multiply(_q2).multiply(_q).multiply(p.inner.quaternion); p.inner.quaternion.copy(_q3);
  }
  if (slide > 0) { p.group.getWorldQuaternion(_q); _v.copy(d.dir).multiplyScalar(slide).applyQuaternion(_q.clone().invert()); p.inner.position.x = _v.x; p.inner.position.z = _v.z; }
  // after the topple: rest the lowest body part on the ground
  if (tilt > 0.5) { p.group.updateWorldMatrix(true, true); let low = 9; for (const n of GROUND) { B[n].getWorldPosition(_v); if (_v.y < low) low = _v.y; } p.group.getWorldPosition(_v2); const err = 0.075 - (low - _v2.y); p.inner.position.y += clamp(err, -0.4, 0.4); d.plant = p.inner.position.y; }
  if (t > T2 + 0.3) { p._dead = true; p._die.done = true; return true; }
  return false;
}

// ---------------------------------------------------------------- held items (built in rest space, then baked into a bone like the hats)
const HM = {};
const lam = (c, extra = {}) => { const k = c + JSON.stringify(extra); return HM[k] || (HM[k] = new THREE.MeshLambertMaterial({ color: c, ...extra })); };
const box = (w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const cyl = (r0, r1, h, x, y, z, mat, rx = 0, ry = 0, rz = 0, seg = 8) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const FLAME = new THREE.MeshBasicMaterial({ color: 0xffa23a }), FLAME2 = new THREE.MeshBasicMaterial({ color: 0xffe08a });
function heldBuild(kind, tpl) {
  const g = new THREE.Group(), R = tpl.rest, hr = R.hand_r.pos, s = Math.sign(hr.x) || -1, steel = lam(0x1b1b1d), wood = lam(0x5a3f26), red = lam(0xa02820);
  if (kind === 'pistol') { g.add(box(0.19, 0.045, 0.03, hr.x + s * 0.07, hr.y + 0.035, hr.z, steel), box(0.035, 0.1, 0.03, hr.x + s * 0.01, hr.y - 0.025, hr.z, steel, 0, 0, -s * 0.2)); return { g, bone: 'hand_r' }; }
  if (kind === 'rifle') { g.add(box(0.86, 0.05, 0.045, hr.x + s * 0.28, hr.y + 0.03, hr.z, steel), box(0.3, 0.07, 0.05, hr.x - s * 0.12, hr.y + 0.0, hr.z, wood), box(0.3, 0.045, 0.05, hr.x + s * 0.4, hr.y + 0.0, hr.z, wood), box(0.05, 0.09, 0.03, hr.x + s * 0.02, hr.y - 0.06, hr.z, wood, 0, 0, -s * 0.2)); return { g, bone: 'hand_r' }; }
  if (kind === 'torch') { const f = new THREE.Group(); f.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.17, 7), FLAME), new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.1, 6), FLAME2)); f.children[1].position.y = -0.02; f.position.y = 0.33; g.add(cyl(0.022, 0.02, 0.4, 0, 0.1, 0, wood), cyl(0.036, 0.03, 0.07, 0, 0.29, 0, lam(0x222222)), f); g.userData.flame = f; return { g, bone: 'hand_r', upright: new THREE.Vector3(hr.x + s * 0.045, hr.y - 0.0, hr.z) }; }
  if (kind === 'axe') { g.add(cyl(0.02, 0.022, 0.78, hr.x + s * 0.0, hr.y - 0.0, hr.z, wood, 0, 0, Math.PI / 2 * 0 + 0), box(0.2, 0.15, 0.025, hr.x, hr.y + 0.34, hr.z - 0.06 * 0, steel)); g.children[0].rotation.set(0, 0, 0); g.children[0].position.y = hr.y + 0.0; g.children[1].position.set(hr.x + s * 0.08, hr.y + 0.36, hr.z); return { g, bone: 'hand_r' }; }
  if (kind === 'planks') { const q = R.spine_03.pos; for (let i = 0; i < 4; i++) g.add(box(0.8, 0.025, 0.11, 0, q.y - 0.15 + i * 0.027, q.z + 0.3 + (i % 2) * 0.01, lam(0x8a6a45 - i * 0x040303), 0, 0.1, 0)); return { g, bone: 'spine_03' }; }
  if (kind === 'fuel') { const q = R.spine_03.pos; g.add(box(0.2, 0.3, 0.13, 0, q.y - 0.17, q.z + 0.3, red), box(0.07, 0.05, 0.05, 0.05, q.y - 0.0, q.z + 0.3, red)); return { g, bone: 'spine_03' }; }
  if (kind === 'stone') { const q = R.spine_03.pos, m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), lam(0x77756c)); m.position.set(0, q.y - 0.12, q.z + 0.26); m.scale.set(1, 0.8, 0.7); g.add(m); return { g, bone: 'spine_03' }; }
  if (kind === 'book') { const hl = R.hand_l.pos; g.add(box(0.2, 0.025, 0.14, hl.x - Math.sign(hl.x) * 0.0, hl.y + 0.01, hl.z + 0.0, lam(0x6a2a2a)), box(0.19, 0.012, 0.13, hl.x, hl.y + 0.03, hl.z, lam(0xd9d2bd))); return { g, bone: 'hand_l' }; }
  if (kind === 'plate') { const hl = R.hand_l.pos; g.add(cyl(0.11, 0.1, 0.015, hl.x, hl.y + 0.02, hl.z, lam(0xe8e4da), 0, 0, 0, 14), cyl(0.07, 0.07, 0.02, hl.x, hl.y + 0.035, hl.z, lam(0xa0623a), 0, 0, 0, 10)); return { g, bone: 'hand_l' }; }
  return null;
}
export function setHeld(p, kind) {
  if (p._heldKind === kind) return; if (p._heldMesh) { p._heldMesh.parent && p._heldMesh.parent.remove(p._heldMesh); p._heldMesh = null; } p._heldKind = kind; p.held = kind;
  if (!kind) { p._flame = null; return; } const tpl = Z.S.body[p.gender]; const h = heldBuild(kind, tpl); if (!h) { p.held = null; return; }
  const bone = p.bones[h.bone]; h.g.traverse(o => { if (o.isMesh) { o.matrixAutoUpdate = true; o.userData.noShadow = true; } }); p._upright = null; let wrap;
  if (h.upright) { wrap = h.g; wrap.position.copy(h.upright).applyMatrix4(tpl.rest[h.bone].inv); p._upright = wrap; } else { wrap = new THREE.Group(); wrap.matrixAutoUpdate = false; wrap.matrix.copy(tpl.rest[h.bone].inv); wrap.add(h.g); }
  bone.add(wrap); p._heldMesh = wrap; p._flame = h.g.userData.flame || null;
  if (p._flame) p._flame.visible = p.torchOn !== false;
}
export function heldTick(p, t) {
  if (p._upright) { p.bones.hand_r.getWorldQuaternion(_q); _v.copy(Y).multiplyScalar(0.955).addScaledVector(_fw, 0.3).normalize(); _q2.setFromUnitVectors(Y, _v); p._upright.quaternion.copy(_q.invert()).multiply(_q2); }
  if (p._flame) { const on = p.torchOn !== false; p._flame.visible = on; if (on) { const k = 1 + Math.sin(t * 23 + p._seed) * 0.14 + Math.sin(t * 37) * 0.1; p._flame.scale.set(k, 0.9 + (k - 1) * 2, k); } } }

// ---------------------------------------------------------------- footprints / mud decals on wet ground
const D = { list: [], i: 0, scene: null, geo: null, tex: null };
function decalInit(scene) {
  D.scene = scene; const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff';
  x.beginPath(); x.ellipse(32, 38, 17, 30, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(32, 96, 13, 22, 0, 0, 7); x.fill();   // ball + heel
  D.tex = new THREE.CanvasTexture(c); D.geo = new THREE.PlaneGeometry(0.13, 0.3).rotateX(-Math.PI / 2);
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(D.geo, new THREE.MeshBasicMaterial({ map: D.tex, color: 0x120d08, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true })); m.visible = false; m.renderOrder = 2; m.userData.t0 = -99; scene.add(m); D.list.push(m); }
}
export function footsteps(p, sp, now) {
  if (!(FX.wet.value > 0.3) || sp < 0.8) { p._fl = null; return; } const par = p.group.parent; if (!par) return; if (!D.scene) { let r = par; while (r.parent) r = r.parent; decalInit(r); }
  p.group.getWorldPosition(_v2); const gy = _v2.y, fl = p._fl || (p._fl = [false, false]);
  [['foot_l', 1], ['foot_r', -1]].forEach(([n, side], k) => { p.bones[n].getWorldPosition(_v); const h = _v.y - gy, down = h < 0.1; if (down && !fl[k]) {
    const m = D.list[D.i = (D.i + 1) % D.list.length], yaw = p._vyaw ?? p.group.rotation.y; m.position.set(_v.x - Math.sin(yaw) * 0.07, _v.y - 0.075, _v.z - Math.cos(yaw) * 0.07); m.rotation.y = yaw + (side > 0 ? 0.08 : -0.08); m.scale.setScalar(p.height < 1.4 ? 0.75 : 1); m.userData.t0 = now; m.visible = true; m.material.opacity = 0.6; }
    fl[k] = down; });
}
export function decalsUpdate(now) { for (const m of D.list) { if (!m.visible) continue; const a = (now - m.userData.t0) / 35; if (a >= 1) { m.visible = false; continue; } m.material.opacity = 0.5 * (1 - a) * clamp(FX.wet.value * 2 + 0.3, 0, 1); } }
