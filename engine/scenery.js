// Scenery kit for FROM: procedural trees with real foliage cards (spruce, pine, broadleaf, dead), undergrowth (ferns, grass, bushes, saplings),
// PBR materials (ground, asphalt, rock, bark, siding, shingles), wind sway, drifting leaves, ground mist, power lines, signs, landmarks.
// Everything is generated in code (canvas textures + geometry); the only files are the CC0 Poly Haven PBR sets in assets/pbr (tools/fetch_scenery_assets.py).
import * as THREE from 'three';
import { pbrMaterial } from './pbr.js';
import * as M from './models.js';
import { rng, hash2, lerp, smoothstep } from './util.js';

const DOC = typeof document !== 'undefined';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const WIND = { t: { value: 0 }, P: { value: 5760 },   // P: the loop period (m): wind phases repeat every P so the loop seam is invisible
  g: { value: new THREE.Vector4(0.94, 0.34, 0.5, 0) },         // wind: x,z direction, y.. strength 0..1 (z), gusts travel along +x with a z-periodic wobble
  cl: { value: new THREE.Vector4(0.0, 5.0, 1.8, 0) },          // cloud shadows: x strength, y,z drift speed (m/s)
  pud: { value: 0 }, haze: { value: 0 } };                      // standing puddles (0..1, rises in rain, dries slowly) and road haze (0..1)

// ---------------------------------------------------------------- canvas textures
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function tex(c, { repeat = false } = {}) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
function stroke(x, x0, y0, x1, y1, w, col) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); }

// a spruce/fir branch: stem along +x (u), feathery twigs with needles; transparent background
function needleTex(seed) {
  const c = cvs(256, 128), x = c.getContext('2d'), r = rng(seed); x.lineCap = 'round';
  const sprig = (x0, y0, ang, len, w) => {
    const dx = Math.cos(ang), dy = Math.sin(ang); stroke(x, x0, y0, x0 + dx * len, y0 + dy * len, w, '#2b2218');
    const n = Math.floor(len / 1.9);
    for (let i = 0; i < n; i++) { const t = i / n, px = x0 + dx * len * t, py = y0 + dy * len * t;
      for (const s of [-1, 1]) { const a = ang + s * (0.9 + r() * 0.55), l = 5 + (1 - t * 0.5) * 9 * (0.6 + r() * 0.7), g = 70 + r() * 70; stroke(x, px, py, px + Math.cos(a) * l, py + Math.sin(a) * l, 1.7, rgb(g * 0.5, g + 32, g * 0.42)); } }
  };
  sprig(4, 64, 0, 250, 4);
  for (let i = 0; i < 24; i++) { const t = 0.04 + i / 26, bx = 4 + t * 238; for (const s of [-1, 1]) sprig(bx, 64, s * (0.85 + r() * 0.4), (1 - t) * 52 * (0.65 + r() * 0.5) + 13, 2.4); }
  return tex(c);
}
// a round clump of leaves (maple/aspen/birch)
function leafTex(seed, hue = 0) {
  const c = cvs(256, 256), x = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 150; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 108, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d * 0.9, s = 11 + r() * 12, rot = r() * 6.283, g = 70 + r() * 85;
    x.save(); x.translate(px, py); x.rotate(rot); x.fillStyle = rgb(g * (0.45 + hue), g + 36, g * 0.3); x.beginPath(); x.ellipse(0, 0, s, s * 0.52, 0, 0, 6.283); x.fill();
    x.strokeStyle = 'rgba(30,50,20,.55)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-s, 0); x.lineTo(s, 0); x.stroke(); x.restore(); }
  return tex(c);
}
// pine tuft: needles radiating from the centre
function tuftTex(seed) {
  const c = cvs(256, 256), x = c.getContext('2d'), r = rng(seed); x.lineCap = 'round';
  for (let i = 0; i < 360; i++) { const a = r() * 6.283, d0 = r() * 22, l = 38 + r() * 82 * (0.5 + r() * 0.5), g = 75 + r() * 70; stroke(x, 128 + Math.cos(a) * d0, 128 + Math.sin(a) * d0, 128 + Math.cos(a) * (d0 + l), 128 + Math.sin(a) * (d0 + l), 1.6, rgb(g * 0.55, g + 30, g * 0.38)); }
  return tex(c);
}
// fern frond (stem along +y: bottom to top)
function fernTex(seed) {
  const c = cvs(128, 256), x = c.getContext('2d'), r = rng(seed); x.lineCap = 'round';
  stroke(x, 64, 252, 64, 8, 3, '#3a4a22');
  for (let i = 0; i < 38; i++) { const t = i / 38, y = 246 - t * 232, l = (1 - t * 0.85) * 56 * (0.85 + r() * 0.3), g = 90 + r() * 60; for (const s of [-1, 1]) stroke(x, 64, y, 64 + s * l, y - 10 - l * 0.28, 4.4 * (1 - t * 0.5), rgb(g * 0.5, g + 40, g * 0.3)); }
  return tex(c);
}
function grassTex(seed) {
  const c = cvs(128, 128), x = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 30; i++) { const bx = 8 + r() * 112, h = 45 + r() * 75, lean = (r() - 0.5) * 46, g = 95 + r() * 80, w = 3 + r() * 3.2;
    const gg = g * 0.85; x.fillStyle = rgb(gg * 0.78, gg + 14, gg * 0.42); x.beginPath(); x.moveTo(bx - w, 127); x.quadraticCurveTo(bx + lean * 0.2, 127 - h * 0.55, bx + lean, 127 - h); x.quadraticCurveTo(bx + lean * 0.2 + w * 0.3, 127 - h * 0.5, bx + w, 127); x.fill(); }
  return tex(c);
}
export function signTexture(text, o = {}) {
  const w = o.w || 512, h = o.h || 128, c = cvs(w, h), x = c.getContext('2d');
  x.fillStyle = o.bg || '#2a2420'; x.fillRect(0, 0, w, h); x.strokeStyle = o.border || '#d9d0b8'; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10);
  x.fillStyle = o.fg || '#efe6cc'; x.font = (o.font || `bold ${Math.floor(h * 0.56)}px Georgia, serif`); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 3, w - 40);
  if (o.cross) { x.fillStyle = '#c33'; x.fillRect(22, h / 2 - 5, 34, 10); x.fillRect(34, h / 2 - 17, 10, 34); }
  return tex(c);
}

