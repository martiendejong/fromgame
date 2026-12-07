// Procedural low-poly models, all generated in code (no asset files). Same approach as Eindeloos Veen:
// geometry pieces with vertex colours are merged into one mesh per object.
import * as THREE from 'three';
import { P as People, make as makePerson } from './characters.js';
import { rng } from './util.js';
import * as A from './assets.js';

export const col = hex => new THREE.Color(hex).toArray().slice(0, 3);
export const matLit = new THREE.MeshLambertMaterial({ vertexColors: true });
export const matLitDouble = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    const nm = new THREE.Matrix3().getNormalMatrix(m), pa = g.attributes.position, na = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      const j = 0.9 + ((i * 7 + this.p.length) % 5) * 0.035; this.c.push(color[0] * j, color[1] * j, color[2] * j);
    }
    return this;
  }
  box(w, h, d, x, y, z, color, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(rt, rb, h, seg, x, y, z, color, rx, ry, rz) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz); }
  cone(r, h, seg, x, y, z, color, rx, ry, rz) { return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y, z, rx, ry, rz); }
  ball(r, x, y, z, color, sx = 1, sy = 1, sz = 1, seg = 8) { return this.add(new THREE.SphereGeometry(r, seg, seg - 2), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); return g;
  }
  mesh(material = matLit) { const m = new THREE.Mesh(this.geometry(), material); return m; }
}

// ---- trees ----
function pineGeometry_proc() {
  const b = new Builder(), bark = col(0x3a2a1c), g1 = col(0x1d3a24), g2 = col(0x244a2c), g3 = col(0x2b5632);
  b.cyl(0.18, 0.3, 3, 5, 0, 1.5, 0, bark);
  b.cone(2.1, 3.2, 6, 0, 3.0, 0, g1); b.cone(1.6, 3.0, 6, 0, 4.9, 0, g2); b.cone(1.05, 2.6, 6, 0, 6.7, 0, g3);
  return b.geometry();
}
function oakGeometry_proc() {
  const b = new Builder(), bark = col(0x4a3826), l1 = col(0x3b5a2a), l2 = col(0x4d6c31);
  b.cyl(0.25, 0.42, 3.4, 6, 0, 1.7, 0, bark); b.ball(2.2, 0, 4.6, 0, l1, 1, 0.85, 1); b.ball(1.5, 1.3, 5.3, 0.5, l2); b.ball(1.4, -1.2, 4.3, -0.6, l2);
  return b.geometry();
}
function deadTreeGeometry_proc() {
  const b = new Builder(), bark = col(0x4b4540);
  b.cyl(0.12, 0.34, 7, 5, 0, 3.5, 0, bark);
  for (let i = 0; i < 5; i++) { const a = i * 1.3; b.cyl(0.03, 0.1, 2.4, 4, Math.cos(a) * 0.9, 4 + i * 0.7, Math.sin(a) * 0.9, bark, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
  return b.geometry();
}

// ---- people ----
// Returns { group, parts, pose(t, speed) }; faces -z; ~1.75 m tall (0.8 for small).
function makeHuman_proc(look = {}, opts = {}) {
  const skinT = look.skin ?? 0.5, skin = [0.55 + skinT * 0.3, 0.38 + skinT * 0.25, 0.28 + skinT * 0.2];
  const lin = c => new THREE.Color(c[0], c[1], c[2]).convertSRGBToLinear().toArray();
  const sk = lin(opts.pale ? [0.82, 0.8, 0.76] : skin), shirt = lin(look.shirt || [0.4, 0.4, 0.4]), pants = lin(look.pants || [0.2, 0.2, 0.25]), hair = lin(look.hair || [0.15, 0.1, 0.08]);
  const s = look.small ? 0.72 : 1, group = new THREE.Group(), parts = {};
  const mk = (name, geo, px, py, pz) => { const m = new THREE.Mesh(geo, matLit); m.position.set(px, py, pz); group.add(m); parts[name] = m; return m; };
  const torso = new Builder().box(0.5, 0.62, 0.28, 0, 0, 0, shirt).geometry(); torso.translate(0, 0, 0);
  const head = new Builder().ball(0.15, 0, 0.12, 0, sk, 1, 1.12, 1).box(0.32, 0.1, 0.32, 0, 0.26, 0, hair); if (look.hat) head.box(0.5, 0.05, 0.5, 0, 0.3, 0, lin(look.hat)).box(0.3, 0.12, 0.3, 0, 0.36, 0, lin(look.hat));
  const limb = (w, h, c) => { const g = new Builder().box(w, h, w, 0, -h / 2, 0, c).geometry(); return g; };
  const hipY = 0.86, shY = 1.42;
  mk('torso', torso, 0, 1.12, 0); mk('head', head.geometry(), 0, 1.5, 0);
  mk('armL', limb(0.14, 0.62, shirt), -0.34, shY, 0); mk('armR', limb(0.14, 0.62, shirt), 0.34, shY, 0);
  mk('legL', limb(0.18, 0.86, pants), -0.13, hipY, 0); mk('legR', limb(0.18, 0.86, pants), 0.13, hipY, 0);
  if (opts.pale) { // creature: long arms, hunched, a wide painted smile
    parts.armL.scale.set(1, 1.35, 1); parts.armR.scale.set(1, 1.35, 1); parts.torso.rotation.x = 0.18; parts.head.position.z = -0.08;
    const smile = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: 0x120505 })); smile.position.set(0, 1.55, -0.245); group.add(smile); parts.smile = smile;
    for (const x of [-0.06, 0.06]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: 0x050505 })); e.position.set(x * 1.1, 1.68, -0.24); group.add(e); }
  } else {
    for (const x of [-0.05, 0.05]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: 0x151515 })); e.position.set(x, 1.66, -0.155); group.add(e); }
  }
  if (opts.armed) { const L = opts.armed === 'rifle' ? 0.8 : 0.28, gm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, L), new THREE.MeshLambertMaterial({ color: 0x1b1b1d })); gm.position.set(0, -0.6, -L / 2 + 0.05); parts.armR.add(gm); parts.gun = gm; }
  group.scale.setScalar(s * (opts.scale || 1));
  const pose = (t, speed, jerk = 0) => {
    const sw = Math.sin(t * 7) * Math.min(1, speed / 3.2) * 0.8;
    parts.legL.rotation.x = sw; parts.legR.rotation.x = -sw; parts.armL.rotation.x = -sw * 0.8; parts.armR.rotation.x = sw * 0.8;
    if (opts.pale) { parts.armL.rotation.x = -0.25 + Math.sin(t * 3) * 0.15; parts.armR.rotation.x = -0.25 + Math.cos(t * 3.4) * 0.15; parts.head.rotation.z = Math.sin(t * 1.7) * 0.18 + jerk * 0.3; }
  };
  return { group, parts, pose };
}

