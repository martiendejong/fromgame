// Round 2 characters, per-person visuals (hooked into engine/characters.js by `person._x2` plus Life2.dress(person, n)):
//  * 16 procedural hair styles baked into the head bone (the cast keeps its original hair)
//  * a face overlay (brows, mouth) that shows fear, anger, joy, sadness, surprise and talking; neutral leaves the textured face alone
//  * clothing wear: raincoats and hoods in rain, wet look, dirt / sweat / blood marks that accumulate, torn holes
//  * persona: posture, gait sway, voice pitch and signature props per cast member
//  * procedural gestures for the player emotes (wave, nod, point, beckon, hug)
// Tier gates (fx tier low/medium/high/ultra): low = static expression, no repaint; medium = smooth expressions + marks; high = holes, talk flap, props; ultra = more hair detail.
import * as THREE from 'three';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';
import { pitch, roll, yawB, axes, rim, Z } from './charfx.js';

const TIERS = ['low', 'medium', 'high', 'ultra'];
export const tierOf = g => Math.max(0, TIERS.indexOf((g && g.fx && g.fx.tier) || 'low'));
export const reduced = () => !!(typeof window !== 'undefined' && window.__settings && window.__settings.reducedMotion);
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rnd = seed => { let s = seed >>> 0 || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0, (s & 0xffff) / 65535); };
const Yv = new THREE.Vector3(0, 1, 0);

