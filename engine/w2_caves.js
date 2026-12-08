// World II item 4: more caves and a lighthouse cellar. The data (EXTRA_ROOMS / EXTRA_LINKS) is merged into the tunnel network by tunnels.js, and
// extraCaves() adds the props, interactables and the new ways down, using the same helpers as tunnels.js (torch, I, E, props builder).
//  new rooms: the lighthouse cellar (keeper's log, barrels, oil tanks, stair stub), a glowing grotto (bioluminescent mushrooms, black pool),
//             a smugglers' cove (dock, boat, crates, lantern), a sinkhole (rubble, shaft of light, roots, bones)
import * as THREE from 'three';
import * as S from './scenery.js';
import { Builder, col, instanced, DOC, rng, hash2 } from './w2_util.js';

export const EXTRA_ROOMS = [
  { id: 'lhcellar', name: 'Lighthouse cellar', r: [80, 62, 94, 74], lit: true },
  { id: 'grotto', name: 'Glowing grotto', r: [80, 30, 92, 44], lit: false },
  { id: 'cove', name: "Smugglers' cove", r: [80, 4, 94, 18], lit: true },
  { id: 'sinkhole', name: 'The sinkhole', r: [80, 46, 92, 58], lit: false },
];
export const EXTRA_LINKS = [['altar', 'cove'], ['junction', 'grotto'], ['grotto', 'sinkhole'], ['sinkhole', 'lhcellar']];