// ---- vehicles ----
function makeCar_proc(opts = {}) {   // procedural fallback
  const g = new THREE.Group(), b = new Builder(), body = col(opts.body ?? 0x8a2f2a), glass = col(0x1a2530), dark = col(0x151515), chrome = col(0xb0b0b0);
  b.box(1.9, 0.7, 4.3, 0, 0.75, 0, body); b.box(1.7, 0.6, 2.3, 0, 1.35, 0.3, body); b.box(1.62, 0.5, 2.1, 0, 1.38, 0.3, glass); b.box(1.9, 0.2, 0.2, 0, 0.5, -2.2, dark); b.box(1.9, 0.2, 0.2, 0, 0.5, 2.2, dark);
  b.box(0.35, 0.18, 0.06, -0.65, 0.85, -2.16, chrome); b.box(0.35, 0.18, 0.06, 0.65, 0.85, -2.16, chrome);
  g.add(b.mesh());
  const wheels = [];
  for (const [x, z] of [[-0.95, -1.4], [0.95, -1.4], [-0.95, 1.4], [0.95, 1.4]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 10).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x161616 })); w.position.set(x, 0.38, z); g.add(w); wheels.push(w);
  }
  const lamp = new THREE.MeshBasicMaterial({ color: 0x777755 });
  for (const x of [-0.65, 0.65]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.05), lamp); l.position.set(x, 0.85, -2.19); g.add(l); }
  g.userData.wheels = wheels; g.userData.lampMat = lamp; return g;
}
function makeVan_proc() {
  const g = new THREE.Group(), b = new Builder(), w = col(0xe6e6e0), dark = col(0x1a1f26);
  b.box(2.1, 1.9, 5.2, 0, 1.3, 0.2, w); b.box(2.0, 0.8, 1.2, 0, 1.6, -2.2, dark); b.box(2.12, 0.15, 5.2, 0, 0.45, 0.2, col(0x777777));
  g.add(b.mesh());
  const wheels = [];
  for (const [x, z] of [[-1.0, -1.7], [1.0, -1.7], [-1.0, 1.9], [1.0, 1.9]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x161616 })); m.position.set(x, 0.42, z); g.add(m); wheels.push(m); }
  g.userData.wheels = wheels; return g;
}