// ================================================================ hair
export const HAIR_STYLES = ['crew', 'slick', 'side', 'spiky', 'mohawk', 'afro', 'curly', 'bob', 'long', 'longbangs', 'pigtails', 'braid', 'topknot', 'balding', 'mullet', 'bowl'];
const HAIR_CACHE = new Map();
function hairGeos(style, I, hi) {   // rest space: y up, front +z. head centre at I.top - 0.095, radius about 0.098
  const key = style + (hi ? 'h' : 'l') + I.top.toFixed(3); if (HAIR_CACHE.has(key)) return HAIR_CACHE.get(key);
  const cx = I.headCx, cz = I.headCz, top = I.top, hc = top - 0.095, seg = hi ? 16 : 10, parts = [];
  const place = (g, x, y, z) => { g.translate(x, y, z); parts.push(g); return g; };
  const cap = (r, phi, hl, sy = 1.05, dz = -0.005) => {   // hl = height of the front hairline above eye level (m): the cap is tilted back until it sits there
    const yy = r * sy * Math.cos(phi), zz = r * 1.02 * Math.sin(phi); let t = 0; while (t < 0.9 && yy * Math.cos(t) + zz * Math.sin(t) < hl) t += 0.01;
    const g = new THREE.SphereGeometry(r, seg, hi ? 11 : 7, 0, Math.PI * 2, 0, phi); g.scale(1, sy, 1.02); g.rotateX(-t); return place(g, cx, hc, cz + dz); };
  const lathe = (pts, a0, a1, x, y, z) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg, a0, a1); return place(g, x, y, z); };
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 8, 6); g.scale(sx, sy, sz); return place(g, x, y, z); };
  const spike = (dx, dy, dz, len, rad) => { const d = new THREE.Vector3(dx, dy, dz).normalize(), g = new THREE.ConeGeometry(rad, len, 5); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Yv, d)); return place(g, cx + d.x * 0.1, hc + d.y * 0.105, cz - 0.005 + d.z * 0.1); };
  switch (style) {
    case 'crew': cap(0.103, 0.58 * Math.PI, 0.045, 1.06); break;
    case 'slick': cap(0.106, 0.62 * Math.PI, 0.05, 1.07); ball(0.05, cx, hc - 0.045, cz - 0.075, 1.5, 1, 1); break;
    case 'side': cap(0.106, 0.62 * Math.PI, 0.05, 1.08); ball(0.062, cx + 0.04, top - 0.02, cz + 0.045, 1.2, 0.55, 1.1); break;
    case 'spiky': cap(0.1, 0.52 * Math.PI, 0.05, 1.04); for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, ph = 0.35 + (i % 3) * 0.28; spike(Math.sin(a) * Math.sin(ph), Math.cos(ph), Math.cos(a) * Math.sin(ph) - 0.2, 0.05 + (i % 2) * 0.025, 0.02); } break;
    case 'mohawk': cap(0.096, 0.4 * Math.PI, 0.06, 1.02); for (let i = 0; i < 7; i++) { const z = -0.075 + i * 0.027, g = new THREE.BoxGeometry(0.02, 0.06 - Math.abs(i - 3) * 0.006, 0.03); place(g, cx, top + 0.015, cz + z); } break;
    case 'afro': { const g = new THREE.SphereGeometry(0.142, seg, hi ? 12 : 8); g.scale(1, 0.92, 1); place(g, cx, top - 0.03, cz - 0.045); break; }
    case 'curly': cap(0.105, 0.6 * Math.PI, 0.05, 1.05); for (let i = 0; i < (hi ? 16 : 9); i++) { const a = i * 2.4, ph = 0.25 + (i % 5) * 0.2, s = Math.sin(ph); ball(0.034, cx + Math.sin(a) * s * 0.11, hc + Math.cos(ph) * 0.115, cz - 0.03 + Math.cos(a) * s * 0.11 * (Math.cos(a) > 0.5 ? 0.6 : 1)); } break;
    case 'bob': cap(0.108, 0.58 * Math.PI, 0.045, 1.05); lathe([[0.103, 0.0], [0.118, -0.06], [0.112, -0.115]], 0.95, Math.PI * 2 - 1.9, cx, hc, cz - 0.01); break;
    case 'long': cap(0.108, 0.58 * Math.PI, 0.045, 1.05); lathe([[0.103, 0.0], [0.122, -0.08], [0.125, -0.2], [0.1, -0.34], [0.07, -0.4]], 0.9, Math.PI * 2 - 1.8, cx, hc, cz - 0.015); break;
    case 'longbangs': cap(0.109, 0.47 * Math.PI, 0.03, 1.06, -0.012); lathe([[0.105, 0.0], [0.122, -0.08], [0.124, -0.2], [0.1, -0.32]], 1.0, Math.PI * 2 - 2.0, cx, hc, cz - 0.015); break;
    case 'pigtails': cap(0.103, 0.56 * Math.PI, 0.045, 1.05); for (const s of [-1, 1]) { const g = new THREE.CapsuleGeometry(0.028, 0.17, 4, 8); g.rotateZ(s * 0.35); place(g, cx + s * 0.13, hc - 0.1, cz - 0.03); ball(0.016, cx + s * 0.1, hc - 0.02, cz - 0.03); } break;
    case 'braid': cap(0.105, 0.56 * Math.PI, 0.045, 1.05); for (let i = 0; i < 6; i++) ball(0.03 - i * 0.002, cx, hc - 0.07 - i * 0.052, cz - 0.1 - i * 0.012, 1, 1.25, 1); break;
    case 'topknot': cap(0.102, 0.55 * Math.PI, 0.045, 1.05); ball(0.048, cx, top + 0.045, cz - 0.02); ball(0.02, cx, top + 0.005, cz - 0.02, 1.6, 0.5, 1.6); break;
    case 'balding': { const g = new THREE.SphereGeometry(0.1, seg, 6, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0.42 * Math.PI, 0.22 * Math.PI); g.scale(1, 1.05, 1.02); place(g, cx, hc, cz - 0.005); break; }
    case 'mullet': cap(0.103, 0.55 * Math.PI, 0.045, 1.05); lathe([[0.1, 0.0], [0.115, -0.07], [0.11, -0.17], [0.085, -0.22]], Math.PI - 0.85, 1.7, cx, hc, cz - 0.02); break;
    case 'bowl': cap(0.112, 0.5 * Math.PI, 0.03, 1.04, -0.008); break;
    default: cap(0.103, 0.58 * Math.PI, 0.045, 1.06);
  }
  const g = mergeGeometries(parts.map(p => { const q = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }), false); g.computeBoundingSphere(); HAIR_CACHE.set(key, g); return g;
}
const HMAT = new Map();
const hairMat = c => { const k = c.getHexString(); let m = HMAT.get(k); if (!m) { m = rim(new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide })); HMAT.set(k, m); } return m; };
const headHairMeshes = (p, I) => { const out = []; p.group.traverse(o => { if (o.isSkinnedMesh && o.material && o.material.alphaTest > 0 && o.material.map && o.geometry) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox.max.y > I.top - 0.05) out.push(o); } }); return out; };
export function setHair(p, style, color) {   // replace the head hair with a procedural style (null restores the original)
  const T = Z.S.body[p.gender], I = T.info, F = p._f2 || (p._f2 = {}); if (F.hairMesh) { F.hairMesh.parent && F.hairMesh.parent.remove(F.hairMesh); F.hairMesh = null; }
  F.origHair = F.origHair || headHairMeshes(p, I);
  if (!style) { for (const m of F.origHair) m.visible = true; F.hairStyle = null; return; }
  for (const m of F.origHair) m.visible = false; const col = new THREE.Color(color[0], color[1], color[2]).convertSRGBToLinear();
  const m = new THREE.Mesh(hairGeos(style, I, F.hi), hairMat(col)); m.matrixAutoUpdate = false; m.matrix.copy(T.rest.Head.inv); m.userData.noShadow = true; p.bones.Head.add(m); F.hairMesh = m; F.hairStyle = style;
}
const setHairVisible = (p, v) => { const F = p._f2; if (!F) return; if (F.hairMesh) F.hairMesh.visible = v; else if (F.origHair && !F.hairStyle) for (const m of F.origHair) m.visible = v; };