// ---------------------------------------------------------------- geometry builder with uv + normals + vertex colours
class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1; }
  // tube along a path of [x, y, z, radius]; u wraps `tiles` times around, v is metres / vm along the length
  tube(pts, seg, c, tiles = 2, vm = 1.5, cap = true) {
    const rings = []; let len = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = V(pts[k][0], pts[k][1], pts[k][2]), q = V(...(pts[Math.min(k + 1, pts.length - 1)].slice(0, 3))), pr = V(...(pts[Math.max(k - 1, 0)].slice(0, 3))), t = q.sub(pr).normalize(); if (k) len += p.distanceTo(V(pts[k - 1][0], pts[k - 1][1], pts[k - 1][2]));
      let s = new THREE.Vector3().crossVectors(t, Math.abs(t.z) > 0.9 ? V(1, 0, 0) : V(0, 0, 1)).normalize(), b = new THREE.Vector3().crossVectors(t, s).normalize(), ring = [];
      for (let a = 0; a <= seg; a++) { const ang = (a / seg) * 6.283185, nx = s.x * Math.cos(ang) + b.x * Math.sin(ang), ny = s.y * Math.cos(ang) + b.y * Math.sin(ang), nz = s.z * Math.cos(ang) + b.z * Math.sin(ang), r = pts[k][3];
        ring.push(this.vert(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz, (a / seg) * tiles, len / vm, c)); }
      rings.push(ring);
    }
    for (let k = 0; k < rings.length - 1; k++) for (let a = 0; a < seg; a++) { const A = rings[k][a], B = rings[k][a + 1], C = rings[k + 1][a], D = rings[k + 1][a + 1]; this.i.push(A, B, C, B, D, C); }
    if (cap) { const e = pts[pts.length - 1], t1 = V(...e.slice(0, 3)).sub(V(...pts[pts.length - 2].slice(0, 3))).normalize(), top = this.vert(e[0], e[1], e[2], t1.x, t1.y, t1.z, 0.5, 0.5, c), last = rings[rings.length - 1]; for (let a = 0; a < seg; a++) this.i.push(last[a], last[a + 1], top);
      if (cap === 'both') { const f = pts[0], t0 = V(...f.slice(0, 3)).sub(V(...pts[1].slice(0, 3))).normalize(), bot = this.vert(f[0], f[1], f[2], t0.x, t0.y, t0.z, 0.5, 0.5, c), first = rings[0]; for (let a = 0; a < seg; a++) this.i.push(first[a + 1], first[a], bot); } }
  }
  // a feathery branch card: starts at p0, goes along d (droops by `bend` over the second half), width `wid`, u along the length, v across
  card(p0, d, len, wid, bend, c, prof = [0.5, 1, 0.55], lo = false) {
    const side = V(-d.z, 0, d.x).normalize(); if (side.lengthSq() < 0.1) side.set(1, 0, 0);
    const d2 = V(d.x, d.y - bend, d.z).normalize(), r1 = p0.clone().addScaledVector(d, len * 0.5), r2 = r1.clone().addScaledVector(d2, len * 0.5), rows = lo ? [p0, r2] : [p0, r1, r2], out = V(d.x, 0, d.z).normalize(), ids = [];
    if (lo) prof = [0.6, 0.9];
    const n = V(out.x * 0.35, 0.9, out.z * 0.35).normalize();
    const nr = rows.length - 1; rows.forEach((p, k) => { const w = wid * prof[k] / 2, sh = lo ? [0.8, 1.05][k] : [0.72, 1, 1.08][k]; for (const s of [-1, 1]) ids.push(this.vert(p.x + side.x * w * s, p.y, p.z + side.z * w * s, n.x, n.y, n.z, k / nr, s < 0 ? 0 : 1, [c[0] * sh, c[1] * sh, c[2] * sh])); });
    for (let k = 0; k < nr; k++) { const a = ids[k * 2], b = ids[k * 2 + 1], cc = ids[k * 2 + 2], dd = ids[k * 2 + 3]; this.i.push(a, cc, b, b, cc, dd); }
  }
  // a clump: crossed quads (one flat, others upright) with normals pointing away from the crown centre (a soft ball of light)
  cluster(ctr, size, c, crown, r, quads = 3) {
    for (let k = 0; k < quads; k++) {
      const th = r() * 3.14 + k * 1.05, u = V(Math.cos(th), 0, Math.sin(th)), v = k === 0 ? V(-Math.sin(th), 0, Math.cos(th)) : V(0, 1, 0).applyAxisAngle(u, (r() - 0.5) * 0.6), s = size * (0.85 + r() * 0.3) / 2, ids = [];
      for (const [a, b, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [-1, 1, 0, 1], [1, 1, 1, 1]]) { const x = ctr.x + u.x * a * s + v.x * b * s, y = ctr.y + u.y * a * s + v.y * b * s, z = ctr.z + u.z * a * s + v.z * b * s, n = V(x - crown.x, y - crown.y + size * 0.25, z - crown.z).normalize(), sh = 0.8 + 0.28 * smoothstep(-size, size, y - ctr.y);
        ids.push(this.vert(x, y, z, n.x, n.y, n.z, uu, vv, [c[0] * sh, c[1] * sh, c[2] * sh])); }
      this.i.push(ids[0], ids[1], ids[2], ids[2], ids[1], ids[3]);
    }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const C = (h, s, l) => new THREE.Color().setHSL(h, s, l).toArray();

// ---------------------------------------------------------------- trees
const trunkAt = (lean, H, y) => { const f = y / H; return [lean[0] * f * f, y, lean[1] * f * f]; };
function trunkPath(lean, H, r0, r1, n = 7) { const pts = []; for (let k = 0; k <= n; k++) { const y = (k / n) * H, t = k / n, [x, yy, z] = trunkAt(lean, H, y); pts.push([x, yy, z, r0 * (1 - t) ** 0.8 * (k === 0 ? 1.18 : 1) + r1 * t + 0.03]); } return pts; }

function spruce(seed, big, lo = false) {
  const r = rng(seed), bark = new GB(), leaf = new GB(), H = (big ? 19 : 14.5) + r() * 4, lean = [(r() - 0.5) * 0.9, (r() - 0.5) * 0.9], barkC = C(0.07, 0.25, 0.4 + r() * 0.1);
  bark.tube(trunkPath(lean, H, 0.4, 0.04, lo ? 3 : 7), lo ? 5 : 7, barkC, 2, 1.6);
  const N = lo ? 8 : 11 + Math.floor(r() * 2);
  for (let t = 0; t < N; t++) { const f = t / (N - 1), y = 2.0 + f * (H - 2.5), R = (3.1 + (big ? 0.7 : 0)) * Math.pow(1 - f, 0.85) + 0.4, k = lo ? 5 : t < 4 ? 8 : 6, rot = r() * 6.283, base = trunkAt(lean, H, y);
    for (let i = 0; i < k; i++) { const a = rot + (i / k) * 6.283 + (r() - 0.5) * 0.45, len = R * (0.85 + r() * 0.3), droop = 0.26 + 0.24 * (1 - f) + r() * 0.12, d = V(Math.cos(a) * Math.cos(droop), -Math.sin(droop), Math.sin(a) * Math.cos(droop)),
        col = C(0.30 + r() * 0.03, 0.42 + r() * 0.12, 0.30 + f * 0.1 + r() * 0.06); leaf.card(V(base[0], y + (r() - 0.5) * 0.5, base[2]), d, len, len * 0.8 + 0.4, 0.45, col, undefined, lo); } }
  const top = trunkAt(lean, H, H); if (!lo) leaf.cluster(V(top[0], H - 0.5, top[2]), 1.8, C(0.3, 0.45, 0.4), V(top[0], H - 2, top[2]), r, 2);
  return { bark: bark.geo(), leaf: leaf.geo(), H };
}
function pine(seed, lo = false) {
  const r = rng(seed), bark = new GB(), leaf = new GB(), H = 16 + r() * 4, lean = [(r() - 0.5) * 1.6, (r() - 0.5) * 1.6], barkC = C(0.06, 0.4, 0.38 + r() * 0.08);
  bark.tube(trunkPath(lean, H, 0.34, 0.05, lo ? 3 : 7), lo ? 5 : 7, barkC, 2, 1.6);
  const crown = trunkAt(lean, H, H * 0.86);
  for (let i = 0; i < (lo ? 4 : 6); i++) { const a = r() * 6.283, h = H * (0.62 + r() * 0.36), L = (h > H * 0.8 ? 1.0 : 2.6) * (0.7 + r() * 0.6), b = trunkAt(lean, H, h), e = [b[0] + Math.cos(a) * L, h + 0.4 + r() * 0.9, b[2] + Math.sin(a) * L];
    if (!lo) bark.tube([[b[0], b[1], b[2], 0.1], [(b[0] + e[0]) / 2, (b[1] + e[1]) / 2 + 0.3, (b[2] + e[2]) / 2, 0.07], [e[0], e[1], e[2], 0.03]], 5, barkC, 1, 1.2, false);
    leaf.cluster(V(e[0], e[1] + 0.3, e[2]), 3.5 + r() * 1.2, C(0.27 + r() * 0.03, 0.4, 0.3 + r() * 0.06), V(crown[0], crown[1] - 1, crown[2]), r, lo ? 2 : 3); }
  leaf.cluster(V(...trunkAt(lean, H, H + 0.3)), 3.2, C(0.28, 0.42, 0.36), V(crown[0], crown[1] - 1, crown[2]), r, lo ? 2 : 3);
  return { bark: bark.geo(), leaf: leaf.geo(), H };
}
function broadleaf(seed, hue, lo = false) {
  const r = rng(seed), bark = new GB(), leaf = new GB(), H = 5.4 + r() * 2.4, lean = [(r() - 0.5) * 0.8, (r() - 0.5) * 0.8], barkC = C(0.08, 0.1, 0.42 + r() * 0.1);
  bark.tube(trunkPath(lean, H, 0.34, 0.1, lo ? 3 : 7), lo ? 5 : 7, barkC, 2, 1.4);
  const crownC = V(0, H + 1.6, 0), limbs = lo ? 4 : 4 + Math.floor(r() * 3);
  for (let i = 0; i < limbs; i++) { const a = (i / limbs) * 6.283 + r() * 0.8, y0 = H * (0.55 + r() * 0.3), b = trunkAt(lean, H, y0), L = 2.8 + r() * 1.8, up = 0.7 + r() * 0.5, m = [b[0] + Math.cos(a) * L * 0.5, y0 + L * up * 0.4, b[2] + Math.sin(a) * L * 0.5], e = [b[0] + Math.cos(a) * L, y0 + L * up, b[2] + Math.sin(a) * L];
    if (!lo) bark.tube([[b[0], b[1], b[2], 0.13], [m[0], m[1], m[2], 0.09], [e[0], e[1], e[2], 0.035]], 5, barkC, 1, 1.2, false);
    for (const [p, s] of (lo ? [[e, 5.0]] : [[e, 4.6], [m, 3.8]])) leaf.cluster(V(p[0], p[1] + 0.5, p[2]), s * (0.85 + r() * 0.3), C(0.22 + hue + r() * 0.04, 0.45 + r() * 0.15, 0.3 + r() * 0.1), crownC, r, lo ? 2 : 3); }
  const t = trunkAt(lean, H, H); leaf.cluster(V(t[0], H + 1.3, t[2]), 5, C(0.23 + hue, 0.5, 0.34), crownC, r, lo ? 2 : 3);
  return { bark: bark.geo(), leaf: leaf.geo(), H: H + 3 };
}
function deadTree(seed, lo = false) {
  const r = rng(seed), bark = new GB(), H = 7 + r() * 4, lean = [(r() - 0.5) * 1.2, (r() - 0.5) * 1.2], c = C(0.09, 0.08, 0.36 + r() * 0.08);
  bark.tube(trunkPath(lean, H, 0.3, 0.03, lo ? 3 : 6), lo ? 4 : 6, c, 2, 1.5);
  for (let i = 0; i < (lo ? 4 : 9); i++) { const a = r() * 6.283, y0 = H * (0.3 + r() * 0.6), b = trunkAt(lean, H, y0), L = 1.2 + r() * 2.6 * (1 - y0 / H * 0.5), e = [b[0] + Math.cos(a) * L, y0 + L * (0.15 + r() * 0.6), b[2] + Math.sin(a) * L], m = [(b[0] + e[0]) / 2, (b[1] + e[1]) / 2 + 0.2, (b[2] + e[2]) / 2];
    bark.tube([[b[0], b[1], b[2], 0.07], [m[0], m[1], m[2], 0.045], [e[0], e[1], e[2], 0.012]], 4, c, 1, 1.2, false);
    if (!lo) { const a2 = a + (r() - 0.5) * 1.4, e2 = [m[0] + Math.cos(a2) * L * 0.5, m[1] + L * 0.3, m[2] + Math.sin(a2) * L * 0.5]; bark.tube([[m[0], m[1], m[2], 0.035], [e2[0], e2[1], e2[2], 0.01]], 4, c, 1, 1, false); } }
  return { bark: bark.geo(), leaf: null, H };
}

// ---------------------------------------------------------------- undergrowth
function bushGeo(seed) { const r = rng(seed), leaf = new GB(); for (let i = 0; i < 6; i++) leaf.cluster(V((r() - 0.5) * 1.1, 0.5 + r() * 0.55, (r() - 0.5) * 1.1), 1.4 + r() * 0.7, C(0.24 + r() * 0.05, 0.45, 0.28 + r() * 0.08), V(0, 0.3, 0), r, 3); return leaf.geo(); }
function fernGeo(seed) { const r = rng(seed), g = new GB(); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + r() * 0.5, d = V(Math.cos(a) * 0.8, 0.55, Math.sin(a) * 0.8).normalize(), c = C(0.27 + r() * 0.04, 0.5, 0.3 + r() * 0.1), L = 0.9 + r() * 0.35, w = 0.55;
  g.card(V(0, 0.02, 0), d, L, w, 0.55, c, [0.35, 1, 0.5]); } return g.geo(); }
