// World II item 9 + worn paths (item 2) + cemetery (item 10): village streets with road markings, crosswalks, a bus stop, a notice board whose notices change
// every day, mailboxes with flags, trash cans, benches, a playground, footpaths worn between the houses, and the cemetery with gate, headstone variety,
// flowers and candles that persist (localStorage per run seed) and night fog. Animated parts register in X.swing / X.flags (see w2_anim.js).
import * as THREE from 'three';
import * as S from './scenery.js';
import { Builder, col, propMat, place, labelTex, signPlane, tierN, reduced, frozen, DOC, G, rng, hash2, smoothstep, lerp, clamp, ribbon, cvs, ctex, dayHash } from './w2_util.js';

const NOTICES = ['LOST: grey cat, answers to Biscuit. Not seen since the second night.', 'Reminder: every door, every dusk. Talismans checked at six.', 'Wanted: two hands for the vegetable plots. Pay in meals.', 'Whoever keeps taking the planks from the woodshed: we can see your boot prints.', 'Water: the pump by the clinic is safe. Boil everything else.', 'Church bell is NOT to be rung after dark. Ever.', 'Bring your own cup to the diner. Cups are running short.', 'Do not follow voices. Do not answer voices. Do not open for voices.', 'Swap: pair of size 9 boots for a working torch. Ask at the clinic.', 'Fuel is rationed. See the sheriff before you drive anywhere.', 'Someone left a child\'s drawing here. A yellow circle, nine dark figures. Claim it at the sheriff station.', 'Lost: house key on a red string. Probably outside. Do not go looking after four.'];