// ================================================================ face overlay
export const EMOTIONS = ['neutral', 'joy', 'fear', 'anger', 'sad', 'surprise'];
// brow height (m), brow roll (rad, + = inner end up), mouth curve (+ smile, - frown), mouth width, mouth open (0..1)
const EXPR = { neutral: [0, 0, 0, 1, 0], joy: [0.004, -0.12, 0.9, 1.15, 0.15], fear: [0.013, 0.42, -0.1, 0.8, 0.55], anger: [-0.009, -0.42, -0.65, 0.85, 0.05], sad: [-0.002, 0.38, -0.8, 0.8, 0], surprise: [0.019, 0.05, 0, 0.7, 0.9] };
const MOUTHM = new THREE.MeshBasicMaterial({ color: 0x2a0e10, side: THREE.DoubleSide }), INMOUTH = new THREE.MeshBasicMaterial({ color: 0x1a0507, side: THREE.DoubleSide });
let FG = null;
const faceGeos = () => FG || (FG = { brow: new THREE.BoxGeometry(0.046, 0.0075, 0.008), arc: new THREE.TorusGeometry(0.028, 0.0034, 4, 12, Math.PI), open: (() => { const g = new THREE.SphereGeometry(0.02, 8, 6); g.scale(1, 0.8, 0.25); return g; })() });
export function attachFace(p) {
  const F = p._f2 || (p._f2 = {}); if (F.face || p.creature) return F.face; const T = Z.S.body[p.gender], I = T.info, G = faceGeos();
  const wrap = new THREE.Group(); wrap.matrixAutoUpdate = false; wrap.matrix.copy(T.rest.Head.inv); wrap.visible = false; wrap.userData.noShadow = true;
  const cx = I.headCx, cz = I.headCz, ey = I.top - 0.1, fz = cz + 0.093, mk = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.userData.noShadow = true; wrap.add(o); return o; };
  const bm = new THREE.MeshBasicMaterial({ color: 0x1a120c });
  const f = { wrap, bL: mk(G.brow, bm, cx - 0.036, ey + 0.027, fz - 0.002), bR: mk(G.brow, bm, cx + 0.036, ey + 0.027, fz - 0.002), arc: mk(G.arc, MOUTHM, cx, I.top - 0.158, fz - 0.006), open: mk(G.open, INMOUTH, cx, I.top - 0.162, fz - 0.004), cur: [0, 0, 0, 1, 0], tgt: EXPR.neutral, emo: 'neutral', baseBrowY: ey + 0.027, mouthY: I.top - 0.158 };
  p.bones.Head.add(wrap); F.face = f; F.brows = []; p.group.traverse(o => { if (o.isMesh && /brow/i.test(o.name)) F.brows.push(o); }); return f;
}
export function setEmotion(p, emo) { const F = p._f2; if (!F || !F.face) return; F.face.emo = EXPR[emo] ? emo : 'neutral'; F.face.tgt = EXPR[F.face.emo]; }
export function emotionOf(g, n) {   // what the person feels now (a short override from events wins)
  const now = performance.now() / 1000; if (n._emo && n._emo.until > now) return n._emo.emo;
  if (n.hostile && !n.afraid) return 'anger'; if (n.afraid || n.mood === 'afraid' || (n.fear || 0) > 3.5) return 'fear'; if (n.hp < 35) return 'sad';
  const P = g.player, d = Math.hypot(P.x - n.x, P.z - n.z); if (d < 6 && (n.trust || 0) >= 2.5) return 'joy'; if ((n.trust || 0) <= -2.5 && d < 8) return 'anger';
  if (n.mood === 'sad' || n._grief) return 'sad'; return 'neutral';
}
export const feel = (n, emo, secs = 4) => { n._emo = { emo, until: performance.now() / 1000 + secs }; };
export function tickFace(p, dt, tier, speaking, t) {
  const F = p._f2; if (!F || !F.face) return; const f = F.face;
  const soft = tier >= 1 && !reduced(), k = soft ? 1 - Math.exp(-9 * dt) : 1; for (let i = 0; i < 5; i++) f.cur[i] += (f.tgt[i] - f.cur[i]) * k;
  const flap = speaking && tier >= 2 && !reduced() ? 0.5 + 0.5 * Math.sin(t * 17 + F.seed) : speaking ? 0.35 : 0;
  const active = f.emo !== 'neutral' || speaking; f.wrap.visible = active; F.brows.forEach(m => { m.visible = f.emo === 'neutral'; }); if (!active) return;
  f.bL.visible = f.bR.visible = f.emo !== 'neutral';
  const [by, br, mc, mw, mo] = f.cur; f.bL.position.y = f.bR.position.y = f.baseBrowY + by; f.bL.rotation.z = -br; f.bR.rotation.z = br;
  const open = Math.max(mo, flap * 0.7); f.arc.visible = Math.abs(mc) > 0.08 && open < 0.5; f.arc.rotation.z = mc > 0 ? Math.PI : 0; f.arc.scale.set(mw, Math.max(0.05, Math.abs(mc)), 1); f.arc.position.y = f.mouthY + (mc > 0 ? 0.012 * mc : -0.004);
  f.open.visible = open > 0.12 || (speaking && tier >= 1); f.open.scale.set(mw * (0.8 + open * 0.5), 0.35 + open * 1.5, 1); f.open.position.y = f.mouthY - 0.004 - open * 0.005;
}