function tuftGeo(seed, h = 0.65) { const r = rng(seed), g = new GB(); for (let k = 0; k < 3; k++) { const th = k * 1.05 + r() * 0.4, u = V(Math.cos(th), 0, Math.sin(th)), s = h * 0.55, c = C(0.19 + r() * 0.06, 0.3, 0.2 + r() * 0.1), n = V(0, 1, 0);
  const ids = []; for (const [a, y, uu, vv] of [[-1, 0, 0, 1], [1, 0, 1, 1], [-1, 1, 0, 0], [1, 1, 1, 0]]) ids.push(g.vert(u.x * a * s, y * h, u.z * a * s, n.x, n.y, n.z, uu, vv, y ? [c[0] * 1.15, c[1] * 1.15, c[2] * 1.15] : [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6])); g.i.push(ids[0], ids[1], ids[2], ids[2], ids[1], ids[3], ids[0], ids[2], ids[1], ids[2], ids[3], ids[1]); } return g.geo(); }

function logGeo(seed) { const r = rng(seed), g = new GB(), c = C(0.08, 0.3, 0.42), pts = []; for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push([-2.2 + t * 4.4, 0.32 + Math.sin(t * 3) * 0.04, Math.sin(t * 2 + seed) * 0.12, 0.34 - t * 0.06]); } g.tube(pts, 8, c, 3, 1.3, 'both');
  for (let i = 0; i < 2; i++) { const x = -1.2 + r() * 2.4, a = r() < 0.5 ? 1 : -1; g.tube([[x, 0.4, 0, 0.06], [x + 0.2, 0.65, a * 0.35, 0.04], [x + 0.35, 0.85, a * 0.6, 0.015]], 4, c, 1, 1, false); } return g.geo(); }
function stumpGeo(seed) { const g = new GB(), c = C(0.08, 0.3, 0.42), pts = [[0, 0, 0, 0.6], [0, 0.18, 0, 0.45], [0, 0.55, 0, 0.4], [0, 0.82, 0, 0.36]]; g.tube(pts, 9, c, 3, 1.1, true); for (let i = 0; i < 4; i++) { const a = i * 1.57 + seed; g.tube([[Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3, 0.09], [Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62, 0.05], [Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95, 0.015]], 4, c, 1, 1, false); } return g.geo(); }

// ---- W4 ground cover (all tiny instanced models, vertex coloured, sway in the wind)
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
function flowerGeo(seed, heads, n = 8) {
  const r = rng(seed), b = new M.Builder(), green = M.col(0x3f6b2c);
  for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.55, h = 0.32 + r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, hc = M.col(pick(r, heads));
    b.cyl(0.006, 0.009, h, 3, x, h / 2, z, green); b.add(new THREE.ConeGeometry(0.07, 0.05, 6), hc, x, h + 0.01, z, 3.14159, 0, 0); b.ball(0.026, x, h + 0.035, z, M.col(0xd8b236), 1, 0.7, 1, 5); }
  for (let i = 0; i < 5; i++) { const a = r() * 6.283; b.add(new THREE.ConeGeometry(0.05, 0.3, 3), green, Math.cos(a) * 0.2, 0.15, Math.sin(a) * 0.2, 0.3 * (r() - 0.5), 0, 0.3 * (r() - 0.5)); }
  return b.geometry();
}
function mushroomGeo(seed) {
  const r = rng(seed), b = new M.Builder(), caps = [0xa8321e, 0x7a4a26, 0xb98a52, 0xc9b79a, 0x8a3a2a];
  for (let i = 0; i < 5; i++) { const a = r() * 6.283, d = 0.05 + r() * 0.3, s = 0.6 + r() * 0.8, x = Math.cos(a) * d, z = Math.sin(a) * d, cc = M.col(pick(r, caps));
    b.cyl(0.022 * s, 0.03 * s, 0.14 * s, 5, x, 0.07 * s, z, M.col(0xdcd2b8), 0.12 * (r() - 0.5), 0, 0.12 * (r() - 0.5)); b.ball(0.075 * s, x, 0.15 * s, z, cc, 1, 0.5, 1, 7);
    if (cc[0] > 0.3 && cc[1] < 0.1) for (let k = 0; k < 3; k++) b.ball(0.012 * s, x + (r() - 0.5) * 0.08 * s, 0.185 * s, z + (r() - 0.5) * 0.08 * s, M.col(0xf2eee0), 1, 0.6, 1, 4); }
  return b.geometry();
}
function reedGeo(seed) {
  const r = rng(seed), b = new M.Builder(), g1 = M.col(0x5a7a3a), g2 = M.col(0x6f8a45);
  for (let i = 0; i < 12; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.4, h = 0.9 + r() * 0.8, x = Math.cos(a) * d, z = Math.sin(a) * d, tilt = (r() - 0.5) * 0.25;
    b.add(new THREE.ConeGeometry(0.014, h, 3), r() < 0.5 ? g1 : g2, x, h / 2, z, tilt, 0, tilt * 0.7);
    if (i % 4 === 0) b.cyl(0.02, 0.02, 0.17, 5, x + tilt * h * 0.5, h - 0.05, z, M.col(0x4a3220)); }
  return b.geometry();
}
function rockClusterGeo(seed) {
  const r = rng(seed), b = new M.Builder();
  for (let i = 0; i < 5; i++) { const a = r() * 6.283, d = i ? 0.25 + r() * 0.5 : 0, s = i ? 0.12 + r() * 0.2 : 0.3 + r() * 0.12, tone = 0.8 + r() * 0.3, mossy = r() < 0.4;
    b.add(new THREE.IcosahedronGeometry(s, 0), mossy ? [0.34 * tone, 0.4 * tone, 0.26 * tone] : [0.42 * tone, 0.42 * tone, 0.4 * tone], Math.cos(a) * d, s * 0.45, Math.sin(a) * d, r() * 3, r() * 3, r() * 3, 1, 0.7 + r() * 0.2, 0.9 + r() * 0.3); }
  return b.geometry();
}
function branchGeo(seed) {   // a few fallen sticks and a thicker bough
  const r = rng(seed), b = new M.Builder(), bc = M.col(0x4a382a);
  for (let i = 0; i < 6; i++) { const a = r() * 3.14, L = 0.5 + r() * 1.1, x = (r() - 0.5) * 0.7, z = (r() - 0.5) * 0.7; b.add(new THREE.CylinderGeometry(0.012 + r() * 0.012, 0.02 + r() * 0.015, L, 4), bc, x, 0.03 + r() * 0.03, z, 1.5708 + (r() - 0.5) * 0.2, a, (r() - 0.5) * 0.2); }
  return b.geometry();
}
let mossTexC = null;
function mossTex() {   // irregular soft-edged patch of moss (alpha-tested)
  if (mossTexC) return mossTexC; const c = cvs(128, 128), x = c.getContext('2d'), r = rng(77);
  for (let i = 0; i < 160; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * 54, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, s = 4 + r() * 11 * (1 - d / 70), g = 90 + r() * 70; x.fillStyle = rgb(g * 0.55, g, g * 0.34); x.beginPath(); x.arc(px, py, s, 0, 6.283); x.fill(); }
  return (mossTexC = tex(c));
}
function mossGeo() { const g = new GB(), n = V(0, 1, 0), c = [1, 1, 1]; const ids = [[-1, -1, 0, 0], [1, -1, 1, 0], [-1, 1, 0, 1], [1, 1, 1, 1]].map(([a, b, u, v]) => g.vert(a * 1.25, 0.04, b * 1.25, 0, 1, 0, u, v, c)); g.i.push(ids[0], ids[2], ids[1], ids[1], ids[2], ids[3]); return g.geo(); }