// ---- props ----
export function makeFallenTree(len = 16) {
  const g = new THREE.Group(), b = new Builder(), bark = col(0x40342a), leaf = col(0x28442a);
  b.cyl(0.9, 1.15, len, 8, 0, 1.1, 0, bark, 0, 0, Math.PI / 2); b.ball(1.4, len / 2, 1.1, 0, col(0x2a2018), 0.5, 1.3, 1.3);
  const r = rng(7);
  for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * len * 0.8, a = r() * 6.28; b.cyl(0.08, 0.3, 4, 5, x, 2 + r(), Math.sin(a) * 1.5, bark, Math.cos(a) * 0.8, 0, Math.sin(a) * 0.9); b.ball(1.3 + r(), x + Math.cos(a), 3 + r(), Math.sin(a) * 2.5, leaf, 1, 0.8, 1); }
  g.add(b.mesh()); return g;
}
export function makeBottleTree() {
  const g = new THREE.Group(), b = new Builder(), bark = col(0x3d352e), cols = [0x2f6b4a, 0x6b4a2f, 0x2f4f7a, 0x7a6a2f, 0x5b2f6b], r = rng(11);
  b.cyl(0.15, 0.4, 6, 6, 0, 3, 0, bark);
  for (let i = 0; i < 7; i++) { const a = i * 0.9; b.cyl(0.04, 0.12, 3.4, 4, Math.cos(a) * 1.3, 5 + (i % 3) * 0.5, Math.sin(a) * 1.3, bark, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); }
  for (let i = 0; i < 60; i++) { const a = r() * 6.28, rad = 0.6 + r() * 2.2, y = 2 + r() * 3.6; b.cyl(0.05, 0.07, 0.26, 5, Math.cos(a) * rad, y, Math.sin(a) * rad, col(cols[i % 5])); }
  g.add(b.mesh()); return g;
}
export function makeLighthouse() {
  const g = new THREE.Group(), b = new Builder();
  for (let i = 0; i < 6; i++) b.cyl(2.2 - i * 0.2, 2.4 - i * 0.2, 4, 10, 0, 2 + i * 4, 0, col(i % 2 ? 0xb03a32 : 0xe8e4da));
  b.cyl(2.6, 2.6, 0.4, 10, 0, 24.2, 0, col(0x303030)); b.cyl(1.4, 1.4, 2.4, 8, 0, 25.6, 0, col(0x9ab7c0)); b.cone(1.9, 1.8, 8, 0, 27.8, 0, col(0x303030));
  g.add(b.mesh()); const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0b0 })); lamp.position.y = 25.6; g.add(lamp); g.userData.lamp = lamp; return g;
}
export function makeRadioTower() {
  const g = new THREE.Group(), b = new Builder(), st = col(0x7a7a78);
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) b.cyl(0.08, 0.14, 28, 4, x * 0.45, 14, z * 0.45, st, z * 0.01, 0, -x * 0.01);
  for (let i = 1; i < 12; i++) { const y = i * 2.3, w = 1.4 - i * 0.075; b.box(w * 1.7, 0.05, 0.05, 0, y, w * 0.85, st); b.box(w * 1.7, 0.05, 0.05, 0, y, -w * 0.85, st); b.box(0.05, 0.05, w * 1.7, w * 0.85, y, 0, st); b.box(0.05, 0.05, w * 1.7, -w * 0.85, y, 0, st); }
  b.box(3, 2.2, 3, 4, 1.1, 0, col(0x55584f));
  g.add(b.mesh()); const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff2a1a })); l.position.y = 28.4; g.add(l); g.userData.lamp = l; return g;
}
export function makeCave() {
  const g = new THREE.Group(), b = new Builder(), rock = col(0x4a4a48), dark = col(0x090909), r = rng(5);
  for (let i = 0; i < 14; i++) { const a = -Math.PI * 0.95 + (i / 13) * Math.PI * 0.9 - Math.PI / 2 + Math.PI / 2; b.ball(2.4 + r() * 1.6, Math.cos(a) * 5 + (r() - 0.5), 1.8 + r() * 2.2, Math.sin(a) * 4 - 2, rock, 1, 0.9, 1, 7); }
  b.ball(5, 0, 2, -3.5, rock, 1.4, 0.8, 1.1);
  g.add(b.mesh()); const m = new THREE.Mesh(new THREE.CircleGeometry(2, 12), new THREE.MeshBasicMaterial({ color: 0x000000 })); m.position.set(0, 1.9, 2.1); m.scale.set(1, 1.1, 1); g.add(m); return g;
}
export function makeGraves() {
  const g = new THREE.Group(), b = new Builder(), r = rng(9), st = col(0x77776f), wood = col(0x5a4630);
  for (let i = 0; i < 28; i++) { const x = (i % 7) * 3.2 - 10, z = Math.floor(i / 7) * 3.5 - 5; if (r() < 0.35) { b.box(0.12, 1.3, 0.12, x, 0.65, z, wood); b.box(0.7, 0.12, 0.12, x, 1.0, z, wood); } else b.box(0.7, 0.9 + r() * 0.3, 0.14, x, 0.5, z, st, 0, (r() - 0.5) * 0.2, (r() - 0.5) * 0.15); b.box(0.9, 0.05, 1.8, x, 0.02, z + 1, col(0x3a2d22)); }
  for (let i = 0; i < 16; i++) { b.box(0.08, 1.1, 0.08, -12 + i * 1.6, 0.55, -8, wood); b.box(0.08, 1.1, 0.08, -12 + i * 1.6, 0.55, 10, wood); }
  g.add(b.mesh()); return g;
}
export function makeInvertedTree() {
  const g = new THREE.Group(), b = new Builder(), bark = col(0x3a3128), r = rng(3);
  b.cyl(0.4, 1.4, 11, 7, 0, 5.5, 0, bark);
  for (let i = 0; i < 16; i++) { const a = r() * 6.28, h = 7 + r() * 5, l = 3 + r() * 5; b.cyl(0.05, 0.25, l, 4, Math.cos(a) * l * 0.35, h, Math.sin(a) * l * 0.35, bark, Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0); }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; b.box(0.9, 0.7 + (i === 8 ? -0.2 : 0), 0.9, Math.cos(a) * 6, 0.35, Math.sin(a) * 6, col(i === 4 ? 0x5d5d57 : 0x6e6e66), 0, a, 0); }
  b.cyl(0.9, 0.9, 0.12, 8, 0, 0.06, 0, col(0x3c4046));
  g.add(b.mesh()); return g;
}
export function makeLamp() {
  const g = new THREE.Group(), b = new Builder(), iron = col(0x2a2c2e); b.cyl(0.14, 0.2, 0.5, 8, 0, 0.25, 0, iron); b.cyl(0.07, 0.1, 3.4, 8, 0, 1.9, 0, iron); b.cyl(0.11, 0.11, 0.12, 8, 0, 3.55, 0, iron); b.box(0.9, 0.06, 0.06, 0.4, 3.6, 0, iron);
  b.cyl(0.2, 0.12, 0.08, 8, 0.78, 3.58, 0, iron); b.cone(0.3, 0.2, 8, 0.78, 3.85, 0, iron); b.cyl(0.04, 0.04, 0.1, 6, 0.78, 3.99, 0, iron); g.add(b.mesh());
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe9a8 })); l.position.set(0.78, 3.7, 0); g.add(l); g.userData.bulb = l; return g;
}
// crows: a flock of small dark billboards circling a point
export function makeCrows(n = 9) {
  const g = new THREE.Group(), geo = new THREE.ConeGeometry(0.12, 0.5, 3).rotateX(Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: 0x050505 }), crows = [];
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); g.add(m); crows.push({ m, a: Math.random() * 6.28, r: 4 + Math.random() * 10, h: 9 + Math.random() * 7, s: 0.5 + Math.random() * 0.5 }); }
  g.userData.update = (t) => { for (const c of crows) { const a = c.a + t * c.s * 0.4; c.m.position.set(Math.cos(a) * c.r, c.h + Math.sin(t * 2 + c.a) * 0.6, Math.sin(a) * c.r); c.m.rotation.y = -a; c.m.rotation.z = Math.sin(t * 9 + c.a) * 0.6; } };
  return g;
}