// ================================================================ wear: wet look, rain gear, dirt / sweat / blood marks, tears
const shallow = g => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); if (g.index) o.setIndex(g.index); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; };
function garments(p) {
  const F = p._f2; if (F.garm) return F.garm; const out = [];
  p.group.traverse(o => { if (o.isSkinnedMesh && o.material && o.material.vertexColors && o.geometry && o.geometry.attributes.color && o.geometry.attributes.position.count < 20000) { const g0 = o.geometry, g = shallow(g0), col = g0.attributes.color; const ca = new THREE.BufferAttribute(new Float32Array(col.array), 3); g.setAttribute('color', ca); o.geometry = g; out.push({ mesh: o, base: new Float32Array(col.array), ca, idx0: g0.index ? g0.index.array : null, pos: g0.attributes.position, mat0: o.material }); } });
  return (F.garm = out);
}
const hn = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function repaint(p) {
  const F = p._f2, W = F.wear, G = garments(p); if (!G.length) return;
  for (const gm of G) {
    const a = gm.ca.array, b = gm.base, P = gm.pos, n = P.count;
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let r = b[i * 3], gg = b[i * 3 + 1], bb = b[i * 3 + 2];
      if (W.dirt > 0.02) { const m = W.dirt * (0.25 + 0.75 * hn(x * 9, y * 9, z * 9)) * (1.15 - Math.min(1, y / 1.5)), k = Math.min(0.85, m); r += (0.3 - r) * k; gg += (0.22 - gg) * k; bb += (0.14 - bb) * k; }
      if (W.sweat > 0.02) { const arm = Math.abs(x) > 0.1 && Math.abs(x) < 0.22 && y > 1.1 && y < 1.4, back = z < -0.02 && Math.abs(x) < 0.12 && y > 1.0 && y < 1.4, m = (arm || back) ? W.sweat * (0.5 + 0.5 * hn(x * 20, y * 20, z * 20)) : 0; if (m) { r *= 1 - 0.38 * m; gg *= 1 - 0.34 * m; bb *= 1 - 0.3 * m; } }
      for (const s of W.blood) { const d = Math.hypot(x - s.x, y - s.y, z - s.z); if (d < s.r * (0.6 + 0.8 * hn(x * 31, y * 31, z * 31))) { const k = Math.min(0.9, s.k); r += (0.42 - r) * k; gg += (0.03 - gg) * k; bb += (0.03 - bb) * k; } }
      a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = bb;
    }
    gm.ca.needsUpdate = true;
  }
  W.painted = { dirt: W.dirt, sweat: W.sweat, blood: W.blood.reduce((s, q) => s + q.k, 0) };
}
function tear(p) {   // cut holes (triangles removed) into the garments: ragged tears that show the skin underneath
  const F = p._f2, W = F.wear, G = garments(p), r = rnd(F.seed + W.torn * 977);
  for (const gm of G) { if (!gm.idx0 || gm.mat0.side === THREE.DoubleSide) continue; if (!gm.holes) gm.holes = []; const P = gm.pos, v = Math.floor(r() * P.count); gm.holes.push([P.getX(v), P.getY(v), P.getZ(v), 0.035 + r() * 0.05]);
    const src = gm.idx0, keep = []; for (let t = 0; t < src.length; t += 3) { const a = src[t], b = src[t + 1], c = src[t + 2], cx = (P.getX(a) + P.getX(b) + P.getX(c)) / 3, cy = (P.getY(a) + P.getY(b) + P.getY(c)) / 3, cz = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3; let cut = false; for (const h of gm.holes) if (Math.hypot(cx - h[0], cy - h[1], cz - h[2]) < h[3] * (0.7 + 0.5 * hn(cx * 40, cy * 40, cz * 40))) { cut = true; break; } if (!cut) keep.push(a, b, c); }
    gm.mesh.geometry.setIndex(keep); }
}
export function wearOf(p) { const F = p._f2 || (p._f2 = {}); return F.wear || (F.wear = { wet: 0, dirt: 0, sweat: 0, blood: [], torn: 0, painted: { dirt: 0, sweat: 0, blood: 0 }, wetApplied: -1, rainCoat: false, nextPaint: 0 }); }
export function addBlood(p, k = 0.5) { const W = wearOf(p), r = Math.random; W.blood.push({ x: (r() - 0.5) * 0.3, y: 1.0 + r() * 0.4, z: (r() < 0.5 ? 0.12 : -0.12), r: 0.05 + r() * 0.05, k }); if (W.blood.length > 6) W.blood.shift(); W.nextPaint = 0; }
export function addTear(p) { const W = wearOf(p); W.torn = Math.min(4, W.torn + 1); W.tearDirty = true; }
function wetApply(p, k) {   // darker and glossier cloth / skin: private material clones, created on the first wetting
  const F = p._f2, W = F.wear; if (Math.abs(W.wetApplied - k) < 0.04) return; W.wetApplied = k;
  if (!F.wetM) { F.wetM = []; p.group.traverse(o => { if (o.isSkinnedMesh && o.material && !o.material.userData.wetClone && o.material.color && (o.material.vertexColors || (o.material.map && !o.material.alphaTest))) { const m = o.material.clone(); m.userData.wetClone = 1; m.onBeforeCompile = o.material.onBeforeCompile; m.customProgramCacheKey = o.material.customProgramCacheKey; o.material = m; F.wetM.push({ m, c0: m.color.clone(), r0: m.roughness ?? 1 }); } }); }
  for (const e of F.wetM) { e.m.color.copy(e.c0).multiplyScalar(1 - 0.38 * k); if (e.m.roughness !== undefined) e.m.roughness = e.r0 - 0.4 * k; }
}
function rainGear(p) {
  const F = p._f2; if (F.rain) return F.rain; const T = Z.S.body[p.gender], I = T.info, r = rnd(F.seed + 5), col = [[0.85, 0.7, 0.12], [0.2, 0.32, 0.22], [0.16, 0.2, 0.34], [0.55, 0.15, 0.12], [0.3, 0.3, 0.32]][Math.floor(r() * 5)];
  const sh = new THREE.LatheGeometry([[0.045, I.neckY + 0.01], [0.15, I.neckY - 0.02], [0.215, I.neckY - 0.1], [0.245, I.waistY + 0.05], [0.27, I.pelvisY - 0.03], [0.285, I.pelvisY - 0.2], [0.285, I.pelvisY - 0.215]].map(a => new THREE.Vector2(a[0], a[1])), 16);
  const c = new THREE.Color(col[0], col[1], col[2]).convertSRGBToLinear(), mat = rim(new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
  const coat = new THREE.Mesh(sh, mat); coat.matrixAutoUpdate = false; coat.matrix.copy(T.rest.spine_03.inv); coat.userData.noShadow = true; p.bones.spine_03.add(coat);
  const R = 0.098, hs = new THREE.SphereGeometry(R + 0.04, 12, 8, Math.PI / 2 + 1.0, Math.PI * 2 - 2.0, 0, Math.PI * 0.72); hs.translate(I.headCx, I.top - 0.063, I.headCz - 0.012); const cowl = new THREE.CylinderGeometry(R + 0.012, R + 0.075, 0.14, 12, 1, true); cowl.translate(I.headCx, I.neckY, I.headCz - 0.015);
  const hood = new THREE.Mesh(mergeGeometries([hs.toNonIndexed(), cowl.toNonIndexed()], false), mat); hood.matrixAutoUpdate = false; hood.matrix.copy(T.rest.Head.inv); hood.userData.noShadow = true; p.bones.Head.add(hood);
  coat.visible = hood.visible = false; return (F.rain = { coat, hood, color: col });
}
export function setRainGear(p, on, hood) {
  const F = p._f2 || (p._f2 = {}), W = wearOf(p); if (!on && !F.rain) return; const R = rainGear(p); R.coat.visible = !!on; const wantHood = !!on && hood && !(p.accessories && p.accessories.includes('hood'));
  if (R.hood.visible !== wantHood) { R.hood.visible = wantHood; setHairVisible(p, !wantHood); } W.rainCoat = !!on;
}
export function wearTick(p, dt, g, n, env, tier) {   // env: { rain (0..1), outdoors }
  const F = p._f2; if (!F || p.creature) return; const W = wearOf(p), sp = n ? n.speed || 0 : 0;
  const raining = env.rain > 0.3 && env.outdoors; W.wet = raining ? Math.min(1, W.wet + dt / (W.rainCoat ? 90 : 35)) : Math.max(0, W.wet - dt / 120);
  W.sweat = Math.max(0, Math.min(1, W.sweat + (sp > 3 ? dt / 60 : n && n.job ? dt / 200 : -dt / 140))); if (env.outdoors) W.dirt = Math.min(1, W.dirt + dt / (raining ? 500 : 2400) * (sp > 0.5 ? 1.5 : 1));
  const hoodUp = env.rain > 0.5 && ((F.seed >> 4) % 3 !== 0);
  if (raining && !W.rainCoat) { F.coatT = (F.coatT || 0) + dt; if (F.coatT > 1.5 + (F.seed % 5) * 0.4) { setRainGear(p, true, hoodUp); F.coatT = 0; } }
  else if (!raining && W.rainCoat) { F.coatT = (F.coatT || 0) + dt; if (F.coatT > 4) { setRainGear(p, false); F.coatT = 0; } } else F.coatT = 0;
  if (W.wet > 0.02 || W.wetApplied > 0) wetApply(p, W.wet);
  const now = performance.now() / 1000;
  if (tier >= 1 && now > W.nextPaint) { W.nextPaint = now + 2.5; const bs = W.blood.reduce((s, q) => s + q.k, 0); if (Math.abs(W.dirt - W.painted.dirt) > 0.05 || Math.abs(W.sweat - W.painted.sweat) > 0.08 || Math.abs(bs - W.painted.blood) > 0.05) repaint(p); }
  if (tier >= 2 && W.tearDirty) { W.tearDirty = false; tear(p); }
  if (W.blood.length) for (const s of W.blood) s.k = Math.max(0.25, s.k - dt / 900);   // dries and darkens slowly, never quite gone
}
export function wash(p, amount = 1) { const W = wearOf(p); W.dirt = Math.max(0, W.dirt - amount); W.sweat = 0; W.blood = []; W.nextPaint = 0; }

// ================================================================ persona (posture, gait sway, voice, signature props)
const PERSONA = {   // lean (forward +), head (down +), tilt, shoulders (raise), sway (hip sway amount), bob (head bob when walking), pitch/rate (voice), props
  boyd: { lean: 0.0, head: -0.04, shoulders: 0.0, sway: 0.5, pitch: 0.7, rate: 0.92, props: ['badge', 'belt', 'radio'] },
  kenny: { lean: 0.05, head: 0.0, shoulders: 0.0, sway: 0.7, pitch: 0.95, rate: 1.05, props: ['badge', 'radio'] },
  donna: { lean: -0.02, head: -0.07, shoulders: -0.02, sway: 0.6, pitch: 0.85, rate: 1.0, props: ['keys'] },
  jade: { lean: 0.05, head: 0.03, tilt: 0.06, sway: 0.9, pitch: 1.1, rate: 1.05, props: ['notebook'] },
  tabitha: { lean: 0.1, head: 0.12, shoulders: 0.05, sway: 0.5, pitch: 1.2, rate: 0.95, props: [] },
  victor: { lean: 0.02, head: 0.02, tilt: 0.1, sway: 1.4, bob: 1.0, pitch: 1.55, rate: 1.1, props: ['pencil'] },
  sara: { lean: 0.15, head: 0.08, shoulders: 0.02, sway: 0.4, pitch: 0.95, rate: 0.88, props: ['cane'] },
  jim: { lean: 0.03, head: 0.0, shoulders: -0.03, sway: 1.1, pitch: 0.6, rate: 0.95, props: ['hammer'] },
  julie: { lean: 0.09, head: 0.06, tilt: -0.07, sway: 1.0, pitch: 1.3, rate: 1.1, props: [] },
  ethan: { lean: 0.02, head: 0.0, tilt: 0.08, sway: 1.5, bob: 0.8, pitch: 1.45, rate: 1.1, props: [] },
  fatima: { lean: -0.01, head: -0.03, sway: 0.7, pitch: 1.05, rate: 1.0, props: ['steth'] },
  kristi: { lean: 0.02, head: 0.0, sway: 1.0, pitch: 1.15, rate: 1.05, props: ['spoon'] },
  thomas: { lean: 0.07, head: 0.05, shoulders: 0.06, sway: 0.6, pitch: 0.9, rate: 1.0, props: [] },
};
export function personaOf(id, seed) {
  const base = PERSONA[id]; if (base) return { ...base }; const r = rnd(seed + 99);
  return { lean: -0.03 + r() * 0.14, head: -0.04 + r() * 0.12, tilt: (r() - 0.5) * 0.1, shoulders: (r() - 0.5) * 0.08, sway: 0.5 + r() * 0.9, pitch: 0.7 + r() * 0.8, rate: 0.9 + r() * 0.2, props: [] };
}
const PMAT = n => new THREE.MeshLambertMaterial({ color: n });
function addProps(p, list, tier) {
  const T = Z.S.body[p.gender], I = T.info, F = p._f2; F.props = {};
  const onBone = (bone, mesh, rest = true) => { mesh.matrixAutoUpdate = false; if (rest) mesh.matrix.copy(T.rest[bone].inv); mesh.userData.noShadow = true; p.bones[bone].add(mesh); return mesh; };
  const box = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), PMAT(c)); m.position.set(x, y, z); return m; };
  const grp = (...ms) => { const g = new THREE.Group(); ms.forEach(m => g.add(m)); return g; };
  for (const k of list) {
    if (k === 'badge') { const g = new THREE.CylinderGeometry(0.026, 0.026, 0.008, 5); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xd8b64a })); m.position.set(I.headCx + 0.09, I.waistY + 0.2, 0.12); onBone('spine_03', grp(m)); }
    if (k === 'belt') onBone('pelvis', grp(box(0.36, 0.04, 0.24, 0, I.pelvisY + 0.07, 0.0, 0x2a1d12), box(0.06, 0.12, 0.04, 0.17, I.pelvisY - 0.0, 0.07, 0x1f1a14)));
    if (k === 'radio') onBone('spine_03', grp(box(0.04, 0.09, 0.025, -0.15, I.waistY + 0.22, 0.09, 0x1c1f22), box(0.006, 0.07, 0.006, -0.158, I.waistY + 0.31, 0.09, 0x111111)));
    if (k === 'keys' && tier >= 1) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 5, 12), new THREE.MeshLambertMaterial({ color: 0xbfc3c8 })), g = new THREE.Group(); g.add(ring); for (let i = 0; i < 4; i++) { const key = box(0.012, 0.05, 0.004, (i - 1.5) * 0.014, -0.045, 0, i % 2 ? 0xc9a24a : 0xaeb4ba); key.rotation.z = (i - 1.5) * 0.18; g.add(key); } g.position.set(-0.17, I.pelvisY + 0.02, 0.05); const wrapG = new THREE.Group(); wrapG.add(g); onBone('pelvis', wrapG); F.props.keys = g; }
    if (k === 'notebook') onBone('pelvis', grp(box(0.09, 0.12, 0.012, 0.18, I.pelvisY + 0.0, 0.04, 0x3a4a68)));
    if (k === 'pencil') { onBone('Head', grp(box(0.006, 0.07, 0.006, I.headCx - 0.1, I.top - 0.09, I.headCz - 0.005, 0xe0a030))); onBone('pelvis', grp(box(0.04, 0.2, 0.04, 0.0, I.pelvisY - 0.02, -0.14, 0xe8e0c8))); }
    if (k === 'cane' && tier >= 1) { const g = grp(box(0.022, 0.86, 0.022, 0.0, -0.18, 0.0, 0x5a3a20), box(0.07, 0.02, 0.022, 0.025, 0.26, 0, 0x5a3a20)); g.position.set(0, -0.1, 0.0); onBone('hand_r', g, false); }
    if (k === 'hammer' && tier >= 1) onBone('pelvis', grp(box(0.025, 0.2, 0.025, -0.19, I.pelvisY - 0.06, 0.02, 0x6a4a2c), box(0.09, 0.045, 0.04, -0.19, I.pelvisY + 0.05, 0.02, 0x555a60)));
    if (k === 'steth') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.007, 5, 14), new THREE.MeshLambertMaterial({ color: 0x22262a })); t.rotation.x = Math.PI / 2 + 0.2; t.position.set(I.headCx, I.neckY - 0.03, I.headCz + 0.03); onBone('neck_01', grp(t)); }
    if (k === 'spoon' && tier >= 1) onBone('pelvis', grp(box(0.02, 0.2, 0.015, 0.2, I.pelvisY + 0.0, 0.03, 0x9a7a4a)));
  }
}
export function setPersona(p, id, tier) {
  const F = p._f2 || (p._f2 = {}); F.persona = F.persona || personaOf(id, F.seed); if (id && !p.creature && !F.propsDone && tier >= 1) { F.propsDone = true; try { addProps(p, F.persona.props || [], tier); } catch (e) { console.warn('props', e); } }
  return F.persona;
}
export const holdFlashlight = (p, on) => { if (!p || !p.setHeld) return; if (on) { p._l2light = true; p.setHeld('torch'); } else if (p._l2light) { p._l2light = false; p.setHeld(null); } };

