// World II site builders (used by w2_land.js cells): rock outcrops, abandoned camps, wrecks, a plane wreck, victims' graves, carved marks, farmland
// (crop rows, fences, hay, scarecrow, windmill, well, barn yard), bridges and fords, ponds / hills / mesas / waterfall. Everything is built from a
// seeded stream r() and the folded coordinates, merged into few meshes.
import * as THREE from 'three';
import * as S from './scenery.js';
import { Builder, col, propMat, propMatDouble, labelTex, signPlane, instanced, cvs, ctex, tierN, reduced, frozen, DOC, hash2, fbm, smoothstep, lerp, clamp, G } from './w2_util.js';
import { FC, pondOf } from './w2_terrain.js';

export const FIXED = [
  { type: 'farm', x: 205, z: -42, windmill: true, well: true, big: true }, { type: 'barnyard', x: -560, z: 390 },
  { type: 'camp', x: -250, z: -150 }, { type: 'wreck', x: 270, z: 225 }, { type: 'victim', x: -205, z: -215 }, { type: 'carved', x: 170, z: -252 }, { type: 'plane', x: 300, z: 118 },
];
const pick = (r, a) => a[Math.floor(r() * a.length)];
const say = t => G().say('narrator', t);
const WORDS = ['DAY 41', 'GO BACK', 'DO NOT ANSWER', 'NO ONE LEAVES', 'THEY KNOW YOUR NAME', 'SLEEP BEHIND THE LIGHT', 'WE WERE HERE', 'THE ROAD LOOPS'];
const loot = ['Canned food', 'Matches', 'Batteries', 'Notebook page', 'Rope', 'Candle', 'Bandages', 'Old photograph'];
function sitePoi(C, key, x, z, label, desc, lootOk = true, r = 3.4) { // one interactable per site; the first search may turn up an item
  const g = G(); C.it({ id: 'w2:site:' + key, kind: 'w2', x, z, r, label, onUse() { const f = 'w2s_' + key; say(desc); if (lootOk && !g.flags[f]) { g.flags[f] = true; const q = hash2(Math.round(x), Math.round(z), 3); if (q < 0.7) { const it = loot[Math.floor(hash2(Math.round(x), Math.round(z), 8) * loot.length)]; g.items.push(it); say(`Among the remains you find: ${it}.`); } else say('Nothing useful is left. Whoever was here took everything that mattered.'); } } });
}
const carvedTex = (() => { const cache = {}; return k => cache[k] || (cache[k] = (() => { const c = cvs(128, 128), x = c.getContext('2d'); x.fillStyle = '#5a4a3a'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${40 + (i * 7) % 40},${30 + (i * 5) % 30},20,.25)`; x.fillRect((i * 37) % 128, 0, 2 + i % 3, 128); }
  x.strokeStyle = '#1c130c'; x.fillStyle = '#1c130c'; x.lineWidth = 4; x.lineCap = 'round'; const m = k % 5;
  if (m === 0) { for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(30 + (i % 3) * 34, 34 + Math.floor(i / 3) * 34, 9, 0, 6.3); x.stroke(); } }
  else if (m === 1) { x.beginPath(); x.arc(64, 64, 40, 0, 6.3); x.stroke(); x.beginPath(); x.arc(64, 64, 22, 0, 6.3); x.stroke(); for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(64 + Math.cos(i * 0.785) * 44, 64 + Math.sin(i * 0.785) * 44); x.lineTo(64 + Math.cos(i * 0.785) * 58, 64 + Math.sin(i * 0.785) * 58); x.stroke(); } }
  else if (m === 2) { for (let r0 = 0; r0 < 4; r0++) for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(18 + i * 22, 20 + r0 * 26); x.lineTo(18 + i * 22, 40 + r0 * 26); x.stroke(); } x.beginPath(); x.moveTo(10, 100); x.lineTo(110, 22); x.stroke(); }
  else { x.font = 'bold 22px monospace'; x.textAlign = 'center'; const w = WORDS[(k * 3) % WORDS.length].split(' '); w.forEach((s, i) => x.fillText(s, 64, 48 + i * 30 - (w.length - 1) * 12)); x.beginPath(); x.moveTo(20, 112); x.lineTo(108, 112); x.stroke(); }
  return ctex(c); })()); })();

// ---------- rocks ----------
export function rocks(C, x, z, r, slope) {
  const b = new Builder(), n = 3 + Math.floor(r() * 4), cols = [0x6b6a64, 0x5a5a56, 0x77756c, 0x4f5048], y0 = C.hh(x, z);
  for (let i = 0; i < n; i++) { const a = r() * 6.28, d = i ? 1 + r() * 3.2 : 0, s = (i ? 0.5 + r() * 0.9 : 1.1 + r() * 1.0), px = Math.cos(a) * d, pz = Math.sin(a) * d, py = C.hh(x + px, z + pz) - y0;
    b.ball(1, px, py + s * 0.45 - 0.1, pz, col(cols[Math.floor(r() * cols.length)]), s * (1 + r() * 0.5), s * (0.65 + r() * 0.4), s * (0.9 + r() * 0.5), 6); b.ball(0.8, px, py + s * 0.8, pz, col(0x4a6a3a), s * 0.9, s * 0.18, s * 0.8, 5);
    C.circle(x + px, z + pz, Math.max(0.5, s * 0.95)); }
  C.add(b, x, z, r() * 6.28, y0);
}

// ---------- sites ----------
function tent(b, x, z, a, col1, collapsed) {
  if (!collapsed) { b.cone(1.7, 1.5, 4, x, 0.75, z, col(col1), 0, a + Math.PI / 4, 0); b.box(0.6, 0.9, 0.05, x + Math.sin(a) * 1.15, 0.45, z + Math.cos(a) * 1.15, col(0x1c1c1c), 0, a, 0); return; }
  b.box(2.2, 0.06, 1.7, x, 0.42, z, col(col1), 0, a, 0.4); b.box(2.2, 0.06, 1.7, x, 0.38, z + 0.3, col(col1), 0.2, a, -0.3); b.cyl(0.03, 0.03, 2.2, 5, x, 0.5, z, col(0x555044), 0, 0, 1.2);
}
export function build(C, type, x, z, r, opt) {
  const W = C.W, g = C.g, y0 = C.hh(x, z); if (y0 < -0.1) return; const key = Math.round(x) + '_' + Math.round(z), b = new Builder(), rot = r() * 6.28;
  if (type === 'farm') return farm(C, x, z, r, opt);
  if (type === 'barnyard') return barnyard(C, r);
  if (type === 'camp') { const cols = [0x6a7a4a, 0x8a6a3a, 0x5a6a7a];
    tent(b, -2.2, 0.4, 0.3, pick(r, cols), true); tent(b, 2.0, -1.2, -0.5, pick(r, cols), r() < 0.5);
    for (let i = 0; i < 9; i++) { const a = i * 0.7; b.box(0.26, 0.2, 0.22, Math.cos(a) * 0.62, 0.1, Math.sin(a) * 0.62 + 2.0, col(0x6a6a64), 0, a, 0); } b.cyl(0.5, 0.55, 0.05, 10, 0, 0.03, 2.0, col(0x1c1a18)); b.box(0.9, 0.16, 0.14, 0.2, 0.1, 2.1, col(0x201510), 0, 0.5, 0.1); b.box(0.7, 0.14, 0.14, -0.3, 0.1, 1.8, col(0x201510), 0, -0.6, 0);
    b.cyl(0.18, 0.15, 0.22, 8, 0.9, 0.12, 2.8, col(0x8a8a86), 0, 0, 1.4); b.box(0.5, 0.45, 0.3, -1.0, 0.25, 3.2, col(0x5a4a2a), 0.2, 0.3, 0); b.box(1.5, 0.12, 0.6, 0.5, 0.06, -2.4, col(0x3a4a5a), 0, 0.4, 0); b.box(0.5, 0.5, 0.5, 3.2, 0.26, 1.4, col(0x6a4f36), 0, 0.5, 0); b.box(0.1, 0.9, 0.1, -3.6, 0.45, 3.0, col(0x5a4630), 0, 0, 0.2);
    C.add(b, x, z, rot, y0); C.circle(x - 2.2, z + 0.4, 1.0);
    sitePoi(C, key, x, z + 1, 'Search the abandoned camp', 'Two tents slumped in the moss, a cold fire ring, a dented pot. Every zip is closed from the inside. Whoever lived here did not leave in a hurry. They left at dusk.'); return; }
  if (type === 'wreck') { const body = pick(r, [0x6a3b24, 0x5a4a3a, 0x4a5a6a]);
    b.box(1.9, 0.7, 4.3, 0, 0.7, 0, col(body)); b.box(1.7, 0.62, 2.1, 0, 1.28, -0.2, col(0x3a3a3c)); b.box(1.6, 0.06, 1.9, 0, 1.62, -0.2, col(body)); b.box(1.76, 0.1, 0.1, 0, 1.0, 2.0, col(0x2a2a2a));
    b.cyl(0.42, 0.42, 0.3, 10, 1.0, 0.42, 1.5, col(0x1c1c1c), 0, 0, 1.5708); b.cyl(0.42, 0.42, 0.3, 10, -1.0, 0.42, -1.4, col(0x1c1c1c), 0, 0, 1.5708); b.box(0.06, 0.7, 1.2, 1.35, 1.1, 0.5, col(body), 0, 0.9, 0); b.box(0.1, 0.5, 0.5, -0.9, 0.2, 2.7, col(0x2a2a2a));
    for (let i = 0; i < 14; i++) b.box(0.05, 0.4 + r() * 0.8, 0.05, (r() - 0.5) * 1.6, 0.4, (r() - 0.5) * 3.5, col(0x4a6a3a), 0.2, 0, 0.3);
    C.add(b, x, z, rot, y0 - 0.1); C.obb(x, z, 1.1, 2.3, rot); sitePoi(C, key, x + Math.sin(rot) * 2.6, z + Math.cos(rot) * 2.6, 'Search the wrecked car', 'A car nosed into the trees, doors open, seats rotted soft. The odometer shows a number that makes no sense. The keys are still in the ignition, and rust has welded them there.'); return; }
  if (type === 'victim') { const wood = col(0x5a4630);
    b.ball(1, 0, 0.05, 0, col(0x3a2d22), 1.3, 0.22, 0.7, 7); b.box(0.1, 1.5, 0.1, 0, 0.8, -0.8, wood); b.box(0.8, 0.1, 0.1, 0, 1.2, -0.8, wood, 0, 0, 0.05); b.cyl(0.32, 0.32, 0.04, 10, 0.1, 1.5, -0.8, col(0x4a3a2a)); b.cyl(0.18, 0.2, 0.2, 8, 0.1, 1.62, -0.8, col(0x4a3a2a));
    b.box(0.16, 0.12, 0.34, -0.3, 0.07, 0.9, col(0x2c2018)); b.box(0.16, 0.12, 0.34, 0.2, 0.07, 0.95, col(0x2c2018), 0, 0.2, 0); for (let i = 0; i < 7; i++) b.box(0.3 + r() * 0.2, 0.06, 0.08, (r() - 0.5) * 2.4, 0.05, 1.6 + r() * 1.2, col(0xcfc8b4), 0, r() * 3, 0);
    b.box(0.8, 0.5, 0.5, 2.0, 0.25, 0.4, col(0x2a3a4a), 0.1, 0.3, 0);
    C.add(b, x, z, rot, y0); C.circle(x, z, 0.8); sitePoi(C, key, x + Math.sin(rot) * 0.5, z + Math.cos(rot) * 0.5 + 1.8, 'Look at the grave', 'A shallow grave marked with a cross of tent poles and a hat hung on it. Boots set neatly at the foot. A name was cut into the wood and then cut out again. Under a stone: a page, "I heard my own voice at the door. I did not open."'); return; }
  if (type === 'carved') { const k = Math.floor(r() * 99) % 6, tex = carvedTex(k);
    b.cyl(0.28, 0.38, 3.0, 8, 0, 1.5, 0, col(0x4a3a2c)); b.cone(0.3, 0.5, 8, 0, 3.2, 0, col(0x3a2c20));
    const post = b.mesh(propMat()); post.position.set(x, y0, z); post.rotation.y = rot; C.cell.g.add(post);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); face.userData.ownMat = true; face.userData.noAO = true; face.position.set(0, 1.9, 0.36); const gr = new THREE.Group(); gr.position.set(x, y0, z); gr.rotation.y = rot; gr.add(face); C.cell.g.add(gr);
    C.circle(x, z, 0.45); const w = WORDS[(k * 3) % WORDS.length]; sitePoi(C, key, x + Math.sin(rot) * 1.2, z + Math.cos(rot) * 1.2, 'Examine the carved post', k % 5 === 3 ? `Letters cut deep into the wood by someone in a hurry: "${w}". The edges are still pale. The cuts are fresh.` : 'Symbols cut into a stripped trunk: the same pattern as the talismans in town, but carved by someone who did not know when to stop. The wood around it is scratched raw.', false); return; }
  if (type === 'plane') { const wh = col(0xb8bcb4), dk = col(0x2a2c2e);
    b.cyl(0.95, 0.8, 8.5, 10, 0, 1.15, 0, wh, 1.5708, 0, 0); b.cone(0.95, 1.8, 10, 0, 1.15, 5.1, col(0x55585a), 1.5708, 0, 0); b.box(1.4, 0.7, 1.2, 0, 1.75, 2.8, dk); b.box(11, 0.16, 1.9, 0, 2.0, 1.4, col(0xaeb2ae), 0, 0.03, 0.08); b.box(4.2, 0.16, 1.6, 5.6, 0.6, 1.0, col(0xaeb2ae), 0, 0.5, 0.5);
    b.box(0.14, 2.4, 1.5, 0, 2.8, -3.9, wh, 0, 0, 0.1); b.box(3.8, 0.12, 1.1, 0, 1.3, -4.1, col(0xaeb2ae)); b.box(0.12, 2.0, 0.28, 0.3, 1.2, 5.6, col(0x1c1c1c), 0, 0, 0.7); b.box(0.12, 1.5, 0.28, -0.4, 1.4, 5.7, col(0x1c1c1c), 0, 0, -0.4);
    b.cyl(2.6, 2.6, 0.04, 14, 0, 0.03, 0.5, col(0x1c1a16)); for (let i = 0; i < 10; i++) b.box(0.3 + r() * 0.9, 0.08, 0.3 + r() * 0.6, (r() - 0.5) * 9, 0.08, (r() - 0.5) * 12, col(i % 2 ? 0xaeb2ae : 0x6a6e6a), 0, r() * 3, 0);
    for (const sx of [-0.8, 0.8]) b.box(0.04, 0.5, 0.4, sx * 0.9, 0.8, 1.2, col(0x6a2a24), 0.4, 0, 0);
    C.add(b, x, z, rot, y0 + 0.1); C.obb(x, z, 1.1, 4.8, rot); sitePoi(C, key, x + Math.cos(rot) * 2.2, z - Math.sin(rot) * 2.2 + 1, 'Examine the plane wreck', 'A small plane that came down belly-first between the trees. The cockpit is empty. The seat belts are still buckled. The tail number is not in any book. Nobody in town ever heard it fly over.'); return; }
}

// ---------- farmland ----------
export function farm(C, x, z, r, opt) {
  const W = C.W, g = C.g, a = (opt.a != null ? opt.a : r() * 3.14), cs = Math.cos(a), sn = Math.sin(a), w = (opt.big ? 34 : 20 + r() * 14), d = (opt.big ? 24 : 14 + r() * 10);
  // find flat ground (authored farms search outwards from their nominal spot)
  const flat = (px, pz) => { let lo = 1e9, hi = -1e9; for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0], [w / 2 + 6, 0], [-w / 2 - 8, 0]]) { const h = C.hh(px + lx * cs + lz * sn, pz - lx * sn + lz * cs); lo = Math.min(lo, h); hi = Math.max(hi, h); } return lo > 0.05 && hi - lo < (opt.big ? 1.3 : 2.0) && C.W.roadDist(px, pz - C.off) > w * 0.6 + 4; };
  if (!flat(x, z)) { let ok = false; if (opt.big) for (let rr = 14; rr <= 220 && !ok; rr += 14) for (let k = 0; k < 14 && !ok; k++) { const px = x + Math.cos(k * 0.449 + rr) * rr, pz = z + Math.sin(k * 0.449 + rr) * rr; if (flat(px, pz)) { x = px; z = pz; ok = true; } } if (!ok) return; }
  const y0 = C.hh(x, z), L = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  const crop = pick(r, [[0.82, 0.68, 0.26, 0.7], [0.3, 0.5, 0.2, 0.9], [0.22, 0.4, 0.16, 0.55], [0.5, 0.42, 0.2, 0.65]]), list = [];
  for (let rz = -d / 2 + 1.2; rz < d / 2 - 0.6; rz += 1.5) for (let sx = -w / 2 + 2.5; sx < w / 2 - 1.5; sx += 5.2) { const [px, pz] = L(sx, rz); list.push([px, C.hh(px, pz) - 0.05, pz, 1, a + Math.PI / 2, crop[3] + (r() - 0.5) * 0.25]); }
  const bg = new Builder().box(0.55, 1, 5, 0, 0.5, 0, col(0xffffff)).geometry(), im = instanced(bg, propMat(), list, [crop[0], crop[1], crop[2]]); im.userData.noAO = true; C.cell.g.add(im);
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.4, d + 1.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4a3626, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); soil.userData.ownMat = true; soil.position.set(x, y0 + 0.04, z); soil.rotation.y = a; C.cell.g.add(soil);
  const f = new Builder(), wood = col(0x6a5238), perim = [[-w / 2 - 1, -d / 2 - 1, w / 2 + 1, -d / 2 - 1], [w / 2 + 1, -d / 2 - 1, w / 2 + 1, d / 2 + 1], [w / 2 + 1, d / 2 + 1, -w / 2 - 1, d / 2 + 1], [-w / 2 - 1, d / 2 + 1, -w / 2 - 1, -d / 2 - 1]];
  perim.forEach(([ax, az, bx, bz], si) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3); for (let i = 0; i <= n; i++) { if (si === 0 && i > 1 && i < 4) continue; const lx = lerp(ax, bx, i / n), lz = lerp(az, bz, i / n), [px, pz] = L(lx, lz); f.box(0.12, 1.0, 0.12, px, C.hh(px, pz) + 0.5, pz, wood, 0, 0, (r() - 0.5) * 0.1); } const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az), [px, pz] = L(mx, mz), ang = Math.atan2(bx - ax, bz - az); for (const hy of [0.45, 0.85]) f.box(0.07, 0.07, len, px, C.hh(px, pz) + hy, pz, wood, 0, ang + a, 0); });
  C.cell.g.add(f.mesh(propMat()));
  // scarecrow, hay bales, a well, a windmill
  { const [sx, sz] = L(r() * 4 - 2, r() * 3 - 1.5), sb = new Builder(); sb.box(0.1, 2.2, 0.1, 0, 1.1, 0, wood); sb.box(1.5, 0.1, 0.1, 0, 1.7, 0, wood); sb.box(0.5, 0.8, 0.28, 0, 1.4, 0, col(0x5a6a8a)); sb.ball(0.2, 0, 2.05, 0, col(0xd8c898), 1, 1, 1, 7); sb.cyl(0.3, 0.3, 0.05, 8, 0, 2.2, 0, col(0x3a2c20)); sb.cyl(0.16, 0.2, 0.2, 8, 0, 2.32, 0, col(0x3a2c20)); sb.box(0.9, 0.06, 0.05, 0.1, 1.0, 0, col(0xc8b060), 0, 0, 0.5);
    const gr = new THREE.Group(); gr.add(sb.mesh(propMat())); gr.position.set(sx, C.hh(sx, sz), sz); gr.rotation.y = r() * 6; C.cell.g.add(gr); C.cell.tick.push((dt, now) => { gr.rotation.z = Math.sin(now * 0.8 + sx) * 0.03 * (reduced() ? 0 : 1); }); C.circle(sx, sz, 0.3); }
  { const hb = new Builder(), nb = 3 + Math.floor(r() * 4), [bx, bz] = L(w / 2 + 3.5, -d / 2 + 1); for (let i = 0; i < nb; i++) { const lx = (i % 3) * 1.45, lz = Math.floor(i / 3) * 1.1, [px, pz] = [bx + lx * cs, bz - lx * sn]; hb.cyl(0.62, 0.62, 1.2, 10, px - bx, 0.62 + (i > 2 ? 1.1 : 0), pz - bz + lz, col(i % 2 ? 0xc8a850 : 0xb89a44), 0, a, 1.5708); } C.add(hb, bx, bz, 0, C.hh(bx, bz)); C.circle(bx + 1, bz, 1.6); }
  if (opt.well || r() < 0.25) { const [wx, wz] = L(-w / 2 - 4, d / 2 + 1), wb = new Builder(); wb.cyl(0.85, 0.9, 0.85, 12, 0, 0.42, 0, col(0x77746d)); wb.cyl(0.62, 0.62, 0.06, 12, 0, 0.86, 0, col(0x0c1418)); for (const s of [-1, 1]) wb.box(0.12, 1.9, 0.12, s * 0.9, 1.3, 0, wood); wb.box(2.2, 0.14, 1.3, 0, 2.3, 0, col(0x4a3a2c), 0, 0, 0.0); wb.box(0.08, 0.08, 1.6, 0, 1.9, 0, wood, 0, 1.5708, 0); C.add(wb, wx, wz, a, C.hh(wx, wz)); C.circle(wx, wz, 1.0);
    const g0 = G(); C.it({ id: 'w2:well:' + Math.round(wx) + ':' + Math.round(wz), kind: 'w2', x: wx, z: wz + 1.3, r: 2.6, label: 'Draw water from the well', onUse() { g0.items.push('Water bottle'); g0.say('narrator', 'You wind the bucket up. The water is cold and tastes of stone. You fill a bottle.'); } }); }
  if (opt.windmill || (r() < 0.12 && !opt.big)) { const [mx, mz] = L(-w / 2 - 9, -d / 2 - 2), my = C.hh(mx, mz), mb = new Builder(); mb.cyl(1.5, 2.3, 9, 10, 0, 4.5, 0, col(0xa89a84)); mb.cone(2.1, 2.2, 10, 0, 10.1, 0, col(0x5a3a2a)); mb.box(0.9, 1.6, 0.1, 0, 0.8, 2.25, col(0x2a1c14)); mb.box(0.5, 0.5, 0.1, 0, 5.2, 1.9, col(0x2a1c14)); C.add(mb, mx, mz, a, my); C.circle(mx, mz, 2.3);
    const hub = new THREE.Group(), inner = new THREE.Group(), bl = new Builder(); for (let k = 0; k < 4; k++) { bl.box(0.28, 7.2, 0.1, 0, 3.6, 0, col(0x5a4630), 0, 0, k * 1.5708); for (let j = 0; j < 4; j++) bl.box(0.9, 0.05, 0.05, 0, 1.4 + j * 1.5, 0, col(0x8a7a62), 0, 0, k * 1.5708); } inner.add(bl.mesh(propMat())); inner.position.z = 2.0; hub.add(inner); hub.position.set(mx, my + 8.6, mz); hub.rotation.y = a; C.cell.g.add(hub); C.cell.tick.push((dt, now) => { const wnd = 0.35 + (G().rain || 0) * 0.5 + 0.2 * Math.sin(now * 0.1); if (!reduced()) inner.rotation.z += dt * wnd; }); }
  if (opt.barn) { /* barn yard details are added by barnyard() */ }
}
export function barnyard(C, r) {
  const W = C.W, g = C.g, p = g.pack.places.find(q => q.id === 'barn'); if (!p) return; const x = p.at[0], z = p.at[1], a = p.rot || 0, cs = Math.cos(a), sn = Math.sin(a), L = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  const b = new Builder(), wood = col(0x6a5238); for (let i = 0; i < 6; i++) { const lx = -9 + (i % 3) * 1.45, lz = 8 + Math.floor(i / 3) * 1.1; b.cyl(0.62, 0.62, 1.2, 10, lx, 0.62 + (i > 2 ? 1.1 : 0), lz, col(i % 2 ? 0xc8a850 : 0xb89a44), 0, 0, 1.5708); }
  b.box(2.2, 0.7, 1.2, 8.5, 0.6, 7, wood); b.cyl(0.5, 0.5, 0.12, 10, 7.5, 0.5, 7.7, col(0x3a2c20), 1.5708, 0, 0); b.cyl(0.5, 0.5, 0.12, 10, 9.5, 0.5, 7.7, col(0x3a2c20), 1.5708, 0, 0); b.box(2.4, 0.5, 0.7, -3.5, 0.3, 9.5, wood); b.box(0.12, 4.5, 0.12, 5.2, 2.25, 8.4, wood, 0, 0, 0.18);
  for (let i = 0; i < 10; i++) b.box(0.4, 0.06, 0.1, 5.15 - i * 0.04 + 0.17 * 0, 0.4 + i * 0.4, 8.4, wood);
  b.cyl(3.0, 3.0, 11, 14, -13, 5.5, 3, col(0xb8b4a6)); b.cone(3.1, 2.0, 14, -13, 12.0, 3, col(0x5a5a5e)); for (const hy of [3, 6, 9]) b.cyl(3.06, 3.06, 0.14, 14, -13, hy, 3, col(0x6a6a66));
  C.add(b, x, z, a, C.hh(x, z)); C.circle(...L(-13, 3), 3.0);
  farm(C, ...L(-6, -30), r, { a: a + 0.2 }); farm(C, ...L(26, -6), r, { a: a + 1.5 });
}

// ---------- bridges and fords ----------
export function crossing(C, x, z, a, len, ford, ya) {
  const sa = Math.sin(a), ca = Math.cos(a), W = C.W, b = new Builder(), wood = col(0x6a5238), dark = col(0x4a3a2a);
  const entry = { x, z, c: sa, s: ca, hl: len / 2 + 0.6, hw: ford ? 1.0 : 1.3, y: 0, R: len / 2 + 3 };
  if (ford) { const n = Math.max(3, Math.round(len / 1.5)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * len - len / 2, jx = (hash2(i, Math.round(x), 4) - 0.5) * 0.8; b.ball(0.7, jx, -0.84, t, col(i % 2 ? 0x77756c : 0x65635c), 1, 0.42, 1, 6); } b.box(2.6, 0.06, len, 0, -0.84, 0, col(0x8a8270)); entry.y = -0.55; C.add(b, x, z, a, 0); C.cell.bridges = (C.cell.bridges || []).concat([entry]); C.L.bridges.push(entry); return; }
  const y = ya + 0.3, nPl = Math.ceil(len / 0.5); for (let i = 0; i < nPl; i++) b.box(2.5, 0.1, 0.44, 0, 0, -len / 2 - 0.5 + i * (len + 1) / nPl, i % 2 ? wood : dark);
  for (const s of [-1, 1]) { b.box(0.14, 0.16, len + 1, s * 1.2, 0.6, 0, wood); b.box(0.14, 0.16, len + 1, s * 1.2, 1.0, 0, wood); for (let i = 0; i <= Math.ceil(len / 3); i++) b.box(0.16, 1.2, 0.16, s * 1.2, 0.5, -len / 2 + i * (len / Math.ceil(len / 3)), wood); b.box(0.3, 0.3, len + 1, s * 1.0, -0.2, 0, dark); }
  for (let i = 0; i <= Math.ceil(len / 5); i++) for (const s of [-1, 1]) b.box(0.3, 3.4, 0.3, s * 1.0, -1.6, -len / 2 + i * (len / Math.ceil(len / 5)), dark);
  entry.y = y + 0.05; C.add(b, x, z, a, y); C.cell.bridges = (C.cell.bridges || []).concat([entry]); C.L.bridges.push(entry);
  for (const s of [-1, 1]) C.obb(x + ca * s * 1.3, z - sa * s * 1.3, 0.1, len / 2, a);
}

// ---------- terrain features ----------
const reedGeo = (() => { let g0 = null; return () => g0 || (g0 = (() => { const b = new Builder(); for (let i = 0; i < 6; i++) { const a = i * 1.05, h = 1.1 + (i % 3) * 0.35; b.cone(0.045, h, 4, Math.cos(a) * 0.14, h / 2, Math.sin(a) * 0.14, col(0xffffff), Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); if (i % 3 === 0) b.cyl(0.05, 0.05, 0.24, 6, Math.cos(a) * 0.15, h + 0.05, Math.sin(a) * 0.15, col(0x6a4a2a)); } return b.geometry(); })()); })();
const padGeo = (() => { let g0 = null; return () => g0 || (g0 = new Builder().cyl(0.4, 0.4, 0.03, 8, 0, 0, 0, col(0xffffff)).geometry()); })();
const flowerGeo = (() => { let g0 = null; return () => g0 || (g0 = (() => { const b = new Builder(); b.box(0.025, 0.28, 0.025, 0, 0.14, 0, col(0x3c6a2a)); b.ball(0.07, 0, 0.3, 0, col(0xffffff), 1, 0.6, 1, 5); return b.geometry(); })()); })();
const boulderGeo = (() => { let g0 = null; return () => g0 || (g0 = (() => { const b = new Builder(); b.ball(1, 0, 0.4, 0, col(0xffffff), 1.3, 0.8, 1.1, 6); b.ball(0.7, 0.8, 0.25, 0.4, col(0xe0e0e0), 1, 0.7, 1, 5); return b.geometry(); })()); })();
let fallTex = null;
const waterfallTex = () => { if (fallTex) return fallTex; const c = cvs(64, 256), x = c.getContext('2d'); x.clearRect(0, 0, 64, 256); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(235,245,255,${0.25 + (i % 5) * 0.12})`; const bx = (i * 13) % 60, h = 40 + (i * 29) % 120; x.fillRect(bx, (i * 71) % 256, 3 + i % 4, h); } fallTex = ctex(c); fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; return fallTex; };
export function feature(C, f, off, r) {
  const W = C.W, X0 = f.x, Z0 = f.z + off, tn = tierN(), y = C.hh(X0, Z0);
  if (f.type === 'pond' || f.type === 'falls') { const p = pondOf(f), px = p.x, pz = p.z + off, reeds = [], pads = [], flo = [], nR = [12, 22, 38, 60][tn];
    for (let i = 0; i < nR; i++) { const an = r() * 6.28, d = p.r * (0.62 + r() * 0.5), x = px + Math.cos(an) * d, z = pz + Math.sin(an) * d, h = C.hh(x, z); if (h < -1.15 || h > 0.5) continue; reeds.push([x, h - 0.05, z, 0.8 + r() * 0.7, r() * 6]); }
    for (let i = 0; i < [6, 12, 22, 34][tn]; i++) { const an = r() * 6.28, d = p.r * Math.sqrt(r()) * 0.7, x = px + Math.cos(an) * d, z = pz + Math.sin(an) * d; if (C.hh(x, z) > -1.2) continue; pads.push([x, -0.87, z, 0.7 + r() * 0.6, r() * 6]); if (r() < 0.35) flo.push([x + 0.1, -0.84, z, 1, 0]); }
    if (reeds.length) { const im = instanced(reedGeo(), propMatDouble(), reeds, [0.45, 0.58, 0.3]); im.userData.noAO = true; C.cell.g.add(im); }
    if (pads.length) { const im = instanced(padGeo(), propMat(), pads, [0.3, 0.55, 0.25]); im.userData.noAO = true; C.cell.g.add(im); }
    if (flo.length) { const im = instanced(new Builder().ball(0.1, 0, 0.05, 0, col(0xffffff), 1, 0.6, 1, 5).geometry(), propMat(), flo, [1, 0.8, 0.9]); C.cell.g.add(im); }
    if (f.type === 'pond') { const q = hash2(Math.round(px), Math.round(pz), 3); if (q < 0.5 && tn >= 1) { const b = new Builder(); b.box(0.9, 0.12, 2.6, 0, 0.06, 0, col(0x6a5238)); b.box(0.6, 0.12, 0.6, 0, 0.14, -1.4, col(0x6a5238), 0, 0.3, 0); const bx = px + p.r * 0.95, bz = pz; C.add(b, bx, bz, r() * 3, Math.max(C.hh(bx, bz), -0.55)); } } }
  if (f.type === 'hill') { const fl = [], n = [30, 70, 130, 220][tn]; for (let i = 0; i < n; i++) { const an = r() * 6.28, d = f.r * 1.2 * Math.sqrt(r()), x = X0 + Math.cos(an) * d, z = Z0 + Math.sin(an) * d; if (C.hh(x, z) < 0 || C.W.roadDist(x, z - off) < 5) continue; fl.push([x, C.hh(x, z), z, 0.8 + r() * 0.8, r() * 6]); }
    if (fl.length) { const q = r(), tint = q < 0.4 ? [1, 0.9, 0.3] : q < 0.7 ? [0.95, 0.95, 0.9] : [0.7, 0.4, 0.85]; const im = instanced(flowerGeo(), propMat(), fl, tint); im.userData.noAO = true; C.cell.g.add(im); }
    const b = new Builder(); for (let i = 0; i < 3; i++) b.ball(1, (r() - 0.5) * 6, 0.3, (r() - 0.5) * 6, col(0x6e6c64), 0.9 + r(), 0.6, 0.8 + r() * 0.5, 6); C.add(b, X0, Z0, r() * 3, C.hh(X0, Z0) - 0.2); }
  if (f.type === 'mesa' || f.type === 'falls') { const list = [], n = [10, 18, 30, 46][tn];
    for (let i = 0; i < n; i++) { const an = (i / n) * 6.283 + r() * 0.2, d = f.r * (0.72 + r() * 0.2), x = X0 + Math.cos(an) * d, z = Z0 + Math.sin(an) * d; if (C.hh(x, z) < 0.3) continue; list.push([x, C.hh(x, z) - 0.3, z, 1.0 + r() * 1.5, an, 0.8 + r() * 0.8]); }
    if (list.length) { const im = instanced(boulderGeo(), propMat(), list, [0.45, 0.45, 0.43]); im.userData.noAO = true; C.cell.g.add(im); for (const t of list) C.cell.cols.push(W.addCircle(t[0], t[2], t[3] * 0.9)); }
    // strata slabs on the cliff face + a cave hint
    const cb = new Builder(), an = f.a, cx = X0 + Math.cos(an) * f.r * 0.86, cz = Z0 + Math.sin(an) * f.r * 0.86, cy = C.hh(cx, cz);
    for (let k = -2; k <= 2; k++) { const aa = an + k * 0.2, sx = X0 + Math.cos(aa) * f.r * 0.88 - cx, sz = Z0 + Math.sin(aa) * f.r * 0.88 - cz, sy = C.hh(cx + sx, cz + sz) - cy; cb.box(2.2, 0.5 + (k & 1) * 0.3, 1.2, sx, sy + 0.6 + (k & 1) * 0.3, sz, col(k & 1 ? 0x5a5852 : 0x6b6a62), 0, -aa + 1.57, 0.05); }
    if (f.type === 'mesa') { cb.box(0.9, 2.2, 0.9, -1.5 * Math.sin(an), 1.1, 1.5 * Math.cos(an), col(0x55544e)); cb.box(0.9, 2.2, 0.9, 1.5 * Math.sin(an), 1.1, -1.5 * Math.cos(an), col(0x55544e)); cb.box(3.6, 0.8, 1.1, 0, 2.5, 0, col(0x5a5852), 0, -an + 1.57, 0); }
    C.add(cb, cx, cz, 0, cy - 0.5);
    if (f.type === 'mesa') { const hole = new THREE.Mesh(new THREE.CircleGeometry(1.1, 12), new THREE.MeshBasicMaterial({ color: 0x030405 })); hole.position.set(cx + Math.cos(an) * 0.25, cy + 1.1, cz + Math.sin(an) * 0.25); hole.rotation.y = -an + Math.PI / 2; hole.userData.noAO = true; C.cell.g.add(hole); const g0 = G(); C.it({ id: 'w2:caveh:' + Math.round(cx) + ':' + Math.round(cz), kind: 'w2', x: cx + Math.cos(an) * 1.5, z: cz + Math.sin(an) * 1.5, r: 3, label: 'Peer into the dark opening', onUse() { g0.say('narrator', 'A crack in the rock, wide enough to crawl into. Cold air breathes out of it, smelling of wet stone. Somewhere deep inside, water drips. You do not go in.'); } }); } }
  if (f.type === 'falls') { const an = f.a + 0.0, fx = X0 + Math.cos(an) * f.r * 0.8, fz = Z0 + Math.sin(an) * f.r * 0.8, top = C.hh(X0, Z0) - 0.4, base = Math.max(C.hh(X0 + Math.cos(an) * f.r * 1.1, Z0 + Math.sin(an) * f.r * 1.1), -1.6), hgt = Math.max(2, top - base);
    const tex = waterfallTex(), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85, fog: true }); mat.userData.ownMat = true; const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.6, hgt), mat); sheet.position.set(fx, base + hgt / 2, fz); sheet.rotation.y = -an + Math.PI / 2; sheet.userData.noAO = true; C.cell.g.add(sheet);
    const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowTex(), color: 0xdbe8f0, transparent: true, opacity: 0.45, depthWrite: false, fog: true })); mist.scale.set(5, 3, 1); mist.position.set(fx + Math.cos(an) * 1.2, base + 0.8, fz + Math.sin(an) * 1.2); mist.userData.noAO = true; C.cell.g.add(mist);
    C.cell.tick.push((dt, now) => { if (!reduced()) tex.offset.y = -(now * 0.9) % 1; mist.material.opacity = 0.4 + 0.08 * Math.sin(now * 1.7); });
    const g0 = G(); C.it({ id: 'w2:falls:' + Math.round(fx) + ':' + Math.round(fz), kind: 'w2', x: fx + Math.cos(an) * 4, z: fz + Math.sin(an) * 4, r: 5, label: 'Watch the waterfall', onUse() { g0.say('narrator', 'Water spills over the lip of the rock and hangs in the air as a pale veil. The roar covers every other sound. You realise you have been standing here far too long.'); } }); }
}
