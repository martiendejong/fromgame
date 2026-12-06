// Builds the 3D world from a world pack: terrain, roads, forest (chunked, instanced), buildings with walls/doors/talismans,
// landmarks, colliders. Pure function of the pack, so the same pack always gives the same world.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, fbm, hash2, polyDist, smoothPath, rng } from './util.js';
import * as M from './models.js';
import { buildTunnels } from './tunnels.js';

const CELL = 16;
export function createWorld(pack) {
  const W = { pack, group: new THREE.Group(), interactables: [], places: {}, lights: [], windows: [], talismans: [], roofs: [], flickers: [] };
  const road = pack.road, roadPath = smoothPath(road.points, 5), roadCoarse = roadPath.filter((_, i) => i % 3 === 0);
  const T = pack.town, ms = T.mainStreet, cs = T.crossStreet;
  const streets = [
    { id: 'main', pts: [ms.from, ms.to], w: ms.width, col: 0x5a5148 },
    { id: 'cross', pts: [cs.from, cs.to], w: cs.width, col: 0x5a5148 },
    { id: 'east', pts: smoothPath([ms.to, [220, 8], [330, -6], [440, 12], [560, 20], [760, -14], [1000, 24], [1300, -18], [1700, 26], [2200, -12], [2800, 22], [3500, -16], [4200, 18], [5000, 0], [5300, 6]], 6), w: 6, col: 0x544a3d, exit: true },
    { id: 'west', pts: smoothPath([ms.from, [-220, -10], [-330, 8], [-440, -12], [-580, -22], [-800, 16], [-1100, -26], [-1500, 20], [-2000, -14], [-2600, 24], [-3300, -18], [-4100, 20], [-4900, -4], [-5300, 0]], 6), w: 6, col: 0x544a3d, exit: true },
    { id: 'south', pts: smoothPath([cs.to, [8, 190], [-10, 300], [12, 420], [20, 580], [-16, 800], [22, 1100], [-20, 1500], [14, 2000], [-22, 2600], [18, 3300], [-14, 4100], [10, 4900], [0, 5300]], 6), w: 6, col: 0x544a3d, exit: true },
    // dirt tracks to the places everybody knows: Colony House on its hill, the lighthouse, the radio tower, the bottle tree
    { id: 'colony', pts: smoothPath([[62, 0], [90, -40], [112, -82], [128, -112], [140, -124]], 5), w: 4.6, col: 0x5a4d3a },
    { id: 'lighthouse', pts: smoothPath([[-104, 4], [-170, 60], [-225, 120], [-250, 158]], 5), w: 4.4, col: 0x5a4d3a },
    { id: 'radio', pts: smoothPath([[104, 4], [150, 50], [190, 105], [204, 140]], 5), w: 4.4, col: 0x5a4d3a },
    { id: 'bottles', pts: smoothPath([[-70, 12], [-98, 50], [-114, 84]], 5), w: 3.6, col: 0x574a38 },
  ];
  // ---------- height ----------
  const colony = pack.places.find(p => p.id === 'colony'), radio = pack.places.find(p => p.id === 'radiotower'), lake = pack.lake;
  // Endless terrain from fractal (value) noise. Rivers, lakes and far ridges only appear away from the town and the road corridors, so the authored map stays intact.
  const corridor = (x, z) => { // 1 = free to carve, 0 = keep clear (arrival road, exit roads, town)
    const arrival = z < -40 && z > -1320 ? 1 - smoothstep(60, 150, Math.abs(x + 15)) : 0, east = Math.abs(z) < 140 && x > 80 ? 1 - smoothstep(45, 120, Math.abs(z)) : 0;
    const west = Math.abs(z) < 140 && x < -80 ? 1 - smoothstep(45, 120, Math.abs(z)) : 0, south = Math.abs(x) < 140 && z > 60 ? 1 - smoothstep(45, 120, Math.abs(x)) : 0;
    return 1 - Math.max(arrival, east, west, south);
  };
  function heightAt(x, z) {
    if (x > 39000) return 0; // the caves under the town: flat floor
    const d = Math.hypot(x, z);
    let h = (fbm(x / 190, z / 190, 3) - 0.5) * 6 + (fbm(x / 46, z / 46, 8, 3) - 0.5) * 0.9;
    h += (fbm(x / 900, z / 900, 31) - 0.5) * 14 * smoothstep(300, 1500, d);                       // long rolling hills grow with distance
    const far = smoothstep(1800, 4200, d); if (far > 0) { const r = 1 - Math.abs(fbm(x / 1100, z / 1100, 57) * 2 - 1); h += far * 62 * r * r * r * r * corridor(x, z); }   // distant ridges (the world never ends)
    h *= smoothstep(110, 260, d);
    const open = smoothstep(380, 520, d) * (d > 380 ? corridor(x, z) : 0);
    if (open > 0) {
      const rn = Math.abs(fbm(x / 520 + 11, z / 520 - 7, 91) - 0.5); h -= (1 - smoothstep(0.012, 0.045, rn)) * open * 4.2;      // rivers
      const ln = fbm(x / 1100 + 5, z / 1100 + 9, 77); h -= (1 - smoothstep(0.22, 0.29, ln)) * open * 7;                             // lakes
    }
    { const nr = 1 - corridor(x, z); if (nr > 0) h = lerp(h, Math.max(h, 0.55), nr); } // roads never run through water
    const ch = Math.hypot(x - colony.at[0], z - colony.at[1]); h += 15 * Math.exp(-(ch * ch) / (2 * 70 * 70)); h = lerp(h, colony.elevated, 1 - smoothstep(26, 62, ch));
    const rh = Math.hypot(x - radio.at[0], z - radio.at[1]); h += 9 * Math.exp(-(rh * rh) / (2 * 55 * 55));
    const ld = Math.hypot(x - lake.at[0], z - lake.at[1]); h -= 6.5 * (1 - smoothstep(lake.r * 0.55, lake.r * 1.15, ld));
    return h;
  }
  W.heightAt = heightAt;
  // ---------- colliders ----------
  const grid = new Map();
  const put = (cx, cz, o) => { const k = cx * 100003 + cz; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(o); (o.keys || (o.keys = [])).push(k); };
  const removeCollider = o => { for (const k of o.keys || []) { const a = grid.get(k); if (!a) continue; const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); if (!a.length) grid.delete(k); } };
  const addCircle = (x, z, r) => { const o = { t: 0, x, z, r }; for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) put(cx, cz, o); return o; };
  const addObb = (x, z, hx, hz, a, barrier = false) => {
    const o = { t: 1, x, z, hx, hz, c: Math.cos(a), s: Math.sin(a), barrier }, R = Math.hypot(hx, hz);
    for (let cx = Math.floor((x - R) / CELL); cx <= Math.floor((x + R) / CELL); cx++) for (let cz = Math.floor((z - R) / CELL); cz <= Math.floor((z + R) / CELL); cz++) put(cx, cz, o);
    return o;
  };
  W.addObb = addObb; W.addCircle = addCircle;
  // resolve a circle (x,z,r); creatures also collide with barriers (talisman lines). returns [x,z,hit]
  W.collide = (x, z, r, creature = false, npc = false) => {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const a = grid.get(cx * 100003 + cz); if (!a) continue;
      for (const o of a) {
        if (o.t === 0) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m) { const k = d > 1e-4 ? m / d : 0; x = o.x + (d > 1e-4 ? dx * k : m); z = o.z + (d > 1e-4 ? dz * k : 0); hit = true; } }
        else { if (o.off || (o.barrier && !creature) || (o.door && npc)) continue;
          const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, qx = clamp(lx, -o.hx, o.hx), qz = clamp(lz, -o.hz, o.hz), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
          if (d < r) { let nx, nz; if (d > 1e-5) { nx = ex / d; nz = ez / d; const push = r - d; nx *= push; nz *= push; } else { const px = o.hx - Math.abs(lx), pz = o.hz - Math.abs(lz); if (px < pz) { nx = (lx < 0 ? -1 : 1) * (px + r); nz = 0; } else { nx = 0; nz = (lz < 0 ? -1 : 1) * (pz + r); } }
            x += nx * o.c + nz * o.s; z += -nx * o.s + nz * o.c; hit = true; } }
      }
    }
    return [x, z, hit];
  };
  // ---------- terrain: streamed in 128 m chunks around the player, never ends ----------
  const TC = 128, TS = 4, TN = TC / TS, tmat = new THREE.MeshLambertMaterial({ vertexColors: true }), tchunks = new Map();
  const cGrass = new THREE.Color(0x2f4a28).toArray(), cDark = new THREE.Color(0x1f3320).toArray(), cDirt = new THREE.Color(0x4e4132).toArray(), cMoss = new THREE.Color(0x3f5230).toArray(), cRock = new THREE.Color(0x66655e).toArray(), cMud = new THREE.Color(0x3a3126).toArray(), cMeadow = new THREE.Color(0x4a6a32).toArray();
  function buildTerrain(cx, cz) {
    const V = (TN + 1) * (TN + 1), pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), colr = new Float32Array(V * 3), idx = new Uint32Array(TN * TN * 6);
    for (let j = 0; j <= TN; j++) for (let i = 0; i <= TN; i++) {
      const x = cx * TC + i * TS, z = cz * TC + j * TS, k = (j * (TN + 1) + i) * 3, h = heightAt(x, z); pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
      const gx = (heightAt(x + 2, z) - heightAt(x - 2, z)) / 4, gz = (heightAt(x, z + 2) - heightAt(x, z - 2)) / 4, nl = Math.hypot(gx, 1, gz); nor[k] = -gx / nl; nor[k + 1] = 1 / nl; nor[k + 2] = -gz / nl;
      const n = fbm(x / 30, z / 30, 21), n2 = fbm(x / 9, z / 9, 5, 2), forest = smoothstep(0.38, 0.62, fbm(x / 240, z / 240, 77)), meadow = smoothstep(0.6, 0.7, fbm(x / 260, z / 260, 41)), t = n * 0.6 + n2 * 0.4, slope = Math.hypot(gx, gz);
      let base = forest > 0.5 ? cDark : cMoss; const f = smoothstep(0.35, 0.65, t); let r = lerp(cGrass[0], base[0], f), g = lerp(cGrass[1], base[1], f), b = lerp(cGrass[2], base[2], f);
      r = lerp(r, cMeadow[0], meadow * 0.7); g = lerp(g, cMeadow[1], meadow * 0.7); b = lerp(b, cMeadow[2], meadow * 0.7);
      const rock = Math.max(smoothstep(0.55, 0.95, slope), smoothstep(9, 16, h)); r = lerp(r, cRock[0], rock); g = lerp(g, cRock[1], rock); b = lerp(b, cRock[2], rock);
      const mud = 1 - smoothstep(-1.4, -0.2, h); r = lerp(r, cMud[0], mud); g = lerp(g, cMud[1], mud); b = lerp(b, cMud[2], mud);
      const dd = Math.hypot(x, z), town = 1 - smoothstep(60, 130, dd); r = r * (1 - town * 0.5) + cDirt[0] * town * 0.5 * (0.6 + t * 0.6); g = g * (1 - town * 0.5) + cDirt[1] * town * 0.5 * (0.6 + t * 0.6); b = b * (1 - town * 0.5) + cDirt[2] * town * 0.5 * (0.6 + t * 0.6);
      const shade = 0.8 + 0.4 * n2; colr[k] = r * shade; colr[k + 1] = g * shade; colr[k + 2] = b * shade;
    }
    let q = 0; for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const a = j * (TN + 1) + i, b = a + 1, c = a + TN + 1, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, tmat); W.group.add(m); tchunks.set(cx * 10007 + cz, { m, cx, cz });
  }
  W.updateTerrain = (px, pz, radius, budget = 3) => {
    const c0 = Math.floor((px - radius) / TC), c1 = Math.floor((px + radius) / TC), z0 = Math.floor((pz - radius) / TC), z1 = Math.floor((pz + radius) / TC), need = [];
    for (let cx = c0; cx <= c1; cx++) for (let cz = z0; cz <= z1; cz++) if (!tchunks.has(cx * 10007 + cz)) need.push([Math.hypot((cx + 0.5) * TC - px, (cz + 0.5) * TC - pz), cx, cz]);
    need.sort((a, b) => a[0] - b[0]); for (let i = 0; i < Math.min(budget, need.length); i++) buildTerrain(need[i][1], need[i][2]);
    for (const [k, ch] of tchunks) if (Math.hypot((ch.cx + 0.5) * TC - px, (ch.cz + 0.5) * TC - pz) > radius + TC * 2.2) { W.group.remove(ch.m); ch.m.geometry.dispose(); tchunks.delete(k); }
    return need.length;
  };
  // one big water plane that follows the player; wherever the terrain dips below the water line it shows (lakes, rivers, ponds, bogs)
  { const wm = new THREE.Mesh(new THREE.CircleGeometry(2400, 56).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1c3a4a, transparent: true, opacity: 0.86 })); wm.position.y = -0.9; W.group.add(wm); W.water = wm; }
  // ---------- roads ----------
  function ribbon(pts, w, color, yoff = 0.07, dashes = false) {
    const pos = [], col = [], idx = [], c = new THREE.Color(color).toArray();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], pr = pts[Math.max(i - 1, 0)], dx = q[0] - pr[0], dz = q[1] - pr[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      for (const s of [-1, 1]) { const x = p[0] + nx * s * w / 2, z = p[1] + nz * s * w / 2; pos.push(x, heightAt(x, z) + yoff, z); const j = 0.85 + hash2(i, s, 3) * 0.2; col.push(c[0] * j, c[1] * j, c[2] * j); }
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); W.group.add(m);
    if (dashes) { const b = new M.Builder(), cc = M.col(0xc9b64a); for (let i = 0; i < pts.length - 2; i += 3) { const p = pts[i], q = pts[i + 1], a = Math.atan2(q[0] - p[0], q[1] - p[1]); b.box(0.15, 0.02, 3, p[0], heightAt(p[0], p[1]) + yoff + 0.04, p[1], cc, 0, a, 0); } const dm = b.mesh(); dm.material = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); W.group.add(dm); }
  }
  ribbon(roadPath, road.width, 0x34353a, 0.2, true);
  for (const s of streets) ribbon(s.pts.length > 2 ? s.pts : smoothPath(s.pts, 5), s.w, s.col, 0.18);
  W.roadPath = roadPath; W.streets = streets;
  // road index: a uniform grid of road segments so distance queries stay O(1) even with roads thousands of metres long
  { const RC = 90, grid = new Map(), add = (pts, w) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], m = 72, x0 = Math.floor((Math.min(a[0], b[0]) - m) / RC), x1 = Math.floor((Math.max(a[0], b[0]) + m) / RC), z0 = Math.floor((Math.min(a[1], b[1]) - m) / RC), z1 = Math.floor((Math.max(a[1], b[1]) + m) / RC), seg = [a[0], a[1], b[0], b[1], w / 2];
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = cx * 100003 + cz; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(seg); } } };
    add(roadCoarse, road.width); for (const s of streets) add(s.pts.length > 40 ? s.pts.filter((_, i) => i % 2 === 0 || i === s.pts.length - 1) : s.pts, s.w);
    W.roadDist = (x, z) => { const l = grid.get(Math.floor(x / RC) * 100003 + Math.floor(z / RC)); if (!l) return 99; let best = 99; for (const [ax, az, bx, bz, hw] of l) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - (ax + dx * u), z - (az + dz * u)) - hw; if (d < best) best = d; } return best; }; }
  // ---------- buildings ----------
  const door = 1.25, th = 0.35, glassMat = new THREE.MeshLambertMaterial({ color: 0x9db3be, transparent: true, opacity: 0.2, depthWrite: false });
  function frontAngle(p) { const [x, z] = p.at, d = Math.hypot(x, z); const fx = d > 100 ? -x / d : 0, fz = d > 100 ? -z / d : (z < 0 ? 1 : -1); return Math.atan2(fx, fz) + (p.rot || 0); }
  function toWorld(p, lx, lz) { const a = p.a, c = Math.cos(a), s = Math.sin(a); return [p.at[0] + lx * c + lz * s, p.at[1] - lx * s + lz * c]; }
  const wallCol = { barn: [0x8a3a30], cabin: [0x6b5a48], house: [0x8a7a62, 0x6b5a48, 0x7d6c58, 0x8b8f93], station: [0x7a7f86], diner: [0xa44a3c], clinic: [0xb9bdb7], church: [0xd7d1c2], mansion: [0x6e6256] };
  function buildPlace(p) {
    if (!p.size) return;
    const [w, d] = p.size, hw = w / 2, hd = d / 2, H = (p.levels && p.levels[0]) || (p.kind === 'mansion' ? 4.4 : p.kind === 'church' ? 3.8 : p.kind === 'barn' ? 4.8 : 3.1), y0 = p.kind === 'mansion' ? colony.elevated : heightAt(p.at[0], p.at[1]) + 0.05;
    const levels = p.levels || [H], Htot = levels.reduce((x, y) => x + y, 0); p.levelY = k => levels.slice(0, k).reduce((x, y) => x + y, 0);
    p.a = frontAngle(p); p.y = y0 + 0; const g = new THREE.Group(); g.position.set(p.at[0], y0, p.at[1]); g.rotation.y = p.a; p.group = g;
    const cw = new THREE.Color((wallCol[p.kind] || wallCol.house)[Math.floor(hash2(p.at[0], p.at[1], 1) * (wallCol[p.kind] || wallCol.house).length)]).toArray();
    let b = new M.Builder(), roofC = M.col(p.kind === 'diner' ? 0x3a2a26 : p.kind === 'church' ? 0x4c4f56 : 0x3f3a36), floorC = M.col(0x4a3b2c), trim = M.col(0x24201c);
    b.box(w, 0.12, d, 0, 0.03, 0, floorC);                            // floor
    let L = (w - door) / 2, winH0 = 0.95, winH1 = 2.15, ww = 1.2, frameC = M.col(0xe6e0d0), win = new M.Builder(), glass = new M.Builder(), mid = (winH0 + winH1) / 2;
    // wall run along `axis` ('x' = along local x at z=c, 'z' = along local z at x=c) from a0 to a1, with real window openings (sill, lintel, frame, glass, glow pane)
    const wallL = (axis, c, a0, a1, wins, y0 = 0, HL = HL) => {
      const flat = (B, len, h, m, y, t, color) => (axis === 'x' ? B.box(len, h, t, m, y + y0, c, color) : B.box(t, h, len, c, y + y0, m, color));
      let cur = a0;
      for (const wc of wins) { if (wc - ww / 2 - cur > 0.02) flat(b, wc - ww / 2 - cur, HL, (cur + wc - ww / 2) / 2, HL / 2, th, cw); cur = wc + ww / 2; }
      if (a1 - cur > 0.02) flat(b, a1 - cur, HL, (cur + a1) / 2, HL / 2, th, cw);
      for (const wc of wins) {
        flat(b, ww, winH0, wc, winH0 / 2, th, cw); flat(b, ww, HL - winH1, wc, winH1 + (HL - winH1) / 2, th, cw);
        flat(win, ww, winH1 - winH0, wc, mid, 0.05, [1, 1, 1]); flat(glass, ww, winH1 - winH0, wc, mid, 0.03, [1, 1, 1]);
        flat(b, ww + 0.2, 0.09, wc, winH0 - 0.02, th + 0.14, frameC); flat(b, ww + 0.2, 0.09, wc, winH1 + 0.02, th + 0.1, frameC);
        flat(b, 0.08, winH1 - winH0, wc - ww / 2 - 0.02, mid, th + 0.1, frameC); flat(b, 0.08, winH1 - winH0, wc + ww / 2 + 0.02, mid, th + 0.1, frameC);
        flat(b, 0.05, winH1 - winH0, wc, mid, th + 0.04, frameC); flat(b, ww, 0.05, wc, mid, th + 0.04, frameC);
      }
    };
    const wall = (axis, c, a0, a1, wins) => wallL(axis, c, a0, a1, wins, 0, H);
    const spread = (len, step) => { const n = Math.max(0, Math.floor(len / step)); return Array.from({ length: n }, (_, i) => -len / 2 + (i + 0.5) * len / n); };
    wall('x', -hd, -hw - th / 2, hw + th / 2, spread(w, 3.4)); wall('z', -hw, -hd, hd, spread(d - 1.2, 3.6)); wall('z', hw, -hd, hd, spread(d - 1.2, 3.6));
    wall('x', hd, -hw - th / 2, -door / 2, L >= 2.4 ? [-(door / 2 + L / 2)] : []); wall('x', hd, door / 2, hw + th / 2, L >= 2.4 ? [door / 2 + L / 2] : []);
    b.box(door, H - 2.4, th, 0, 2.4 + (H - 2.4) / 2, hd, cw);
    b.box(door + 0.3, 0.12, 0.5, 0, 2.42, hd + 0.1, trim);            // lintel
    b.box(door + 0.8, 0.1, 1.6, 0, 0.06, hd + 0.9, M.col(0x5b4a38));  // porch step
    const lvB = [], lvW = [], lvG = [], lvI = [];
    // upper floors (and an attic): slabs with a stairwell, walls with windows, steps, and a way up and down
    { const sx0 = -hw + 1.4, sz0 = -hd + 1.0, sz1 = -hd + 4.6, gx0 = sx0 - 0.9, gx1 = sx0 + 0.9; let yc = levels[0];
      for (let k = 1; k < levels.length; k++) { const HL = levels[k], floorC2 = M.col(0x53432f), bk = b, wk = win, gk = glass, lower = k === 1 ? bk : lvB[k - 1]; b = lvB[k] = new M.Builder(); win = lvW[k] = new M.Builder(); glass = lvG[k] = new M.Builder();
        b.box(gx0 + hw, 0.22, d, (gx0 - hw) / 2, yc, 0, floorC2); b.box(hw - gx1, 0.22, d, (gx1 + hw) / 2, yc, 0, floorC2); b.box(gx1 - gx0, 0.22, hd - sz1, sx0, yc, (sz1 + hd) / 2, floorC2); if (sz0 + hd > 0.1) b.box(gx1 - gx0, 0.22, sz0 + hd, sx0, yc, (-hd + sz0) / 2, floorC2);
        wallL('x', -hd, -hw - th / 2, hw + th / 2, spread(w, 3.4), yc, HL); wallL('z', -hw, -hd, hd, spread(d - 1.2, 3.6), yc, HL); wallL('z', hw, -hd, hd, spread(d - 1.2, 3.6), yc, HL); wallL('x', hd, -hw - th / 2, hw + th / 2, spread(w, 3.4), yc, HL);
        const prev = levels[k - 1], sh = prev / 10; for (let i = 0; i < 10; i++) lower.box(1.5, 0.18, 0.4, sx0, yc - prev + (i + 1) * sh - 0.09, sz1 - 0.3 - i * (sz1 - sz0 - 0.6) / 9, M.col(0x6a5238));
        b = bk; win = wk; glass = gk; yc += HL; }
      p.stairs = levels.length > 1 ? { sx0, sz0, sz1 } : null; }
    const addWall = (lx, lz, hx, hz) => { const [wx, wz] = toWorld(p, lx, lz); addObb(wx, wz, hx, hz, p.a); };
    addWall(0, -hd, hw + th / 2, th / 2); addWall(-hw, 0, th / 2, hd); addWall(hw, 0, th / 2, hd); addWall(-(door / 2 + L / 2), hd, L / 2, th / 2); addWall(door / 2 + L / 2, hd, L / 2, th / 2);
    // talisman barrier across the doorway (creatures only)
    const [bx, bz] = toWorld(p, 0, hd + 0.2); p.barrier = addObb(bx, bz, door / 2 + 0.1, 0.25, p.a, true);
    g.add(b.mesh());
    { const wm = win.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); wm.material = wm.material.clone(); g.add(wm); W.windows.push({ place: p, mat: wm.material }); if (glass.p.length) g.add(glass.mesh(glassMat)); }
    // the door: a leaf on a hinge that the player (and NPCs) can open and close; closed = solid
    { const lw = door - 0.05, dg = new THREE.Group(); dg.position.set(-door / 2, 0.08, hd);
      dg.add(new M.Builder().box(lw, 2.28, 0.07, lw / 2, 1.14, 0, M.col(0x6b4a30)).box(lw - 0.3, 0.7, 0.085, lw / 2, 1.55, 0, M.col(0x7a573a)).box(0.08, 0.08, 0.16, lw - 0.12, 1.05, 0, M.col(0xb0a070)).mesh()); g.add(dg);
      const [dx, dz] = toWorld(p, 0, hd); p.door = { g: dg, open: 0, target: 0, wx: dx, wz: dz, obb: addObb(dx, dz, door / 2, 0.12, p.a) }; p.door.obb.door = true; }
    // roof (prism) hidden when the player is inside
    const rw = w + 1.2, r = rw / Math.sqrt(3), roofGeo = new THREE.CylinderGeometry(r, r, d + 1.2, 3).rotateX(-Math.PI / 2);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshLambertMaterial({ color: new THREE.Color().fromArray(roofC) })); roof.scale.set(1, (p.kind === 'house' ? 0.62 : 0.5), 1);
    roof.position.set(0, Htot + r * 0.5 * roof.scale.y, 0); g.add(roof); p.roof = roof; W.roofs.push(p);
    if (p.kind === 'church') { const tx = hw + 1.6, t = new M.Builder().box(2.6, 7, 2.6, tx, 3.5, hd - 1.6, cw).cone(2.2, 3, 4, tx, 8.5, hd - 1.6, roofC, 0, Math.PI / 4, 0); g.add(t.mesh()); addWall(tx, hd - 1.6, 1.4, 1.4); }
    // talisman plaque next to the door
    const tal = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.08), new THREE.MeshBasicMaterial({ color: 0x66d6ff })); tal.position.set(door / 2 + 0.55, 1.5, hd + th / 2 + 0.06); g.add(tal);
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.1), new THREE.MeshLambertMaterial({ color: 0x55534f })); stone.position.set(door / 2 + 0.55, 1.5, hd + th / 2 + 0.02); g.add(stone);
    p.talisman = { mesh: tal, stone, hp: p.protected ? 100 : 0, place: p.id, lx: door / 2 + 0.55, lz: hd + 1.3 }; [p.talisman.wx, p.talisman.wz] = toWorld(p, door / 2 + 0.55, hd + 0.9); if (!p.protected) { tal.visible = false; stone.visible = false; p.talisman.taken = true; } W.talismans.push(p.talisman);
    // interior
    let ib = new M.Builder(), wood = M.col(0x6a4f36), cloth = M.col(0x8c4a4a);
    const bedAt = [-hw + 1.4, -hd + 1.6];
    if (p.kind === 'station') { ib.box(2.4, 0.9, 1.1, -2, 0.5, -hd + 2, wood); ib.box(0.6, 0.35, 0.4, -2, 1.1, -hd + 2, M.col(0x2b2f2c)); ib.box(3, 2.2, 0.1, hw - 0.3, 1.1, 0, M.col(0x3a3d3a)); for (let i = 0; i < 3; i++) ib.box(2, 2.4, 0.06, hw - 2, 1.2, -hd + 1.5 + i * 2.2, M.col(0x22262b)); }
    else if (p.kind === 'diner') { ib.box(6, 1, 0.8, 0, 0.5, -hd + 1.2, wood); for (let i = 0; i < 5; i++) ib.cyl(0.25, 0.25, 0.7, 6, -2.4 + i * 1.2, 0.4, -hd + 2.2, M.col(0x9a2f2f)); for (const x of [-4, 4]) { ib.box(1.6, 0.1, 1.2, x, 0.85, 1, wood); ib.box(0.1, 0.85, 0.1, x, 0.4, 1, wood); } }
    else if (p.kind === 'church') { for (let i = 0; i < 4; i++) for (const x of [-1.8, 1.8]) ib.box(2.2, 0.5, 0.5, x, 0.35, -hd + 2.5 + i * 1.8, wood); ib.box(2, 1, 0.8, 0, 0.5, -hd + 0.8, M.col(0xcfc8b8)); }
    else if (p.kind === 'clinic') { for (const x of [-2.5, 0, 2.5]) { ib.box(1, 0.5, 2.1, x, 0.4, -hd + 1.8, M.col(0xdedede)); ib.box(0.9, 0.12, 0.5, x, 0.72, -hd + 0.9, M.col(0xeeeeee)); } }
    else if (p.kind === 'mansion') { ib.box(7, 0.2, 2, 0, 0.85, 0, wood); for (let i = -3; i <= 3; i++) { ib.box(0.8, 0.5, 0.5, i * 1.1, 0.4, -1.5, wood); ib.box(0.8, 0.5, 0.5, i * 1.1, 0.4, 1.5, wood); } for (const x of [-6, -3, 0, 3, 6]) { ib.box(1, 0.45, 2, x, 0.3, -hd + 2, wood); ib.box(0.95, 0.1, 1.9, x, 0.6, -hd + 2, cloth); } }
    if (p.kind === 'house' || p.kind === 'station' || p.kind === 'mansion' || p.kind === 'clinic') { ib.box(1.0, 0.45, 2.0, bedAt[0], 0.3, bedAt[1], wood); ib.box(0.95, 0.12, 1.9, bedAt[0], 0.58, bedAt[1], cloth); p.bedLocal = bedAt; }
    if (p.kind === 'house') { ib.box(1.4, 0.8, 0.8, hw - 1.6, 0.4, -hd + 1.2, wood); ib.box(0.5, 0.5, 0.5, hw - 1, 1.0, -hd + 1.2, M.col(0x7d8a6a)); }
    for (let k = 1; k < levels.length; k++) { const ibBase = ib; ib = lvI[k] = new M.Builder(); const yk = p.levelY(k) + 0.11, att = k === levels.length - 1 && levels.length > 2 || (levels.length === 2 && k === 1 && p.kind === 'house' && false);
      const beds = p.kind === 'mansion' && k === 1 ? 5 : 1; for (let i = 0; i < beds; i++) { const bx = -hw + 3.2 + (i % 3) * 2.6, bz = hd - 2.2 - Math.floor(i / 3) * 3; ib.box(1.0, 0.45, 2.0, bx, yk + 0.25, bz, wood); ib.box(0.95, 0.12, 1.9, bx, yk + 0.52, bz, cloth); }
      ib.box(1.2, 1.9, 0.5, hw - 1, yk + 0.95, -hd + 0.5, wood);
      const T2 = (id, kind, label, lx, lz, extra = {}) => { const [x, z] = toWorld(p, lx, lz); W.interactables.push({ id: p.id + ':' + id + k, kind, place: p.id, level: k, label, x, z, r: 1.9, ...extra }); };
      T2('wardrobe', 'search', 'Search the wardrobe', hw - 1, -hd + 1.5);
      if (p.kind === 'mansion' && k === 1) { ib.box(2.6, 0.9, 1.1, 0, yk + 0.45, 0, wood); T2('ledger', 'look', "Read Donna's ledger", 0, 1.3, { name: "Donna's ledger", desc: 'Columns of names and nights. Who stood watch, who chopped, who ate. Some names have a line through them. The last page lists rules for Colony House, the first of which is: nobody sleeps here for free.' }); }
      if (k === levels.length - 1 && levels.length > 2) { ib.box(1.4, 0.8, 0.9, -hw + 2, yk + 0.4, hd - 2, wood); T2('trunk', 'search', 'Open the old trunk', -hw + 2, hd - 3.1); T2('attic', 'look', 'Look through the dusty attic window', 0, hd - 0.9, { name: 'Attic window', desc: 'From up here the whole valley is visible: the town, the dark line of the woods, the lighthouse far away, and a thin straight scar in the trees to the north where the arrival road runs. Nothing moves out there in the daylight.' }); } ib = ibBase; }
    g.add(ib.mesh());
    // every upper floor is its own group so the ceiling and everything above can be hidden while you are inside on a lower floor
    p.levelGroups = [];
    for (let k = 1; k < levels.length; k++) { const lg = new THREE.Group(); lg.add(lvB[k].mesh()); if (lvI[k]) lg.add(lvI[k].mesh());
      if (lvW[k].p.length) { const wm2 = lvW[k].mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); wm2.material = wm2.material.clone(); lg.add(wm2); W.windows.push({ place: p, mat: wm2.material }); } if (lvG[k].p.length) lg.add(lvG[k].mesh(glassMat));
      g.add(lg); p.levelGroups[k] = lg; }
    { const T = (id, kind, label, lx, lz, r = 1.6) => { const [x, z] = toWorld(p, lx, lz); W.interactables.push({ id: p.id + ':' + id, kind, place: p.id, label, x, z, r }); };
      if (p.kind === 'house') T('cupboard', 'search', 'Search the cupboard', hw - 1.6, -hd + 1.9);
      if (p.kind === 'station') { T('radio', 'radio', 'Use the radio', -2, -hd + 2.9); T('notebook', 'read', "Read Boyd's notebook", -2.9, -hd + 2.9); }
      if (p.kind === 'diner') T('counter', 'food', 'Take food from the counter', 0, -hd + 2.1);
      if (p.kind === 'clinic') T('cabinet', 'search', 'Search the medicine cabinet', 0, -hd + 1.2);
      if (p.kind === 'church') T('altar', 'altar', 'Pray at the altar', 0, -hd + 1.8);
      if (p.kind === 'mansion') T('table', 'search', 'Search the long table', 0, 0, 2.6); }
    // porch light
    const pl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe0a0 })); pl.position.set(-door / 2 - 0.5, 2.5, hd + 0.5); g.add(pl); p.porch = pl;
    // world helpers for AI
    p.doorOut = toWorld(p, 0, hd + 2.6); p.doorIn = toWorld(p, 0, hd - 1.3); p.fp = { cx: p.at[0], cz: p.at[1], hx: hw, hz: hd, c: Math.cos(p.a), s: Math.sin(p.a) };
    p.inside = (x, z, m = 0) => { const dx = x - p.at[0], dz = z - p.at[1], lx = dx * p.fp.c - dz * p.fp.s, lz = dx * p.fp.s + dz * p.fp.c; return Math.abs(lx) < hw - 0.1 + m && Math.abs(lz) < hd - 0.1 + m; };
    p.interior = (r) => toWorld(p, (r() - 0.5) * (w - 2.4), (r() - 0.5) * (d - 3.2));
    p.bed = p.bedLocal ? toWorld(p, p.bedLocal[0] + 0.0, p.bedLocal[1]) : toWorld(p, 0, -hd + 1.2);
    p.light = p.kind !== 'landmark';
    W.group.add(g); W.places[p.id] = p;
  }
  for (const p of pack.places) {
    if (p.size) buildPlace(p);
    else { // landmarks
      p.a = 0; const g = new THREE.Group(), y = heightAt(p.at[0], p.at[1]); g.position.set(p.at[0], y, p.at[1]); p.y = y;
      const mk = { bottletree: M.makeBottleTree, lighthouse: M.makeLighthouse, radiotower: M.makeRadioTower, cave: M.makeCave, cemetery: M.makeGraves, graves: M.makeGraves, invertedtree: M.makeInvertedTree, ruinedchurch: M.makeRuin, altars: () => M.makeStones(7, 6), rv: M.makeRV, watertower: M.makeWaterTower, mine: M.makeCave }[p.id];
      if (mk) { const o = mk(); g.add(o); p.obj = o; }
      if (p.id === 'cave') { g.rotation.y = Math.atan2(96 - 0, 138); addCircle(p.at[0] + 4, p.at[1] - 2, 3); }
      if (p.id === 'mine') { g.rotation.y = 2.2; addCircle(p.at[0], p.at[1] - 2, 3); } if (p.id === 'rv') { g.rotation.y = 0.2; addObb(p.at[0], p.at[1], 1.3, 3.9, -0.2); } if (p.id === 'ruinedchurch') { addObb(p.at[0] - 4, p.at[1], 0.4, 6, 0); addObb(p.at[0] + 4, p.at[1], 0.4, 6, 0); addObb(p.at[0], p.at[1] - 6, 2.2, 0.4, 0); } if (p.id === 'watertower') addCircle(p.at[0], p.at[1], 2.8); if (p.id === 'altars') for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; addCircle(p.at[0] + Math.cos(a) * 6, p.at[1] + Math.sin(a) * 6, 0.6); }
      if (p.id === 'lighthouse') addCircle(p.at[0], p.at[1], 2.6);
      if (p.id === 'radiotower') { addCircle(p.at[0], p.at[1], 1.5); addCircle(p.at[0] + 4, p.at[1], 2.2); }
      if (p.id === 'bottletree') addCircle(p.at[0], p.at[1], 0.6);
      if (p.id === 'invertedtree') { addCircle(p.at[0], p.at[1], 1.4); }
      W.group.add(g); W.places[p.id] = p;
    }
  }
  // street lamps along the main street
  for (let x = -90; x <= 90; x += 30) for (const z of [-5.5, 5.5]) { if (Math.abs(x) < 4) continue; const l = M.makeLamp(); l.position.set(x, heightAt(x, z), z); W.group.add(l); W.lights.push({ x, z, y: heightAt(x, z) + 3.3, bulb: l.userData.bulb }); addCircle(x, z, 0.2); }
  // abandoned cars left by earlier arrivals, scattered around the town edge
  [[-98, 9, 0.4], [104, -9, 2.8], [44, 46, 1.2], [-30, 62, 0.2], [8, -74, 2.0]].forEach(([x, z, a], i) => { const w = M.makeWreck(); w.position.set(x, heightAt(x, z), z); w.rotation.y = a; W.group.add(w); addObb(x, z, 1.0, 2.2, a); W.interactables.push({ id: 'wreck:' + i, kind: 'search', label: 'Search the wrecked car', x, z, r: 3.3 }); });
  // ---------- fallen tree + crows ----------
  { const f = M.makeFallenTree(road.fallenTree.len), at = road.fallenTree.at, y = heightAt(at[0], at[1]); f.position.set(at[0], y, at[1] + 0); W.group.add(f); W.fallenTree = f;
    addObb(at[0], at[1], road.fallenTree.len / 2 + 1, 1.5, 0); for (let i = 0; i < 8; i++) addCircle(at[0] - 8 + i * 2.3, at[1] + (i % 2 ? 0.6 : -0.5), 1.2);
    const crows = M.makeCrows(10); crows.position.set(at[0], y, at[1]); W.group.add(crows); W.crows = crows; }
  // ---------- forest + undergrowth + points of interest (chunked, instanced, endless) ----------
  const CH = 160, treeGeos = [M.pineGeometry(), M.oakGeometry(), M.deadTreeGeometry()], under = { bush: M.bushGeometry(), rock: M.rockGeometry(), log: M.logGeometry(), stump: M.stumpGeometry(), fern: M.fernGeometry() }, treeMat = new THREE.MeshLambertMaterial({ vertexColors: true }), chunks = new Map();
  const placeBlock = pack.places.map(p => ({ x: p.at[0], z: p.at[1], r: (p.size ? Math.hypot(p.size[0], p.size[1]) / 2 + 3 : 9) }));
  const POI = [
    { kind: 'camp', name: 'Abandoned campsite', desc: 'A collapsed tent, a cold fire ring, a dented pot. Someone left in a hurry and never came back for their things.', make: M.makeTent, r: 2 },
    { kind: 'wreck', name: 'Wrecked car', desc: 'A rusted car, doors open, grown through with ferns. No bodies. The seat is still warm.', make: M.makeWreck, r: 2.4 },
    { kind: 'stones', name: 'Standing stones', desc: 'Seven weathered stones in a circle around a flat slab. The carved symbols look like the ones on the talismans.', make: () => M.makeStones(7, 4.5), r: 1.8 },
    { kind: 'shack', name: "Hunter's shack", desc: 'A small shack, locked from the inside. The bunk is made. A child\'s drawing is pinned to the wall: a yellow circle and nine dark figures.', make: M.makeShack, r: 2.4 },
    { kind: 'grave', name: 'Lonely grave', desc: 'A wooden cross on a mound. The flowers on it are fresh, in a place nobody has walked for years.', make: M.makeGrave, r: 1 },
    { kind: 'hanging', name: 'Hanging bottles', desc: 'Dozens of bottles on strings between the branches. They clink although there is no wind.', make: () => { const t = M.makeBottleTree(); t.scale.setScalar(0.8); return t; }, r: 0.7 },
  ];
  const wilderness = (x, z) => ({ dens: fbm(x / 210, z / 210, 77), meadow: smoothstep(0.62, 0.72, fbm(x / 260, z / 260, 41)), bog: smoothstep(0.6, 0.7, fbm(x / 330, z / 330, 12)) });
  function buildChunk(cx, cz) {
    const key = cx * 1000 + cz, list = [[], [], []], und = { bush: [], rock: [], log: [], stump: [], fern: [] }, cols = [], pois = [], r = rng(Math.imul(cx + 5000, 73856093) ^ Math.imul(cz + 5000, 19349663) ^ pack.forestSeed), sp = 6.5;
    const g = new THREE.Group(), blocked = (x, z, pad = 0) => { if (W.roadDist(x, z) < 4.5 + pad) return true; for (const b of placeBlock) if (Math.hypot(x - b.x, z - b.z) < b.r + pad) return true; return false; };
    for (let gx = 0; gx < CH / sp; gx++) for (let gz = 0; gz < CH / sp; gz++) {
      const x = cx * CH + (gx + r()) * sp, z = cz * CH + (gz + r()) * sp, dd = Math.hypot(x, z), w = wilderness(x, z), y = heightAt(x, z); if (y < -0.45) continue;
      let den = 0.62 + (w.dens - 0.5) * 1.1; den *= (1 - w.meadow * 0.88) * (1 - w.bog * 0.55) * (y > 10 ? 1 - smoothstep(10, 22, y) * 0.8 : 1);
      const arrival = z < -150 && z > -1300 && Math.abs(x + 15) < 150, rdA = arrival ? W.roadDist(x, z) : 99; if (arrival && rdA < 55) { den = Math.max(den, 0.99 - smoothstep(25, 55, rdA) * 0.3); w.meadow = 0; w.bog = 0; } // the forest walls the arrival road on both sides, as in the series
      if (r() > den * smoothstep(100, 175, dd)) continue; if (blocked(x, z)) continue; if (Math.hypot(x - lake.at[0], z - lake.at[1]) < lake.r * 0.95) continue;
      const v = r(), kind = w.bog > 0.4 ? (v < 0.5 ? 2 : 1) : y > 12 ? (v < 0.85 ? 0 : 2) : v < 0.62 ? 0 : v < 0.93 ? 1 : 2; list[kind].push([x, y, z, 0.8 + r() * 0.7, r() * 6.28, 0.8 + r() * 0.4]); cols.push(addCircle(x, z, 0.55));
      if (arrival && rdA < 42 && r() < 0.65) { const x2 = x + (r() - 0.5) * 5, z2 = z + (r() - 0.5) * 5, y2 = heightAt(x2, z2); if (y2 > -0.45 && W.roadDist(x2, z2) > 4.5) { list[r() < 0.7 ? 0 : 1].push([x2, y2, z2, 0.9 + r() * 0.8, r() * 6.28, 0.85 + r() * 0.4]); cols.push(addCircle(x2, z2, 0.55)); } } // a second, tighter row of trees along the road
    }
    for (let gx = 0; gx < CH / 3.4; gx++) for (let gz = 0; gz < CH / 3.4; gz++) { // undergrowth: denser, no colliders except big rocks
      const x = cx * CH + (gx + r()) * 3.4, z = cz * CH + (gz + r()) * 3.4, dd = Math.hypot(x, z); if (dd < 125 || r() > 0.26) continue; const y = heightAt(x, z); if (y < -0.4 || blocked(x, z)) continue;
      const w = wilderness(x, z), v = r(), sc = 0.7 + r() * 0.8; let k = v < 0.4 ? 'bush' : v < 0.6 ? 'fern' : v < 0.78 ? 'rock' : v < 0.9 ? 'log' : 'stump'; if (y > 9 && v > 0.3) k = 'rock'; if (w.meadow > 0.5 && v < 0.7) k = 'fern';
      und[k].push([x, y, z, sc, r() * 6.28, 1]); if (k === 'rock' && sc > 1.1) cols.push(addCircle(x, z, 0.75 * sc));
    }
    // points of interest: at most one per chunk cell, never in the town, deterministic
    if (Math.hypot((cx + 0.5) * CH, (cz + 0.5) * CH) > 280 && r() < 0.5) { const px = cx * CH + 20 + r() * (CH - 40), pz = cz * CH + 20 + r() * (CH - 40), py = heightAt(px, pz), def = POI[Math.floor(r() * POI.length)];
      if (py > -0.2 && !blocked(px, pz, 14) && W.roadDist(px, pz) > 22) { const o = def.make(); o.position.set(px, py, pz); o.rotation.y = r() * 6.28; g.add(o); cols.push(addCircle(px, pz, def.r)); pois.push({ x: px, z: pz, kind: def.kind, name: { en: def.name, nl: def.name }, desc: def.desc, id: 'poi:' + key }); } }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cc = new THREE.Color(), meshes = [];
    const fill = (geo, arr, sat) => { if (!arr.length) return; const im = new THREE.InstancedMesh(geo, treeMat, arr.length); arr.forEach((t, i) => { e.set(0, t[4], 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(t[0], t[1], t[2]), q, new THREE.Vector3(t[3], t[3] * t[5], t[3])); im.setMatrixAt(i, m4); im.setColorAt(i, cc.setRGB(0.75 + hash2(i, 3, 3) * 0.4, 0.8 + hash2(i, 5, 5) * 0.35, 0.75 + hash2(i, 8, 8) * 0.3)); }); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; g.add(im); meshes.push(im); };
    list.forEach((arr, k) => fill(treeGeos[k], arr)); for (const k in und) fill(under[k], und[k]);
    W.group.add(g); chunks.set(key, { g, cx, cz, cols, pois, meshes });
  }
  let lastFX = 1e9, lastFZ = 1e9;
  W.updateForest = (px, pz, radius = 420, budget = 2) => {
    if (W.water) W.water.position.set(px, -0.9, pz);
    const first = chunks.size === 0, c0 = Math.floor((px - radius) / CH), c1 = Math.floor((px + radius) / CH), z0 = Math.floor((pz - radius) / CH), z1 = Math.floor((pz + radius) / CH), need = [];
    W.updateTerrain(px, pz, radius, first ? 400 : 2);
    for (let cx = c0; cx <= c1; cx++) for (let cz = z0; cz <= z1; cz++) if (!chunks.has(cx * 1000 + cz)) need.push([Math.hypot((cx + 0.5) * CH - px, (cz + 0.5) * CH - pz), cx, cz]);
    need.sort((a, b) => a[0] - b[0]); for (let i = 0; i < Math.min(first ? 400 : budget, need.length); i++) buildChunk(need[i][1], need[i][2]);
    for (const [k, ch] of chunks) { const d = Math.hypot((ch.cx + 0.5) * CH - px, (ch.cz + 0.5) * CH - pz);
      if (d > radius + CH * 2.5) { W.group.remove(ch.g); for (const o of ch.cols) removeCollider(o); for (const m of ch.meshes) m.dispose(); chunks.delete(k); } else ch.g.visible = d < radius + CH * 0.7; }
    return need.length;
  };
  W.nearPois = (x, z, r) => { const out = []; for (const ch of chunks.values()) for (const p of ch.pois) if (Math.hypot(p.x - x, p.z - z) < r) out.push(p); return out; };
  W.allPois = () => { const out = []; for (const ch of chunks.values()) out.push(...ch.pois); return out; };
  W.tunnels = buildTunnels(W, pack);
  // place name lookup
  W.placeAt = (x, z) => { for (const id in W.places) { const p = W.places[id]; if (p.size && p.inside(x, z)) return p; } return null; };
  W.nearestPlace = (x, z, filter) => { let best = null, bd = 1e9; for (const id in W.places) { const p = W.places[id]; if (filter && !filter(p)) continue; const d = Math.hypot(x - p.at[0], z - p.at[1]); if (d < bd) { bd = d; best = p; } } return best; };
  return W;
}