// ================================================================ gestures (player emotes, hugs, beckons): procedural arm / head layers
const GEST = {   // [duration, fn(p, u (0..1), env (0..1 smooth in/out), t)]
  wave: [1.7, (p, u, e, t) => { const B = p.bones; roll(B.upperarm_r, -2.3 * e); pitch(B.upperarm_r, -0.25 * e); pitch(B.lowerarm_r, -0.7 * e + Math.sin(t * 11) * 0.5 * e); }],
  nod: [1.0, (p, u, e) => { const B = p.bones; pitch(B.Head, Math.sin(u * Math.PI * 2) * 0.4 * e); pitch(B.neck_01, Math.sin(u * Math.PI * 2) * 0.1 * e); }],
  point: [1.8, (p, u, e) => { const B = p.bones; pitch(B.upperarm_r, -1.45 * e); pitch(B.lowerarm_r, -0.1 * e); yawB(B.upperarm_r, 0.1 * e); pitch(B.Head, -0.05 * e); }],
  beckon: [1.8, (p, u, e, t) => { const B = p.bones; pitch(B.upperarm_r, -1.2 * e); pitch(B.lowerarm_r, (-1.3 + Math.sin(t * 9) * 0.55) * e); pitch(B.hand_r, Math.sin(t * 9) * 0.4 * e); }],
  hug: [2.2, (p, u, e) => { const B = p.bones; for (const s of ['l', 'r']) { pitch(B['upperarm_' + s], -1.15 * e); yawB(B['upperarm_' + s], (s === 'l' ? -1 : 1) * 0.55 * e); pitch(B['lowerarm_' + s], -0.7 * e); } pitch(B.spine_02, 0.1 * e); pitch(B.Head, 0.08 * e); }],
  cheer: [1.6, (p, u, e) => { const B = p.bones; for (const s of ['l', 'r']) { roll(B['upperarm_' + s], (s === 'l' ? 1 : -1) * -2.2 * e); pitch(B['lowerarm_' + s], -0.5 * e); } pitch(B.Head, -0.12 * e); }],
  bow: [2.4, (p, u, e) => { const B = p.bones; pitch(B.spine_02, 0.28 * e); pitch(B.neck_01, 0.2 * e); pitch(B.Head, 0.25 * e); for (const s of ['l', 'r']) pitch(B['lowerarm_' + s], -0.55 * e); }],
  shrug: [1.4, (p, u, e) => { const B = p.bones; for (const s of ['l', 'r']) { roll(B['clavicle_' + s], (s === 'l' ? -1 : 1) * 0.3 * e); pitch(B['lowerarm_' + s], -0.5 * e); } roll(B.Head, 0.12 * e); }],
  pray: [3, (p, u, e) => { const B = p.bones; pitch(B.Head, 0.3 * e); pitch(B.spine_03, 0.1 * e); for (const s of ['l', 'r']) { pitch(B['upperarm_' + s], -0.7 * e); yawB(B['upperarm_' + s], (s === 'l' ? -1 : 1) * 0.5 * e); pitch(B['lowerarm_' + s], -1.2 * e); } }],
  brush: [3, (p, u, e, t) => { const B = p.bones; pitch(B.upperarm_r, -0.9 * e); pitch(B.lowerarm_r, (-2.0 + Math.sin(t * 15) * 0.22) * e); pitch(B.Head, 0.12 * e); }],
  wash: [3, (p, u, e, t) => { const B = p.bones; for (const s of ['l', 'r']) { pitch(B['upperarm_' + s], -0.75 * e); pitch(B['lowerarm_' + s], (-1.0 + Math.sin(t * 6 + (s === 'l' ? 1.5 : 0)) * 0.18) * e); } pitch(B.spine_02, 0.14 * e); pitch(B.Head, 0.2 * e); }],
  stir: [3, (p, u, e, t) => { const B = p.bones; pitch(B.upperarm_r, -0.85 * e); pitch(B.lowerarm_r, -0.9 * e); yawB(B.upperarm_r, Math.sin(t * 3) * 0.22 * e); roll(B.upperarm_r, Math.cos(t * 3) * 0.14 * e); pitch(B.Head, 0.15 * e); }],
  hunch: [3, (p, u, e) => { const B = p.bones; pitch(B.spine_02, 0.2 * e); pitch(B.Head, 0.2 * e); for (const s of ['l', 'r']) pitch(B['upperarm_' + s], -0.3 * e); }],
};
export const GESTURES = Object.keys(GEST);
export function gesture(p, kind, dur) { const F = p._f2 || (p._f2 = {}); const d = GEST[kind]; if (!d) return false; F.gest = { kind, t0: performance.now() / 1000, dur: dur || d[0] }; return true; }
export const gesturing = p => !!(p._f2 && p._f2.gest);