export function extraCaves(c) {
  const { W, T, pack, props, torch, I, E, R, cx, cz, UG } = c, r = rng(pack.forestSeed + 311), say = null;
  // ---- lighthouse cellar
  { const rm = R('lhcellar'), x0 = cx(rm.r[0]), z0 = cz(rm.r[1]), x1 = cx(rm.r[2]), z1 = cz(rm.r[3]), mx = cx(rm.cx), mz = cz(rm.cz);
    for (let i = 0; i < 6; i++) { const x = x0 + 2.2 + (i % 3) * 1.3, z = z0 + 1.8 + Math.floor(i / 3) * 1.4; props.cyl(0.45, 0.45, 0.95, 10, x, 0.48, z, col(0x5a4630)); props.box(0.92, 0.08, 0.08, x, 0.3, z, col(0x2c2c30)); props.box(0.92, 0.08, 0.08, x, 0.7, z, col(0x2c2c30)); W.addCircle(x, z, 0.5); }
    for (const [dx, dz] of [[0, 0], [3, 0]]) { const x = x1 - 3.2 - dx, z = z0 + 2.2; props.cyl(1.0, 1.0, 2.2, 12, x, 1.1, z, col(0x6a3a2a)); props.cyl(1.05, 1.05, 0.14, 12, x, 2.2, z, col(0x3a3a3c)); props.box(0.2, 1.4, 0.2, x + 1.2, 0.8, z, col(0x4a4a4c)); W.addCircle(x, z, 1.1); }
    props.box(3.2, 0.12, 1.1, mx - 2, 0.95, z1 - 2.2, col(0x6a5238)); for (const s of [-1, 1]) props.box(0.12, 0.95, 0.9, mx - 2 + s * 1.4, 0.48, z1 - 2.2, col(0x4a3a2a)); props.box(0.4, 0.22, 0.3, mx - 2.8, 1.1, z1 - 2.2, col(0x8a7a50)); props.cyl(0.08, 0.08, 0.36, 6, mx - 1.2, 1.2, z1 - 2.2, col(0xc8c0a0)); W.addObb(mx - 2, z1 - 2.2, 1.6, 0.6, 0);
    // a spiral stair stub that climbs into the ceiling, bricked up
    for (let i = 0; i < 12; i++) { const a = i * 0.55, x = mx + 4.4 + Math.cos(a) * 1.4, z = mz - 1.2 + Math.sin(a) * 1.4; props.box(1.2, 0.2, 0.55, x, 0.28 + i * 0.26, z, col(0x6a675f), 0, -a, 0); } props.cyl(0.35, 0.35, UG.h + 0.5, 8, mx + 4.4, (UG.h + 0.5) / 2, mz - 1.2, col(0x5a574f)); W.addCircle(mx + 4.4, mz - 1.2, 0.5);
    for (const [dx, dz] of [[-4.2, 0], [4.2, 3.6]]) { props.cyl(0.55, 0.65, UG.h, 8, mx + dx, UG.h / 2, mz + dz, col(0x66635a)); W.addCircle(mx + dx, mz + dz, 0.75); }
    I('log', 'look', "Read the keeper's log", mx - 2, z1 - 3.6, 2.4, { name: "Keeper's log", desc: "A salt-stained ledger. The entries are in a steady hand until the last pages: 'The light turns but the sea does not move. Third night I counted the stairs going up and there were more than yesterday. If the beam stops, do not go up to see why.'" });
    I('oil', 'search', 'Search the oil store', x1 - 3.6, z0 + 3.6, 2.2);
    E('lighthouse', rm, 1.6, 0, [-260 + 5.5, 170 + 2], 'the lighthouse cellar', -Math.PI / 2); }
  // ---- glowing grotto
  { const rm = R('grotto'), mx = cx(rm.cx), mz = cz(rm.cz), n = [], glowMat = new THREE.MeshBasicMaterial({ color: 0x5ff0d0 }), glowPos = [];
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 20).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x0a2a30, transparent: true, opacity: 0.9, emissive: 0x053038 })); pool.position.set(mx, 0.05, mz); T.group.add(pool); W.addCircle(mx, mz, 4.0);
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 4.8 + r() * 4.5, x = mx + Math.cos(a) * d * 1.3, z = mz + Math.sin(a) * d * 0.9, h = 0.3 + r() * 0.5; props.cyl(0.04, 0.06, h, 5, x, h / 2, z, col(0xcfd8c8)); glowPos.push([x, h + 0.08, z, 0.8 + r() * 0.8, 0]); }
    if (DOC) { const im = instanced(new THREE.SphereGeometry(0.16, 8, 6), glowMat, glowPos, [1, 1, 1]); im.userData.noAO = true; T.group.add(im);
      for (let i = 0; i < glowPos.length; i += 3) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glowTex(), color: 0x40e8c8, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.set(2.2, 2.2, 1); sp.position.set(glowPos[i][0], glowPos[i][1] + 0.1, glowPos[i][2]); sp.userData.noAO = true; T.group.add(sp); } }
    for (let i = 0; i < 5; i++) { const a = i * 1.2 + 0.4, x = mx + Math.cos(a) * 3.2, z = mz + Math.sin(a) * 2.8; props.cone(0.5, 3.2, 6, x, 1.6, z, col(0x3c4a48)); W.addCircle(x, z, 0.45); }
    I('pool', 'look', 'Look at the glowing pool', mx - 5.4, mz, 2.6, { name: 'Glowing grotto', desc: 'Pale mushrooms glow cold green along the water. In their light the walls look wet and breathing. The pool is warm, and when you hold your hand over it, it is faintly, steadily humming.' }); }
  // ---- smugglers' cove
  { const rm = R('cove'), x0 = cx(rm.r[0]), z0 = cz(rm.r[1]), x1 = cx(rm.r[2]), z1 = cz(rm.r[3]), mx = cx(rm.cx), mz = cz(rm.cz);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * 0.9, 6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x07131a, transparent: true, opacity: 0.93 })); pool.position.set(mx, 0.06, z1 - 3.4); T.group.add(pool); W.addObb(mx, z1 - 3.4, (x1 - x0) * 0.45, 3, 0);
    for (let i = 0; i < 9; i++) props.box(1.0, 0.1, 0.4, x0 + 2 + i * 1.0, 0.3, z1 - 7.0, col(i % 2 ? 0x6a5238 : 0x5a4630)); for (let i = 0; i <= 3; i++) for (const s of [0, 1]) props.box(0.16, 0.8, 0.16, x0 + 2.2 + i * 2.4, 0.0, z1 - 7.3 + s * 0.6, col(0x4a3a2a));
    props.box(1.8, 0.4, 3.6, mx + 3, 0.2, z1 - 4.5, col(0x5a4a3a), 0, 0.2, 0); props.box(1.4, 0.3, 3.2, mx + 3, 0.5, z1 - 4.5, col(0x6a5a4a), 0, 0.2, 0); props.box(1.0, 0.5, 0.15, mx + 3, 0.7, z1 - 5.6, col(0x7a6a4a));
    for (let i = 0; i < 8; i++) { const x = x0 + 2.0 + (i % 4) * 1.35, z = z0 + 2.0 + Math.floor(i / 4) * 1.25, s = 0.9 + (i % 3) * 0.12; props.box(s, s, s, x, s / 2 + (i === 7 ? 0.9 : 0), z, col(i % 2 ? 0x6a4f36 : 0x5a4a30), 0, i * 0.3, 0); W.addObb(x, z, s / 2, s / 2, i * 0.3); }
    props.box(0.12, 2.4, 0.12, x1 - 2, 1.2, z0 + 3, col(0x4a3a2a)); props.box(0.8, 0.12, 0.12, x1 - 2.4, 2.35, z0 + 3, col(0x4a3a2a)); const lamp = S.lantern([x1 - 2.8, 2.1, z0 + 3]); T.group.add(lamp);
    I('chest', 'search', 'Open the smugglers\' chest', mx + 3, z1 - 6.4, 2.4); I('sign', 'look', 'Read the painted board', x0 + 3.5, z0 + 5.4, 2.6, { name: 'Painted board', desc: "A board painted by hand: 'TOLL. Whatever comes out of the water belongs to the one who pulls it in.' Under it, much later, in a different hand: 'We did not pull it in. It pulled us.'" }); }
  // ---- sinkhole
  { const rm = R('sinkhole'), mx = cx(rm.cx), mz = cz(rm.cz);
    for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = r() * 3.8, s = 0.5 + r() * 1.1; props.ball(1, mx + Math.cos(a) * d, s * 0.35, mz + Math.sin(a) * d, col(i % 2 ? 0x6a6860 : 0x58564f), s, s * 0.6, s, 6); }
    for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = 1 + r() * 5, h = 1.4 + r() * 1.6; props.cone(0.06, h, 4, mx + Math.cos(a) * d, UG.h + 0.5 - h / 2, mz + Math.sin(a) * d * 0.8, col(0x4a3a28), Math.PI, 0, 0.1); }
    for (let i = 0; i < 8; i++) props.box(0.4 + r() * 0.4, 0.06, 0.1, mx + (r() - 0.5) * 6, 0.06, mz + (r() - 0.5) * 6, col(0xcfc8b4), 0, r() * 3, 0); W.addCircle(mx, mz, 2.2);
    if (DOC) { const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, UG.h + 0.4, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xb8c8d8, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false })); beam.position.set(mx, (UG.h + 0.4) / 2, mz); beam.userData.noAO = true; T.group.add(beam); const sp = new THREE.PointLight(0xaab8c8, 18, 12, 1.5); sp.position.set(mx, UG.h - 0.2, mz); T.group.add(sp); }
    I('hole', 'look', 'Look up at the daylight', mx + 3.2, mz + 1, 3, { name: 'The sinkhole', desc: 'The ceiling has fallen in here, and a coin of sky hangs far above. Roots dangle through it. Whatever fell down with the rubble did not get up again. The light is the only warm thing in the whole cave.' });
    // the surface entrance: a sinkhole in the ground near the radio track
    const sx = 138, sz = 58, sy = W.heightAt(sx, sz); E('sinkhole', rm, 1.6, 0, [sx, sz], 'the sinkhole', -Math.PI / 2);
    const pb = new Builder(); pb.cyl(2.2, 2.6, 0.5, 14, sx, sy - 0.1, sz, col(0x1a1612)); for (let i = 0; i < 9; i++) { const a = i * 0.7; pb.ball(1, sx + Math.cos(a) * 2.7, sy + 0.1, sz + Math.sin(a) * 2.7, col(0x66645c), 0.6, 0.4, 0.55, 5); } W.group.add(pb.mesh()); const hole = new THREE.Mesh(new THREE.CircleGeometry(1.9, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x020202 })); hole.position.set(sx, sy + 0.2, sz); W.group.add(hole);
    W.interactables.push({ id: 'enter:sinkhole', kind: 'enterTunnel', exit: 'sinkhole', label: 'Climb down into the sinkhole', x: sx, z: sz, r: 4.5 }); }
  // ---- surface hatch for the lighthouse cellar and the cove's lake mouth
  { const hx = -260 + 5.5, hz = 170 + 2, hy = W.heightAt(hx, hz), pb = new Builder(); pb.box(1.8, 0.16, 1.8, hx, hy + 0.08, hz, col(0x5a4630)); pb.box(0.3, 0.06, 0.1, hx, hy + 0.2, hz, col(0x2c2c30)); W.group.add(pb.mesh());
    W.interactables.push({ id: 'enter:lighthouse', kind: 'enterTunnel', exit: 'lighthouse', label: 'Lift the cellar hatch beside the lighthouse', x: hx, z: hz, r: 4.2 }); }
  { const L = pack.lake; let best = null; for (let k = 0; k < 24 && !best; k++) { const a = Math.PI + (k % 2 ? 1 : -1) * Math.floor(k / 2) * 0.26, x = L.at[0] + Math.cos(a) * L.r * 1.12, z = L.at[1] + Math.sin(a) * L.r * 1.12; if (W.heightAt(x, z) > 0.4) best = [x, z]; }
    if (best) { const [x, z] = best, y = W.heightAt(x, z), pb = new Builder(); for (const s of [-1, 1]) pb.box(0.7, 2.4, 0.7, x + s * 1.3, y + 1.2, z, col(0x5c5a52)); pb.box(3.4, 0.7, 0.8, x, y + 2.5, z, col(0x4a4840)); pb.box(2.0, 1.8, 0.2, x, y + 1.0, z, col(0x080808)); W.group.add(pb.mesh());
      E('cove', R('cove'), 1.6, 0, [x, z + 1.6], "the smugglers' cove", -Math.PI / 2); W.interactables.push({ id: 'enter:cove', kind: 'enterTunnel', exit: 'cove', label: 'Climb into the cave mouth by the water', x, z: z + 1.6, r: 4.5 }); } }
}