// ---------------------------------------------------------------- materials
function windify(mat, amp, flutter = 1, lin = 0) {   // sway: bends with height² (trees) or height (low plants, lin), phase from the instance position; gusts travel across the land (shared WIND.g); chains the global fx hook first
  mat.onBeforeCompile = function (sh) {
    const prev = THREE.Material.prototype.onBeforeCompile; if (prev) prev.call(this, sh);
    sh.uniforms.uWindT = WIND.t; sh.uniforms.uWindP = WIND.P; sh.uniforms.uWindG = WIND.g;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWindT; uniform float uWindP; uniform vec4 uWindG;').replace('#include <begin_vertex>', `#include <begin_vertex>
 #ifdef USE_INSTANCING
  float wph = instanceMatrix[3].x * 0.11 + mod( instanceMatrix[3].z, uWindP ) * 0.13;
  vec2 wq = vec2( instanceMatrix[3].x, mod( instanceMatrix[3].z, uWindP ) );
 #else
  float wph = 0.0; vec2 wq = vec2( 0.0 );
 #endif
 { float gp = wq.x * 0.018 + sin( wq.y * 6.2831853 * 8.0 / uWindP ) * 2.4 - uWindT * 1.35;
   float gust = ( 0.5 + 0.5 * sin( gp ) ) * ( 0.55 + 0.45 * sin( wq.x * 0.006 - uWindT * 0.31 + sin( wq.y * 6.2831853 * 5.0 / uWindP ) * 1.6 ) );
   float wy = max( transformed.y, 0.0 ); float wa = ${lin ? `wy * ${lin.toFixed(4)}` : `wy * wy * ${(0.0011 * amp).toFixed(5)}`}; float gm = 1.0 + uWindG.z * 1.7 * gust; wa *= gm;
   transformed.x += sin( uWindT * 1.15 + wph ) * wa + sin( uWindT * 3.1 + wph * 1.7 + transformed.y * 0.9 + transformed.x * 2.0 ) * wa * ${(0.22 * flutter).toFixed(3)} + wa * gust * uWindG.z * 0.9 * uWindG.x;
   transformed.z += cos( uWindT * 0.95 + wph * 1.3 ) * wa * 0.75 + cos( uWindT * 2.6 + wph + transformed.x * 2.3 ) * wa * ${(0.16 * flutter).toFixed(3)} + wa * gust * uWindG.z * 0.9 * uWindG.y; }`);
  };
  mat.customProgramCacheKey = () => `wind${amp}_${flutter}_${lin}`; mat.needsUpdate = true; return mat;
}
// sky effects on ground materials (patched into the fragment shader after the global fx hook): shadows of drifting clouds, standing puddles that mirror the sky after rain,
// a pale sheen far down the road (haze) and a second, finer normal-map scale on the terrain. All driven by shared WIND uniforms; periodic in z so the loop seam stays exact.
export function skyfx(mat, { cloud = true, puddle = false, haze = false, detail = false } = {}) {
  const CLOUD = `#include <color_fragment>
 if ( uCl.x > 0.005 ) { vec2 cq = vec2( vWWP.x - uCl.y * uWindT, vWWP.z - uCl.z * uWindT ); float cm = skN( cq / 144.0, 40.0 ) * 0.62 + skN( cq / 72.0, 80.0 ) * 0.38; diffuseColor.rgb *= 1.0 - uCl.x * smoothstep( 0.5, 0.72, cm ); }`;
  const DETAIL = `
 #if defined( USE_NORMALMAP_TANGENTSPACE ) && defined( USE_NORMALMAP )
 { vec3 d2 = texture2D( normalMap, vNormalMapUv * 3.2 + 0.31 ).xyz * 2.0 - 1.0; normal = normalize( normal + tbn * vec3( d2.xy, 0.0 ) * 0.42 ); }
 #endif`;
  const PUDDLE = `
 if ( uPud > 0.02 ) { vec3 pUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float pF = smoothstep( 0.8, 0.96, dot( normal, pUp ) );
   float pn = skN( vWWP.xz / 7.0, 823.0 ) * 0.6 + skN( vWWP.xz / 1.9, 3032.0 ) * 0.4; float pm = smoothstep( 0.8 - uPud * 0.33, 0.88 - uPud * 0.33, pn ) * pF;
   roughnessFactor = mix( roughnessFactor, 0.035, pm ); diffuseColor.rgb *= mix( 1.0, 0.5, pm ); normal = normalize( mix( normal, pUp, pm * 0.95 ) ); }`;
  const HAZE = `
 if ( uHaze > 0.01 ) { float hz = smoothstep( 70.0, 340.0, length( vWWP - cameraPosition ) ) * uHaze; roughnessFactor = mix( roughnessFactor, 0.2, hz * 0.8 ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.03, hz * 0.45 ); }`;
  mat.onBeforeCompile = function (sh) {
    const prev = THREE.Material.prototype.onBeforeCompile; if (prev) prev.call(this, sh);
    sh.uniforms.uWindT = WIND.t; sh.uniforms.uCl = WIND.cl; sh.uniforms.uPud = WIND.pud; sh.uniforms.uHaze = WIND.haze;
    let f = sh.fragmentShader.replace('void main() {', `uniform float uWindT; uniform vec4 uCl; uniform float uPud; uniform float uHaze;
float skH( vec2 i, float per ) { i.y = mod( i.y, per ); return fract( sin( dot( i, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float skN( vec2 p, float per ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( skH( i, per ), skH( i + vec2( 1, 0 ), per ), f.x ), mix( skH( i + vec2( 0, 1 ), per ), skH( i + vec2( 1, 1 ), per ), f.x ), f.y ); }
void main() {`);
    if (cloud) f = f.replace('#include <color_fragment>', CLOUD);
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (detail ? DETAIL : '') + (puddle ? PUDDLE : '') + (haze ? HAZE : ''));
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `skyfx${+cloud}${+puddle}${+haze}${+detail}`; mat.needsUpdate = true; return mat;
}
const MAT = {};
export function mats() {
  if (MAT.ready) return MAT; MAT.ready = true;
  const leafMap = (t, amp, fl, side = THREE.DoubleSide, lin = 0) => windify(new THREE.MeshLambertMaterial({ map: t, vertexColors: true, alphaTest: 0.42, side }), amp, fl, lin);
  MAT.needle = DOC ? leafMap(needleTex(3), 1, 0.5) : null; MAT.leaf = DOC ? leafMap(leafTex(5), 1, 1.4) : null; MAT.leaf2 = DOC ? leafMap(leafTex(9, 0.12), 1, 1.4) : null; MAT.tuft = DOC ? leafMap(tuftTex(7), 0.8, 0.5) : null;
  MAT.fern = DOC ? leafMap(fernTex(4), 0.6, 1.2, THREE.DoubleSide, 0.05) : null; MAT.grass = DOC ? leafMap(grassTex(6), 3.2, 1, THREE.FrontSide, 0.085) : null; MAT.bush = DOC ? leafMap(leafTex(11), 1.4, 1.2, THREE.DoubleSide, 0.03) : null;
  MAT.cover = windify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 1, 1, 0.11);
  MAT.moss = DOC ? new THREE.MeshLambertMaterial({ map: mossTex(), alphaTest: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: 0xc8d8b0 }) : null; if (MAT.moss) MAT.moss.userData.noAO = true;
  MAT.bark = pbrMaterial('bark', { uv: true, vertexColors: true, normalScale: 1.1 });
  MAT.barkW = windify(pbrMaterial('bark', { uv: true, vertexColors: true, normalScale: 1.1 }), 1, 0);   // trunks sway with their crowns
  MAT.barkDead = windify(pbrMaterial('bark', { uv: true, vertexColors: true, normalScale: 1.3 }), 1, 0);
  MAT.barkWorld = pbrMaterial('bark', { vertexColors: true, metres: 1.28, normalScale: 1.1 }); MAT.barkWorld.color.setScalar(2.6);
  MAT.terrain = skyfx(pbrMaterial('ground_d', { vertexColors: true, metres: 4.5, normalScale: 1.25 }), { puddle: true, detail: true });
  MAT.asphalt = skyfx(pbrMaterial('asphalt', { vertexColors: true, metres: 3.2, normalScale: 0.9, side: THREE.DoubleSide }), { puddle: true, haze: true }); MAT.asphalt.polygonOffset = true; MAT.asphalt.polygonOffsetFactor = -2; MAT.asphalt.polygonOffsetUnits = -2;
  MAT.track = skyfx(pbrMaterial('mud_d', { vertexColors: true, metres: 2.4, normalScale: 1.1, side: THREE.DoubleSide }), { puddle: true }); MAT.track.polygonOffset = true; MAT.track.polygonOffsetFactor = -2; MAT.track.polygonOffsetUnits = -2;
  MAT.shoulder = skyfx(pbrMaterial('ground_d', { vertexColors: true, metres: 2.56, normalScale: 1.2, side: THREE.DoubleSide }), { puddle: true }); MAT.shoulder.polygonOffset = true; MAT.shoulder.polygonOffsetFactor = -1; MAT.shoulder.polygonOffsetUnits = -1;
  MAT.rock = pbrMaterial('rock_d', { vertexColors: true, metres: 1.8, normalScale: 1.3 }); MAT.stone = pbrMaterial('stone', { vertexColors: true, metres: 2.25 }); MAT.cave = pbrMaterial('cave', { vertexColors: true, metres: 3.2, normalScale: 1.4, roughness: 0.55 });
  MAT.siding = pbrMaterial('siding_d', { vertexColors: true, metres: 2.56, normalScale: 0.9 }); MAT.shingle = pbrMaterial('shingle', { vertexColors: true, metres: 2.25 }); MAT.brick = pbrMaterial('brick', { vertexColors: true, metres: 1.6 });
  MAT.slate = pbrMaterial('slate', { vertexColors: true, metres: 2.0 }); MAT.metal = pbrMaterial('iron', { vertexColors: true, metres: 2.0 }); MAT.wood = pbrMaterial('wood', { vertexColors: true, metres: 2.4 });
  return MAT;
}
export function retexture(obj, mat) { obj.traverse(o => { if (o.isMesh && o.material === M.matLit) o.material = mat; }); return obj; }

// ---------------------------------------------------------------- forest kit
export function forestKit() {
  const m = mats(), K = { species: [], under: {} };
  const mk = (build, barkMat, leafMat) => { const one = lo => { const t = build(lo); const parts = [{ geo: t.bark, mat: barkMat }]; if (t.leaf) parts.push({ geo: t.leaf, mat: leafMat }); return parts; }; return { hi: one(false), lo: one(true) }; };
  K.species[0] = [1, 2, 3].map(i => mk(lo => spruce(100 + i * 7, i > 2, lo), m.barkW, m.needle));                       // conifers (dominant)
  K.species[1] = [1, 2].map(i => mk(lo => broadleaf(200 + i * 5, 0, lo), m.barkW, i % 2 ? m.leaf : m.leaf2));            // broadleaf
  K.species[2] = [1, 2].map(i => mk(lo => deadTree(300 + i * 3, lo), m.barkDead, null));                                // dead trees
  K.species[3] = [1].map(i => mk(lo => pine(400 + i * 11, lo), m.barkW, m.tuft));                                       // tall pines
  K.sapling = [1, 2].map(i => mk(lo => spruce(500 + i, false, true), m.barkW, m.needle));                              // young conifers: always the cheap model
  K.under.log = [1, 2].map(i => ({ geo: logGeo(60 + i), mat: m.bark })); K.under.stump = [{ geo: stumpGeo(3), mat: m.bark }];
  K.under.bush = [{ geo: bushGeo(21), mat: m.bush }]; K.under.fern = [{ geo: fernGeo(22), mat: m.fern }]; K.under.tuft = [{ geo: tuftGeo(23), mat: m.grass }];
  const FLY = [0xf2c630, 0xe8b020, 0xf5d84a], FLW = [0xf4f1e6, 0xe9e4d2, 0xfaf6ea], FLP = [0x8a5ac0, 0xb06ac8, 0xd86a9a, 0x6a7ad8];
  K.under.flowerY = [{ geo: flowerGeo(31, FLY), mat: m.cover }]; K.under.flowerW = [{ geo: flowerGeo(32, FLW), mat: m.cover }]; K.under.flowerP = [{ geo: flowerGeo(33, FLP), mat: m.cover }];
  K.under.mushroom = [{ geo: mushroomGeo(34), mat: m.cover }]; K.under.reed = [{ geo: reedGeo(35), mat: m.cover }]; K.under.rockc = [{ geo: rockClusterGeo(36), mat: m.rock }];
  K.under.branch = [{ geo: branchGeo(37), mat: m.cover }]; if (m.moss) K.under.moss = [{ geo: mossGeo(), mat: m.moss }];
  return K;
}

