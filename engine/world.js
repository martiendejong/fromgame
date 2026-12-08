// Builds the 3D world from a world pack: terrain, roads, forest (chunked, instanced), buildings with walls/doors/talismans,
// landmarks, colliders. Pure function of the pack, so the same pack always gives the same world.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, fbm, hash2, polyDist, smoothPath, rng } from './util.js';
import { plan as planInterior, itemGeometry, COLORS as ICOL, WALL_T } from './interiors.js';
import * as M from './models.js';
import { buildTunnels } from './tunnels.js';
import * as S from './scenery.js';
import { createAmbient } from './ambient_world.js';
import { terrainDelta, setAvoid } from './w2_terrain.js';   // World II: ponds, hills, mesas (pure function of x,z)

const CELL = 16;
export function createWorld(pack) {
  const MM = S.mats(); S.WIND.P.value = pack.road.loop.P;
  const W = { pack, group: new THREE.Group(), interactables: [], places: {}, lights: [], windows: [], talismans: [], roofs: [], flickers: [] };
  const road = pack.road, roadPath = smoothPath(road.points, 5), roadCoarse = roadPath.filter((_, i) => i % 3 === 0);
  const LP = road.loop, T = pack.town;
  // main road = town road + exit to the south, ending in an exact copy (shifted by LP.P) of the arrival road, so the loop seam is invisible
  const mainSm = smoothPath(T.road, 6), mainPts = mainSm.concat(roadPath.slice(1).map(q => [q[0], q[1] + LP.P])), mainJoin = mainSm.length;
  const streets = [
    { id: 'main', pts: mainPts, w: road.width, col: 0x34353a, main: true, join: mainJoin },
    // narrow dirt tracks to the places everybody knows: Colony House on its hill, the lighthouse, the radio tower, the bottle tree
    { id: 'colony', pts: smoothPath([[16, -180], [70, -190], [110, -175], [135, -150], [142, -126]], 5), w: 3.4, col: 0x5a4d3a },
    { id: 'lighthouse', pts: smoothPath([[-6, 120], [-90, 150], [-170, 165], [-235, 170], [-250, 162]], 5), w: 3.2, col: 0x5a4d3a },
    { id: 'radio', pts: smoothPath([[10, 150], [80, 150], [150, 152], [200, 150], [204, 142]], 5), w: 3.2, col: 0x5a4d3a },
    { id: 'bottles', pts: smoothPath([[-4, 60], [-60, 70], [-100, 80], [-114, 86]], 5), w: 2.8, col: 0x574a38 },
  ];
  // ---------- height ----------
  setAvoid(pack.places.map(p => p.at));
  const colony = pack.places.find(p => p.id === 'colony'), radio = pack.places.find(p => p.id === 'radiotower'), lake = pack.lake;
  // Endless terrain from fractal (value) noise. Rivers, lakes and far ridges only appear away from the town and the road corridors, so the authored map stays intact.
  const corridor = (x, z) => { // 1 = free to carve, 0 = keep clear (arrival road, exit roads, town)
    const arrival = z < -40 && z > -2100 ? 1 - smoothstep(60, 150, Math.abs(x + 15)) : 0, east = 0;
    const west = 0, south = z > 60 ? 1 - smoothstep(60, 150, Math.abs(x - 0)) : 0;
    return 1 - Math.max(arrival, east, west, south);
  };
  function h0(x, z) {
    if (x > 39000) return 0; // the caves under the town: flat floor
    const d = Math.hypot(x, z);
    let h = (fbm(x / 190, z / 190, 3) - 0.5) * 6 + (fbm(x / 46, z / 46, 8, 3) - 0.5) * 0.9;
    h += (fbm(x / 900, z / 900, 31) - 0.5) * 14 * smoothstep(300, 1500, d);                       // long rolling hills grow with distance
    const far = smoothstep(1800, 4200, d); if (far > 0) { const r = 1 - Math.abs(fbm(x / 1100, z / 1100, 57) * 2 - 1); h += far * 62 * r * r * r * r * corridor(x, z); }   // distant ridges (the world never ends)
    h *= smoothstep(230, 380, Math.hypot(x, (z - 30) * 0.8));
    const open = smoothstep(380, 520, d) * (d > 380 ? corridor(x, z) : 0);
    if (open > 0) {
      const rn = Math.abs(fbm(x / 520 + 11, z / 520 - 7, 91) - 0.5); h -= (1 - smoothstep(0.012, 0.045, rn)) * open * 4.2;      // rivers
      const ln = fbm(x / 1100 + 5, z / 1100 + 9, 77); h -= (1 - smoothstep(0.22, 0.29, ln)) * open * 7;                             // lakes
      h = terrainDelta(x, z, h, open * smoothstep(0.03, 0.09, rn) * smoothstep(0.29, 0.36, ln));   // World II features stay off rivers and lakes
    }
    { const nr = 1 - corridor(x, z); if (nr > 0) h = lerp(h, Math.max(h, 0.55), nr); } // roads never run through water
    const ch = Math.hypot(x - colony.at[0], z - colony.at[1]); h += 15 * Math.exp(-(ch * ch) / (2 * 70 * 70)); h = lerp(h, colony.elevated, 1 - smoothstep(26, 62, ch));
    const rh = Math.hypot(x - radio.at[0], z - radio.at[1]); h += 9 * Math.exp(-(rh * rh) / (2 * 55 * 55));
    const ld = Math.hypot(x - lake.at[0], z - lake.at[1]); h -= 6.5 * (1 - smoothstep(lake.r * 0.55, lake.r * 1.15, ld));
    return h;
  }
  // loop fold: from z0 the terrain blends into a copy of the land LP.P further north, from zc on it IS that copy (identical to the real arrival stretch)
  function heightAt(x, z) { if (z < LP.z0 || x > 39000) return h0(x, z); if (z >= LP.zc) return h0(x, z - LP.P); const s = smoothstep(LP.z0, LP.zc, z); return lerp(h0(x, z), h0(x, z - LP.P), s); }
  W.heightAt = heightAt; W.loop = LP;
  // ---------- colliders ----------
  const grid = new Map();
  const put = (cx, cz, o) => { const k = cx * 100003 + cz; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(o); (o.keys || (o.keys = [])).push(k); };
  const removeCollider = o => { for (const k of o.keys || []) { const a = grid.get(k); if (!a) continue; const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); if (!a.length) grid.delete(k); } };
  const addCircle = (x, z, r) => { const o = { t: 0, x, z, r }; for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) put(cx, cz, o); return o; };
  const addObb = (x, z, hx, hz, a, barrier = false, lv = undefined) => {
    const o = { t: 1, x, z, hx, hz, c: Math.cos(a), s: Math.sin(a), barrier, lv }, R = Math.hypot(hx, hz);
    for (let cx = Math.floor((x - R) / CELL); cx <= Math.floor((x + R) / CELL); cx++) for (let cz = Math.floor((z - R) / CELL); cz <= Math.floor((z + R) / CELL); cz++) put(cx, cz, o);
    return o;
  };
  W.addObb = addObb; W.addCircle = addCircle; W.removeCollider = removeCollider; W.colLevel = 0;   // interior walls and furniture only collide with people on their own floor
  // resolve a circle (x,z,r); creatures also collide with barriers (talisman lines). returns [x,z,hit]
  W.collide = (x, z, r, creature = false, npc = false) => {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const a = grid.get(cx * 100003 + cz); if (!a) continue;
      for (const o of a) {
        if (o.t === 0) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m) { const k = d > 1e-4 ? m / d : 0; x = o.x + (d > 1e-4 ? dx * k : m); z = o.z + (d > 1e-4 ? dz * k : 0); hit = true; W.lastHit = o; } }
        else { if (o.off || (o.barrier && !creature) || (o.door && npc) || (o.lv !== undefined && o.lv !== W.colLevel)) continue;
          const dx = x - o.x, dz = z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, qx = clamp(lx, -o.hx, o.hx), qz = clamp(lz, -o.hz, o.hz), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
          if (d < r) { let nx, nz; if (d > 1e-5) { nx = ex / d; nz = ez / d; const push = r - d; nx *= push; nz *= push; } else { const px = o.hx - Math.abs(lx), pz = o.hz - Math.abs(lz); if (px < pz) { nx = (lx < 0 ? -1 : 1) * (px + r); nz = 0; } else { nx = 0; nz = (lz < 0 ? -1 : 1) * (pz + r); } }
            x += nx * o.c + nz * o.s; z += -nx * o.s + nz * o.c; hit = true; W.lastHit = o; } }
      }
    }
    return [x, z, hit];
  };
  // ---------- terrain: streamed in 128 m chunks around the player, never ends ----------
  const TC = 128, TS = 4, TN = TC / TS, tmat = S.mats().terrain, tchunks = new Map();
  const cGrass = new THREE.Color(0x2f4a28).toArray(), cDark = new THREE.Color(0x1f3320).toArray(), cDirt = new THREE.Color(0x4e4132).toArray(), cMoss = new THREE.Color(0x3f5230).toArray(), cRock = new THREE.Color(0x66655e).toArray(), cMud = new THREE.Color(0x3a3126).toArray(), cMeadow = new THREE.Color(0x4a6a32).toArray(), cDry = new THREE.Color(0x5e5d33).toArray(), cSoil = new THREE.Color(0x5a4a36).toArray(), cBank = new THREE.Color(0x6e644c).toArray();
  // job queue (#73): terrain and forest chunks are built by generators that yield when the per-frame budget (W.buildMs) is spent, so streaming never causes a hitch
  const jobs = [], pend = new Set(); let DL = Infinity; const over = () => performance.now() > DL; W.buildMs = 4;
  const schedule = list => { for (let i = jobs.length - 1; i >= 0; i--) if (!jobs[i].started) { pend.delete(jobs[i].key); jobs.splice(i, 1); }   // queued but not started: re-prioritised from the player's current position
    list.sort((a, b) => a[0] - b[0]); for (const [, kind, cx, cz] of list) { const key = kind + cx + ':' + cz; if (!pend.has(key)) { pend.add(key); jobs.push({ key, started: false, gen: kind === 't' ? buildTerrain(cx, cz) : buildChunk(cx, cz) }); } } };
  const pump = ms => { DL = ms === Infinity ? Infinity : performance.now() + ms; while (jobs.length) { const j = jobs[0]; j.started = true; if (j.gen.next().done) { pend.delete(j.key); jobs.shift(); } if (over()) break; } DL = Infinity; };
  W.pending = () => jobs.length;
  function colorAt(x, z, h, gx, gz) {
      const n = fbm(x / 30, z / 30, 21), n2 = fbm(x / 9, z / 9, 5, 2), forest = smoothstep(0.38, 0.62, fbm(x / 240, z / 240, 77)), meadow = smoothstep(0.6, 0.7, fbm(x / 260, z / 260, 41)), t = n * 0.6 + n2 * 0.4, slope = Math.hypot(gx, gz);
      let base = forest > 0.5 ? cDark : cMoss; const f = smoothstep(0.35, 0.65, t); let r = lerp(cGrass[0], base[0], f), g = lerp(cGrass[1], base[1], f), b = lerp(cGrass[2], base[2], f);
      r = lerp(r, cMeadow[0], meadow * 0.7); g = lerp(g, cMeadow[1], meadow * 0.7); b = lerp(b, cMeadow[2], meadow * 0.7);
      const rock = Math.max(smoothstep(0.55, 0.95, slope), smoothstep(9, 16, h)); r = lerp(r, cRock[0], rock); g = lerp(g, cRock[1], rock); b = lerp(b, cRock[2], rock);
      const mud = 1 - smoothstep(-1.4, -0.2, h); r = lerp(r, cMud[0], mud); g = lerp(g, cMud[1], mud); b = lerp(b, cMud[2], mud);
      // W8: dry straw patches, bare soil on middle slopes, a pale silty bank and a dark wet edge along the waterline (all pure functions of x,z so the loop copy matches)
      { const dry = smoothstep(0.64, 0.8, fbm(x / 330 + 9, z / 330 - 4, 63)) * (1 - meadow) * (1 - rock), soil = smoothstep(0.17, 0.4, slope) * (1 - rock) * (0.55 + 0.45 * n2), bank = smoothstep(-0.5, -0.1, h) * (1 - smoothstep(0.1, 0.75, h));
        r = lerp(r, cDry[0], dry * 0.5); g = lerp(g, cDry[1], dry * 0.5); b = lerp(b, cDry[2], dry * 0.5); r = lerp(r, cSoil[0], soil * 0.78); g = lerp(g, cSoil[1], soil * 0.78); b = lerp(b, cSoil[2], soil * 0.78);
        r = lerp(r, cBank[0], bank * 0.5 * (0.6 + n2 * 0.6)); g = lerp(g, cBank[1], bank * 0.5 * (0.6 + n2 * 0.6)); b = lerp(b, cBank[2], bank * 0.5 * (0.6 + n2 * 0.6));
        const wet = 1 - smoothstep(-0.3, 0.6, h), wk = 1 - wet * 0.46; r *= wk; g *= wk * 1.02; b *= wk; }
      const dd = Math.hypot(x, (z - 30) * 0.8), town = 1 - smoothstep(130, 280, dd); r = r * (1 - town * 0.5) + cDirt[0] * town * 0.5 * (0.6 + t * 0.6); g = g * (1 - town * 0.5) + cDirt[1] * town * 0.5 * (0.6 + t * 0.6); b = b * (1 - town * 0.5) + cDirt[2] * town * 0.5 * (0.6 + t * 0.6);
      { const dr = W.dread ? W.dread(x, z) : 0; if (dr > 0.01) { const gr = (r + g + b) / 3 * 0.8; r = lerp(r, gr * 0.95, dr * 0.7); g = lerp(g, gr * 0.9, dr * 0.7); b = lerp(b, gr * 0.85, dr * 0.7); } }
      const shade = 0.8 + 0.4 * n2; return [r * shade, g * shade, b * shade];
  }
  function* buildTerrain(cx, cz) {   // generator: yields between rows when the frame budget is used up (see the job queue below)
    const V = (TN + 1) * (TN + 1), pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), colr = new Float32Array(V * 3), idx = new Uint32Array(TN * TN * 6);
    for (let j = 0; j <= TN; j++) { if (over()) yield; for (let i = 0; i <= TN; i++) {
      const x = cx * TC + i * TS, z = cz * TC + j * TS, k = (j * (TN + 1) + i) * 3, h = heightAt(x, z); pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
      const gx = (heightAt(x + 2, z) - heightAt(x - 2, z)) / 4, gz = (heightAt(x, z + 2) - heightAt(x, z - 2)) / 4, nl = Math.hypot(gx, 1, gz); nor[k] = -gx / nl; nor[k + 1] = 1 / nl; nor[k + 2] = -gz / nl;
      { let c3; if (z < LP.z0) c3 = colorAt(x, z, h, gx, gz); else if (z >= LP.zc) c3 = colorAt(x, z - LP.P, h, gx, gz); else { const a1 = colorAt(x, z, h, gx, gz), a2 = colorAt(x, z - LP.P, h, gx, gz), sb = smoothstep(LP.z0, LP.zc, z); c3 = [lerp(a1[0], a2[0], sb), lerp(a1[1], a2[1], sb), lerp(a1[2], a2[2], sb)]; } colr[k] = c3[0]; colr[k + 1] = c3[1]; colr[k + 2] = c3[2]; }
    } }
    let q = 0; for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const a = j * (TN + 1) + i, b = a + 1, c = a + TN + 1, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, tmat); W.group.add(m); tchunks.set(cx * 10007 + cz, { m, cx, cz });
  }
  // near the seam of the loop the land around the mirror position (LP.P to the north) is streamed in too, so after the jump nothing has to pop in
  const centers = (px, pz) => (pz > LP.zb - 1100 ? [[px, pz], [px, pz - LP.P]] : [[px, pz]]);
  const terrainNeed = (px, pz, radius, cs) => { const need = [];
    for (const [qx, qz] of cs) { const c0 = Math.floor((qx - radius) / TC), c1 = Math.floor((qx + radius) / TC), z0 = Math.floor((qz - radius) / TC), z1 = Math.floor((qz + radius) / TC);
      for (let cx = c0; cx <= c1; cx++) for (let cz = z0; cz <= z1; cz++) if (!tchunks.has(cx * 10007 + cz) && !need.some(n => n[2] === cx && n[3] === cz)) need.push([Math.hypot((cx + 0.5) * TC - qx, (cz + 0.5) * TC - qz), 't', cx, cz]); }
    return need; };
  const terrainDrop = (radius, cs) => { for (const [k, ch] of tchunks) if (cs.every(([qx, qz]) => Math.hypot((ch.cx + 0.5) * TC - qx, (ch.cz + 0.5) * TC - qz) > radius + TC * 2.2)) { W.group.remove(ch.m); ch.m.geometry.dispose(); tchunks.delete(k); } };
  W.updateTerrain = (px, pz, radius, budget = 3) => { const cs = centers(px, pz), need = terrainNeed(px, pz, radius, cs); schedule(need); pump(budget > 100 ? Infinity : W.buildMs); terrainDrop(radius, cs); return need.length; };
  // one big water plane that follows the player; wherever the terrain dips below the water line it shows (lakes, rivers, ponds, bogs)
  { const wm = new THREE.Mesh(new THREE.CircleGeometry(2400, 56).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1c3a4a, transparent: true, opacity: 0.86, roughness: 0.06 })); wm.position.y = -0.9; W.group.add(wm); W.water = wm; }
  // ---------- roads ----------
  // road surface: a strip with several vertices across (shoulder dust, tyre tracks, oil in the middle), asphalt PBR on the main road, rutted mud on the tracks
  function strip(pts, cross, yoff, mat, shade, join = 0) {
    const pos = [], col = [], idx = [], K = cross.length, zf = z => (z >= road.loop.zc ? z - road.loop.P : z);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], pr = pts[Math.max(i - 1, 0)], dx = q[0] - pr[0], dz = q[1] - pr[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, nz0 = hash2(Math.round(p[0] * 0.5), Math.round(zf(p[1]) * 0.5), 3);
      for (let k = 0; k < K; k++) { const x = p[0] + nx * cross[k], z = p[1] + nz * cross[k]; pos.push(x, heightAt(x, z) + yoff, z); const c = shade(k, nz0, hash2(Math.round(p[0] * 0.25), Math.round(zf(p[1]) * 0.25), 11 + k), p, cross[k]); col.push(c[0], c[1], c[2]); }
      if (i) { const a = (i - 1) * K; for (let k = 0; k < K - 1; k++) idx.push(a + k, a + K + k, a + k + 1, a + k + 1, a + K + k, a + K + k + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.userData.road = true; W.group.add(m); return m;
  }
  function ribbon(pts, w, color, yoff = 0.07, dashes = false, join = 0) {
    const c = new THREE.Color(color).toArray(), hw = w / 2, M_ = S.mats();
    if (dashes) { // asphalt main road
      const base = [0.62, 0.62, 0.65], X = [-1, -0.94, -0.62, -0.38, -0.12, 0.12, 0.38, 0.62, 0.94, 1].map(t => t * hw);
      // gravel shoulder under it
      strip(pts, [-hw - 1.7, -hw - 0.6, -hw + 0.2, hw - 0.2, hw + 0.6, hw + 1.7], yoff - 0.07, M_.shoulder, (k, n, n2) => { const e = k === 0 || k === 5 ? 0.6 : 0.9, j = 0.8 + n2 * 0.35; return [0.15 * e * j, 0.135 * e * j, 0.105 * e * j]; });
      strip(pts, X, yoff, M_.asphalt, (k, n, n2) => { const edge = k === 0 || k === 9 ? 1.18 : k === 1 || k === 8 ? 1.06 : 1, track = k === 2 || k === 3 || k === 6 || k === 7 ? 0.82 : 1, mid = k === 4 || k === 5 ? 0.9 : 1, j = (0.84 + n * 0.2) * (0.9 + n2 * 0.2) * edge * track * mid; return [base[0] * j, base[1] * j, base[2] * j * 1.02]; });
      // worn white edge lines + yellow dashes in the middle
      for (const sg of [-1, 1]) strip(pts, [sg * (hw - 0.5) - 0.07, sg * (hw - 0.5) + 0.07], yoff + 0.03, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }), (k, n, n2) => { const j = n2 < 0.18 ? 0.15 : 0.5 + n2 * 0.5; return [0.8 * j, 0.78 * j, 0.72 * j]; });
      const b = new M.Builder(), cc = M.col(0xc9b64a); for (let i = join ? join - 1 : 0; i < pts.length - 2; i += 3) { const p = pts[i], q = pts[i + 1], a = Math.atan2(q[0] - p[0], q[1] - p[1]), wr = 0.55 + hash2(Math.round(p[0]), Math.round(p[1]), 9) * 0.45; b.box(0.15, 0.02, 3, p[0], heightAt(p[0], p[1]) + yoff + 0.04, p[1], [cc[0] * wr, cc[1] * wr, cc[2] * wr], 0, a, 0); }
      const dm = b.mesh(); dm.material = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); W.group.add(dm);
      // W6 road detail: cat's eyes, edge delineators, warning signs and skid marks. Placement uses the hash of the folded coordinates, so the copy at the loop seam is identical to the real stretch.
      { const zr = (i, p) => (join && i >= join ? p[1] - LP.P : p[1]), eb = new M.Builder(), skids = [], i0 = join ? join - 1 : 0, tree = road.fallenTree.at;
        for (let i = i0 + 1; i < pts.length - 2; i += 3) { const p = pts[i], q = pts[i + 1], dxs = q[0] - p[0], dzs = q[1] - p[1], L = Math.hypot(dxs, dzs) || 1, nx = -dzs / L, nz = dxs / L, y = heightAt(p[0], p[1]) + yoff, zf = zr(i, p);
          eb.box(0.13, 0.035, 0.13, p[0], y + 0.04, p[1], M.col(0xe8e4c8), 0, Math.atan2(dxs, dzs), 0);
          if (((i - i0) / 3) % 3 === 1) for (const sg of [-1, 1]) { const x = p[0] + nx * sg * (hw + 2.0), z = p[1] + nz * sg * (hw + 2.0), yy = heightAt(x, z); eb.box(0.07, 0.95, 0.07, x, yy + 0.47, z, M.col(0xcfd0cc)); eb.box(0.08, 0.16, 0.025, x, yy + 0.82, z, sg > 0 ? M.col(0xd23a2a) : M.col(0xe8e8e0), 0, Math.atan2(dxs, dzs), 0); }
          if (hash2(Math.round(p[0] * 0.2), Math.round(zf * 0.2), 77) < 0.035 && (i - i0) % 6 === 1 && i + 7 < pts.length) skids.push([i, i + 6, hash2(Math.round(p[0]), Math.round(zf), 78) < 0.5 ? -1.9 : 1.9]); }
        // signs on alternating sides every ~220 m
        for (let i = i0 + 20, n = 0; i < pts.length - 3; i += 44, n++) { const p = pts[i], q = pts[i + 1], dxs = q[0] - p[0], dzs = q[1] - p[1], L = Math.hypot(dxs, dzs) || 1, nx = -dzs / L, nz = dxs / L, sg = n % 2 ? 1 : -1, x = p[0] + nx * sg * (hw + 3.4), z = p[1] + nz * sg * (hw + 3.4), y = heightAt(x, z), type = ['deer', 'curve', 'speed', 'services'][(Math.floor(hash2(Math.round(p[0] * 0.5), Math.round(zr(i, p) * 0.5), 5) * 4)) % 4];
          eb.cyl(0.04, 0.045, 2.5, 6, x, y + 1.25, z, M.col(0x6a6e70)); const sm = new THREE.Mesh(new THREE.PlaneGeometry(type === 'services' ? 1.5 : type === 'speed' ? 0.6 : 0.9, type === 'services' ? 1.05 : type === 'speed' ? 0.75 : 0.9), S.roadSignMat(type)); sm.position.set(x, y + 2.3, z); sm.rotation.y = Math.atan2(dxs, dzs); sm.userData.noAO = true; W.group.add(sm); }
        // the fallen tree: two cars braked hard before it (both approaches), only on the real stretch of the arrival road
        if (!join) { let bi = 0, bd = 1e9; pts.forEach((q, i) => { const d = Math.hypot(q[0] - tree[0], q[1] - tree[1]); if (d < bd) { bd = d; bi = i; } }); const run = Math.round(42 / 5); if (bi - run - 3 >= 0 && bi + run + 3 < pts.length) { skids.push([bi - run - 2, bi - 3, 1.9]); skids.push([bi + 3, bi + run + 2, -1.9]); } }
        const em = eb.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.6, emissive: 0x33332a, emissiveIntensity: 0.0 })); em.userData.noAO = true; W.group.add(em); (W.catsEyes || (W.catsEyes = [])).push(em.material);
        const sk = S.skidMat(); if (sk) for (const [a0, a1, lane] of skids) { const sm = new THREE.Mesh(S.skidGeo(pts, a0, a1, lane, heightAt), sk); sm.userData.noAO = true; sm.renderOrder = 2; W.group.add(sm); } }
    } else { // dirt track: ruts, a grassy hump in the middle
      const X = [-1, -0.62, -0.3, 0, 0.3, 0.62, 1].map(t => t * hw);
      strip(pts, X, yoff, M_.track, (k, n, n2) => { const rut = k === 2 || k === 4 ? 0.7 : 1, mid = k === 3 ? [0.8, 1.05, 0.7] : [1, 1, 1], edge = k === 0 || k === 6 ? 0.8 : 1, j = (0.85 + n * 0.25) * (0.9 + n2 * 0.2) * rut * edge; return [c[0] * 1.5 * j * mid[0], c[1] * 1.5 * j * mid[1], c[2] * 1.5 * j * mid[2]]; });
    }
  }
  ribbon(roadPath, road.width, 0x34353a, 0.2, true);
  for (const s of streets) s.main ? ribbon(s.pts, s.w, s.col, 0.2, true, s.join) : ribbon(s.pts, s.w, s.col, 0.18);
  W.roadPath = roadPath; W.streets = streets;
  // road index: a uniform grid of road segments so distance queries stay O(1) even with roads thousands of metres long
  { const RC = 90, grid = new Map(), add = (pts, w) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], m = 72, x0 = Math.floor((Math.min(a[0], b[0]) - m) / RC), x1 = Math.floor((Math.max(a[0], b[0]) + m) / RC), z0 = Math.floor((Math.min(a[1], b[1]) - m) / RC), z1 = Math.floor((Math.max(a[1], b[1]) + m) / RC), seg = [a[0], a[1], b[0], b[1], w / 2];
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const k = cx * 100003 + cz; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(seg); } } };
    add(roadCoarse, road.width); for (const s of streets) add(s.pts.length > 40 ? s.pts.filter((_, i) => i % 2 === 0 || i === s.pts.length - 1) : s.pts, s.w);
    W.roadAdd = (pts, w) => add(pts, w);   // World II: trails register here so the forest keeps clear of them
    W.roadDist = (x, z) => { const l = grid.get(Math.floor(x / RC) * 100003 + Math.floor(z / RC)); if (!l) return 99; let best = 99; for (const [ax, az, bx, bz, hw] of l) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - (ax + dx * u), z - (az + dz * u)) - hw; if (d < best) best = d; } return best; }; }
  // ---------- power lines along the arrival road and the town road (the copy at the loop seam gets identical poles) ----------
  { const pA = S.powerLines(roadPath, heightAt, 1, 46, 6.2, 9), pT = S.powerLines(mainSm, heightAt, 1, 46, 6.2, 9), pC = pA.map(p => ({ ...p, z: p.z + LP.P, y: heightAt(p.x, p.z + LP.P) })), poles = pA.concat(pT, pC);
    W.group.add(S.buildPowerLines(poles, M.Builder, M.col)); for (const p of poles) addCircle(p.x, p.z, 0.25); }
  W.group.add(S.atmosphere(W)); W.lanternKit = S.lanternKit; W.ambient = createAmbient(W, W.group);   // ambient life: wind, fireflies, smoke, wildlife (engine/ambient_world.js)
  // ---------- buildings ----------
  const door = 1.25, th = 0.35, glassMat = new THREE.MeshLambertMaterial({ color: 0x9db3be, transparent: true, opacity: 0.2, depthWrite: false }); glassMat.userData.skyRefl = 0.9;   // Visual II: windows mirror the sky (fresnel)
  function frontAngle(p) { if (p.faceRoad) { let best = null, bd = 1e9; for (let i = 0; i < mainJoin; i++) { const q = mainPts[i], dd = Math.hypot(q[0] - p.at[0], q[1] - p.at[1]); if (dd < bd) { bd = dd; best = q; } } const fx = best[0] - p.at[0], fz = best[1] - p.at[1], L = Math.hypot(fx, fz) || 1; return Math.atan2(fx / L, fz / L) + (p.rot || 0); }
    const [x, z] = p.at, d = Math.hypot(x, z); const fx = d > 100 ? -x / d : 0, fz = d > 100 ? -z / d : (z < 0 ? 1 : -1); return Math.atan2(fx, fz) + (p.rot || 0); }
  function toWorld(p, lx, lz) { const a = p.a, c = Math.cos(a), s = Math.sin(a); return [p.at[0] + lx * c + lz * s, p.at[1] - lx * s + lz * c]; }
  const wallCol = { barn: [0x8a3a30], cabin: [0x6b5a48], house: [0x8a7a62, 0x6b5a48, 0x7d6c58, 0x8b8f93], station: [0x7a7f86], diner: [0xa44a3c], clinic: [0xb9bdb7], church: [0xd7d1c2], mansion: [0x6e6256], lighthouse: [0xe6e2d8] };
  function buildPlace(p) {
    if (!p.size) return;
    const [w, d] = p.size, hw = w / 2, hd = d / 2, H = (p.levels && p.levels[0]) || (p.kind === 'mansion' ? 4.4 : p.kind === 'church' ? 3.8 : p.kind === 'barn' ? 4.8 : 3.1), fa = frontAngle(p), fc = Math.cos(fa), fs = Math.sin(fa); let hmax = -1e9, hmin = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const lx = i * (p.size[0] / 4) , lz = j * (p.size[1] / 4), hh = heightAt(p.at[0] + lx * fc + lz * fs, p.at[1] - lx * fs + lz * fc); hmax = Math.max(hmax, hh); hmin = Math.min(hmin, hh); }
    const y0 = p.kind === 'mansion' ? colony.elevated : hmax + 0.05, drop = Math.max(0, y0 - hmin) + 0.5;   // the building sits on its highest corner; a foundation hides the gap on the low side
    const levels = p.levels || [H], Htot = levels.reduce((x, y) => x + y, 0); p.levelY = k => levels.slice(0, k).reduce((x, y) => x + y, 0);
    p.a = frontAngle(p); p.y = y0 + 0; const g = new THREE.Group(); g.position.set(p.at[0], y0, p.at[1]); g.rotation.y = p.a; p.group = g;
    let cw = new THREE.Color((wallCol[p.kind] || wallCol.house)[Math.floor(hash2(p.at[0], p.at[1], 1) * (wallCol[p.kind] || wallCol.house).length)]).toArray();
    const bandC = [new THREE.Color(0xe8e4da).toArray(), new THREE.Color(0xb03a32).toArray()]; if (p.kind === 'lighthouse') cw = bandC[1];
    let b = new M.Builder(), roofC = M.col(p.kind === 'diner' ? 0x3a2a26 : p.kind === 'church' ? 0x4c4f56 : 0x3f3a36), floorC = M.col(0x4a3b2c), trim = M.col(0x24201c);
    b.box(w, 0.12, d, 0, 0.03, 0, floorC); const fb = new M.Builder(); fb.box(w + 0.3, drop, d + 0.3, 0, -drop / 2, 0, M.col(0x9a968d)); g.add(fb.mesh(MM.stone));   // floor + stone foundation
    const shutC = ['house', 'mansion', 'cabin', 'clinic'].includes(p.kind) ? M.col([0x3c5348, 0x4a3b30, 0x2f4458, 0x5a3a34][Math.floor(hash2(p.at[0], p.at[1], 4) * 4)]) : null, hrng = rng(Math.imul(Math.round(p.at[0] * 7), 7919) ^ Math.round(p.at[1] * 13));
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
        if (shutC) { const out = c < 0 ? -1 : 1, so = out * (th / 2 + 0.06); for (const sx of [-1, 1]) { const o2 = wc + sx * (ww / 2 + 0.33); if (axis === 'x') b.box(0.52, winH1 - winH0 + 0.1, 0.05, o2, mid + y0, c + so, shutC); else b.box(0.05, winH1 - winH0 + 0.1, 0.52, c + so, mid + y0, o2, shutC); } }
      }
    };
    const wall = (axis, c, a0, a1, wins) => wallL(axis, c, a0, a1, wins, 0, H);
    const spread = (len, step) => { const n = Math.max(0, Math.floor(len / step)); return Array.from({ length: n }, (_, i) => -len / 2 + (i + 0.5) * len / n); };
    wall('x', -hd, -hw - th / 2, hw + th / 2, spread(w, 3.4)); wall('z', -hw, -hd, hd, spread(d - 1.2, 3.6)); wall('z', hw, -hd, hd, spread(d - 1.2, 3.6));
    wall('x', hd, -hw - th / 2, -door / 2, L >= 2.4 ? [-(door / 2 + L / 2)] : []); wall('x', hd, door / 2, hw + th / 2, L >= 2.4 ? [door / 2 + L / 2] : []);
    b.box(door, H - 2.4, th, 0, 2.4 + (H - 2.4) / 2, hd, cw);
    b.box(door + 0.3, 0.12, 0.5, 0, 2.42, hd + 0.1, trim);            // lintel
    b.box(door + 0.8, 0.1, 1.6, 0, 0.06, hd + 0.9, M.col(0x5b4a38));  // porch step
    const white = M.col(0xe6e0d0), porchPx = door / 2 + 1.5, hasPorch = ['house', 'clinic', 'diner', 'cabin'].includes(p.kind), cols = [];
    if (hasPorch) { for (const sx of [-1, 1]) { b.box(0.15, 2.6, 0.15, sx * porchPx, 1.3, hd + 2.0, white); b.box(0.28, 0.12, 0.28, sx * porchPx, 0.06, hd + 2.0, M.col(0x8a867d)); cols.push([sx * porchPx, hd + 2.0, 0.14]); }
      b.box(porchPx * 2 + 0.4, 0.16, 0.2, 0, 2.62, hd + 2.0, white); b.box(porchPx * 2 + 1.1, 0.1, 2.6, 0, 2.8, hd + 0.9, M.col(0x34302c), 0.1, 0, 0); b.box(porchPx * 2 + 0.8, 0.12, 2.3, 0, 0.04, hd + 1.0, M.col(0x6a5740));
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) b.box(0.04, 0.75, 0.04, sx * porchPx, 0.42, hd + 0.9 + k * 0.32, white); for (const sx of [-1, 1]) b.box(0.06, 0.06, 1.3, sx * porchPx, 0.85, hd + 1.4, white); }
    if (p.kind === 'mansion') { const L0 = levels[0], top = L0 + (levels[1] || 3.4), bz = hd + 2.8, stoneC = M.col(0x9a968d);
      for (const x of [-5.6, -2.4, 2.4, 5.6]) { b.cyl(0.3, 0.35, top, 14, x, top / 2, bz, white); b.cyl(0.44, 0.44, 0.2, 14, x, 0.1, bz, white); b.cyl(0.44, 0.44, 0.22, 14, x, top - 0.11, bz, white); b.box(0.9, 0.2, 0.9, x, top + 0.1, bz, white); cols.push([x, bz, 0.34]); }
      b.box(13.2, 0.7, 1.0, 0, top + 0.45, bz, white); b.box(13.4, 0.18, 3.2, 0, L0, hd + 1.4, white);
      for (let x = -6.4; x <= 6.5; x += 0.4) b.box(0.05, 0.95, 0.05, x, L0 + 0.55, bz + 0.2, white); b.box(13, 0.07, 0.1, 0, L0 + 1.05, bz + 0.2, white);
      const pr = 7.6, psy = 2.3 / (1.5 * pr); b.add(new THREE.CylinderGeometry(pr, pr, 0.7, 3).rotateX(-Math.PI / 2), white, 0, top + 0.8 + pr * 0.5 * psy, bz, 0, 0, 0, 1, psy, 1);
      for (let k = 0; k < 4; k++) b.box(14 - k * 0.8, 0.18, 1.0, 0, 0.09 + k * 0.0, hd + 4.4 - k * 0.5, stoneC); b.box(1.6, 0.14, 1.0, 0, 0.07, hd + 3.5, stoneC); }
    if (p.kind !== 'lighthouse') for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.18, Htot, 0.18, sx * (hw + 0.02), Htot / 2, sz * (hd + 0.02), white);   // corner boards
    const lvB = [], lvW = [], lvG = [], lvI = [];
    // upper floors (and an attic): slabs with a stairwell, walls with windows, steps, and a way up and down
    { const sx0 = -hw + 1.4, sz0 = -hd + 1.0, sz1 = -hd + 4.6, gx0 = sx0 - 0.9, gx1 = sx0 + 0.9; let yc = levels[0];
      for (let k = 1; k < levels.length; k++) { const HL = levels[k], floorC2 = M.col(0x53432f), bk = b, wk = win, gk = glass, lower = k === 1 ? bk : lvB[k - 1]; b = lvB[k] = new M.Builder(); win = lvW[k] = new M.Builder(); glass = lvG[k] = new M.Builder();
        b.box(gx0 + hw, 0.22, d, (gx0 - hw) / 2, yc, 0, floorC2); b.box(hw - gx1, 0.22, d, (gx1 + hw) / 2, yc, 0, floorC2); b.box(gx1 - gx0, 0.22, hd - sz1, sx0, yc, (sz1 + hd) / 2, floorC2); if (sz0 + hd > 0.1) b.box(gx1 - gx0, 0.22, sz0 + hd, sx0, yc, (-hd + sz0) / 2, floorC2);
        if (p.kind === 'lighthouse') cw = bandC[k % 2 ? 0 : 1];
        wallL('x', -hd, -hw - th / 2, hw + th / 2, spread(w, 3.4), yc, HL); wallL('z', -hw, -hd, hd, spread(d - 1.2, 3.6), yc, HL); wallL('z', hw, -hd, hd, spread(d - 1.2, 3.6), yc, HL); wallL('x', hd, -hw - th / 2, hw + th / 2, spread(w, 3.4), yc, HL);
        const prev = levels[k - 1], sh = prev / 10; for (let i = 0; i < 10; i++) lower.box(1.5, 0.18, 0.4, sx0, yc - prev + (i + 1) * sh - 0.09, sz1 - 0.3 - i * (sz1 - sz0 - 0.6) / 9, M.col(0x6a5238));
        b = bk; win = wk; glass = gk; yc += HL; }
      p.stairs = levels.length > 1 ? { sx0, sz0, sz1 } : null; }
    const addWall = (lx, lz, hx, hz) => { const [wx, wz] = toWorld(p, lx, lz); addObb(wx, wz, hx, hz, p.a); };
    addWall(0, -hd, hw + th / 2, th / 2); addWall(-hw, 0, th / 2, hd); addWall(hw, 0, th / 2, hd); addWall(-(door / 2 + L / 2), hd, L / 2, th / 2); addWall(door / 2 + L / 2, hd, L / 2, th / 2); for (const [cx0, cz0, cr] of cols) { const [qx, qz] = toWorld(p, cx0, cz0); addCircle(qx, qz, cr); }
    // talisman barrier across the doorway (creatures only)
    const [bx, bz] = toWorld(p, 0, hd + 0.2); p.barrier = addObb(bx, bz, door / 2 + 0.1, 0.25, p.a, true);
    g.add(b.mesh(MM.siding));
    { const wm = win.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); wm.material = wm.material.clone(); g.add(wm); W.windows.push({ place: p, mat: wm.material }); if (glass.p.length) g.add(glass.mesh(glassMat)); }
    // the door: a leaf on a hinge that the player (and NPCs) can open and close; closed = solid
    { const lw = door - 0.05, dg = new THREE.Group(); dg.position.set(-door / 2, 0.08, hd);
      dg.add(new M.Builder().box(lw, 2.28, 0.07, lw / 2, 1.14, 0, M.col(0x6b4a30)).box(lw - 0.3, 0.7, 0.085, lw / 2, 1.55, 0, M.col(0x7a573a)).box(0.08, 0.08, 0.16, lw - 0.12, 1.05, 0, M.col(0xb0a070)).mesh()); g.add(dg);
      const [dx, dz] = toWorld(p, 0, hd); p.door = { g: dg, open: 0, target: 0, wx: dx, wz: dz, obb: addObb(dx, dz, door / 2, 0.12, p.a) }; p.door.obb.door = true; }
    { const SG = { station: ['SHERIFF', 5.4, 0.95, { bg: '#1c2a20', fg: '#ecdcae' }], diner: ['DINER', 6.4, 1.3, { bg: '#7a1f1a', fg: '#fff0cc', border: '#f2d98a' }], clinic: ['CLINIC', 5.2, 1.0, { bg: '#e8ece8', fg: '#2a4a5a', cross: true, border: '#2a4a5a' }], church: ['CHAPEL', 3.2, 0.6, { bg: '#e6e0cc', fg: '#3a3026', border: '#3a3026' }] }[p.kind];
      if (SG) { const sb = S.board(...SG), sy = p.kind === 'church' ? 3.0 : Htot + 0.3 + SG[2] / 2; sb.position.set(p.kind === 'church' ? door / 2 + 2.2 : 0, sy, hd + (p.kind === 'church' ? 0.3 : 0.7)); g.add(sb); if (p.kind !== 'church') { const lb = new M.Builder(); for (const sx of [-1, 1]) lb.box(0.14, 0.34, 0.14, sx * (SG[1] / 2 - 0.4), Htot + 0.15, hd + 0.7, M.col(0x2a241e)); g.add(lb.mesh()); } } }
    { const rd = (lx, lz) => { const [wx, wz] = toWorld(p, lx, lz); return W.roadDist(wx, wz); }, yb = S.yardProps(p.kind, hw, hd, door, rd, hrng); if (yb.p.length) g.add(yb.mesh());
      const vd = S.villageDetail(p.kind, hw, hd, door, rd, rng(Math.imul(Math.round(p.at[0] * 5), 104729) ^ (Math.round(p.at[1] * 11) + 9))); if (vd.b.p.length) g.add(vd.b.mesh()); for (const L of vd.lantern) g.add(S.lantern(L)); }   // W5 village detail

    // roof (prism) hidden when the player is inside
    const rw = w + 1.2, r = rw / Math.sqrt(3), roofGeo = new THREE.CylinderGeometry(r, r, d + 1.2, 3).rotateX(-Math.PI / 2);
    const roof = new THREE.Mesh(roofGeo, S.roofMat(p.kind, new THREE.Color().fromArray(roofC).getHex())); roof.scale.set(1, Math.min(p.kind === 'house' ? 0.3 * w : 0.22 * w, 6.5) / (1.5 * r), 1);
    roof.position.set(0, Htot + r * 0.5 * roof.scale.y, 0); g.add(roof); p.roof = roof; W.roofs.push(p);
    if (['house', 'diner', 'clinic', 'mansion', 'cabin', 'station', 'barn'].includes(p.kind)) { const roofH = roof.scale.y * 1.5 * r, cb = new M.Builder(), xs = p.kind === 'mansion' ? [-w * 0.3, w * 0.3] : [w * (hrng() < 0.5 ? -0.2 : 0.2)];
      for (const x of xs) { const hAt = roofH * (1 - Math.abs(x) / (rw / 2)), y0c = Htot + hAt * 0.4, y1c = Htot + roofH + 0.9, cz = -hd * 0.35, cw = p.kind === 'mansion' ? 1.2 : 0.85;
        (p.chimneys || (p.chimneys = [])).push([x, y1c + 0.4, cz]); cb.box(cw, y1c - y0c, cw, x, (y0c + y1c) / 2, cz, M.col(0x9a5a48)); cb.box(cw + 0.2, 0.14, cw + 0.2, x, y1c, cz, M.col(0x6a6a68)); cb.cyl(0.14, 0.17, 0.3, 6, x, y1c + 0.2, cz, M.col(0x7a4a3a)); }
      g.add(cb.mesh(MM.brick)); }

    if (p.kind === 'lighthouse') { roof.geometry = new THREE.ConeGeometry(Math.hypot(w, d) * 0.62, 2.8, 4).rotateY(Math.PI / 4); roof.scale.set(1, 1, 1); roof.material = new THREE.MeshLambertMaterial({ color: 0x9a2f2f }); roof.position.set(0, Htot + 1.4, 0);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff0b0 })); lamp.position.set(0, Htot - 1.1, 0); g.add(lamp); p.lampMesh = lamp; lamp.visible = false;
      // gallery with railing round the lantern floor, and a slow sweeping beam of light at night
      { const gy = p.levelY(levels.length - 1) + 0.12, ga = new M.Builder(), pc = M.col(0x2a2a2c), rc = M.col(0xe8e4da), gw = w + 2.2, gd = d + 2.2;
        for (const [sx, sz, lw, ld] of [[0, 1, gw, 1.1], [0, -1, gw, 1.1], [1, 0, 1.1, d], [-1, 0, 1.1, d]]) ga.box(lw, 0.18, ld, sx * (sx ? hw + 0.55 : 0), gy - 0.1, sz * (sz ? hd + 0.55 : 0), pc);
        for (let i = 0; i <= 12; i++) { const t = -gw / 2 + (i / 12) * gw; for (const z of [-gd / 2, gd / 2]) ga.box(0.05, 1.0, 0.05, t, gy + 0.5, z, rc); } for (let i = 1; i < 6; i++) { const t = -gd / 2 + (i / 6) * gd; for (const x of [-gw / 2, gw / 2]) ga.box(0.05, 1.0, 0.05, x, gy + 0.5, t, rc); }
        for (const z of [-gd / 2, gd / 2]) { ga.box(gw, 0.06, 0.06, 0, gy + 1.0, z, rc); ga.box(gw, 0.04, 0.04, 0, gy + 0.55, z, rc); } for (const x of [-gw / 2, gw / 2]) { ga.box(0.06, 0.06, gd, x, gy + 1.0, 0, rc); ga.box(0.04, 0.04, gd, x, gy + 0.55, 0, rc); }
        g.add(ga.mesh());
        const beam = new THREE.Group(), bg = new THREE.ConeGeometry(9, 170, 18, 1, true).rotateZ(Math.PI / 2).translate(85, 0, 0).rotateZ(-0.075), bmat = new THREE.MeshBasicMaterial({ color: 0xfff0c0, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });   // W7: a long, tilted beam that fades with distance and sweeps over the treetops
        { const pa = bg.attributes.position, ca = new Float32Array(pa.count * 3); for (let i = 0; i < pa.count; i++) { const t = Math.max(0, Math.min(1, Math.hypot(pa.getX(i), pa.getY(i)) / 170)), k = Math.pow(1 - t, 1.6) * (t < 0.01 ? 0.3 : 1); ca[i * 3] = ca[i * 3 + 1] = ca[i * 3 + 2] = k; } bg.setAttribute('color', new THREE.BufferAttribute(ca, 3)); }
        for (const k of [0, 1]) { const bm = new THREE.Mesh(bg, bmat); bm.rotation.y = k * Math.PI; beam.add(bm); } beam.position.set(0, Htot - 1.1, 0); g.add(beam);
        const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowTex(), color: 0xfff0c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); flare.scale.set(14, 14, 1); flare.position.copy(beam.position); flare.userData.noAO = true; g.add(flare); p.beam = beam;
        beam.children[0].onBeforeRender = (rr, sc, cam) => { if (typeof window !== 'undefined' && window.__freezeFx) return; const t = performance.now() / 1000; beam.rotation.y = t * 0.7; bmat.opacity = lamp.visible ? 0.2 : 0; const a = beam.rotation.y, bx = Math.cos(a), bz = -Math.sin(a), wx = cam.position.x - p.at[0], wz = cam.position.z - p.at[1], wl = Math.hypot(wx, wz) || 1, al = Math.max(0, (bx * wx + bz * wz) / wl, -(bx * wx + bz * wz) / wl); flare.material.opacity = lamp.visible ? Math.pow(al, 12) * 0.9 : 0; }; } }
    if (p.kind === 'church') { const tx = hw + 1.6, t = new M.Builder().box(2.6, 7, 2.6, tx, 3.5, hd - 1.6, cw).cone(2.2, 3, 4, tx, 8.5, hd - 1.6, roofC, 0, Math.PI / 4, 0); g.add(t.mesh()); addWall(tx, hd - 1.6, 1.4, 1.4); }
    // talisman plaque next to the door
    const tal = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.08), new THREE.MeshBasicMaterial({ color: 0x66d6ff })); tal.position.set(door / 2 + 0.55, 1.5, hd - th / 2 - 0.06);   // the talisman hangs on the INSIDE of the front wall, beside the door g.add(tal);
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.1), new THREE.MeshLambertMaterial({ color: 0x55534f })); stone.position.set(door / 2 + 0.55, 1.5, hd - th / 2 - 0.02); g.add(stone);
    p.talisman = { mesh: tal, stone, hp: p.protected ? 100 : 0, place: p.id, lx: door / 2 + 0.55, lz: hd + 1.3 }; [p.talisman.wx, p.talisman.wz] = toWorld(p, door / 2 + 0.55, hd - 0.9); if (!p.protected) { tal.visible = false; stone.visible = false; p.talisman.taken = true; } W.talismans.push(p.talisman);
    // interior
    let ib = new M.Builder(), wood = M.col(0x6a4f36), cloth = M.col(0x8c4a4a);
    const bedAt = [-hw + 1.4, -hd + 1.6], PL = ['house', 'station', 'diner', 'clinic', 'church', 'mansion', 'lighthouse'].includes(p.kind) ? planInterior(p, w, d, levels) : null;
    if (PL) { // rooms, partition walls with doorways, and furniture (every item and wall is a collider on its own floor)
      const WALLC = M.col(0xcdc3ae), TR = WALL_T, addCol = (lx, lz, hx, hz, lv) => { const [wx, wz] = toWorld(p, lx, lz); addObb(wx, wz, hx, hz, p.a, false, lv); };
      const builderOf = k => k === 0 ? ib : (lvI[k] || (lvI[k] = new M.Builder()));
      PL.levels.forEach((lvl, k) => { const B = builderOf(k), y0 = k === 0 ? 0.09 : p.levelY(k) + 0.11, HL = (k === 0 ? H : levels[k]) - (k === 0 ? 0.1 : 0.2);
        for (const wl of lvl.walls) { const gs = wl.gaps.slice().sort((a, b2) => a[0] - b2[0]), seg = (a0, a1) => { const len = a1 - a0; if (len < 0.05) return; const mid = (a0 + a1) / 2; if (wl.bars) { const BC = M.col(0x1d1d20); for (let t = a0 + 0.1; t < a1; t += 0.17) { if (wl.ax === 'x') B.box(0.035, 2.3, 0.035, t, y0 + 1.15, wl.c, BC); else B.box(0.035, 2.3, 0.035, wl.c, y0 + 1.15, t, BC); } if (wl.ax === 'x') { B.box(len, 0.07, 0.07, mid, y0 + 2.3, wl.c, BC); B.box(len, 0.07, 0.07, mid, y0 + 0.1, wl.c, BC); addCol(mid, wl.c, len / 2, 0.06, k); } else { B.box(0.07, 0.07, len, wl.c, y0 + 2.3, mid, BC); B.box(0.07, 0.07, len, wl.c, y0 + 0.1, mid, BC); addCol(wl.c, mid, 0.06, len / 2, k); } }
          else if (wl.ax === 'x') { B.box(len, HL, TR, mid, y0 + HL / 2, wl.c, WALLC); addCol(mid, wl.c, len / 2, TR / 2, k); } else { B.box(TR, HL, len, wl.c, y0 + HL / 2, mid, WALLC); addCol(wl.c, mid, TR / 2, len / 2, k); } };
          let cur = wl.a0; for (const [g0, g1] of gs) { seg(cur, g0); const gw = g1 - g0, gm = (g0 + g1) / 2; if (HL > 2.3) { if (wl.ax === 'x') B.box(gw, HL - 2.15, TR, gm, y0 + 2.15 + (HL - 2.15) / 2, wl.c, WALLC); else B.box(TR, HL - 2.15, gw, wl.c, y0 + 2.15 + (HL - 2.15) / 2, gm, WALLC); } cur = g1; } seg(cur, wl.a1); }
        for (const it of lvl.items) { const G = itemGeometry(it); for (const [bw, bh, bd, bx, by, bz, ck] of G.boxes) B.box(bw, bh, bd, bx, y0 + by, bz, M.col(ICOL[ck] ?? 0x888888)); if (G.fp) addCol(G.fp.x, G.fp.z, G.fp.hx, G.fp.hz, k); } });
      p.plan = PL; p.bedLocal = PL.spots[0];
    }
    if (!PL && p.kind === 'station') { ib.box(2.4, 0.9, 1.1, -2, 0.5, -hd + 2, wood); ib.box(0.6, 0.35, 0.4, -2, 1.1, -hd + 2, M.col(0x2b2f2c)); ib.box(3, 2.2, 0.1, hw - 0.3, 1.1, 0, M.col(0x3a3d3a)); for (let i = 0; i < 3; i++) ib.box(2, 2.4, 0.06, hw - 2, 1.2, -hd + 1.5 + i * 2.2, M.col(0x22262b)); }
    else if (!PL && p.kind === 'diner') { ib.box(6, 1, 0.8, 0, 0.5, -hd + 1.2, wood); for (let i = 0; i < 5; i++) ib.cyl(0.25, 0.25, 0.7, 6, -2.4 + i * 1.2, 0.4, -hd + 2.2, M.col(0x9a2f2f)); for (const x of [-4, 4]) { ib.box(1.6, 0.1, 1.2, x, 0.85, 1, wood); ib.box(0.1, 0.85, 0.1, x, 0.4, 1, wood); } }
    else if (!PL && p.kind === 'church') { for (let i = 0; i < 4; i++) for (const x of [-1.8, 1.8]) ib.box(2.2, 0.5, 0.5, x, 0.35, -hd + 2.5 + i * 1.8, wood); ib.box(2, 1, 0.8, 0, 0.5, -hd + 0.8, M.col(0xcfc8b8)); }
    else if (!PL && p.kind === 'clinic') { for (const x of [-2.5, 0, 2.5]) { ib.box(1, 0.5, 2.1, x, 0.4, -hd + 1.8, M.col(0xdedede)); ib.box(0.9, 0.12, 0.5, x, 0.72, -hd + 0.9, M.col(0xeeeeee)); } }
    else if (!PL && p.kind === 'mansion') { ib.box(7, 0.2, 2, 0, 0.85, 0, wood); for (let i = -3; i <= 3; i++) { ib.box(0.8, 0.5, 0.5, i * 1.1, 0.4, -1.5, wood); ib.box(0.8, 0.5, 0.5, i * 1.1, 0.4, 1.5, wood); } for (const x of [-6, -3, 0, 3, 6]) { ib.box(1, 0.45, 2, x, 0.3, -hd + 2, wood); ib.box(0.95, 0.1, 1.9, x, 0.6, -hd + 2, cloth); } }
    if (!PL && (p.kind === 'house' || p.kind === 'station' || p.kind === 'mansion' || p.kind === 'clinic')) { ib.box(1.0, 0.45, 2.0, bedAt[0], 0.3, bedAt[1], wood); ib.box(0.95, 0.12, 1.9, bedAt[0], 0.58, bedAt[1], cloth); p.bedLocal = bedAt; }
    if (!PL && p.kind === 'house') { ib.box(1.4, 0.8, 0.8, hw - 1.6, 0.4, -hd + 1.2, wood); ib.box(0.5, 0.5, 0.5, hw - 1, 1.0, -hd + 1.2, M.col(0x7d8a6a)); }
    if (!PL) for (let k = 1; k < levels.length; k++) { const ibBase = ib; ib = lvI[k] = new M.Builder(); const yk = p.levelY(k) + 0.11, att = k === levels.length - 1 && levels.length > 2 || (levels.length === 2 && k === 1 && p.kind === 'house' && false);
      const beds = p.kind === 'mansion' && k === 1 ? 5 : 1; for (let i = 0; i < beds; i++) { const bx = -hw + 3.2 + (i % 3) * 2.6, bz = hd - 2.2 - Math.floor(i / 3) * 3; ib.box(1.0, 0.45, 2.0, bx, yk + 0.25, bz, wood); ib.box(0.95, 0.12, 1.9, bx, yk + 0.52, bz, cloth); }
      ib.box(1.2, 1.9, 0.5, hw - 1, yk + 0.95, -hd + 0.5, wood);
      const T2 = (id, kind, label, lx, lz, extra = {}) => { const [x, z] = toWorld(p, lx, lz); W.interactables.push({ id: p.id + ':' + id + k, kind, place: p.id, level: k, label, x, z, r: 1.9, ...extra }); };
      T2('wardrobe', 'search', 'Search the wardrobe', hw - 1, -hd + 1.5);
      if (p.kind === 'mansion' && k === 1) { ib.box(2.6, 0.9, 1.1, 0, yk + 0.45, 0, wood); T2('ledger', 'look', "Read Donna's ledger", 0, 1.3, { name: "Donna's ledger", desc: 'Columns of names and nights. Who stood watch, who chopped, who ate. Some names have a line through them. The last page lists rules for Colony House, the first of which is: nobody sleeps here for free.' }); }
      if (k === levels.length - 1 && levels.length > 2) { ib.box(1.4, 0.8, 0.9, -hw + 2, yk + 0.4, hd - 2, wood); T2('trunk', 'search', 'Open the old trunk', -hw + 2, hd - 3.1); T2('attic', 'look', 'Look through the dusty attic window', 0, hd - 0.9, { name: 'Attic window', desc: 'From up here the whole valley is visible: the town, the dark line of the woods, the lighthouse far away, and a thin straight scar in the trees to the north where the arrival road runs. Nothing moves out there in the daylight.' }); } ib = ibBase; }
    g.add(ib.mesh());
    // every upper floor is its own group so the ceiling and everything above can be hidden while you are inside on a lower floor
    p.levelGroups = [];
    for (let k = 1; k < levels.length; k++) { const lg = new THREE.Group(); lg.add(lvB[k].mesh(MM.siding)); if (lvI[k]) lg.add(lvI[k].mesh());
      if (lvW[k].p.length) { const wm2 = lvW[k].mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); wm2.material = wm2.material.clone(); lg.add(wm2); W.windows.push({ place: p, mat: wm2.material }); } if (lvG[k].p.length) lg.add(lvG[k].mesh(glassMat));
      g.add(lg); p.levelGroups[k] = lg; }
    if (PL) { const A = PL.anchors, T = (id, kind, label, a, r = 1.9, extra = {}) => { const [x, z] = toWorld(p, a[0], a[1]); W.interactables.push({ id: p.id + ':' + id + (a[2] ? a[2] : ''), kind, place: p.id, label, x, z, r, ...(a[2] ? { level: a[2] } : {}), ...extra }); };
      if (p.kind === 'house' && A.cupboard) T('cupboard', 'search', 'Search the cupboard', A.cupboard, 1.8);
      if (p.kind === 'station') { T('radio', 'radio', 'Use the radio', A.radio, 1.8); T('notebook', 'read', "Read Boyd's notebook", A.notebook, 1.8); }
      if (p.kind === 'diner') T('counter', 'food', 'Take food from the counter', A.counter, 1.8);
      if (p.kind === 'clinic') T('cabinet', 'search', 'Search the medicine cabinet', A.cabinet, 1.8);
      if (p.kind === 'church') T('altar', 'altar', 'Pray at the altar', A.altar, 1.8);
      if (p.kind === 'lighthouse' && A.telescope) T('telescope', 'telescope', 'Look through the telescope', A.telescope, 2.0);
      if (p.kind === 'mansion') { T('table', 'search', 'Search the long table', A.table, 2.8); T('ledger', 'look', "Read Donna's ledger", A.ledger, 1.8, { name: "Donna's ledger", desc: 'Columns of names and nights. Who stood watch, who chopped, who ate. Some names have a line through them. The last page lists rules for Colony House, the first of which is: nobody sleeps here for free.' }); }
      PL.levels.forEach((lvl, k) => { if (!k) return; const wd = lvl.items.find(i => i.t === 'wardrobe'), tr = lvl.items.find(i => i.t === 'trunk'); if (wd) T('wardrobe', 'search', 'Search the wardrobe', [wd.x + [0, 1, 0, -1][wd.dir] * 1.0, wd.z + [1, 0, -1, 0][wd.dir] * 1.0, k], 1.9); if (tr && k === levels.length - 1 && levels.length > 2) T('trunk', 'search', 'Open the old trunk', [tr.x + [0, 1, 0, -1][tr.dir] * 0.95, tr.z + [1, 0, -1, 0][tr.dir] * 0.95, k], 1.9); if (A.attic && k === levels.length - 1 && levels.length > 2) T('attic', 'look', 'Look through the dusty attic window', A.attic, 1.9, { name: 'Attic window', desc: 'From up here the whole valley is visible: the town, the dark line of the woods, the lighthouse far away, and the single road running through it all. Nothing moves out there in the daylight.' }); });
    }
    if (!PL) { const T = (id, kind, label, lx, lz, r = 1.6) => { const [x, z] = toWorld(p, lx, lz); W.interactables.push({ id: p.id + ':' + id, kind, place: p.id, label, x, z, r }); };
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
    p.interior = PL ? (r) => { const q = PL.spots[Math.floor(r() * PL.spots.length) % PL.spots.length]; return toWorld(p, q[0], q[1]); } : (r) => toWorld(p, (r() - 0.5) * (w - 2.4), (r() - 0.5) * (d - 3.2));
    p.bed = p.bedLocal ? toWorld(p, p.bedLocal[0] + 0.0, p.bedLocal[1]) : toWorld(p, 0, -hd + 1.2);
    p.light = p.kind !== 'landmark';
    W.group.add(g); W.places[p.id] = p;
  }
  for (const p of pack.places) {
    if (p.size) buildPlace(p);
    else { // landmarks
      p.a = 0; const g = new THREE.Group(), y = heightAt(p.at[0], p.at[1]); g.position.set(p.at[0], y, p.at[1]); p.y = y;
      const mk = { bottletree: S.bottleTree, lighthouse: M.makeLighthouse, radiotower: () => S.retexture(M.makeRadioTower(), MM.metal), cave: S.caveMouth, cemetery: () => S.retexture(M.makeGraves(), MM.stone), graves: () => S.retexture(M.makeGraves(), MM.stone), invertedtree: M.makeInvertedTree, ruinedchurch: () => S.retexture(M.makeRuin(), MM.stone), altars: () => S.retexture(M.makeStones(7, 6), MM.rock), rv: M.makeRV, watertower: () => S.retexture(M.makeWaterTower(), MM.metal), mine: S.caveMouth }[p.id];
      if (mk) { const o = mk(); g.add(o); p.obj = o; }
      if (p.id === 'radiotower' && p.obj) { const lamp = p.obj.userData.lamp, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowTex(), color: 0xff3020, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.set(5, 5, 1); sp.userData.noAO = true; lamp.add(sp);   // W7: blinking red beacons (the game toggles the top lamp; the mid-height pair alternates in the ambient tick)
        W.beacons = W.beacons || []; for (const y of [14.2, 21.2]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff2a1a })), s2 = sp.clone(); s2.material = sp.material.clone(); s2.scale.set(4, 4, 1); m.position.set(0.1, y, 0.1); m.add(s2); p.obj.add(m); W.beacons.push({ m, y }); } }
      if (p.id === 'watertower' && p.obj) { const mats = []; p.obj.traverse(q => { if (q.isMesh) { q.material = q.material.clone(); mats.push(q.material); } }); W.silhouette = mats;   // W7: dark silhouette against the dusk sky + a slow warning light
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff4a2a })), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowTex(), color: 0xff4a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.set(5, 5, 1); m.add(sp); m.position.set(0, 21.5, 0); p.obj.add(m); W.beacons = W.beacons || []; W.beacons.push({ m, y: 21.5, slow: true }); }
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
  [[12, -130, 0.4], [-12, 140, 2.8], [44, 12, 1.2], [-24, 205, 0.2], [14, -230, 2.0]].forEach(([x, z, a], i) => { const w = M.makeWreck(); w.position.set(x, heightAt(x, z), z); w.rotation.y = a; W.group.add(w); addObb(x, z, 1.0, 2.2, a); W.interactables.push({ id: 'wreck:' + i, kind: 'search', label: 'Search the wrecked car', x, z, r: 3.3 }); });
  // ---------- fallen tree + crows ----------
  { const f = S.fallenTree(road.fallenTree.len), at = road.fallenTree.at, y = heightAt(at[0], at[1]); f.position.set(at[0], y, at[1] + 0); W.group.add(f); W.fallenTree = f;
    addObb(at[0], at[1], road.fallenTree.len / 2 + 1, 1.5, 0); for (let i = 0; i < 8; i++) addCircle(at[0] - 8 + i * 2.3, at[1] + (i % 2 ? 0.6 : -0.5), 1.2);
    const crows = M.makeCrows(10); crows.position.set(at[0], y, at[1]); W.group.add(crows); W.crows = crows; }
  // ---------- forest + undergrowth + points of interest (chunked, instanced, endless) ----------
  const CH = 160, K = S.forestKit(), chunks = new Map(), UND = { bush: K.under.bush, fern: K.under.fern, tuft: K.under.tuft, rock: [{ geo: M.rockGeometry(), mat: MM.rock }], log: K.under.log, stump: K.under.stump, flowerY: K.under.flowerY, flowerW: K.under.flowerW, flowerP: K.under.flowerP, mushroom: K.under.mushroom, reed: K.under.reed, rockc: K.under.rockc, branch: K.under.branch, moss: K.under.moss };
  W.lowDetail = typeof location !== 'undefined' && /[?&]q=low/.test(location.search);   // low tier (and the software-GL tests): no grass tufts
  // dread: places where the creatures and the old things live: dead trees, grey ground, mist
  const DREAD = ['cave', 'mine', 'ruinedchurch', 'altars', 'invertedtree', 'cemetery'].map(id => pack.places.find(p => p.id === id)).filter(Boolean);
  W.dread = (x, z) => { let m = 0; for (const p of DREAD) { const d = Math.hypot(x - p.at[0], z - p.at[1]); if (d < 160) m = Math.max(m, 1 - smoothstep(25, 160, d)); } return m; };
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
  const blockedAt = (x, z, pad = 0) => { if (W.roadDist(x, z) < 4.5 + pad) return true; for (const b of placeBlock) if (Math.hypot(x - b.x, z - b.z) < b.r + pad) return true; return false; };
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), cc = new THREE.Color(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const fill = (g, meshes, parts, arr, mul = 1, tint = 1) => { if (!arr.length) return; for (const part of parts) { const im = new THREE.InstancedMesh(part.geo, part.mat, arr.length);
    arr.forEach((t, i) => { ee.set(0, t[4], 0); qq.setFromEuler(ee); m4.compose(v3.set(t[0], t[1], t[2]), qq, s3.set(t[3] * mul, t[3] * t[5] * mul, t[3] * mul)); im.setMatrixAt(i, m4); const h1 = hash2(i, 3, 3), h2 = hash2(i, 5, 5), h3 = hash2(i, 8, 8); im.setColorAt(i, cc.setRGB((0.82 + h1 * 0.34) * tint, (0.86 + h2 * 0.3) * tint, (0.8 + h3 * 0.3) * tint)); });
    im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; if (part.mat.alphaTest > 0) im.userData.noAO = true; g.add(im); meshes.push(im); } };
  function* buildChunk(cx, cz) {   // generator (see the job queue): yields between rows when the frame budget is spent; the random stream and the result are identical to a one-go build
    const key = cx * 1000 + cz, trees = {}, und = { bush: [], rock: [], log: [], stump: [], fern: [], sapling: [], flowerY: [], flowerW: [], flowerP: [], mushroom: [], reed: [], rockc: [], branch: [], moss: [] }, cols = [], pois = [], off = cz * CH >= LP.zc ? LP.P : 0, fcz = cz - off / CH, r = rng(Math.imul(cx + 5000, 73856093) ^ Math.imul(fcz + 5000, 19349663) ^ pack.forestSeed), sp = 6.5; // chunks of the copy zone are generated from the land they copy (fcz) and placed LP.P further south
    const g = new THREE.Group(), blocked = (x, z, pad = 0) => blockedAt(x, z, pad), addTree = (kind, x, y, z, sc, rot, sy) => { const vi = Math.floor(r() * K.species[kind].length), k = kind * 10 + vi; (trees[k] || (trees[k] = [])).push([x, y, z, sc, rot, sy]); };
    for (let gx = 0; gx < CH / sp; gx++) { if (over()) yield; for (let gz = 0; gz < CH / sp; gz++) {
      const x = cx * CH + (gx + r()) * sp, zs = fcz * CH + (gz + r()) * sp, z = zs + off, dd = Math.hypot(x, zs), w = wilderness(x, zs), y = heightAt(x, z); if (y < -0.45) continue;
      let den = 0.62 + (w.dens - 0.5) * 1.1; den *= (1 - w.meadow * 0.88) * (1 - w.bog * 0.55) * (y > 10 ? 1 - smoothstep(10, 22, y) * 0.8 : 1);
      const arrival = zs < -150 && zs > -2100 && Math.abs(x + 15) < 150, rdA = arrival ? W.roadDist(x, zs) : 99; if (arrival && rdA < 55) { den = Math.max(den, 0.99 - smoothstep(25, 55, rdA) * 0.3); w.meadow = 0; w.bog = 0; } // the forest walls the arrival road on both sides, as in the series
      const dr = W.dread(x, zs); den *= 1 - dr * 0.45;
      if (r() > den * smoothstep(250, 330, Math.hypot(x, (zs - 30) * 0.8))) continue; if (blocked(x, zs)) continue; if (Math.hypot(x - lake.at[0], zs - lake.at[1]) < lake.r * 0.95) continue;
      const v = r(); let kind = w.bog > 0.4 ? (v < 0.5 ? 2 : 1) : y > 12 ? (v < 0.85 ? 0 : 2) : v < 0.52 ? 0 : v < 0.64 ? 3 : v < 0.92 ? 1 : 2; if (dr > 0.2 && r() < dr * 0.85) kind = 2;
      addTree(kind, x, y, z, 0.8 + r() * 0.7, r() * 6.28, 0.8 + r() * 0.4); cols.push(addCircle(x, z, 0.55));
      if (arrival && rdA < 42 && r() < 0.65) { const x2 = x + (r() - 0.5) * 5, z2 = z + (r() - 0.5) * 5, y2 = heightAt(x2, z2); if (y2 > -0.45 && W.roadDist(x2, z2 - off) > 4.5) { addTree(r() < 0.7 ? 0 : 1, x2, y2, z2, 0.9 + r() * 0.8, r() * 6.28, 0.85 + r() * 0.4); cols.push(addCircle(x2, z2, 0.55)); } } // a second, tighter row of trees along the road
    } }
    for (let gx = 0; gx < CH / 3.4; gx++) { if (over()) yield; for (let gz = 0; gz < CH / 3.4; gz++) { // undergrowth: denser, no colliders except big rocks
      const x = cx * CH + (gx + r()) * 3.4, zs = fcz * CH + (gz + r()) * 3.4, z = zs + off, dd = Math.hypot(x, zs); if (Math.hypot(x, (zs - 30) * 0.8) < 270 || r() > 0.3) continue; const y = heightAt(x, z); if (y < -0.4 || blocked(x, zs)) continue;
      const w = wilderness(x, zs), v = r(), sc = 0.7 + r() * 0.8; let k = v < 0.3 ? 'bush' : v < 0.5 ? 'fern' : v < 0.64 ? 'rock' : v < 0.74 ? 'log' : v < 0.82 ? 'stump' : 'sapling'; if (y > 9 && v > 0.3) k = 'rock'; if (w.meadow > 0.5 && v < 0.7) k = 'fern';
      if (k === 'sapling') und[k].push([x, y, z, 0.22 + r() * 0.2, r() * 6.28, 1, Math.floor(r() * 2)]); else und[k].push([x, y, z, sc, r() * 6.28, 1]); if (k === 'rock' && sc > 1.1) cols.push(addCircle(x, z, 0.75 * sc));
    } }
    // W4 ground cover per biome (flowers in meadows, mushrooms/moss/branches in the dark forest, reeds at the shore, rock clusters on the heights): its own random stream, folded coordinates -> identical on both sides of the loop seam
    { const r2 = rng(Math.imul(cx + 7000, 73856093) ^ Math.imul(fcz + 7000, 19349663) ^ (pack.forestSeed + 301)), step = 4.2, thin = W.lowDetail ? 0.5 : 1;
      for (let gx = 0; gx < CH / step; gx++) { if (over()) yield; for (let gz = 0; gz < CH / step; gz++) {
        const x = cx * CH + (gx + r2()) * step, zs = fcz * CH + (gz + r2()) * step, z = zs + off, q = r2(), v = r2(), sc = 0.8 + r2() * 0.7, rot = r2() * 6.28;
        if (q > 0.36 * thin || Math.hypot(x, (zs - 30) * 0.8) < 262) continue; const y = heightAt(x, z); if (y < -0.55 || blocked(x, zs, 0.5)) continue;
        const w = wilderness(x, zs), patch = fbm(x / 13, zs / 13, 5); let k = null;
        if (y < 0.55) k = v < 0.6 ? 'reed' : 'moss';
        else if (y > 7.5) k = v < 0.55 ? 'rockc' : v < 0.8 ? 'moss' : 'branch';
        else if (w.meadow > 0.3) { if (patch > 0.52) k = v < 0.34 ? 'flowerY' : v < 0.66 ? 'flowerW' : 'flowerP'; else if (v > 0.9) k = 'rockc'; }
        else if (w.dens > 0.52) k = v < 0.26 ? 'mushroom' : v < 0.5 ? 'moss' : v < 0.7 ? 'branch' : v < 0.86 ? 'rockc' : null;
        else k = v < 0.14 && patch > 0.5 ? 'flowerW' : v < 0.26 && patch > 0.55 ? 'flowerY' : v < 0.45 ? 'rockc' : v < 0.7 ? 'branch' : v < 0.85 ? 'moss' : null;
        if (!k || !UND[k]) continue; und[k].push([x, y, z, k === 'moss' ? 0.9 + sc * 0.8 : k === 'reed' ? 0.9 + sc * 0.5 : sc, rot, 1]); } } }
    if (over()) yield;
    // points of interest: at most one per chunk cell, never in the town, deterministic
    if (Math.hypot((cx + 0.5) * CH, (fcz + 0.5) * CH) > 280 && r() < 0.5) { const px = cx * CH + 20 + r() * (CH - 40), pzs = fcz * CH + 20 + r() * (CH - 40), pz = pzs + off, py = heightAt(px, pz), def = POI[Math.floor(r() * POI.length)];
      if (py > -0.2 && !blocked(px, pzs, 14) && W.roadDist(px, pzs) > 22) { const o = def.make(); o.position.set(px, py, pz); o.rotation.y = r() * 6.28; g.add(o); cols.push(addCircle(px, pz, def.r)); pois.push({ x: px, z: pz, kind: def.kind, name: { en: def.name, nl: def.name }, desc: def.desc, id: 'poi:' + key }); } }
    const meshes = [], hi = [], lo = [], small = [];
    for (const k in trees) { if (over()) yield; const kind = Math.floor(k / 10), vi = k % 10, mul = kind === 1 ? 0.95 : kind === 2 ? 1 : 0.8; fill(g, hi, K.species[kind][vi].hi, trees[k], mul); fill(g, lo, K.species[kind][vi].lo, trees[k], mul); }
    for (const k in und) { if (k === 'sapling') { for (let vi = 0; vi < 2; vi++) fill(g, small, K.sapling[vi].lo, und[k].filter(t => t[6] === vi), 1); } else fill(g, small, UND[k], und[k], 1); }
    meshes.push(...hi, ...lo, ...small); for (const m of lo) m.visible = false;
    W.group.add(g); chunks.set(key, { g, cx, cz, cols, pois, meshes, hi, lo, small, fcz, off, tufts: null });
  }
  // grass tufts (dense, only near the player): built lazily per chunk when you get close, from the same seeds on both sides of the loop seam
  function addTufts(ch) {
    const { cx, fcz, off } = ch, r = rng(Math.imul(cx + 9000, 83492791) ^ Math.imul(fcz + 9000, 2654435761) ^ (pack.forestSeed + 77)), arr = [], step = 2.0;
    for (let gx = 0; gx < CH / step; gx++) for (let gz = 0; gz < CH / step; gz++) { const x = cx * CH + (gx + r()) * step, zs = fcz * CH + (gz + r()) * step, z = zs + off, q = r(), sc = 0.8 + r() * 0.9, rot = r() * 6.28; if (q > 0.7) continue; const y = heightAt(x, z); if (y < -0.3 || blockedAt(x, zs, 0.6)) continue; arr.push([x, y, z, sc, rot, 1]); }
    ch.tufts = true; const meshes = []; fill(ch.g, meshes, UND.tuft, arr, 1); ch.tuftMeshes = meshes; for (const m of meshes) ch.meshes.push(m);
  }

  let lastFX = 1e9, lastFZ = 1e9;
  W.updateForest = (px, pz, radius = 420, budget = 2) => {
    if (W.water) W.water.position.set(px, -0.9, pz);
    const first = chunks.size === 0, cs = centers(px, pz), need = terrainNeed(px, pz, radius, cs); let tb = first || budget > 100 ? 400 : 1;
    for (const [qx, qz] of cs) { const c0 = Math.floor((qx - radius) / CH), c1 = Math.floor((qx + radius) / CH), z0 = Math.floor((qz - radius) / CH), z1 = Math.floor((qz + radius) / CH);
      for (let cx = c0; cx <= c1; cx++) for (let cz = z0; cz <= z1; cz++) if (!chunks.has(cx * 1000 + cz) && !need.some(n => n[1] === 'f' && n[2] === cx && n[3] === cz)) need.push([Math.hypot((cx + 0.5) * CH - qx, (cz + 0.5) * CH - qz), 'f', cx, cz]); }
    schedule(need); pump(first || budget > 100 ? Infinity : W.buildMs); terrainDrop(radius, cs);
    for (const [k, ch] of chunks) { const d = Math.min(...cs.map(([qx, qz]) => Math.hypot((ch.cx + 0.5) * CH - qx, (ch.cz + 0.5) * CH - qz))), dv = Math.hypot((ch.cx + 0.5) * CH - px, (ch.cz + 0.5) * CH - pz);
      if (d > radius + CH * 2.5) { W.group.remove(ch.g); for (const o of ch.cols) removeCollider(o); for (const m of ch.meshes) m.dispose(); chunks.delete(k); } else { ch.g.visible = dv < Math.min(radius + CH * 0.7, 330 + CH * 0.5); const near = dv < 125; for (const m of ch.hi) m.visible = near; for (const m of ch.lo) m.visible = !near; for (const m of ch.small) m.visible = dv < 175; if (!W.lowDetail && d < 150 && !ch.tufts && !jobs.length && tb-- > 0) addTufts(ch); if (ch.tuftMeshes) for (const m of ch.tuftMeshes) m.visible = dv < 150; } }
    return need.length;
  };
  // nearest tree collider (radius 0.55) within r of x,z (used by the birds to find a crown to sit in)
  W.treeNear = (x, z, r) => { let best = null, bd = r; for (const ch of chunks.values()) { if (Math.abs((ch.cx + 0.5) * CH - x) > CH + r || Math.abs((ch.cz + 0.5) * CH - z) > CH + r) continue; for (const o of ch.cols) if (o.t === 0 && o.r === 0.55) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = [o.x, o.z]; } } } return best; };
  W._dbg = { chunks, tchunks };
  // ---------- indoor navigation: a fine grid per building floor (walls, doorways and furniture), A* with string pulling ----------
  const NC = 0.25, NR = 0.3;
  function navBuild(p, lv) {
    const hw = p.size[0] / 2, hd = p.size[1] / 2, nx = Math.ceil(p.size[0] / NC), nz = Math.ceil(p.size[1] / NC), blk = new Uint8Array(nx * nz), lvl = p.plan.levels[lv] || { walls: [], items: [] };
    const rect = (cx, cz, hx, hz) => { const i0 = Math.max(0, Math.floor((cx - hx - NR + hw) / NC)), i1 = Math.min(nx - 1, Math.floor((cx + hx + NR + hw) / NC)), j0 = Math.max(0, Math.floor((cz - hz - NR + hd) / NC)), j1 = Math.min(nz - 1, Math.floor((cz + hz + NR + hd) / NC)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) blk[j * nx + i] = 1; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = -hw + (i + 0.5) * NC, z = -hd + (j + 0.5) * NC; if (Math.abs(x) > hw - 0.4 || Math.abs(z) > hd - 0.4) blk[j * nx + i] = 1; }
    for (const wl of lvl.walls) { const gs = wl.gaps.slice().sort((a, b) => a[0] - b[0]); let cur = wl.a0; const seg = (a0, a1) => { if (a1 - a0 < 0.05) return; if (wl.ax === 'x') rect((a0 + a1) / 2, wl.c, (a1 - a0) / 2, 0.09); else rect(wl.c, (a0 + a1) / 2, 0.09, (a1 - a0) / 2); }; for (const [g0, g1] of gs) { seg(cur, g0); cur = g1; } seg(cur, wl.a1); }
    for (const it of lvl.items) { const G = itemGeometry(it); if (G.fp) rect(G.fp.x, G.fp.z, G.fp.hx, G.fp.hz); }
    if (lv >= 1 && p.stairs) rect(p.stairs.sx0, (p.stairs.sz0 + p.stairs.sz1) / 2, 0.9, (p.stairs.sz1 - p.stairs.sz0) / 2);
    return { nx, nz, blk, hw, hd };
  }
  W.navPath = (p, lv, ax, az, bx, bz) => {
    if (!p.plan) return null; const nav = (p._nav || (p._nav = []))[lv] || (p._nav[lv] = navBuild(p, lv)), { nx, nz, blk, hw, hd } = nav, f = p.fp;
    const toL = (x, z) => { const dx = x - p.at[0], dz = z - p.at[1]; return [dx * f.c - dz * f.s, dx * f.s + dz * f.c]; }, toW = (lx, lz) => [p.at[0] + lx * f.c + lz * f.s, p.at[1] - lx * f.s + lz * f.c];
    const cell = (lx, lz) => [Math.max(0, Math.min(nx - 1, Math.floor((lx + hw) / NC))), Math.max(0, Math.min(nz - 1, Math.floor((lz + hd) / NC)))];
    const nearestFree = (i, j) => { if (!blk[j * nx + i]) return [i, j]; for (let r = 1; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && !blk[jj * nx + ii]) return [ii, jj]; } return null; };
    const [al, bl] = [toL(ax, az), toL(bx, bz)], s0 = nearestFree(...cell(al[0], al[1])), g0 = nearestFree(...cell(bl[0], bl[1])); if (!s0 || !g0) return null;
    const N = nx * nz, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), heap = [], push = (k, fv) => { heap.push([fv, k]); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const sk = s0[1] * nx + s0[0], gk = g0[1] * nx + g0[0], h = (k) => { const dx = Math.abs((k % nx) - g0[0]), dz = Math.abs(Math.floor(k / nx) - g0[1]); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
    gs[sk] = 0; push(sk, h(sk)); let found = false;
    while (heap.length) { const [, k] = pop(); if (closed[k]) continue; closed[k] = 1; if (k === gk) { found = true; break; } const ci = k % nx, cj = (k - ci) / nx;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const kk = jj * nx + ii; if (blk[kk] || closed[kk]) continue; if (di && dj && (blk[cj * nx + ii] || blk[jj * nx + ci])) continue; const ng = gs[k] + (di && dj ? Math.SQRT2 : 1); if (ng < gs[kk]) { gs[kk] = ng; from[kk] = k; push(kk, ng + h(kk)); } } }
    if (!found) return null; const cells = []; for (let k = gk; k !== -1; k = from[k]) cells.push(k); cells.reverse();
    // thin the path: keep a cell only when the direction changes
    const pts = []; let pd = null; for (let i = 0; i < cells.length; i++) { const k = cells[i], x = -hw + ((k % nx) + 0.5) * NC, z = -hd + (Math.floor(k / nx) + 0.5) * NC; if (i && i < cells.length - 1) { const k0 = cells[i - 1], k1 = cells[i + 1], d1 = [(k % nx) - (k0 % nx), Math.floor(k / nx) - Math.floor(k0 / nx)], d2 = [(k1 % nx) - (k % nx), Math.floor(k1 / nx) - Math.floor(k / nx)]; if (d1[0] === d2[0] && d1[1] === d2[1]) continue; } pts.push(toW(x, z)); }
    return pts;
  };
  W.nearPois = (x, z, r) => { const out = []; for (const ch of chunks.values()) for (const p of ch.pois) if (Math.hypot(p.x - x, p.z - z) < r) out.push(p); return out; };
  W.allPois = () => { const out = []; for (const ch of chunks.values()) out.push(...ch.pois); return out; };
  W.tunnels = buildTunnels(W, pack);
  // place name lookup
  W.placeAt = (x, z) => { for (const id in W.places) { const p = W.places[id]; if (p.size && p.inside(x, z)) return p; } return null; };
  W.nearestPlace = (x, z, filter) => { let best = null, bd = 1e9; for (const id in W.places) { const p = W.places[id]; if (filter && !filter(p)) continue; const d = Math.hypot(x - p.at[0], z - p.at[1]); if (d < bd) { bd = d; best = p; } } return best; };
  return W;
}
