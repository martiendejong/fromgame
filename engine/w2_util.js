// World II helpers: tier and settings access, the loop fold, small procedural canvases, a shared snow-aware prop material,
// instancing helpers. Everything in World II is built from deterministic functions of the (folded) coordinates, so the road loop stays seamless.
import * as THREE from 'three';
import * as M from './models.js';
import { rng, hash2, fbm, smoothstep, lerp, clamp } from './util.js';

export { rng, hash2, fbm, smoothstep, lerp, clamp };
export const DOC = typeof document !== 'undefined';
const TN = { low: 0, medium: 1, high: 2, ultra: 3 };
export const G = () => (typeof window !== 'undefined' ? window.__game : null);
export const tierN = () => { const g = G(); return g && g.fx && g.fx.tier in TN ? TN[g.fx.tier] : 1; };
export const settings = () => (typeof window !== 'undefined' && window.__settings) || {};
export const reduced = () => !!settings().reducedMotion;
export const frozen = () => typeof window !== 'undefined' && !!window.__freezeFx;
// folded z: chunks of the copy zone are generated from the land they copy (see world.js buildChunk)
export const fold = (z, LP) => (z >= LP.zc ? z - LP.P : z);
export const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const ctex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export const col = M.col;
export const Builder = M.Builder;

// props material: vertex coloured, snow-aware (patched by w2_season). One shared instance.
let PM = null;
export const propMat = () => PM || (PM = new THREE.MeshLambertMaterial({ vertexColors: true }));
export const propMatDouble = (() => { let m = null; return () => m || (m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); })();

// bake a Builder into a mesh at a place (y from the terrain unless given)
export function place(group, b, x, z, ang = 0, y = null, mat = propMat()) {
  const m = b.mesh(mat); m.position.set(x, y == null ? (G() ? G().world.heightAt(x, z) : 0) : y, z); m.rotation.y = ang; group.add(m); return m;
}
// a flat ribbon along a polyline, draped over the terrain. cross = lateral offsets, shade(k, i) -> [r,g,b]
export function ribbon(pts, heightAt, cross, yoff, mat, shade) {
  const K = cross.length, pos = [], colr = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], pr = pts[Math.max(i - 1, 0)], dx = q[0] - pr[0], dz = q[1] - pr[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    for (let k = 0; k < K; k++) { const x = p[0] + nx * cross[k], z = p[1] + nz * cross[k]; pos.push(x, heightAt(x, z) + yoff, z); const c = shade(k, i); colr.push(c[0], c[1], c[2]); }
    if (i) { const a = (i - 1) * K; for (let k = 0; k < K - 1; k++) idx.push(a + k, a + K + k, a + k + 1, a + k + 1, a + K + k, a + K + k + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}
export function disposeTree(o) { o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.userData && c.userData.ownMat && c.material) c.material.dispose(); }); }
// canvas sign texture, one line or many
export function labelTex(lines, w = 256, h = 128, bg = '#1c2a22', fg = '#e8e2cc', font = 'bold 30px Georgia') {
  const c = cvs(w, h), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(5, 5, w - 10, h - 10);
  x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; const L = [].concat(lines), step = h / (L.length + 1); L.forEach((s, i) => x.fillText(s, w / 2, step * (i + 1))); return ctex(c);
}
export const signPlane = (tex, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: true })); m.userData.noAO = true; return m; };
// instanced copies of one geometry (positions: [x,y,z,scale,rotY]) with one draw call
export function instanced(geo, mat, list, tint = null) {
  const im = new THREE.InstancedMesh(geo, mat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  list.forEach((t, i) => { e.set(0, t[4] || 0, 0); q.setFromEuler(e); m4.compose(v.set(t[0], t[1], t[2]), q, s.set(t[3] || 1, (t[3] || 1) * (t[5] || 1), t[3] || 1)); im.setMatrixAt(i, m4); if (tint) { c.setRGB(tint[0] * (0.85 + hash2(i, 3, 9) * 0.3), tint[1] * (0.85 + hash2(i, 5, 9) * 0.3), tint[2] * (0.85 + hash2(i, 7, 9) * 0.3)); im.setColorAt(i, c); } });
  im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; return im;
}
export const dayHash = (day, k) => hash2(day * 7 + k, k * 13 + 1, 77);