export function createTown(X) {
  const { g, W, group } = X, hh = (x, z) => W.heightAt(x, z), T = {}, say = t => g.say('narrator', t), places = W.places;
  const dir = z => { const a = X.roadX(z - 3), b = X.roadX(z + 3); return Math.atan2(b - a, 6); };   // road heading offset (rotation about y)
  const norm = (p) => { const dx = p.doorOut[0] - p.at[0], dz = p.doorOut[1] - p.at[1], L = Math.hypot(dx, dz) || 1; return [dx / L, dz / L]; };

  // ---------- crosswalks + stop lines (white paint, slightly above the asphalt) ----------
  { const b = new Builder(), white = col(0xe4e2d6); for (const zc of [-60, 57, 150, 236]) { const rx = X.roadX(zc), a = dir(zc);
      for (let i = -4; i <= 4; i++) b.box(0.5, 0.05, 3.0, rx + i * 0.78 * Math.cos(-a), hh(rx, zc) + 0.1, zc + i * 0.78 * Math.sin(-a), white, 0, a, 0);
      for (const s of [-1, 1]) b.box(3.4, 0.05, 0.4, rx + 1.8 * (s > 0 ? 1 : -1) * 0 + (s > 0 ? 1.75 : -1.75), hh(rx, zc + 3.4 * s) + 0.1, zc + 3.4 * s + 0.0, white, 0, a, 0); }
    const m = b.mesh(propMat()); m.userData.noAO = true; group.add(m); }

  // ---------- bus stop ----------
  { const bx = -7.6, bz = 70, y = hh(bx, bz), b = new Builder(), steel = col(0x4a5258), glass = col(0x6b8a92);
    for (const [dx, dz] of [[-1.5, -0.9], [1.5, -0.9], [-1.5, 0.9], [1.5, 0.9]]) b.box(0.1, 2.5, 0.1, dx, 1.25, dz, steel);
    b.box(3.5, 0.14, 2.2, 0, 2.55, 0, col(0x2f3a40)); b.box(3.0, 1.7, 0.06, 0, 1.4, -0.95, glass); b.box(0.06, 1.7, 1.8, -1.45, 1.4, 0, glass);
    b.box(2.2, 0.08, 0.5, 0, 0.5, -0.6, col(0x6a4f36)); b.box(0.08, 0.5, 0.4, -0.8, 0.25, -0.6, steel); b.box(0.08, 0.5, 0.4, 0.8, 0.25, -0.6, steel);
    b.box(0.08, 3.4, 0.08, 2.4, 1.7, 1.1, steel); place(group, b, bx, bz, -Math.PI / 2 + dir(bz), y); W.addObb(bx, bz, 1.0, 1.7, 0);
    const sg = signPlane(labelTex(['BUS', '6:50 · 14:10'], 256, 160, '#1c4a7a', '#ffffff', 'bold 42px Georgia'), 1.3, 0.8); sg.position.set(bx + 1.1, y + 3.2, bz + 2.4); sg.rotation.y = -Math.PI / 2 + dir(bz); group.add(sg); }

  // ---------- notice board (changes every day) ----------
  { const nx = -9.5, nz = -70, y = hh(nx, nz), b = new Builder(), wood = col(0x5a4630); b.box(0.16, 2.4, 0.16, -1.1, 1.2, 0, wood); b.box(0.16, 2.4, 0.16, 1.1, 1.2, 0, wood); b.box(2.9, 0.16, 0.5, 0, 2.45, 0.0, col(0x3c2f22)); b.box(2.5, 1.5, 0.08, 0, 1.55, -0.04, col(0x4a3a2a));
    place(group, b, nx, nz, 0, y); W.addObb(nx, nz, 1.3, 0.3, 0);
    const c = cvs(512, 320), x = c.getContext('2d'), tex = ctex(c), face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.45), new THREE.MeshBasicMaterial({ map: tex })); face.position.set(nx, y + 1.55, nz + 0.01); face.userData.noAO = true; group.add(face); T.board = { c, x, tex, face, day: -1, text: '' };
    const wrap = (t, w) => { const words = t.split(' '), lines = []; let cur = ''; for (const wd of words) { if (x.measureText(cur + ' ' + wd).width > w) { lines.push(cur); cur = wd; } else cur = (cur + ' ' + wd).trim(); } lines.push(cur); return lines; };
    T.notices = () => { const day = g.clock.day, U = X.utils, sr = g.settlement, lines = [];
      const r = rng(day * 131 + 7); const pool = NOTICES.slice(); for (let i = 0; i < 2; i++) lines.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
      const stock = U ? U.fuel.pumps.reduce((a, p) => a + p.stock, 0) : 0; lines.push(`Fuel at the station: ${stock} units left` + (stock <= 3 ? ' · almost nothing.' : '.')); lines.push(U && !U.powerOn() ? 'POWER IS OUT. Candles only. Do not leave the house after dark.' : `Generator: ${U ? Math.round(U.power.gen.fuel * 100) : 70}% fuel. Lights on at dusk.`);
      if (sr && sr.news && sr.news.length) lines.push(sr.news[sr.news.length - 1].text); return lines; };
    T.drawBoard = () => { const B = T.board, L = T.notices(), key = g.clock.day + '|' + L.join('|'); if (key === B.text) return; B.text = key; x.fillStyle = '#5a4a38'; x.fillRect(0, 0, 512, 320); x.fillStyle = '#e8dcb6'; x.font = 'bold 26px Georgia'; x.textAlign = 'left'; x.fillText(`VILLAGE NOTICES · Day ${g.clock.day}`, 18, 34);
      let y0 = 62; L.forEach((t, i) => { const bw = 470, fy = y0; x.save(); x.translate(256, fy + 22); x.rotate((hash2(i, g.clock.day, 5) - 0.5) * 0.03); x.translate(-256, -(fy + 22)); x.fillStyle = i % 2 ? '#ece4c8' : '#f2ecd6'; x.fillRect(20, fy, bw, 50); x.fillStyle = '#2a241c'; x.font = '15px Georgia'; const ls = wrap(t, bw - 24); ls.slice(0, 3).forEach((s, k) => x.fillText(s, 30, fy + 18 + k * 15)); x.restore(); y0 += 56; });
      B.tex.needsUpdate = true; };
    W.interactables.push({ id: 'w2:notice', kind: 'w2', x: nx, z: nz + 1.5, r: 3, label: 'Read the notice board', onUse() { T.drawBoard(); const L = T.notices(); say('Pinned to the board: ' + L.slice(0, 4).join(' · ')); } }); }

  // ---------- mailboxes with flags + footpaths ----------
  T.mail = [];
  { const houses = g.pack.places.filter(p => p.faceRoad && p.size && /house|mansion|diner|clinic|station/.test(p.kind)), b = new Builder(), flags = [];
    const MM = S.mats(); houses.forEach((hp, i) => { const side = hp.at[0] > X.roadX(hp.at[1]) ? 1 : -1, z = hp.at[1] + 6, x = X.roadX(z) + side * 5.0, y = hh(x, z);
      b.box(0.1, 1.1, 0.1, x, y + 0.55, z, col(0x4a3a2a)); b.box(0.28, 0.24, 0.5, x, y + 1.15, z, col(i % 2 ? 0x2a4a6a : 0x6a2a2a)); b.box(0.3, 0.05, 0.52, x, y + 1.29, z, col(0x222222));
      const f = new THREE.Group(); f.position.set(x - side * 0.15, y + 1.2, z); const fb = new Builder(); fb.box(0.04, 0.3, 0.04, 0, 0.15, 0, col(0xc03030)); fb.box(0.12, 0.08, 0.04, 0.06, 0.28, 0, col(0xc03030)); f.add(fb.mesh(propMat())); group.add(f);
      const m = { f, x, z, id: hp.id, i, took: -1 }; T.mail.push(m); W.interactables.push({ id: 'w2:mail' + i, kind: 'w2', x, z, r: 2.1, get label() { return up(m) ? 'Check the mailbox (flag is up)' : 'Check the mailbox'; }, onUse() { if (up(m)) { m.took = g.clock.day; const r = hash2(m.i, g.clock.day, 61); g.items.push(r < 0.5 ? 'Notebook page' : 'Old photograph'); say('You open the box. A folded note and a flat grey envelope, addressed to nobody you know.'); } else say('The mailbox is empty. It has been for a long time.'); } }); });
    const up = m => m.took !== g.clock.day && dayHash(g.clock.day, m.i) < 0.45; T.mailUp = up; group.add(b.mesh(propMat()));
    T.mailTick = () => { for (const m of T.mail) m.f.rotation.z = up(m) ? 0 : -1.45; };
    // worn footpaths: door to the roadside verge, and a verge path along the road between neighbours (dirt, worn by feet)
    const mats = MM.track, dirt = [0.5, 0.4, 0.3], mk = (pts, w) => { const m = ribbon(pts, hh, [-w / 2, -w / 4, w / 4, w / 2], 0.05, mats, (k, i) => { const e = (k === 0 || k === 3) ? 0.7 : 1, j = 0.85 + hash2(i, k, 4) * 0.3; return [dirt[0] * e * j, dirt[1] * e * j, dirt[2] * e * j]; }); m.userData.noAO = true; group.add(m); return m; };
    const line = (a, b2, n) => Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b2[0], i / n), lerp(a[1], b2[1], i / n)]);
    for (const hp of houses) { const p = places[hp.id]; if (!p || !p.doorOut) continue; const side = hp.at[0] > X.roadX(hp.at[1]) ? 1 : -1, tz = p.doorOut[1], tgt = [X.roadX(tz) + side * 4.3, tz]; const d = Math.hypot(tgt[0] - p.doorOut[0], tgt[1] - p.doorOut[1]); if (d > 3 && d < 40) mk(line(p.doorOut, tgt, Math.max(3, Math.round(d / 2))), 1.3); }
    for (const side of [-1, 1]) { const list = houses.filter(hp => (hp.at[0] > X.roadX(hp.at[1]) ? 1 : -1) === side).sort((a, b2) => a.at[1] - b2.at[1]); for (let i = 0; i + 1 < list.length; i++) { const a = places[list[i].id], c = places[list[i + 1].id]; if (!a || !c || !a.doorOut || !c.doorOut) continue; const d = c.doorOut[1] - a.doorOut[1]; if (d > 8 && d < 75) { const pts = []; for (let z = a.doorOut[1]; z <= c.doorOut[1]; z += 3) pts.push([X.roadX(z) + side * 4.3 + Math.sin(z * 0.2) * 0.4, z]); if (pts.length > 2) mk(pts, 1.1); } } } }

  // ---------- benches, trash cans, hanging signs ----------
  { const b = new Builder(), wood = col(0x6a4f36), iron = col(0x30343a), bins = new Builder(), tick = [];
    for (const id of ['diner', 'church', 'clinic', 'sheriff', 'matthews']) { const p = places[id]; if (!p || !p.doorOut) continue; const n = norm(p), t = [-n[1], n[0]], px = p.doorOut[0] + n[0] * 1.6 + t[0] * 3.4, pz = p.doorOut[1] + n[1] * 1.6 + t[1] * 3.4, ang = Math.atan2(n[0], n[1]) + Math.PI, y = hh(px, pz);
      const bb = new Builder(); bb.box(1.8, 0.08, 0.45, 0, 0.5, 0, wood); bb.box(1.8, 0.4, 0.06, 0, 0.8, -0.2, wood, -0.15, 0, 0); for (const s of [-0.75, 0.75]) bb.box(0.08, 0.5, 0.45, s, 0.25, 0, iron); place(group, bb, px, pz, ang, y); W.addObb(px, pz, 0.9, 0.3, ang);
      const qx = p.doorOut[0] + n[0] * 1.3 - t[0] * 2.6, qz = p.doorOut[1] + n[1] * 1.3 - t[1] * 2.6, qy = hh(qx, qz); bins.cyl(0.32, 0.27, 0.85, 10, qx, qy + 0.43, qz, col(0x3c5a46)); bins.cyl(0.35, 0.35, 0.07, 10, qx, qy + 0.9, qz, col(0x2c3a30)); W.addCircle(qx, qz, 0.35); }
    for (const [x, z] of [[-9, 74], [6, 50], [4, 132], [-5, 160]]) { const y = hh(x, z); bins.cyl(0.32, 0.27, 0.85, 10, x, y + 0.43, z, col(0x4a4a50)); bins.cyl(0.35, 0.35, 0.07, 10, x, y + 0.9, z, col(0x2c2c30)); W.addCircle(x, z, 0.35); }
    group.add(bins.mesh(propMat()));
    // hanging blade signs on brackets (they sway in the wind)
    for (const [id, text, side] of [['diner', 'DINER', 1], ['clinic', 'CLINIC', 1], ['sheriff', 'SHERIFF', -1]]) { const p = places[id]; if (!p || !p.doorOut) continue; const n = norm(p), t = [-n[1], n[0]], bx = p.doorOut[0] + n[0] * 0.9 + t[0] * 2.8 * side, bz = p.doorOut[1] + n[1] * 0.9 + t[1] * 2.8 * side, y = hh(bx, bz), ang = Math.atan2(n[0], n[1]);
      const pb = new Builder(); pb.box(0.12, 3.6, 0.12, 0, 1.8, 0, iron); pb.box(0.1, 0.1, 1.2, 0, 3.5, 0.6, iron); place(group, pb, bx, bz, ang, y); W.addCircle(bx, bz, 0.2);
      const pivot = new THREE.Group(); pivot.position.set(bx + Math.sin(ang) * 1.2, y + 3.5, bz + Math.cos(ang) * 1.2); pivot.rotation.y = ang; const sg = signPlane(labelTex(text, 256, 96, '#2c3a30', '#f0e8c8', 'bold 44px Georgia'), 1.1, 0.42); sg.position.y = -0.38; const sg2 = sg.clone(); sg2.rotation.y = Math.PI; pivot.add(sg, sg2); group.add(pivot); X.swing.push({ o: pivot, axis: 'x', amp: 0.2, f: 1.1, ph: Math.random() * 6 }); } }

  // ---------- playground ----------
  { const px = -44, pz = -128, y = hh(px, pz), b = new Builder(), steel = col(0xb04a2a), blue = col(0x2a6a9a), wood = col(0x7a5a3a), sand = col(0xc8b88a);
    b.box(4.2, 0.18, 4.2, 6, 0.09, 4, sand); b.box(4.4, 0.25, 0.2, 6, 0.12, 1.9, wood); b.box(4.4, 0.25, 0.2, 6, 0.12, 6.1, wood); b.box(0.2, 0.25, 4.2, 3.9, 0.12, 4, wood); b.box(0.2, 0.25, 4.2, 8.1, 0.12, 4, wood);
    // slide
    b.box(1.4, 0.1, 1.4, -4, 1.6, 4, wood); for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) b.box(0.1, 1.6, 0.1, -4 + dx, 0.8, 4 + dz, steel); b.box(0.9, 0.08, 3.2, -4, 0.75, 6.0, blue, 0.5, 0, 0); b.box(0.08, 0.3, 3.2, -4.45, 0.9, 6.0, blue, 0.5, 0, 0); b.box(0.08, 0.3, 3.2, -3.55, 0.9, 6.0, blue, 0.5, 0, 0);
    place(group, b, px, pz, 0, y); W.addCircle(px - 4, pz + 4, 1.1); W.addCircle(px + 6, pz + 4, 0.5);
    // swing set (the seats sway) and a seesaw (tilts)
    const fr = new Builder(); fr.box(0.14, 2.6, 0.14, -1.9, 1.3, 0, steel, 0, 0, 0.25); fr.box(0.14, 2.6, 0.14, 1.9, 1.3, 0, steel, 0, 0, -0.25); fr.box(4.2, 0.14, 0.14, 0, 2.55, 0, steel); place(group, fr, px + 1, pz - 2, 0, hh(px + 1, pz - 2)); W.addCircle(px - 0.9, pz - 2, 0.3); W.addCircle(px + 2.9, pz - 2, 0.3);
    for (const sx of [-0.8, 0.8]) { const pv = new THREE.Group(), sb = new Builder(); sb.box(0.04, 2.0, 0.04, -0.2, -1.0, 0, col(0x555555)); sb.box(0.04, 2.0, 0.04, 0.2, -1.0, 0, col(0x555555)); sb.box(0.5, 0.06, 0.22, 0, -2.0, 0, col(0x2a2a2a)); pv.add(sb.mesh(propMat())); pv.position.set(px + 1 + sx, hh(px + 1, pz - 2) + 2.5, pz - 2); group.add(pv); X.swing.push({ o: pv, axis: 'x', amp: 0.28, f: 1.3 + sx * 0.1, ph: sx * 2, wind: true }); }
    const sp = new THREE.Group(), sbd = new Builder(); sbd.box(0.2, 0.4, 0.2, 0, 0.2, 0, steel); sbd.box(0.3, 0.1, 3.2, 0, 0.5, 0, wood); sp.add(sbd.mesh(propMat())); sp.position.set(px + 4, hh(px + 4, pz - 4), pz - 4); sp.rotation.y = 0.6; group.add(sp); X.swing.push({ o: sp.children[0], axis: 'x', amp: 0.18, f: 0.7, ph: 0, wind: true, kind: 'seesaw' }); W.addCircle(px + 4, pz - 4, 0.5); }

  // ---------- cemetery (item 10) ----------
  T.cem = { graves: [], offerings: [] };
  { const cem = g.pack.places.find(p => p.id === 'cemetery'); if (cem) { const cx = cem.at[0], cz = cem.at[1], r = rng(9), b = new Builder(), fl = new Builder(), st = col(0x77776f), mossy = col(0x5e6a58), key = 'from.w2.cem';
    const FL = [0xd8d040, 0xf0eee0, 0xb060c8, 0xd85a5a, 0x6a8ae0];
    for (let i = 0; i < 28; i++) { const x = (i % 7) * 3.2 - 10, z = Math.floor(i / 7) * 3.5 - 5; let wood = r() < 0.35, h = 0; if (!wood) { h = 0.9 + r() * 0.3; r(); r(); }
      T.cem.graves.push({ x: cx + x, z: cz + z + 0.9 }); const k = hash2(i, 5, 33);
      if (!wood) { const top = 0.5 + h / 2; if (k < 0.3) b.cyl(0.35, 0.35, 0.14, 10, x, top, z, mossy, Math.PI / 2, 0, 0); else if (k < 0.45) { b.box(0.1, 0.5, 0.1, x, top + 0.25, z, st); b.box(0.4, 0.1, 0.1, x, top + 0.35, z, st); } else if (k < 0.55) b.cone(0.3, 0.7, 4, x, top + 0.35, z, st, 0, Math.PI / 4, 0); else if (k < 0.62) { b.box(0.5, 0.35, 0.4, x, top + 0.17, z - 0.05, st); b.ball(0.2, x, top + 0.5, z, st, 1, 1.3, 0.8, 8); } }
      b.box(1.0, 0.1, 0.2, x, 0.05, z - 0.3, col(0x66655e));   // stone kerb at the head of the grave
      if (k > 0.5) { const c = FL[Math.floor(hash2(i, 9, 33) * FL.length)]; for (let q = 0; q < 5; q++) fl.box(0.07, 0.07, 0.07, x - 0.25 + q * 0.12, 0.14 + (q % 2) * 0.05, z + 0.55 + (q % 3) * 0.1, col(FL[(q + i) % FL.length])); fl.box(0.3, 0.1, 0.18, x, 0.06, z + 0.6, col(0x3c5a2c)); }
      if (k < 0.2) fl.cyl(0.07, 0.07, 0.22, 8, x + 0.4, 0.11, z + 0.55, col(0xd8d0b0)); }
    // fencing on the other two sides, a stone gate with an iron arch, a sign
    for (let i = 0; i < 12; i++) { b.box(0.08, 1.1, 0.08, -12, 0.55, -8 + 1.6 * i + 0.2, col(0x5a4630)); b.box(0.08, 1.1, 0.08, 12.2, 0.55, -8 + 1.6 * i + 0.2, col(0x5a4630)); }
    b.box(0.06, 0.1, 19.2, -12, 0.95, 1.4, col(0x5a4630)); b.box(0.06, 0.1, 19.2, 12.2, 0.95, 1.4, col(0x5a4630));
    for (const s of [-1, 1]) { b.box(0.7, 2.6, 0.7, s * 2.2 + 0.1, 1.3, 10.0, col(0x6c6a62)); b.box(0.9, 0.2, 0.9, s * 2.2 + 0.1, 2.7, 10.0, col(0x58564f)); b.cone(0.3, 0.5, 4, s * 2.2 + 0.1, 3.05, 10.0, col(0x58564f), 0, Math.PI / 4, 0); W.addCircle(cx + s * 2.2 + 0.1, cz + 10, 0.45); }
    b.box(4.4, 0.1, 0.1, 0.1, 2.5, 10.0, col(0x2a2c30)); for (let i = -2; i <= 2; i++) b.cyl(0.04, 0.04, 0.9, 5, 0.1 + i * 0.8, 2.9 + (2 - Math.abs(i)) * 0.07, 10.0, col(0x2a2c30));
    place(group, b, cx, cz, 0, hh(cx, cz)); place(group, fl, cx, cz, 0, hh(cx, cz));
    const gate = new THREE.Group(), gb = new Builder(); for (let i = 0; i < 5; i++) gb.box(0.05, 1.7, 0.05, 0.22 + i * 0.4, 0.95, 0, col(0x2a2c30)); gb.box(2.0, 0.06, 0.05, 1.2, 1.7, 0, col(0x2a2c30)); gb.box(2.0, 0.06, 0.05, 1.2, 0.35, 0, col(0x2a2c30)); gate.add(gb.mesh(propMat())); gate.position.set(cx - 2.0 - 0.2, hh(cx, cz + 10), cz + 10); group.add(gate); X.swing.push({ o: gate, axis: 'y', amp: 0.06, f: 0.4, ph: 1, base: 0.2 });
    const gs = signPlane(labelTex(['ST. ELIAS', 'REST'], 256, 128, '#2a2a2c', '#c8c4b0', 'bold 36px Georgia'), 1.5, 0.75); gs.position.set(cx + 0.1, hh(cx, cz + 10) + 3.35, cz + 10.04); group.add(gs);
    // offerings the player makes persist across sessions (per run seed)
    const mkOffer = (gi, kind) => { const G0 = T.cem.graves[gi]; if (!G0) return; if (kind === 'candle') { const ob = new Builder(); ob.cyl(0.05, 0.05, 0.16, 6, 0, 0.08, 0, col(0xf0e8d0)); const m = ob.mesh(propMat()); const f = S.flame(); f.scale.setScalar(0.35); f.position.y = 0.26; const grp = new THREE.Group(); grp.add(m, f); grp.position.set(G0.x - 0.3, hh(G0.x, G0.z) , G0.z + 0.55); group.add(grp); T.cem.offerings.push({ gi, kind, grp }); }
      else { const ob = new Builder(); for (let q = 0; q < 7; q++) ob.box(0.07, 0.07, 0.07, -0.2 + q * 0.07, 0.12 + (q % 2) * 0.06, (q % 3) * 0.06, col([0xf0eee0, 0xd8d040, 0xe070a0][q % 3])); ob.box(0.28, 0.1, 0.16, 0, 0.05, 0.03, col(0x3c5a2c)); const m = ob.mesh(propMat()); m.position.set(G0.x + 0.3, hh(G0.x, G0.z), G0.z + 0.4); group.add(m); T.cem.offerings.push({ gi, kind, grp: m }); } };
    let saved = []; try { saved = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) {} for (const o of saved) mkOffer(o.gi, o.kind);
    T.cem.graves.forEach((G0, gi) => W.interactables.push({ id: 'w2:grave' + gi, kind: 'w2', x: G0.x, z: G0.z + 0.2, r: 1.5, get label() { return g.items.includes('Candle') ? 'Light a candle at this grave' : 'Lay wild flowers at this grave'; }, onUse() {
      const can = g.items.includes('Candle'), kind = can ? 'candle' : 'flower', have = T.cem.offerings.filter(o => o.gi === gi && o.kind === kind).length; if (have) { say(kind === 'candle' ? 'A candle already burns here.' : 'There are already flowers here.'); return; } if (can) g.items.splice(g.items.indexOf('Candle'), 1); mkOffer(gi, kind); say(kind === 'candle' ? 'You light a candle and shield the flame from the wind.' : 'You lay a handful of wild flowers at the foot of the stone.'); try { localStorage.setItem(key, JSON.stringify(T.cem.offerings.map(o => ({ gi: o.gi, kind: o.kind })))); } catch (e) {} } }));
    // night fog drifting between the stones (tier gated)
    const bc = cvs(64, 64), bx = bc.getContext('2d'), gd = bx.createRadialGradient(32, 32, 2, 32, 32, 32); gd.addColorStop(0, 'rgba(255,255,255,.6)'); gd.addColorStop(1, 'rgba(255,255,255,0)'); bx.fillStyle = gd; bx.fillRect(0, 0, 64, 64);
    const fm = new THREE.SpriteMaterial({ map: ctex(bc), color: 0x9aa8b4, transparent: true, opacity: 0, depthWrite: false, fog: false }), fog = []; if (DOC) for (let i = 0; i < 14; i++) { const sp = new THREE.Sprite(fm); sp.scale.set(10 + (i % 4) * 2.5, 2.4, 1); sp.userData.noAO = true; group.add(sp); fog.push({ sp, x: (hash2(i, 1, 8) - 0.5) * 30, z: (hash2(i, 2, 8) - 0.5) * 22, h: 0.4 + hash2(i, 3, 8) * 0.8, ph: i }); }
    T.cem.tick = (dt, now) => { const d = Math.hypot(g.camera.position.x - cx, g.camera.position.z - cz), night = clamp(1.3 - (g.f ?? 1) * 1.6, 0, 1); fm.opacity = tierN() >= 1 && !g.underground && d < 160 ? 0.28 * night + 0.05 : 0; for (const F of fog) { const dx = reduced() ? 0 : Math.sin(now * 0.07 + F.ph) * 3; F.sp.position.set(cx + F.x + dx, hh(cx + F.x, cz + F.z) + F.h, cz + F.z); F.sp.visible = fm.opacity > 0.01; } };
  } }

  T.tick = (dt, now) => { if (T.board && Math.floor(now) % 2 === 0 && T.board.lastDraw !== Math.floor(now)) { T.board.lastDraw = Math.floor(now); if (Math.hypot(g.camera.position.x + 9.5, g.camera.position.z + 70) < 60) T.drawBoard(); } T.mailTick && T.mailTick(); T.cem.tick && T.cem.tick(dt, now); };
  return T;
}