// ---------------------------------------------------------------- atmosphere: drifting leaves + ground mist that follow the camera; also drives the wind clock
export function atmosphere(W, scene) {
  const g = new THREE.Group(); if (!DOC) return g;
  const N = 420, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), ph = new Float32Array(N), r = rng(91);
  for (let i = 0; i < N; i++) { pos[i * 3] = (r() - 0.5) * 60; pos[i * 3 + 1] = r() * 16; pos[i * 3 + 2] = (r() - 0.5) * 60; ph[i] = r() * 6.28; const k = r(), c = k < 0.55 ? [0.45, 0.4, 0.15] : k < 0.8 ? [0.55, 0.32, 0.1] : [0.28, 0.4, 0.14]; col.set(c, i * 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const cc = cvs(32, 32), x = cc.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(16, 16, 14, 7, 0.6, 0, 6.28); x.fill();
  const leaves = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, map: tex(cc), vertexColors: true, transparent: true, alphaTest: 0.3, depthWrite: false, sizeAttenuation: true })); leaves.frustumCulled = false; g.add(leaves);
  // ground mist: soft camera-facing blobs that drift (no hard edges); only noticeable near the dread places and at night
  const bc = cvs(128, 128), bx = bc.getContext('2d'), bgd = bx.createRadialGradient(64, 64, 2, 64, 64, 64); bgd.addColorStop(0, 'rgba(255,255,255,.55)'); bgd.addColorStop(0.5, 'rgba(255,255,255,.22)'); bgd.addColorStop(1, 'rgba(255,255,255,0)'); bx.fillStyle = bgd; bx.fillRect(0, 0, 128, 128);
  const blobMat = new THREE.SpriteMaterial({ map: tex(bc), color: 0xbac6c2, transparent: true, opacity: 0, depthWrite: false, fog: false }), NB = 44, blobs = [], br = rng(55), mistG = new THREE.Group(); mistG.visible = false; g.add(mistG);
  for (let i = 0; i < NB; i++) { const sp = new THREE.Sprite(blobMat); sp.scale.set(14 + br() * 14, 3.5 + br() * 3, 1); sp.frustumCulled = false; sp.userData.noAO = true; blobs.push({ sp, x: (br() - 0.5) * 120, z: (br() - 0.5) * 120, h: 0.4 + br() * 1.8, ph: br() * 6.28 }); mistG.add(sp); }
  let last = performance.now() / 1000, first = true, first0 = true;
  leaves.onBeforeRender = (renderer, sc, camera) => {
    if (typeof window !== 'undefined' && window.__freezeFx) return;   // tests (loop seam) freeze the animated scenery
    const now = performance.now() / 1000, dt = Math.min(0.1, now - last); last = now; WIND.t.value = now; if (dt <= 0.0005 && !first) return;
    { const G0 = typeof window !== 'undefined' ? window.__game : null; if (W.ambient && G0 && G0.player) W.ambient.tick(dt, camera, G0); }
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, p = geo.attributes.position.array, wind = 0.8 + Math.sin(now * 0.3) * 0.5 + WIND.g.value.z * 2.4;
    if (first) { first = false; for (let i = 0; i < N; i++) { p[i * 3] += cx; p[i * 3 + 1] += cy - 8; p[i * 3 + 2] += cz; } }
    for (let i = 0; i < N; i++) { let x0 = p[i * 3], y0 = p[i * 3 + 1], z0 = p[i * 3 + 2]; x0 += (wind + Math.sin(now * 0.9 + ph[i]) * 0.9) * dt; z0 += Math.cos(now * 0.7 + ph[i]) * 0.6 * dt; y0 -= (0.35 + 0.25 * Math.sin(ph[i] * 3)) * dt;
      if (y0 < cy - 8) y0 += 18; if (y0 > cy + 10) y0 -= 18; if (x0 - cx > 30) x0 -= 60; if (x0 - cx < -30) x0 += 60; if (z0 - cz > 30) z0 -= 60; if (z0 - cz < -30) z0 += 60; p[i * 3] = x0; p[i * 3 + 1] = y0; p[i * 3 + 2] = z0; }
    geo.attributes.position.needsUpdate = true;
    const G = typeof window !== 'undefined' ? window.__game : null, gy = W.heightAt(cx, cz), dread = W.dread ? W.dread(cx, cz) : 0, night = G && G.isNight && G.isNight() ? 1 : 0;
    const mop = 0.004 + 0.34 * dread + 0.05 * night; mistG.visible = mop > 0.012; blobMat.opacity = mop; blobMat.color.setHex(night ? 0x6f7d8a : 0xbac6c2);
    if (mistG.visible) for (const B of blobs) { if (first0) { B.x += cx; B.z += cz; } B.x += (0.5 + Math.sin(now * 0.05 + B.ph) * 0.3) * dt; B.z += Math.cos(now * 0.04 + B.ph) * 0.25 * dt; if (B.x - cx > 60) B.x -= 120; if (B.x - cx < -60) B.x += 120; if (B.z - cz > 60) B.z -= 120; if (B.z - cz < -60) B.z += 120; B.sp.position.set(B.x, W.heightAt(B.x, B.z) + B.h, B.z); }
    first0 = false;
  };
  return g;
}

// ---------------------------------------------------------------- power lines along a polyline of road points
export function powerLines(pts, heightAt, side = 1, spacing = 46, off = 3.9, s0 = 7) {
  const poleB = [], lines = [], poles = []; let acc = s0, prev = null;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue; const nx = -(b[1] - a[1]) / L * side, nz = (b[0] - a[0]) / L * side;
    while (acc <= L) { const t = acc / L, x = a[0] + (b[0] - a[0]) * t + nx * off, z = a[1] + (b[1] - a[1]) * t + nz * off; poles.push({ x, z, y: heightAt(x, z), ax: Math.atan2(b[0] - a[0], b[1] - a[1]) }); acc += spacing; } acc -= L; }
  return poles;
}
export function buildPowerLines(poles, Builder, col) {
  const b = new Builder(), pts = [], wood = col(0x3a2f25), arm = col(0x2c241c), ins = col(0x57614f), H = 9.2;
  for (const p of poles) { b.cyl(0.11, 0.17, H, 6, p.x, p.y + H / 2, p.z, wood); b.box(2.5, 0.1, 0.1, p.x, p.y + H - 0.5, p.z, arm, 0, p.ax, 0); b.box(1.6, 0.1, 0.1, p.x, p.y + H - 1.7, p.z, arm, 0, p.ax, 0);
    for (const o of [-1.1, 0, 1.1]) b.cyl(0.04, 0.05, 0.16, 5, p.x + Math.cos(p.ax) * o, p.y + H - 0.4, p.z - Math.sin(p.ax) * o, ins); }
  for (let i = 0; i < poles.length - 1; i++) { const a = poles[i], c = poles[i + 1], d = Math.hypot(c.x - a.x, c.z - a.z); if (d > 70) continue;   // a gap in the pole list (loop seam, branch): no wire
    for (const [o, h] of [[-1.1, H - 0.35], [0, H - 0.35], [1.1, H - 0.35], [-0.5, H - 1.6]]) { const ax = a.x + Math.cos(a.ax) * o, az = a.z - Math.sin(a.ax) * o, cx = c.x + Math.cos(c.ax) * o, cz = c.z - Math.sin(c.ax) * o, seg = 9;
      for (let k = 0; k < seg; k++) { const t0 = k / seg, t1 = (k + 1) / seg, sag = t => 1.1 * 4 * t * (1 - t) * (d / 46); pts.push(ax + (cx - ax) * t0, a.y + (c.y - a.y) * t0 + h - sag(t0), az + (cz - az) * t0, ax + (cx - ax) * t1, a.y + (c.y - a.y) * t1 + h - sag(t1), az + (cz - az) * t1); } } }
  const g = new THREE.Group(); g.add(b.mesh()); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const ls = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x15171a })); ls.frustumCulled = false; g.add(ls); return g;
}