// ================================================================ the per-frame hook (called from characters.js pose(), after the procedural layers)
export function frameHook(p, dt, t, sp, near) {
  const F = p._f2; if (!F || !near) return; const B = p.bones, now = performance.now() / 1000, st = p.state, per = F.persona;
  axes(p);
  const down = st === 'die' || st === 'sit' || st === 'sittalk' || st === 'seat' || st === 'drive';
  if (per && !p.creature && !down) {   // posture + gait: constant lean and head carriage, hip sway and head bob at the walking rhythm
    const lean = per.lean;
    if (lean) { pitch(B.spine_01, lean * 0.4); pitch(B.spine_02, lean * 0.4); pitch(B.neck_01, -lean * 0.15); }
    if (per.head) pitch(B.Head, per.head); if (per.tilt) roll(B.Head, per.tilt); if (per.shoulders) { roll(B.clavicle_l, per.shoulders); roll(B.clavicle_r, -per.shoulders); }
    if (sp > 0.3 && !reduced()) { const ph = now * Math.min(8, 3.2 + sp * 1.6); roll(B.pelvis, Math.sin(ph) * 0.045 * per.sway); roll(B.spine_02, -Math.sin(ph) * 0.03 * per.sway); if (per.bob) pitch(B.Head, Math.abs(Math.sin(ph)) * 0.07 * per.bob); }
    if (F.props && F.props.keys && !reduced()) F.props.keys.rotation.z = Math.sin(now * 7 + sp * 3) * (0.05 + Math.min(0.5, sp * 0.15));
  }
  const f = F.face; if (f && !p.creature && !down) { if (f.emo === 'fear') { roll(B.clavicle_l, 0.1); roll(B.clavicle_r, -0.1); pitch(B.Head, -0.06); } else if (f.emo === 'sad') { pitch(B.spine_03, 0.08); pitch(B.Head, 0.14); } else if (f.emo === 'anger') { pitch(B.spine_03, -0.04); pitch(B.Head, 0.05); } else if (f.emo === 'joy') pitch(B.Head, -0.05); }
  if (F.lying) { p.inner.rotation.x = F.lying.x; }
  const gs = F.gest; if (gs) { const u = (now - gs.t0) / gs.dur; if (u >= 1) F.gest = null; else { const el = now - gs.t0, env = Math.max(0, Math.min(1, el / 0.25, (gs.dur - el) / 0.3)), d = GEST[gs.kind]; if (d) d[1](p, u, env * (reduced() ? 0.7 : 1), now); } }
}
export function lie(p, on) { const F = p._f2 || (p._f2 = {}); if (on) F.lying = { x: Math.PI / 2 }; else { F.lying = null; p.inner.rotation.x = 0; } }

