// The caves under the town: where the creatures sleep by day. A curated tunnel network (rooms + corridors on a 2.5 m grid) built far away
// in the same world, so every system (movement, combat, creatures, doors, shouting, story, saves) works unchanged. Entered through the cave
// on the surface, the abandoned mine and the ruined church; the network connects all three.
import * as THREE from 'three';
import * as M from './models.js';
import { rng } from './util.js';
import * as S from './scenery.js';
import { EXTRA_ROOMS, EXTRA_LINKS, extraCaves } from './w2_caves.js';   // World II: more caves + the lighthouse cellar

export const UG = { x0: 40000, z0: 40000, cell: 2.5, n: 96, h: 3.4 };
export const inUG = (x, z) => x > UG.x0 - 30 && z > UG.z0 - 30 && x < UG.x0 + UG.n * UG.cell + 30 && z < UG.z0 + UG.n * UG.cell + 30;
const cx = c => UG.x0 + (c + 0.5) * UG.cell, cz = c => UG.z0 + (c + 0.5) * UG.cell;

// rectangles in cell coordinates [x0, z0, x1, z1]
const ROOMS = [
  { id: 'entry', name: 'Cave mouth', r: [4, 30, 14, 42], lit: true },
  { id: 'nest', name: 'The nest', r: [30, 28, 48, 46], lit: true },
  { id: 'altar', name: 'Altar chamber', r: [52, 8, 68, 22], lit: true },
  { id: 'cache', name: 'Old cache', r: [30, 4, 42, 16], lit: true },
  { id: 'lake', name: 'Black lake', r: [30, 54, 50, 70], lit: false },
  { id: 'bunker', name: 'Sealed bunker', r: [60, 50, 72, 64], lit: true },
  { id: 'ruin', name: 'Cellar under the ruin', r: [6, 6, 18, 18], lit: true },
  { id: 'bones', name: 'Hunters\' bones', r: [12, 56, 24, 68], lit: false },
  { id: 'junction', name: 'Crossing', r: [50, 34, 58, 40], lit: false },
];
const LINKS = [['entry', 'nest'], ['entry', 'ruin'], ['entry', 'bones'], ['nest', 'junction'], ['nest', 'cache'], ['nest', 'lake'], ['junction', 'altar'], ['junction', 'bunker', 'gate'], ['lake', 'bones'], ['cache', 'ruin']];