// ---------------------------------------------------------------- building dressing
export { pbrMaterial };
const roofMats = new Map();
export function roofMat(kind, colorHex) {   // a tinted PBR roof (box-mapped, no vertex colours): shingles, slate or sheet metal by building kind
  const set = kind === 'church' || kind === 'mansion' ? 'slate' : kind === 'barn' || kind === 'station' ? 'iron' : 'shingle', key = set + colorHex; let m = roofMats.get(key);
  if (!m) { m = pbrMaterial(set, { metres: set === 'iron' ? 2.4 : 2.25, tint: set === 'iron' ? 0x9a8f86 : set === 'slate' ? 0xb4b8c0 : colorHex }); if (set === 'shingle') m.color.setHex(colorHex).multiplyScalar(2.2); roofMats.set(key, m); }
  return m;
}
export function board(text, w, h, o = {}) {   // a sign board: dark frame + printed face (faces +z)
  const g = new THREE.Group(), back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.1), new THREE.MeshLambertMaterial({ color: o.frame || 0x2a241e })), face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: signTexture(text, { w: 512, h: Math.round(512 * h / w), bg: o.bg, fg: o.fg, cross: o.cross, border: o.border }) }));
  face.position.z = 0.056; g.add(back, face); return g;
}
// yard props for a house in local building coordinates (+z = front): mailbox at the road, woodpile at the side, porch chair, flower pots
export function yardProps(kind, hw, hd, door, rd, rr) {
  const b = new M.Builder(), wood = M.col(0x5a4630), dark = M.col(0x2c2f33), pale = M.col(0xd9d2bc);
  if (kind === 'house' || kind === 'mansion' || kind === 'clinic') {
    let z = hd + 3; const x = hw * 0.55 * (rr() < 0.5 ? -1 : 1); while (z < hd + 26 && rd(x, z) > 3.4) z += 0.5;
    if (z < hd + 26) { b.box(0.1, 1.15, 0.1, x, 0.57, z - 1.0, wood); b.box(0.22, 0.24, 0.48, x, 1.25, z - 1.0, M.col(0x3a4a56)); b.box(0.02, 0.2, 0.08, x + 0.13, 1.37, z - 0.85, M.col(0xb03a30)); }
    if (kind === 'house') { const wx = hw + 1.0 * (rr() < 0.5 ? 1 : -1.0), sg = wx > 0 ? 1 : -1, wz = -hd * 0.3; for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) b.cyl(0.13, 0.13, 1.5, 6, sg * (hw + 0.9 + i * 0.26), 0.16 + i * 0.25, wz + (j - (3 - i) / 2) * 0.28, M.col(i % 2 ? 0x7a5a3a : 0x6a4c2e), 0, 0, 0);   // woodpile, logs standing along the wall
      b.cyl(0.35, 0.3, 0.6, 8, -sg * (door / 2 + 2.5), 0.3, hd + 1.0, dark); }
    // porch: two flower pots and a chair
    b.cyl(0.18, 0.14, 0.28, 8, door / 2 + 1.05, 0.2, hd + 0.8, M.col(0x9a4a30)); b.ball(0.22, door / 2 + 1.05, 0.52, hd + 0.8, M.col(0x4a7a3a), 1, 0.8, 1, 6); b.cyl(0.18, 0.14, 0.28, 8, -door / 2 - 1.05, 0.2, hd + 0.8, M.col(0x9a4a30)); b.ball(0.22, -door / 2 - 1.05, 0.52, hd + 0.8, M.col(0xc8b040), 1, 0.8, 1, 6);
    b.box(0.55, 0.06, 0.5, -door / 2 - 1.9, 0.45, hd + 1.0, wood); b.box(0.55, 0.55, 0.06, -door / 2 - 1.9, 0.75, hd + 0.76, wood); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.05, 0.42, 0.05, -door / 2 - 1.9 + sx * 0.24, 0.21, hd + 1.0 + sz * 0.21, wood);
  }
  if (kind === 'diner' || kind === 'station' || kind === 'clinic' || kind === 'church') { for (const sx of [-1, 1]) { const x = sx * (door / 2 + 2.8); b.box(1.4, 0.07, 0.42, x, 0.5, hd + 1.4, wood); b.box(1.4, 0.34, 0.06, x, 0.78, hd + 1.2, wood); b.box(0.07, 0.5, 0.36, x - 0.62, 0.25, hd + 1.4, dark); b.box(0.07, 0.5, 0.36, x + 0.62, 0.25, hd + 1.4, dark); } b.cyl(0.4, 0.34, 0.85, 8, hw - 1.2, 0.42, hd + 0.9, M.col(0x3d4a3a)); }
  return b;
}

// W5 village detail for a building in local coordinates (+z = front): picket fence with gate, vegetable patch, laundry line, firewood stack, rain barrel, bike, and a hanging lantern (returned
// separately so the caller can make its glass glow at dusk). Everything stays off the road (rd = distance to the nearest road), nothing blocks the door or paths. `vr` = seeded random.
export function villageDetail(kind, hw, hd, door, rd, vr) {
  const b = new M.Builder(), lantern = [], pale = M.col(0xd9d4c4), wood = M.col(0x5a4630), dark = M.col(0x2c2f33), free = (x, z, m = 0) => rd(x, z) > 4.2 + m;
  if (kind === 'house') {
    const fz = hd + 6.2, fx = hw + 1.6, picket = (x, z, rot = 0) => { if (free(x, z, 0.6)) b.box(0.085, 0.85 + (hash2(Math.round(x * 4), Math.round(z * 4), 5) - 0.5) * 0.08, 0.02, x, 0.46, z, pale, 0, rot, 0); };
    const run = (x0, z0, x1, z1, rot) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.27); for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (Math.abs(x) < 0.9 && Math.abs(z - fz) < 0.2) continue; picket(x, z, rot); }
      const nr = Math.max(1, Math.round(L / 2.4)); for (let i = 0; i <= nr; i++) { const t = i / nr, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (free(x, z, 0.6) && !(Math.abs(x) < 1.2 && Math.abs(z - fz) < 0.3)) b.box(0.1, 1.05, 0.1, x, 0.52, z, pale); }
      for (const hy of [0.32, 0.68]) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (free(mx, mz, 0.6)) b.box(rot ? 0.04 : L, 0.05, rot ? L : 0.04, mx, hy, mz, pale); } };
    run(-fx, fz, fx, fz, 0); run(-fx, hd + 1.2, -fx, fz, 1.5708); run(fx, hd + 1.2, fx, fz, 1.5708);
    for (const sx of [-1, 1]) { b.box(0.05, 0.9, 0.05, sx * 0.9, 0.5, fz, pale); }
    // vegetable patch + flowerbed along the fence
    const vs = vr() < 0.5 ? -1 : 1, vx = vs * (hw * 0.45 + 1.4), vz = hd + 3.6;
    if (free(vx, vz, 1)) { for (let k = 0; k < 4; k++) { b.box(0.7, 0.14, 2.6, vx + (k - 1.5) * 0.9, 0.07, vz, M.col(0x3a2c20)); for (let j = 0; j < 4; j++) b.ball(0.15, vx + (k - 1.5) * 0.9, 0.2, vz + (j - 1.5) * 0.6, k % 2 ? M.col(0x6a9a3a) : M.col(0x4a7a30), 1, 0.8, 1, 5); } }
    for (let k = -4; k <= 4; k++) { const x = k * 1.15, z = fz - 0.45; if (Math.abs(x) > 1.3 && free(x, z, 0.8)) b.ball(0.13, x, 0.16, z, M.col([0xd44a5a, 0xe8c030, 0xe8e0e0, 0x9a5ad0][Math.abs(k) % 4]), 1, 0.8, 1, 5); }
    // laundry line on the side yard
    const ls = -vs, lx = ls * (hw + 3.6), z0 = -hd * 0.1;
    if (free(lx, z0 - 2.4, 1) && free(lx, z0 + 2.4, 1)) { for (const dz of [-2.4, 2.4]) b.box(0.07, 2.1, 0.07, lx, 1.05, z0 + dz, wood); b.box(0.015, 0.015, 4.8, lx, 2.0, z0, M.col(0xd8d4c8));
      const cl = [0xe8e4d6, 0x6a8aa8, 0xb85a4a, 0xd8c070, 0x8aa070, 0xf0ecd8]; for (let k = 0; k < 6; k++) b.box(0.03, 0.55 + vr() * 0.2, 0.42, lx, 1.68, z0 - 2.0 + k * 0.78, M.col(cl[(k + Math.floor(vr() * 3)) % 6]), 0, 0, 0.05 * (vr() - 0.5)); }
    // firewood stack under a lean-to at the back
    { const sx = vr() < 0.5 ? -1 : 1, x0 = sx * hw * 0.4, z0 = -hd - 0.9; for (let row = 0; row < 4; row++) for (let k = 0; k < 8 - row; k++) b.cyl(0.085, 0.085, 0.9, 6, x0 - 1.4 + k * 0.2 + row * 0.1, 0.1 + row * 0.17, z0, M.col(k % 3 ? 0x6e5236 : 0x7a5c3c), 1.5708, 0, 1.5708);
      b.box(1.2, 0.04, 1.2, x0, 0.9, z0, wood, 0, 0, 0.12); for (const dx of [-0.8, 0.8]) b.box(0.07, 0.9, 0.07, x0 + dx - 0.2, 0.45, z0, wood); }
    // rain barrel with downpipe at the front corner
    { const bx = hw - 0.9, bz = hd + 0.55; b.cyl(0.36, 0.32, 0.9, 10, bx, 0.45, bz, M.col(0x3a5a6a)); for (const hy of [0.18, 0.7]) b.cyl(0.375, 0.375, 0.04, 10, bx, hy, bz, M.col(0x2a2c30)); b.cyl(0.3, 0.3, 0.02, 10, bx, 0.9, bz, M.col(0x1a2a34)); b.cyl(0.03, 0.03, 2.4, 5, bx, 1.75, hd + 0.22, M.col(0x6a6e70)); b.box(0.1, 0.1, 0.25, bx, 0.92, bz - 0.2, M.col(0x6a6e70)); }
    // a bike leaning on the front wall
    if (vr() < 0.55) { const bx = -hw + 2.4, bz = hd + 0.55, bc = M.col([0x9a2f2f, 0x2f5a8a, 0x3a6a4a][Math.floor(vr() * 3)]); for (const dx of [-0.5, 0.5]) b.add(new THREE.TorusGeometry(0.33, 0.025, 4, 12), M.col(0x1c1c1e), bx + dx, 0.36, bz, 0, 0, 0);
      b.box(0.9, 0.035, 0.035, bx, 0.62, bz, bc, 0, 0, 0.1); b.box(0.04, 0.55, 0.035, bx - 0.15, 0.62, bz, bc, 0, 0, -0.35); b.box(0.035, 0.4, 0.035, bx + 0.45, 0.58, bz, bc); b.box(0.035, 0.035, 0.4, bx + 0.45, 0.82, bz, bc); b.box(0.2, 0.035, 0.09, bx - 0.4, 0.78, bz, M.col(0x1c1c1e)); }
  }
  if (['house', 'diner', 'clinic', 'cabin', 'station', 'church'].includes(kind)) {   // hanging lantern (porch roof) or a wall bracket; the glass is added by the caller
    const porch = ['house', 'clinic', 'diner', 'cabin'].includes(kind), lx = porch ? door / 2 + 1.1 : -(door / 2 + 1.2), lz = porch ? hd + 1.5 : hd + 0.5, ly = porch ? 2.34 : 2.3;
    if (porch) b.cyl(0.008, 0.008, 0.32, 3, lx, ly + 0.3, lz, dark); else { b.box(0.05, 0.05, 0.4, lx, ly + 0.2, hd + 0.3, dark); b.box(0.05, 0.3, 0.05, lx, ly + 0.08, lz, dark); }
    b.cone(0.11, 0.1, 6, lx, ly + 0.2, lz, dark); b.cyl(0.09, 0.09, 0.025, 6, lx, ly - 0.15, lz, dark); for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.012, 0.32, 0.012, lx + dx * 0.075, ly + 0.02, lz + dz * 0.075, dark);
    lantern.push([lx, ly + 0.02, lz]);
  }
  return { b, lantern };
}