// ================================================================ install on a person
const CANON = ['boyd', 'kenny', 'donna', 'jade', 'tabitha', 'victor', 'sara', 'jim', 'julie', 'ethan', 'fatima', 'kristi', 'thomas'];
export function dress(p, n, g) {   // called once per person (lazy, by Life2)
  if (!p || !p.people || p._f2done || !Z.S || !Z.S.body) return false; p._f2done = true; const F = p._f2 || (p._f2 = {}); F.seed = p._seed || hashStr(String(n && n.id)); const tier = tierOf(g); F.hi = tier >= 3;
  const id = n && n.id, canon = CANON.includes(id); wearOf(p);
  if (!p.creature) { attachFace(p); setPersona(p, id, tier); }
  if (!p.creature && !canon && !(n && n.noHair) && !(p.accessories && p.accessories.some(a => a === 'beanie' || a === 'hood' || a === 'flatcap'))) {
    const look = (n && n.cast && n.cast.look) || (n && n.look) || {}, r = rnd(F.seed + 7), female = p.gender === 'female', small = !!look.small;
    let pool = HAIR_STYLES.filter(s => female ? !['mohawk', 'balding', 'mullet', 'spiky', 'slick'].includes(s) : !['bob', 'pigtails', 'braid', 'longbangs', 'long', 'topknot'].includes(s));
    if (small) pool = ['bowl', 'crew', 'pigtails', 'spiky', 'curly', 'side', 'topknot'].filter(s => female ? s !== 'spiky' : s !== 'pigtails');
    setHair(p, pool[Math.floor(r() * pool.length)], look.hair || [0.2, 0.12, 0.08]);
  }
  p._x2 = (dt, t, sp, near) => frameHook(p, dt, t, sp, near);
  return true;
}