// ---- wilderness props (instanced undergrowth + points of interest) ----
function bushGeometry_proc() { const b = new Builder(), l = col(0x35502a), l2 = col(0x486a30); b.ball(0.7, 0, 0.5, 0, l, 1, 0.8, 1, 6); b.ball(0.5, 0.5, 0.4, 0.2, l2, 1, 0.8, 1, 6); b.ball(0.45, -0.4, 0.35, -0.3, l2, 1, 0.8, 1, 6); return b.geometry(); }
function rockGeometry_proc() { const b = new Builder(), r = col(0x6c6c68); b.add(new THREE.IcosahedronGeometry(0.8, 0), r, 0, 0.4, 0, 0.3, 0.5, 0.1, 1, 0.7, 0.9); b.add(new THREE.IcosahedronGeometry(0.45, 0), col(0x5e5e5a), 0.7, 0.2, 0.3, 0.2, 0.9, 0.3); return b.geometry(); }
function logGeometry_proc() { const b = new Builder(), bark = col(0x4a3a2c); b.cyl(0.28, 0.32, 4.2, 6, 0, 0.3, 0, bark, 0, 0, Math.PI / 2); b.cyl(0.29, 0.29, 0.05, 6, 2.12, 0.3, 0, col(0x8a6e4a), 0, 0, Math.PI / 2); return b.geometry(); }
function stumpGeometry_proc() { const b = new Builder(); b.cyl(0.4, 0.5, 0.7, 7, 0, 0.35, 0, col(0x4a3a2c)); b.cyl(0.38, 0.38, 0.04, 7, 0, 0.71, 0, col(0x8a6e4a)); return b.geometry(); }
function fernGeometry_proc() { const b = new Builder(), g = col(0x3f6a35); for (let i = 0; i < 6; i++) { const a = i * 1.05; b.cone(0.12, 0.9, 3, Math.cos(a) * 0.35, 0.35, Math.sin(a) * 0.35, g, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); } return b.geometry(); }
export function makeTent() { const g = new THREE.Group(), b = new Builder(); b.cone(1.6, 1.5, 4, 0, 0.75, 0, col(0x8a7a4a), 0, Math.PI / 4, 0.12); b.cyl(0.5, 0.55, 0.15, 8, 3, 0.07, 0.5, col(0x2a2622)); b.cyl(0.18, 0.2, 0.3, 6, 3, 0.2, 0.5, col(0x1a1a1a)); b.box(0.5, 0.35, 0.5, 2.2, 0.17, -1.2, col(0x5a4a3a)); g.add(b.mesh()); return g; }
export function makeWreck() { const g = makeCar({ body: 0x5a4a3a, wreck: true }); g.rotation.z = 0.12; g.userData.lampMat.color.setHex(0x222222); return g; }
export function makeStones(n = 7, r = 5) { const g = new THREE.Group(), b = new Builder(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; b.box(0.9, 1.6 + (i % 3) * 0.3, 0.7, Math.cos(a) * r, 0.85, Math.sin(a) * r, col(0x6e6e66), 0.05, a, 0.04); } b.box(2.2, 0.5, 1.4, 0, 0.25, 0, col(0x5a5a54)); g.add(b.mesh()); return g; }
export function makeShack() { const g = new THREE.Group(), b = new Builder(); b.box(3.4, 2.3, 3, 0, 1.15, 0, col(0x5c4a38)); b.box(1.0, 1.8, 0.1, 0, 0.9, 1.52, col(0x2a1f18)); b.box(0.8, 0.7, 0.1, 1.1, 1.4, 1.52, col(0x1a2230)); g.add(b.mesh()); const r = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 3.6, 3).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3a3430 })); r.scale.set(1, 0.4, 1); r.position.y = 2.3 + 0.5; r.rotation.y = 0; g.add(r); return g; }
export function makeGrave() { const g = new THREE.Group(), b = new Builder(), w = col(0x5a4630); b.box(0.12, 1.3, 0.12, 0, 0.65, 0, w); b.box(0.7, 0.12, 0.12, 0, 1.0, 0, w); b.box(0.9, 0.25, 1.8, 0, 0.12, 1, col(0x3a2d22)); b.box(0.2, 0.1, 0.2, 0.2, 0.3, 1.6, col(0xd8d0e0)); g.add(b.mesh()); return g; }
export function makeRuin() { const g = new THREE.Group(), b = new Builder(), st = col(0x6a675f), r = rng(21); for (const [x, z, w, d, h] of [[-4, 0, 0.7, 12, 4.2], [4, 0, 0.7, 12, 3.1], [0, 6, 9, 0.7, 2.2], [0, -6, 4, 0.7, 5.5]]) b.box(w, h, d, x, h / 2, z, st); for (let i = 0; i < 14; i++) b.box(0.6 + r(), 0.4 + r() * 0.5, 0.6 + r(), (r() - 0.5) * 8, 0.25, (r() - 0.5) * 11, col(0x5a574f), 0, r() * 3, 0); b.box(0.5, 2.2, 0.3, 0, 1.1, -6.2, col(0x4a3a2a)); b.box(1.6, 0.3, 0.3, 0, 1.7, -6.2, col(0x4a3a2a)); g.add(b.mesh()); return g; }
export function makeRV() { const g = new THREE.Group(), b = new Builder(); b.box(2.5, 2.7, 7.6, 0, 1.9, 0, col(0xd8d4c4)); b.box(2.5, 1.6, 1.8, 0, 1.3, -4.4, col(0xc8c4b4)); b.box(2.55, 0.5, 7.7, 0, 0.9, 0, col(0x4a5a7a)); b.box(0.1, 0.9, 1.2, 1.28, 2.1, 1.0, col(0x1a2230)); b.box(0.1, 0.9, 1.2, -1.28, 2.1, 1.0, col(0x1a2230)); g.add(b.mesh()); for (const [x, z] of [[-1.2, -2.2], [1.2, -2.2], [-1.2, 2.4], [1.2, 2.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 10).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x151515 })); w.position.set(x, 0.5, z); g.add(w); } return g; }
export function makeWaterTower() { const g = new THREE.Group(), b = new Builder(), st = col(0x7a7a76); for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) b.cyl(0.15, 0.2, 14, 5, x, 7, z, st, z * 0.01, 0, -x * 0.01); b.cyl(4, 4, 5, 12, 0, 16.5, 0, col(0x8a8a82)); b.cone(4.3, 2, 12, 0, 20, 0, col(0x55554f)); g.add(b.mesh()); return g; }