// soft round glow sprite texture (shared)
let glowT = null;
export function glowTex() { if (!glowT) { const c = cvs(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); glowT = tex(c); } return glowT; }
// lantern glass + glow, shared materials (the ambient tick sets their colour/opacity from the time of day)
let LK = null;
export function lanternKit() { if (LK || !DOC) return LK; LK = { glass: new THREE.MeshBasicMaterial({ color: 0x4a3f30 }), glow: new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb860, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), geo: new THREE.SphereGeometry(0.075, 6, 5) }; return LK; }
export function lantern(at) { const k = lanternKit(), g = new THREE.Group(); if (!k) return g; const m = new THREE.Mesh(k.geo, k.glass); m.scale.set(1, 1.5, 1); const sp = new THREE.Sprite(k.glow); sp.scale.set(1.3, 1.3, 1); sp.userData.noAO = true; g.add(m, sp); g.position.set(...at); return g; }

// ---- W6 road detail: warning signs, skid-mark decals
const SIGNS = {};
export function roadSignMat(type) {
  if (!DOC) return null; if (SIGNS[type]) return SIGNS[type];
  const c = cvs(128, 128), x = c.getContext('2d'); x.lineJoin = 'round';
  const diamond = bg => { x.fillStyle = '#111'; x.beginPath(); x.moveTo(64, 2); x.lineTo(126, 64); x.lineTo(64, 126); x.lineTo(2, 64); x.closePath(); x.fill(); x.fillStyle = bg; x.beginPath(); x.moveTo(64, 9); x.lineTo(119, 64); x.lineTo(64, 119); x.lineTo(9, 64); x.closePath(); x.fill(); };
  x.fillStyle = '#111';
  if (type === 'deer') { diamond('#e9bf1e'); x.fillStyle = '#111'; x.beginPath(); x.ellipse(62, 70, 22, 11, 0, 0, 6.283); x.fill(); x.fillRect(80, 48, 7, 26); x.beginPath(); x.ellipse(88, 46, 8, 5, -0.3, 0, 6.283); x.fill(); for (const lx of [44, 50, 72, 78]) x.fillRect(lx, 74, 4, 24); x.strokeStyle = '#111'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(86, 41); x.lineTo(84, 28); x.lineTo(78, 22); x.moveTo(84, 30); x.lineTo(90, 22); x.moveTo(90, 40); x.lineTo(96, 30); x.stroke(); }
  else if (type === 'curve') { diamond('#e9bf1e'); x.strokeStyle = '#111'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(50, 98); x.quadraticCurveTo(52, 62, 84, 44); x.stroke(); x.beginPath(); x.moveTo(98, 36); x.lineTo(74, 40); x.lineTo(86, 62); x.closePath(); x.fillStyle = '#111'; x.fill(); }
  else if (type === 'speed') { x.fillStyle = '#eee'; x.fillRect(14, 6, 100, 116); x.strokeStyle = '#111'; x.lineWidth = 5; x.strokeRect(17, 9, 94, 110); x.fillStyle = '#111'; x.font = 'bold 17px Arial'; x.textAlign = 'center'; x.fillText('SPEED', 64, 36); x.fillText('LIMIT', 64, 56); x.font = 'bold 44px Arial'; x.fillText('35', 64, 104); }
  else { x.fillStyle = '#1d5a36'; x.fillRect(4, 24, 120, 80); x.strokeStyle = '#eee'; x.lineWidth = 3; x.strokeRect(8, 28, 112, 72); x.fillStyle = '#eee'; x.font = 'bold 16px Arial'; x.textAlign = 'center'; x.fillText('NEXT SERVICES', 64, 56); x.font = 'bold 28px Arial'; x.fillText('60 MI', 64, 88); }
  const t = tex(c); return (SIGNS[type] = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0x222218, emissiveMap: t }));
}
let skidM = null;
export function skidMat() {   // alpha-faded rubber streaks
  if (!DOC) return null; if (skidM) return skidM; const c = cvs(32, 256), x = c.getContext('2d'), r = rng(19), img = x.createImageData(32, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 32; i++) { const t = j / 255, fade = smoothstep(0, 0.12, t) * (1 - smoothstep(0.55, 1, t) * 0.55) * (1 - smoothstep(0.93, 1, t)), edge = smoothstep(0, 5, i) * smoothstep(0, 5, 31 - i), a = fade * edge * (0.55 + 0.45 * r()) * (j % 29 < 3 ? 0.7 : 1), k = (j * 32 + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 10; img.data[k + 3] = a * 255; }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  skidM = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, opacity: 0.8, fog: true }); return skidM;
}
// two parallel skid strips following path points a..b (each [x,z]); `lane` = offset from the centre line, `hf` = height lookup
export function skidGeo(pts, i0, i1, lane, hf) {
  const pos = [], uv = [], idx = [], offs = [lane - 0.8, lane + 0.8]; const len = Math.max(1, i1 - i0);
  for (let i = i0; i <= i1; i++) { const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], pr = pts[Math.max(i - 1, 0)], dx = q[0] - pr[0], dz = q[1] - pr[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, v = (i - i0) / len;
    for (const o of offs) for (const w of [-0.11, 0.11]) { const x = p[0] + nx * (o + w), z = p[1] + nz * (o + w); pos.push(x, hf(x, z) + 0.26, z); uv.push(w < 0 ? 0 : 1, v); } }
  // each strip is 4 verts per row: (strip0 left,right, strip1 left,right); rows are 8 verts apart -> triangles above join row i to row i+1 per strip (offsets 0 and 2)
  for (let r = 0; r < i1 - i0; r++) for (const so of [0, 2]) { const a = r * 4 + so, b = a + 4; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

// ---------------------------------------------------------------- landmarks
// the bottle tree: a gnarled bare tree hung with ~110 glass bottles on strings that sway and clink
export function bottleTree() {
  const g = new THREE.Group(), r = rng(11), m = mats(), bark = new GB(), H = 8.2, barkC = C(0.07, 0.18, 0.3), limbs = [];
  const pts = []; for (let k = 0; k <= 9; k++) { const t = k / 9, y = t * H, tw = Math.sin(t * 5.2) * 0.35 * t; pts.push([Math.cos(t * 3) * tw, y, Math.sin(t * 3) * tw, 0.62 * (1 - t) ** 0.9 + 0.1]); }
  bark.tube(pts, 9, barkC, 3, 1.6);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + r() * 0.4, y0 = 3.4 + r() * 3.6, b = pts[Math.min(9, Math.floor(y0 / H * 9))], L = 3.2 + r() * 2.6, up = 0.35 + r() * 0.5, e = [b[0] + Math.cos(a) * L, y0 + L * up, b[2] + Math.sin(a) * L], mid = [b[0] + Math.cos(a) * L * 0.55, y0 + L * up * 0.35 + 0.3, b[2] + Math.sin(a) * L * 0.55];
    bark.tube([[b[0], y0, b[2], 0.2], [mid[0], mid[1], mid[2], 0.12], [e[0], e[1], e[2], 0.04]], 6, barkC, 1, 1.2, false); limbs.push({ b, mid, e });
    for (let j = 0; j < 2; j++) { const a2 = a + (j ? 0.6 : -0.6), e2 = [mid[0] + Math.cos(a2) * L * 0.45, mid[1] + L * 0.25, mid[2] + Math.sin(a2) * L * 0.45]; bark.tube([[mid[0], mid[1], mid[2], 0.07], [e2[0], e2[1], e2[2], 0.02]], 4, barkC, 1, 1, false); limbs.push({ b: mid, mid: mid, e: e2 }); } }
  const bm = new THREE.Mesh(bark.geo(), m.bark); g.add(bm);
  // bottles: one instanced bottle (body + neck + string), 120 of them, hung from points along the limbs
  const bb = new M.Builder(); bb.cyl(0.07, 0.075, 0.24, 8, 0, -0.17, 0, [1, 1, 1]); bb.cyl(0.03, 0.045, 0.14, 8, 0, -0.01, 0, [1, 1, 1]); bb.cyl(0.032, 0.032, 0.025, 8, 0, 0.07, 0, [0.9, 0.9, 0.9]);
  const bg = bb.geometry(), N = 120, bot = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.8, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.6 }), N), hang = [], cols = [0x2f8a5a, 0x2f6aa8, 0x8a5a2a, 0xb8c8c0, 0x6a3a8a, 0x2a7a8a, 0x9a8a3a];
  const lp = [];
  for (let i = 0; i < N; i++) { const L = limbs[Math.floor(r() * limbs.length)], t = 0.25 + r() * 0.75, x = lerp(lerp(L.b[0], L.mid[0], Math.min(1, t * 2)), L.e[0], Math.max(0, t * 2 - 1)), yv = lerp(lerp(L.b[1], L.mid[1], Math.min(1, t * 2)), L.e[1], Math.max(0, t * 2 - 1)), z = lerp(lerp(L.b[2], L.mid[2], Math.min(1, t * 2)), L.e[2], Math.max(0, t * 2 - 1)), len = 0.5 + r() * 1.5;
    hang.push({ x, y: yv - 0.1, z, len, ph: r() * 6.28, amp: 0.05 + r() * 0.07 }); bot.setColorAt(i, new THREE.Color(cols[i % cols.length])); lp.push(x, yv - 0.1, z, x, yv - 0.1 - len, z); }
  bot.frustumCulled = false; bot.userData.noAO = true; g.add(bot);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); const strings = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0xcfc8b0 })); strings.frustumCulled = false; g.add(strings);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  // W7: glints: a few bottles catch the sun (or the moon) in turn, with a tiny star flash
  const glints = []; if (DOC) for (let k = 0; k < 12; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xfff6dc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.userData.noAO = true; sp.userData.bi = Math.floor(r() * N); sp.userData.ph = r() * 6.283; sp.userData.sp = 0.5 + r() * 0.9; g.add(sp); glints.push(sp); }
  bot.onBeforeRender = () => { const t = performance.now() / 1000, p = sg.attributes.position.array;
    for (const sp of glints) { const u = sp.userData, ph = t * u.sp + u.ph, k = Math.max(0, Math.sin(ph)); if (k < 0.02 && Math.sin(ph - 0.3) <= 0) u.bi = (u.bi * 7 + 13) % N; const bx = p[u.bi * 6 + 3], by = p[u.bi * 6 + 4], bz = p[u.bi * 6 + 5]; sp.position.set(bx, by - 0.12, bz); const f = Math.pow(k, 14); sp.scale.setScalar(0.15 + f * 0.75); sp.material.opacity = f * (typeof window !== 'undefined' && window.__game && window.__game.f > 0.5 ? 0.95 : 0.55); }
    for (let i = 0; i < N; i++) { const h = hang[i], sw = Math.sin(t * 1.3 + h.ph) * h.amp + Math.sin(t * 3.7 + h.ph * 2) * h.amp * 0.3, sw2 = Math.cos(t * 1.1 + h.ph) * h.amp * 0.8; e.set(sw2, 0, sw); q.setFromEuler(e);
      const ex = h.x + Math.sin(sw) * h.len, ey = h.y - Math.cos(sw) * h.len, ez = h.z + Math.sin(sw2) * h.len; m4.compose(v.set(ex, ey, ez), q, one); bot.setMatrixAt(i, m4); p[i * 6 + 3] = ex; p[i * 6 + 4] = ey + 0.09; p[i * 6 + 5] = ez; }
    bot.instanceMatrix.needsUpdate = true; sg.attributes.position.needsUpdate = true; };
  // roots + a few bottles standing neck-down in the ground, a stool for the violin
  const gb = new M.Builder(); for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = 1.2 + r() * 2.6; gb.cyl(0.06, 0.075, 0.24, 7, Math.cos(a) * d, 0.1, Math.sin(a) * d, M.col(cols[i % cols.length]), 0.25 * (r() - 0.5), 0, 0.25 * (r() - 0.5)); }
  gb.cyl(0.25, 0.22, 0.45, 8, 2.2, 0.22, 1.2, M.col(0x5a4630)); const gm = gb.mesh(); g.add(gm);
  return g;
}
// cave mouth: a ring of mossy boulders forming an arch around a black opening (opening faces +z, centred at x=0)
export function caveMouth() {
  const g = new THREE.Group(), r = rng(5), m = mats(), b = new M.Builder();
  for (let i = 0; i < 20; i++) { const t = i / 19, a = Math.PI * t, x = Math.cos(a) * 3.6 * (1 + 0.15 * Math.sin(i * 2)), y = Math.sin(a) * 3.3 + 0.2, s = 1.0 + r() * 1.2 + (t > 0.3 && t < 0.7 ? 0.6 : 0); b.add(new THREE.IcosahedronGeometry(s, 1), M.col(r() < 0.35 ? 0x56624a : 0x6a6a64), x, y, -0.3 + r() * 0.9, r() * 3, r() * 3, r() * 3, 1, 0.8 + r() * 0.3, 1); }
  for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = 3 + r() * 3.2; b.add(new THREE.IcosahedronGeometry(1.3 + r() * 1.7, 1), M.col(r() < 0.4 ? 0x56624a : 0x5e5e58), Math.cos(a) * d, 1.0 + r() * 2.6, -2.2 - Math.abs(Math.sin(a)) * 3 + r(), r() * 3, r() * 3, r() * 3, 1, 0.85, 1); }
  for (let i = 0; i < 6; i++) b.box(0.08, 1.2 + r() * 1.4, 0.08, -2 + i * 0.8 + r() * 0.3, 3.2 - 0.6, 1.0, M.col(0x3a2c20), 0, 0, (r() - 0.5) * 0.3);   // hanging roots at the lip
  g.add(new THREE.Mesh(b.geometry(), m.rock));
  const dark = new THREE.Mesh(new THREE.CircleGeometry(2.2, 18), new THREE.MeshBasicMaterial({ color: 0x020202 })); dark.position.set(0, 1.9, 1.2); dark.scale.set(1, 1.05, 1); g.add(dark);
  return g;
}
// the fallen tree across the road: bark trunk, root ball with soil, broken branches with needle cards
export function fallenTree(len = 16) {
  const g = new THREE.Group(), r = rng(7), m = mats(), bark = new GB(), leaf = new GB(), soil = new M.Builder(), bc = C(0.07, 0.25, 0.28);
  const tp = []; for (let k = 0; k <= 8; k++) { const t = k / 8, x = -len / 2 + t * len; tp.push([x, 1.0 + Math.sin(t * 3) * 0.12, Math.sin(t * 2) * 0.3, 1.2 * (1 - t) + 0.45 * t]); }
  // the trunk lies with its root end at +x: radius is largest there
  const tp2 = tp.map((p, i) => [p[0], p[1], p[2], 0.45 + 0.75 * (i / 8)]); bark.tube(tp2, 10, bc, 3, 1.8);
  for (let i = 0; i < 14; i++) { const a = r() * 6.283, L = 1.6 + r() * 2.4, b0 = [len / 2 - 0.3, 1.0 + (r() - 0.5) * 1.0, (r() - 0.5) * 1.2], e = [b0[0] + 1.0 + r() * 1.4, 0.5 + Math.abs(Math.sin(a)) * L * 0.6, b0[2] + Math.cos(a) * L]; bark.tube([[b0[0], b0[1], b0[2], 0.24], [(b0[0] + e[0]) / 2, (b0[1] + e[1]) / 2, (b0[2] + e[2]) / 2, 0.14], [e[0], e[1], e[2], 0.04]], 6, bc, 1, 1.2, false); }
  soil.add(new THREE.IcosahedronGeometry(1.8, 1), M.col(0x3a2c20), len / 2 + 0.6, 0.9, 0, 0, 0, 0, 0.7, 1.1, 1.5); for (let i = 0; i < 8; i++) soil.add(new THREE.IcosahedronGeometry(0.4 + r() * 0.5, 0), M.col(0x5a5a54), len / 2 + 0.2 + r() * 2, 0.2, (r() - 0.5) * 4, r(), r(), r());
  for (let i = 0; i < 12; i++) { const x = -len / 2 + r() * len * 0.55, a = r() < 0.5 ? 1 : -1, L = 1.8 + r() * 2.2, p0 = V(x, 1.2 + r() * 0.3, a * 0.5), up = r() * 0.5;   // branches with needles along the crown end
    bark.tube([[x, 1.2, a * 0.4, 0.09], [x + 0.3, 1.5 + up, a * (0.4 + L * 0.5), 0.05], [x + 0.6, 1.7 + up, a * (0.4 + L), 0.02]], 5, bc, 1, 1, false);
    for (let j = 0; j < 4; j++) leaf.card(V(x + 0.1 * j, 1.35 + up * 0.8, a * (0.6 + L * 0.2 * j)), V(r() - 0.5, 0.2, a).normalize(), 1.6 + r(), 1.2, 0.5, C(0.3, 0.4, 0.26 + r() * 0.06)); }
  g.add(new THREE.Mesh(bark.geo(), m.bark), new THREE.Mesh(leaf.geo(), m.needle), new THREE.Mesh(soil.geometry(), m.rock)); return g;
}
// torch flame: two additive billboards that flicker
let flameTex = null;
export function flame() {
  if (!DOC) return new THREE.Group();
  if (!flameTex) { const c = cvs(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 40, 2, 32, 36, 28); gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.35, 'rgba(255,160,50,.85)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = gr; x.beginPath(); x.moveTo(32, 2); x.quadraticCurveTo(58, 34, 32, 62); x.quadraticCurveTo(6, 34, 32, 2); x.fill(); flameTex = tex(c); }
  const g = new THREE.Group(), mk = s => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sp.scale.set(s, s * 1.4, 1); g.add(sp); return sp; }, a = mk(0.5), b = mk(0.32); a.position.y = 0.2; b.position.y = 0.16;
  const ph = Math.random() * 10; a.onBeforeRender = () => { const t = performance.now() / 1000 + ph, f = 1 + Math.sin(t * 17) * 0.12 + Math.sin(t * 9.3) * 0.1; a.scale.set(0.5 * f, 0.7 * f, 1); b.scale.set(0.3 * (2 - f), 0.46 * f, 1); }; return g;
}
// falling drops for caves: lives inside a group, follows the camera, only shows when the camera is underground
export function drips(T) {
  const N = 60, pos = new Float32Array(N * 3), r = rng(41), geo = new THREE.BufferGeometry(); for (let i = 0; i < N; i++) { pos[i * 3] = (r() - 0.5) * 16; pos[i * 3 + 1] = -1000; pos[i * 3 + 2] = (r() - 0.5) * 16; } geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9ab8c8, size: 0.05, transparent: true, opacity: 0.8, depthWrite: false })); pts.frustumCulled = false; let first = true, last = performance.now() / 1000;
  pts.onBeforeRender = (rd, sc, cam) => { const now = performance.now() / 1000, dt = Math.min(0.1, now - last); last = now; if (dt <= 0.0005 && !first) return; pts.visible = true; if (cam.position.x < 39000) { return; } const a = geo.attributes.position.array, cx = cam.position.x, cz = cam.position.z;
    for (let i = 0; i < N; i++) { if (first) { a[i * 3] += cx; a[i * 3 + 2] += cz; a[i * 3 + 1] = r() * 4; } a[i * 3 + 1] -= (5 + (i % 5)) * dt; if (a[i * 3 + 1] < 0.02) { a[i * 3] = cx + (r() - 0.5) * 16; a[i * 3 + 2] = cz + (r() - 0.5) * 16; a[i * 3 + 1] = 3.9; } if (Math.abs(a[i * 3] - cx) > 12 || Math.abs(a[i * 3 + 2] - cz) > 12) { a[i * 3] = cx + (r() - 0.5) * 16; a[i * 3 + 2] = cz + (r() - 0.5) * 16; } }
    first = false; geo.attributes.position.needsUpdate = true; }; return pts;
}