// ================================================================ dialogue portrait with emotion (SVG overlay on the avatar)
export function portraitSVG(base, emo) {
  if (!base) return base; const e = { neutral: [0, 0, 0, 0], joy: [-1, -2, 5, 0], fear: [-3, 4, -2, 1], anger: [3, 3, -4, 0], sad: [-2, 3, -4, 0], surprise: [-4, 0, 0, 1] }[emo] || [0, 0, 0, 0];
  const [bl, bi, mc, op] = e, brow = (x, s) => `<path d="M${x - 5} ${27 + bl - s * bi * 0.5}L${x + 5} ${27 + bl + s * bi * 0.5}" stroke="#1a120c" stroke-width="2" stroke-linecap="round"/>`;
  const eyes = emo === 'neutral' ? '' : `<circle cx="34" cy="34" r="${op ? 2.6 : 1.7}" fill="#fff"/><circle cx="46" cy="34" r="${op ? 2.6 : 1.7}" fill="#fff"/><circle cx="34" cy="34" r="1.1" fill="#1a1410"/><circle cx="46" cy="34" r="1.1" fill="#1a1410"/>`;
  const mouth = op ? `<ellipse cx="40" cy="46" rx="3.4" ry="${emo === 'surprise' ? 4 : 2.6}" fill="#2a0e10"/>` : `<path d="M33 ${46 - mc * 0.3}Q40 ${46 + mc * 1.4} 47 ${46 - mc * 0.3}" stroke="#3a1a18" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const over = emo === 'neutral' ? '' : `<g data-emo="${emo}">${eyes}${brow(34, 1)}${brow(46, -1)}${mouth}</g>`; return base.replace('</svg>', over + '</svg>');
}