ROOMS.push(...EXTRA_ROOMS); LINKS.push(...EXTRA_LINKS);
export function buildTunnels(W, pack) {
  const T = { n: UG.n, rooms: ROOMS, torches: [], interactables: [], nodes: {}, graph: {}, group: new THREE.Group(), gate: null, entrances: {} };
  const N = UG.n, floor = new Uint8Array(N * N), at = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? 0 : floor[z * N + x]);
  const carve = (x0, z0, x1, z1) => { for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (x >= 0 && z >= 0 && x < N && z < N) floor[z * N + x] = 1; };
  const room = id => ROOMS.find(r => r.id === id), center = r => [Math.floor((r.r[0] + r.r[2]) / 2), Math.floor((r.r[1] + r.r[3]) / 2)];
  for (const r of ROOMS) { carve(...r.r); r.cx = center(r)[0]; r.cz = center(r)[1]; T.nodes[r.id] = [cx(r.cx), cz(r.cz)]; T.graph[r.id] = []; }
  const corridors = [];
  for (const [a, b, kind] of LINKS) {
    const A = room(a), B = room(b), ex = B.cx, ez = A.cz; // elbow
    carve(A.cx, A.cz - 1, ex, A.cz); carve(ex - 1, A.cz, ex, B.cz); carve(ex - 1, Math.min(A.cz, B.cz), ex, Math.max(A.cz, B.cz));
    T.graph[a].push({ to: b, via: [[cx(ex), cz(A.cz)]] }); T.graph[b].push({ to: a, via: [[cx(ex), cz(A.cz)]] }); corridors.push({ a, b, ex, kind, ez });
  }
  T.roomAt = (x, z) => { const gx = Math.floor((x - UG.x0) / UG.cell), gz = Math.floor((z - UG.z0) / UG.cell); for (const r of ROOMS) if (gx >= r.r[0] && gx <= r.r[2] && gz >= r.r[1] && gz <= r.r[3]) return r; return gx >= 0 && gz >= 0 && at(gx, gz) ? { id: 'tunnel', name: 'Tunnel' } : null; };
  T.isFloor = (x, z) => at(Math.floor((x - UG.x0) / UG.cell), Math.floor((z - UG.z0) / UG.cell)) === 1;
  // route between two rooms through the graph (BFS), as a list of waypoints
  T.route = (from, to) => { if (from === to) return [T.nodes[to]]; const prev = { [from]: null }, q = [from]; while (q.length) { const c = q.shift(); if (c === to) break; for (const e of T.graph[c]) if (!(e.to in prev)) { prev[e.to] = { from: c, via: e.via }; q.push(e.to); } } if (!(to in prev)) return [T.nodes[to]]; const out = []; for (let c = to; prev[c]; c = prev[c].from) { out.unshift(T.nodes[c]); out.unshift(...prev[c].via.slice().reverse()); } return out; };

  // ---- walls: every rock cell that touches floor becomes part of a run (one box + one collider per run)
  const rockB = new M.Builder(), r = rng(pack.forestSeed + 7), rc = [M.col(0x3a3732), M.col(0x433f38), M.col(0x302e2a)];
  for (let z = -1; z <= N; z++) { let x = -1; while (x <= N) { const wall = c => !at(c, z) && (at(c - 1, z) || at(c + 1, z) || at(c, z - 1) || at(c, z + 1) || at(c - 1, z - 1) || at(c + 1, z - 1) || at(c - 1, z + 1) || at(c + 1, z + 1)); if (!wall(x)) { x++; continue; } let e = x; while (wall(e + 1)) e++; const w = (e - x + 1) * UG.cell, mx = UG.x0 + (x + (e - x + 1) / 2) * UG.cell, mz = UG.z0 + (z + 0.5) * UG.cell, hh = UG.h + 0.6 + r() * 0.8;
      rockB.box(w, hh, UG.cell, mx, hh / 2, mz, rc[Math.floor(r() * 3)], 0, 0, 0); W.addObb(mx, mz, w / 2, UG.cell / 2, 0); x = e + 1; } }
  T.group.add(rockB.mesh(S.mats().cave));
  const span = N * UG.cell, mid = UG.x0 + span / 2, midz = UG.z0 + span / 2;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2), S.pbrMaterial('rock', { metres: 2.6, tint: 0x5a554e, roughness: 0.6, normalScale: 1.2 })); fl.position.set(mid, 0.02, midz); T.group.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(Math.PI / 2), S.pbrMaterial('cave', { metres: 3, tint: 0x6a6660, normalScale: 1.3 })); ce.position.set(mid, UG.h + 0.5, midz); T.group.add(ce);

  // ---- props + torches + things to do
  const props = new M.Builder(), I = (id, kind, label, x, z, r2 = 2, extra = {}) => T.interactables.push({ id: 'ug:' + id, kind, label, x, z, r: r2, ug: true, ...extra });
  const torch = (x, z) => { T.torches.push({ x, z }); const t = new M.Builder().box(0.12, 0.9, 0.12, x, 1.7, z, M.col(0x3a2a1a)); T.group.add(t.mesh()); const f = S.flame(); f.position.set(x, 2.3, z); T.group.add(f); };
  const R = id => room(id), wx = (rm, dx, dz) => [cx(rm.r[0]) + dx, cz(rm.r[1]) + dz];
  for (const rm of ROOMS) { const [x0, z0, x1, z1] = rm.r; if (rm.lit) { torch(cx(x0) + 1.6, cz(z0) + 1.6); torch(cx(x1) - 1.6, cz(z1) - 1.6); } for (let i = 0; i < 7; i++) { const x = cx(x0 + 1 + r() * (x1 - x0 - 2)), z = cz(z0 + 1 + r() * (z1 - z0 - 2)), h = 0.7 + r() * 1.4; props.cone(0.25 + r() * 0.25, h, 5, x, h / 2, z, M.col(0x4a463e)); } }
  { const st = new M.Builder(), rr = rng(pack.forestSeed + 19); for (const rm of ROOMS) { const [x0, z0, x1, z1] = rm.r; for (let i = 0; i < 14; i++) { const x = cx(x0 + 0.5 + rr() * (x1 - x0)), z = cz(z0 + 0.5 + rr() * (z1 - z0)), h = 0.5 + rr() * 1.3; st.cone(0.14 + rr() * 0.22, h, 6, x, UG.h + 0.5 - h / 2, z, M.col(0xa49e90), Math.PI, 0, 0); if (rr() < 0.5) st.cone(0.18 + rr() * 0.2, h * 0.7, 6, x + (rr() - 0.5) * 2, h * 0.35, z + (rr() - 0.5) * 2, M.col(0x958f82)); } }
    T.group.add(st.mesh(S.mats().cave)); T.group.add(S.drips()); }
  // nest: pillars, sleeping mounds
  { const nest = R('nest'); for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { const x = cx(nest.cx) + dx, z = cz(nest.cz) + dz; props.cyl(0.9, 1.1, UG.h, 7, x, UG.h / 2, z, M.col(0x4a463e)); W.addCircle(x, z, 1.1); torch(x + 1.2, z); }
    T.nestBeds = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, d = 4.2 + (i % 2) * 2.4, x = cx(nest.cx) + Math.cos(a) * d * 1.3, z = cz(nest.cz) + Math.sin(a) * d; props.box(1.6, 0.12, 0.9, x, 0.08, z, M.col(0x4a3a2a), 0, a, 0); T.nestBeds.push([x, z, a]); } }
  // altar chamber: seven altar stones in a ring, a carving bench
  { const al = R('altar'), ax = cx(al.cx), az = cz(al.cz); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283, x = ax + Math.cos(a) * 5, z = az + Math.sin(a) * 5; props.box(1.1, 1.0, 1.1, x, 0.5, z, M.col(i === 3 ? 0x5d5a54 : 0x77736a), 0, a, 0); W.addCircle(x, z, 0.75); } props.box(2.4, 0.2, 1.2, ax, 0.4, az, M.col(0x5a4630)); W.addCircle(ax, az, 1.3);
    I('altars', 'look', 'Examine the altar stones', ax + 3.5, az, 3, { name: 'Altar stones', desc: 'Seven low altars in a ring, each worn into a shallow bowl. The carvings on them match the ones on the talismans. One bowl is cleaner than the rest, as if someone cares for it.' });
    I('bench', 'bench', 'Take a carved talisman from the bench', ax, az + 1.8, 2.4); }
  // cache: crates
  { const ca = R('cache'), x0 = cx(ca.r[0]) + 2, z0 = cz(ca.r[1]) + 2; for (let i = 0; i < 6; i++) { const x = x0 + (i % 3) * 3.2, z = z0 + Math.floor(i / 3) * 3.4; props.box(1.1, 0.9, 1.1, x, 0.45, z, M.col(0x6a4f36)); W.addObb(x, z, 0.55, 0.55, 0); I('crate' + i, 'search', 'Search the crate', x, z, 1.9); } }
  // bones: remains of earlier searchers
  { const bo = R('bones'), bx = cx(bo.cx), bz = cz(bo.cz); for (let i = 0; i < 12; i++) props.box(0.7 + r(), 0.12, 0.2, bx + (r() - 0.5) * 8, 0.08, bz + (r() - 0.5) * 8, M.col(0xcfc8b4), 0, r() * 3, 0); I('remains1', 'remains', 'Search the remains', bx - 2, bz, 2.4); I('remains2', 'remains', 'Search the remains', bx + 3, bz + 2, 2.4); }
  // lake: dark water, you cannot enter it
  { const la = R('lake'), lx = cx(la.cx), lz = cz(la.cz); const pool = new THREE.Mesh(new THREE.CircleGeometry(6.5, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x06090c, transparent: true, opacity: 0.92 })); pool.position.set(lx, 0.05, lz); T.group.add(pool); W.addCircle(lx, lz, 6.3);
    I('lake', 'look', 'Look into the black water', lx - 7.5, lz, 2.6, { name: 'Black lake', desc: 'The water is perfectly still and far too deep. Something pale turns over, slowly, far below. When you lean closer your reflection does not lean with you.' }); }
  // bunker: a sealed steel door (the way to the control room is not here yet)
  { const bu = R('bunker'), dx = cx(bu.r[2]) - 1.2, dz = cz(bu.cz); props.box(0.5, 3, 4.2, dx, 1.5, dz, M.col(0x4a5058)); props.box(0.3, 0.5, 0.5, dx - 0.4, 1.5, dz, M.col(0xb0a070)); W.addObb(dx, dz, 0.4, 2.2, 0);
    I('sealed', 'look', 'Examine the sealed steel door', dx - 2, dz, 2.4, { name: 'Sealed steel door', desc: 'A steel door set into the rock. There is no handle and no keyhole, only nine round dials in a three-by-three grid, worn smooth by hands. Behind it, a very faint hum.' }); }
  // iron gate in the corridor towards the bunker
  { const c = corridors.find(k => k.kind === 'gate'), A = R(c.a), B = R(c.b), gx = cx(c.ex), gz = cz(Math.floor((A.cz + B.cz) / 2) - 3); const bars = new M.Builder(); for (let i = -4; i <= 4; i++) bars.box(0.12, 2.8, 0.12, gx + i * 0.55, 1.4, gz, M.col(0x3c3c40)); bars.box(5, 0.15, 0.15, gx, 2.6, gz, M.col(0x3c3c40)); bars.box(5, 0.15, 0.15, gx, 0.5, gz, M.col(0x3c3c40)); const gm = bars.mesh(); T.group.add(gm);
    T.gate = { x: gx, z: gz, mesh: gm, open: 0, target: 0, obb: W.addObb(gx, gz, 2.8, 0.3, 0) }; I('gate', 'gate', 'Open the iron gate', gx, gz + 1.6, 2.6); }
  // exits (to the surface)
  const cave = pack.places.find(p => p.id === 'cave'), mine = pack.places.find(p => p.id === 'mine'), ruin = pack.places.find(p => p.id === 'ruinedchurch'), E = (id, rm, dx, dz, surf, name, a) => { const [sx, sz] = [cx(rm.r[0]) + dx, cz(rm.cz) + dz]; T.entrances[id] = { ug: [sx + (dx < 3 ? 2.2 : 0), sz, a], stairs: [sx, sz], surface: surf, name }; I('stairs_' + id, 'stairs', `Climb the stairs to the surface (${name})`, sx, sz, 2.6, { exit: id }); const st = new M.Builder(); for (let i = 0; i < 5; i++) st.box(2.4, 0.2 * (i + 1), 0.6, sx - 0.3 * i, 0.1 * (i + 1), sz, M.col(0x55524a)); T.group.add(st.mesh()); torch(sx + 1.2, sz - 1.8); };
  E('cave', R('entry'), 1.6, 0, [cave.at[0] + 4.1, cave.at[1] + 5.9], 'the cave', -Math.PI / 2); E('mine', R('cache'), 0, -0.2, [mine.at[0] + 5.6, mine.at[1] - 4.1], 'the old mine', Math.PI);
  T.entrances.mine.stairs = [cx(R('cache').cx), cz(R('cache').r[1]) + 1.6]; T.entrances.mine.ug = [cx(R('cache').cx), cz(R('cache').r[1]) + 4, Math.PI]; T.interactables.find(i => i.id === 'ug:stairs_mine').x = T.entrances.mine.stairs[0]; T.interactables.find(i => i.id === 'ug:stairs_mine').z = T.entrances.mine.stairs[1];
  E('ruin', R('ruin'), 1.6, 0, [ruin.at[0], ruin.at[1] + 1.5], 'the ruined church', -Math.PI / 2);
  // more ways down: a crypt at the cemetery, the chapel cellar and the well in the village all lead into the same tunnels
  { const cem = pack.places.find(p => p.id === 'cemetery'), ch = W.places.church, well = [-12, 10], sf = ch ? [ch.at[0] - (ch.size[1] / 2 + 3) * ch.fp.s, ch.at[1] - (ch.size[1] / 2 + 3) * ch.fp.c] : [-60, 60];
    E('crypt', R('bones'), 1.6, 0, [cem.at[0] + 3, cem.at[1] + 5], 'the crypt', -Math.PI / 2); E('cellar', R('junction'), 1.6, 0, sf, 'the chapel cellar', -Math.PI / 2); E('well', R('lake'), 1.6, 0, well, 'the village well', -Math.PI / 2);
    W.interactables.push({ id: 'enter:crypt', kind: 'enterTunnel', exit: 'crypt', label: 'Open the crypt door and go down', x: cem.at[0] + 3, z: cem.at[1] + 5, r: 4 }, { id: 'enter:cellar', kind: 'enterTunnel', exit: 'cellar', label: 'Lift the hatch and go down', x: sf[0], z: sf[1], r: 4 }, { id: 'enter:well', kind: 'enterTunnel', exit: 'well', label: 'Climb down the well', x: well[0], z: well[1], r: 3.5 });
    const pb = new M.Builder(); pb.box(2.2, 2.4, 0.5, cem.at[0] + 3, W.heightAt(cem.at[0] + 3, cem.at[1] + 5) + 1.2, cem.at[1] + 5, M.col(0x6a675f)); pb.box(1.0, 1.8, 0.2, cem.at[0] + 3, W.heightAt(cem.at[0] + 3, cem.at[1] + 5) + 1.0, cem.at[1] + 5.3, M.col(0x2a2a2e));
    pb.box(1.6, 0.14, 1.6, sf[0], W.heightAt(sf[0], sf[1]) + 0.07, sf[1], M.col(0x5a4630));
    const wy = W.heightAt(well[0], well[1]); pb.cyl(1.0, 1.0, 0.9, 10, well[0], wy + 0.45, well[1], M.col(0x77746d)); pb.box(0.15, 2.0, 0.15, well[0] - 1.0, wy + 1.3, well[1], M.col(0x5a4630)); pb.box(0.15, 2.0, 0.15, well[0] + 1.0, wy + 1.3, well[1], M.col(0x5a4630)); pb.box(2.6, 0.14, 1.0, well[0], wy + 2.3, well[1], M.col(0x4a3a2c));
    W.group.add(pb.mesh()); W.addCircle(well[0], well[1], 1.1); }
  // surface entrances
  W.interactables.push({ id: 'enter:cave', kind: 'enterTunnel', exit: 'cave', label: 'Enter the cave', x: cave.at[0] + 4.1, z: cave.at[1] + 5.9, r: 7 }, { id: 'enter:mine', kind: 'enterTunnel', exit: 'mine', label: 'Enter the old mine', x: mine.at[0] + 5.6, z: mine.at[1] - 4.1, r: 7 }, { id: 'enter:ruin', kind: 'enterTunnel', exit: 'ruin', label: 'Go down the cellar stairs', x: ruin.at[0], z: ruin.at[1] + 1.5, r: 5 });
  extraCaves({ W, T, pack, props, torch, I, E, R, cx, cz, UG });
  T.group.add(props.mesh()); for (const it of T.interactables) W.interactables.push(it);
  W.group.add(T.group); return T;
}