function makePickup_proc(color = 0x3a5a3a) {
  const g = new THREE.Group(), b = new Builder(), body = col(color), dark = col(0x14181c);
  b.box(2.0, 0.9, 5.0, 0, 0.9, 0.3, body); b.box(1.9, 0.9, 1.7, 0, 1.75, -1.2, body); b.box(1.7, 0.6, 1.5, 0, 1.8, -1.25, dark); b.box(1.9, 0.5, 2.3, 0, 1.2, 1.5, col(0x2a3a2a)); b.box(0.3, 0.3, 0.05, -0.9, 1.3, -2.25, col(0xd8c060));
  g.add(b.mesh()); const wheels = [];
  for (const [x, z] of [[-0.95, -1.6], [0.95, -1.6], [-0.95, 1.8], [0.95, 1.8]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x161616 })); w.position.set(x, 0.42, z); g.add(w); wheels.push(w); }
  g.userData.wheels = wheels; return g;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Open-source models (CC0, Kenney) are used when they are loaded; the procedural versions above stay as the fallback.
const hashStr = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
const tintMaterials = (obj, color, mix = 1) => { const t = new THREE.Color(color); obj.traverse(o => { if (!o.isMesh) return; o.material = o.material.clone(); o.material.color.copy(new THREE.Color(1, 1, 1).lerp(t, mix)); }); };
const tree = (name, h, omit) => (A.has(name) ? A.geometry(name, h, [1, 1, 1], omit ? { omit } : {}) : null);
export function pineGeometry() { return tree('tree_pineTallA', 12.5) || pineGeometry_proc(); }
export function oakGeometry() { return tree('tree_oak_dark', 9.5) || oakGeometry_proc(); }
export function deadTreeGeometry() { return tree('tree_thin_dark', 8, /leaf/i) || deadTreeGeometry_proc(); }
export function bushGeometry() { return (A.has('plant_bushLarge') && A.geometry('plant_bushLarge', 1.5)) || bushGeometry_proc(); }
export function rockGeometry() { return (A.has('rock_largeA') && A.geometry('rock_largeA', 1.3)) || rockGeometry_proc(); }
export function logGeometry() { return (A.has('log_large') && A.geometry('log_large', 4.2, [1, 1, 1], { long: true })) || logGeometry_proc(); }
export function stumpGeometry() { return (A.has('stump_old') && A.geometry('stump_old', 0.8)) || stumpGeometry_proc(); }
export function fernGeometry() { return (A.has('grass_large') && A.geometry('grass_large', 0.9)) || fernGeometry_proc(); }
const HUMANS = [0, 1, 2, 4, 5, 8, 9, 10, 12, 15, 16];   // the human-looking characters of the Blocky Characters pack (the others are robots, armour, a hazmat suit)
const CAR_MODELS = ['sedan', 'hatchback-sports', 'suv', 'taxi'];
const glossy = (g, wreck) => { g.traverse(o => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { if (!m || !m.isMeshStandardMaterial) continue; if (wreck) { m.roughness = 0.95; m.metalness = 0.2; } else { m.roughness = 0.34; m.metalness = 0.5; m.envMapIntensity = 1.4; } } }); return g; };
export function makeCar(opts = {}) {
  if (A.has('sedan')) { const g = A.car(CAR_MODELS[hashStr(String(opts.body ?? 'x')) % CAR_MODELS.length], 4.4); if (g) { if (opts.wreck) tintMaterials(g, 0x4a4036, 0.9); return glossy(g, opts.wreck); } }
  return makeCar_proc(opts);
}
export function makePickup(color = 0x3a5a3a) { if (A.has('truck')) { const g = A.car('truck', 5.2); if (g) { tintMaterials(g, color, 0.4); return glossy(g, false); } } return makePickup_proc(color); }
export function makeVan() { if (A.has('van')) { const g = A.car('van', 5.0); if (g) return glossy(g, false); } return makeVan_proc(); }
export function makeHuman(look = {}, opts = {}) {
  if (People.ready) { const p = makePerson(look, opts); if (p) return p; }
  if (!A.has('character-a')) return makeHuman_proc(look, opts);
  const yellow = look.shirt && look.shirt[0] > 0.9 && look.shirt[1] > 0.75 && look.shirt[2] < 0.3, idx = opts.char ?? (opts.pale ? 16 : yellow ? 3 : HUMANS[hashStr(JSON.stringify([look.shirt, look.pants, look.hair, look.hat])) % HUMANS.length]), c = A.character(idx, look.small ? 1.3 : 1.78); if (!c) return makeHuman_proc(look, opts);
  if (opts.pale) tintMaterials(c.group, 0xc9d2cc, 0.75);
  else if (opts.tint) tintMaterials(c.group, opts.tint, 0.85);
  if (look.hat && !opts.pale) { /* the model has its own clothes; the cast colours only choose which model */ }
  const act = c.act, idle = act.idle || Object.values(act)[0], walk = act.walk || idle, run = act.sprint || walk; let cur = null, last = null; const fade = (to) => { if (cur === to) return; if (cur) cur.fadeOut(0.18); to.reset().fadeIn(0.18).play(); cur = to; };
  fade(idle); c.mixer.update(Math.random() * 2);
  const pose = (t, speed = 0, jerk = 0) => { const next = speed > 2.6 && !opts.pale ? run : speed > 0.25 ? walk : idle; fade(next); if (next === walk) walk.timeScale = Math.max(0.5, Math.min(1.6, speed / 1.5)); const dt = last === null ? 0.016 : Math.max(0, Math.min(0.1, t - last)); last = t; c.mixer.update(dt || 0.016); if (opts.pale && jerk) c.inner.rotation.z = jerk * 0.08; };
  c.parts.armR && (c.parts.armR.userData.glbScale = c.inner.scale.x);
  return { group: c.group, parts: c.parts, pose, glb: true };
}
