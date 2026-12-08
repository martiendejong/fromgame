// World II land: everything that is streamed around the player in cells, all deterministic from the (folded) cell coordinates so the road loop stays seamless.
//  small cells (96 m): rock outcrops, ruins and abandoned camps (tents, campfire remains, broken cars, a plane wreck, victims, carved marks), farmland,
//                       dirt trails to the points of interest with bridges and fords over water (item 2, 3, 5, 6)
//  feature cells (320 m): ponds with reeds and lily pads, meadow hills with flowers, mesas with cliff faces, cave hints and a waterfall (item 12)
// A cell is built per frame at most; geometry is merged or instanced (a few draw calls per cell).
import * as THREE from 'three';
import * as S from './scenery.js';
import { Builder, col, propMat, propMatDouble, place, ribbon, instanced, labelTex, signPlane, cvs, ctex, tierN, reduced, frozen, DOC, rng, hash2, fbm, smoothstep, lerp, clamp, G } from './w2_util.js';
import { smoothPath, polyDist } from './util.js';
import { FC, featureAt, pondOf } from './w2_terrain.js';
import * as SITE from './w2_sites.js';

const RAD = [110, 160, 220, 300];
export function createLand(X) {
  const { g, W, group } = X, LP = W.loop, P = LP.P, hh = (x, z) => W.heightAt(x, z), L = { cellsS: new Map(), cellsF: new Map(), trails: [], crossings: [], bridges: [], count: 0 };
  const places = g.pack.places, inTown = (x, z) => Math.hypot(x, (z - 30) * 0.8) < 262;
  const blockedPlace = (x, z, pad = 0) => places.some(p => Math.hypot(x - p.at[0], z - p.at[1]) < (p.size ? Math.hypot(p.size[0], p.size[1]) / 2 + 3 : 9) + pad);
  // the player walks across bridges and fords: world.js asks bridgeY(x, z) for the deck height (or -1e9)
  W.bridgeY = (x, z) => { let best = -1e9; for (const b of L.bridges) { if (Math.abs(x - b.x) > b.R || Math.abs(z - b.z) > b.R) continue; const dx = x - b.x, dz = z - b.z, lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c; if (Math.abs(lx) < b.hl && Math.abs(lz) < b.hw) best = Math.max(best, b.y); } return best; };

  // ================= trails (planned once, drawn per cell) =================
  const roadPt = (x, z) => { const q = polyDist(W.roadPath, x, z); return [q.x, q.z]; };
  const wet = (x, z) => hh(x, z) < -0.35;
  const nudge = (x, z, rad = 130) => { if (!wet(x, z) && Math.hypot(x - g.pack.lake.at[0], z - g.pack.lake.at[1]) > g.pack.lake.r * 1.25) return [x, z]; for (let r = 12; r <= rad; r += 12) for (let k = 0; k < 12; k++) { const a = k * 0.5236 + r, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (!wet(nx, nz) && hh(nx, nz) > 0.15 && Math.hypot(nx - g.pack.lake.at[0], nz - g.pack.lake.at[1]) > g.pack.lake.r * 1.25) return [nx, nz]; } return [x, z]; };
  const GOALS = [['cabin', [-4, 100]], ['ruinedchurch', [-4, 20]], ['altars', [8, 150]], ['mine', [-4, 120]], ['barn', [-4, 90]], ['watertower', [8, 200]], ['cemetery', [-4, -30]], ['cave', [-6, -60]]];
  { let ti = 0; for (const [id, from] of GOALS) { const p = places.find(q => q.id === id); if (!p) continue; const A = from, B = id === 'cabin' || id === 'altars' ? [p.at[0] - 3, p.at[1]] : [p.at[0], p.at[1]], D = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(2, Math.ceil(D / 85)), r = rng(1000 + ti * 77), wp = [A];
      for (let i = 1; i < n; i++) { const t = i / n, nx = -(B[1] - A[1]) / D, nz = (B[0] - A[0]) / D, m = Math.sin(t * Math.PI) * (26 * Math.sin(t * 5 + ti) + 10 * (r() - 0.5)); wp.push(nudge(lerp(A[0], B[0], t) + nx * m, lerp(A[1], B[1], t) + nz * m)); }
      wp.push(B); const pts = smoothPath(wp, 5); L.trails.push({ id, pts, w: 2.3 }); W.roadAdd && W.roadAdd(pts.filter((_, i) => i % 2 === 0), 2.3); ti++; } }
  // index trail points by small cell (96 m), find wet crossings and plan bridges/fords
  const SC = 96, sIdx = new Map(), cellOf = (x, z) => Math.floor(x / SC) * 100003 + Math.floor(z / SC);
  for (const T of L.trails) { let run = null, wetRun = null; const last = T.pts.length - 1;
    T.pts.forEach((q, i) => { const k = cellOf(q[0], q[1]), w = wet(q[0], q[1]); if (!run || run.k !== k) { run = { k, t: T, i0: Math.max(0, i - 1), i1: i }; let a = sIdx.get(k); if (!a) sIdx.set(k, a = []); a.push(run); } else run.i1 = i; if (w) { if (!wetRun) wetRun = { i0: i }; wetRun.i1 = i; } else if (wetRun) { addCrossing(T, wetRun); wetRun = null; } });
    // a trail may only end on dry land: if it ends wet the last crossing is dropped (unbridged ends stay as boat landings)
  }
  function addCrossing(T, wr) { const a = T.pts[Math.max(0, wr.i0 - 1)], b = T.pts[Math.min(T.pts.length - 1, wr.i1 + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 44 || len < 3) return; let depth = 0; for (let i = wr.i0; i <= wr.i1; i++) depth = Math.min(depth, hh(T.pts[i][0], T.pts[i][1])); const ang = Math.atan2(b[0] - a[0], b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, ford = depth > -1.7 && hash2(Math.round(cx), Math.round(cz), 5) < 0.55; L.crossings.push({ x: cx, z: cz, a: ang, len, ford, ya: Math.max(hh(a[0], a[1]), hh(b[0], b[1])), id: T.id, k: cellOf(cx, cz) }); }
  const cIdx = new Map(); for (const c of L.crossings) { let a = cIdx.get(c.k); if (!a) cIdx.set(c.k, a = []); a.push(c); }

  // ================= streams =================
  class Stream {
    constructor(size, map, build, radius) { Object.assign(this, { size, map, build, radius }); }
    desired(px, pz, R) { const cs = [[px, pz]]; if (pz > LP.zb - 1100) cs.push([px, pz - P]); const need = new Map(), S0 = this.size; for (const [qx, qz] of cs) for (let cx = Math.floor((qx - R) / S0); cx <= Math.floor((qx + R) / S0); cx++) for (let cz = Math.floor((qz - R) / S0); cz <= Math.floor((qz + R) / S0); cz++) { const d = Math.hypot((cx + 0.5) * S0 - qx, (cz + 0.5) * S0 - qz); if (d > R + S0 * 0.7) continue; const k = cx * 100003 + cz, o = need.get(k); if (!o || d < o.d) need.set(k, { k, cx, cz, d }); } return need; }
    update(px, pz, budget = 1, flush = false) {
      const R = this.radius(), need = this.desired(px, pz, R), S0 = this.size, t0 = performance.now(); let built = 0;
      for (const [k, c] of this.map) if (!need.has(k) || need.get(k).d > R + S0 * 2.2) this.drop(k, c);
      const todo = [...need.values()].filter(n => !this.map.has(n.k)).sort((a, b) => a.d - b.d);
      for (const n of todo) { if (!flush && (built >= budget * 6 || (built >= 1 && performance.now() - t0 > 2.5))) break; const off = n.cz * S0 >= LP.zc ? P : 0, grp = new THREE.Group(), cell = { g: grp, cols: [], its: [], tick: [], cx: n.cx, cz: n.cz }; try { this.build(n.cx, n.cz - off / S0, off, cell); } catch (e) { console.error('w2 cell', e); } group.add(grp); this.map.set(n.k, cell); built++; L.count++; }
      return built;
    }
    drop(k, c) { group.remove(c.g); c.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const o of c.cols) W.removeCollider && W.removeCollider(o); for (const it of c.its) { const i = W.interactables.indexOf(it); if (i >= 0) W.interactables.splice(i, 1); } for (const b of c.bridges || []) { const i = L.bridges.indexOf(b); if (i >= 0) L.bridges.splice(i, 1); } this.map.delete(k); }
  }
  const ctxOf = (cell, off) => ({ g, W, X, L, cell, off, hh, rng, add: (b, x, z, ang = 0, y = null, mat) => place(cell.g, b, x, z, ang, y, mat), circle: (x, z, r) => cell.cols.push(W.addCircle(x, z, r)), obb: (x, z, hx, hz, a) => cell.cols.push(W.addObb(x, z, hx, hz, a)), it: o => { cell.its.push(o); W.interactables.push(o); return o; } });

  // ---------- small cells ----------
  const small = new Stream(SC, L.cellsS, (cx, fcz, off, cell) => {
    const r = rng(Math.imul(cx + 7000, 73856093) ^ Math.imul(fcz + 7000, 19349663) ^ 0x5a17), C = ctxOf(cell, off), x0 = cx * SC, fz0 = fcz * SC, rx = () => x0 + 6 + r() * (SC - 12), rz = () => fz0 + 6 + r() * (SC - 12);
    const fcenter = [x0 + SC / 2, fz0 + SC / 2];
    // trails
    const runs = sIdx.get(cx * 100003 + fcz); if (runs) for (const run of runs) { const seg = []; for (let i = run.i0; i <= run.i1; i++) { const q = run.t.pts[i]; if (!wet(q[0], q[1])) seg.push([q[0], q[1] + off]); else if (seg.length > 1) break; } if (seg.length > 1) { const m = ribbon(seg, hh, [-1.45, -0.8, 0, 0.8, 1.45], 0.07, S.mats().track, (k, i) => { const e = k === 0 || k === 4 ? 0.62 : 1, rut = k === 1 || k === 3 ? 0.82 : 1, jj = 0.9 + hash2(i + run.i0, k, 17) * 0.25; return [0.34 * e * rut * jj, 0.28 * e * rut * jj, 0.21 * e * rut * jj]; }); m.userData.noAO = true; cell.g.add(m); } }
    const cr = cIdx.get(cx * 100003 + fcz); if (cr) for (const c of cr) { SITE.crossing(C, c.x, c.z + off, c.a, c.len, c.ford, c.ya); }
    const fx = fcenter[0], fzz = fcenter[1];
    // authored sites inside this cell (found early by the player)
    for (const s of SITE.FIXED) if (Math.floor(s.x / SC) === cx && Math.floor(s.z / SC) === fcz) SITE.build(C, s.type, s.x, s.z + off, r, s);
    if (inTown(fx, fzz) || blockedPlace(fx, fzz, 40)) return;
    const roll = r(), x = rx(), fz = rz(), z = fz + off, h = hh(x, z);
    if (h < -0.1 || h > 12 || W.roadDist(x, fz) < 8 || blockedPlace(x, fz, 6) || (Math.hypot(x - g.pack.lake.at[0], fz - g.pack.lake.at[1]) < g.pack.lake.r * 1.2)) return;
    const slope = Math.hypot(hh(x + 3, z) - hh(x - 3, z), hh(x, z + 3) - hh(x, z - 3)) / 6;
    if (roll < 0.11) SITE.rocks(C, x, z, r, slope);
    else if (roll < 0.165 && slope < 0.3 && Math.hypot(x, fz - 30) > 330) { const q = r(); SITE.build(C, q < 0.30 ? 'camp' : q < 0.55 ? 'wreck' : q < 0.72 ? 'victim' : q < 0.97 ? 'carved' : 'plane', x, z, r, {}); }
    else if (roll < 0.195 && slope < 0.18 && Math.hypot(x, fz - 30) > 300 && fbm(x / 400, fz / 400, 41) > 0.42) SITE.farm(C, x, z, r, {});
  }, () => RAD[tierN()]);
  small.build; // keep for debugging

  // ---------- feature cells (ponds, hills, mesas, waterfall) ----------
  const feat = new Stream(FC, L.cellsF, (cx, fcz, off, cell) => { const f = featureAt(cx, fcz); if (!f) return; const C = ctxOf(cell, off), r = rng(Math.imul(cx + 31, 2654435761) ^ Math.imul(fcz + 77, 40503)); SITE.feature(C, f, off, r); }, () => RAD[tierN()] + 120);

  L.update = (px, pz, flush = false) => { const b = small.update(px, pz, flush ? 1e9 : 1, flush) + feat.update(px, pz, flush ? 1e9 : 1, flush); return b; };
  L.flush = (px, pz) => { for (let i = 0; i < 6; i++) L.update(px, pz, true); };
  L.tick = (dt, now) => { for (const m of [L.cellsS, L.cellsF]) for (const c of m.values()) for (const f of c.tick) f(dt, now); };
  L.stats = () => ({ small: L.cellsS.size, feat: L.cellsF.size, trails: L.trails.map(t => [t.id, t.pts.length]), crossings: L.crossings.length, bridges: L.bridges.length });
  return L;
}
