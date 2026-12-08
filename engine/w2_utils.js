// World II items 7 and 8: power and water systems, fuel station.
//  power: a generator shed (start/stop/refuel/restart), street lamps that only burn while the power is on, an outage hook for other
//  agents: window.dispatchEvent(new CustomEvent('from:power', { detail: { on: false } })). State changes are announced on 'from:powerstate'.
//  water: a village hand pump and an electric pump with a small tank (hooks via the interactables list).
//  fuel: a station with pumps, per-pump stock (scarcity, 'from:fuel' {add} delivers more), refuelling of car.fuel / other vehicles, fuel cans.
import * as THREE from 'three';
import * as S from './scenery.js';
import { Builder, col, propMat, place, labelTex, signPlane, instanced, tierN, reduced, frozen, DOC, G, smoothstep, lerp, clamp, ctex, cvs } from './w2_util.js';

export function createUtils(X) {
  const { g, W, group } = X, U = { power: { gen: { running: true, fuel: 0.7 }, outage: false }, water: { tank: 0.8, well: 1 }, fuel: { pumps: [] }, lamps: [] };
  const hh = (x, z) => W.heightAt(x, z), say = t => g.say('narrator', t), sys = t => g.say('system', t);
  const powerOn = () => !U.power.outage && U.power.gen.running && U.power.gen.fuel > 0.001;
  U.powerOn = powerOn; let lastPower = true;
  const announce = () => { const on = powerOn(); if (on !== lastPower) { lastPower = on; try { window.dispatchEvent(new CustomEvent('from:powerstate', { detail: { on } })); } catch (e) {} if (g.state === 'play') say(on ? 'The lights come back on across the village.' : 'The generator dies. The village goes dark.'); } };
  addEventListener('from:power', e => { const on = !!(e.detail && e.detail.on); const P = U.power; if (on) { P.outage = false; P.gen.running = true; P.gen.fuel = Math.max(P.gen.fuel, 0.25); } else { P.outage = true; P.gen.running = false; } announce(); });
  addEventListener('from:fuel', e => { const add = (e.detail && e.detail.add) || 0; for (const p of U.fuel.pumps) p.stock = Math.min(p.cap, p.stock + add); U.fuel.dirty = true; });
  const hasItem = n => g.items.includes(n), takeItem = n => { const i = g.items.indexOf(n); if (i >= 0) g.items.splice(i, 1); return i >= 0; };

  // ================= generator yard =================
  { const gx = 30, gz = -113, y = hh(gx, gz), b = new Builder(), metal = col(0x6a706c), dark = col(0x2c2f30), conc = col(0x77756e);
    b.box(7.2, 0.3, 5.4, 0, 0.15, 0, conc); b.box(5.2, 2.7, 3.6, -0.6, 1.65, 0, col(0x59605a)); b.box(5.6, 0.25, 4.0, -0.6, 3.1, 0, col(0x3a3d3c), 0, 0, 0.08);   // shed + sloped roof
    b.box(1.5, 2.0, 0.1, -0.6, 1.2, 1.85, dark); b.cyl(0.22, 0.22, 2.4, 8, 1.4, 3.6, -1.0, metal);   // door + exhaust
    b.cyl(0.95, 0.95, 1.6, 12, 2.6, 0.95, 1.7, col(0x8a3a2a)); b.cyl(0.18, 0.18, 0.5, 6, 2.6, 1.95, 1.7, metal);   // fuel tank
    for (const sx of [-1, 1]) b.box(0.18, 3.4, 0.18, sx * 2.8 - 1.1, 1.7, -2.4, col(0x4a3a28));   // cable posts
    place(group, b, gx, gz, 0.0, y); W.addObb(gx - 0.6, gz, 2.6, 1.8, 0); W.addCircle(gx + 2.6, gz + 1.7, 1.0);
    const hum = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0x40ff60 })); hum.position.set(gx - 0.6, y + 2.4, gz + 1.92); hum.userData.noAO = true; group.add(hum); U.genLight = hum;
    const exh = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.5, color: 0x777777, transparent: true, opacity: 0.35, depthWrite: false })); const ep = new Float32Array(24 * 3); exh.geometry.setAttribute('position', new THREE.BufferAttribute(ep, 3)); exh.frustumCulled = false; group.add(exh); U.exhaust = { pts: exh, ep, x: gx + 1.4, y: y + 4.8, z: gz - 1.0 };
    const gi = { id: 'w2:gen', kind: 'w2', x: gx - 0.6, z: gz + 3.2, r: 3.2, get label() { const P = U.power; return powerOn() ? `Generator running · fuel ${Math.round(P.gen.fuel * 100)}%` + (hasItem('Fuel can') ? ' · pour in a fuel can' : ' · switch off') : (P.gen.fuel > 0.001 ? 'Restart the generator' : 'Generator is out of fuel' + (hasItem('Fuel can') ? ' · pour in a fuel can' : '')); },
      onUse() { const P = U.power; if (hasItem('Fuel can') && P.gen.fuel < 0.85) { takeItem('Fuel can'); takeItem('Empty fuel can'); g.items.push('Empty fuel can'); P.gen.fuel = Math.min(1, P.gen.fuel + 0.5); say('You pour a fuel can into the generator tank.'); if (g.audio && g.audio.thump) g.audio.thump(0.3, 140); return; } if (powerOn()) { P.gen.running = false; say('You switch the generator off. The village lights go out.'); } else if (P.gen.fuel > 0.001) { P.outage = false; P.gen.running = true; say('The generator coughs, catches and settles into a steady drone.'); } else say('The tank is dry. It needs fuel.'); announce(); } };
    W.interactables.push(gi); }

  // ================= street lamps =================
  { const poles = new Builder(), bulbs = [], off = [], spacing = 34; let n = 0;
    for (let z = -100; z <= 262; z += spacing) { const rx = X.roadX(z), side = n++ % 2 ? 1 : -1, x = rx + side * 5.6, y = hh(x, z); poles.box(0.16, 5.4, 0.16, x, y + 2.7, z, col(0x34383a)); poles.box(1.5, 0.12, 0.12, x - side * 0.7, y + 5.35, z, col(0x34383a)); poles.box(0.5, 0.18, 0.5, x - side * 1.4, y + 5.3, z, col(0x2a2d2e)); bulbs.push([x - side * 1.4, y + 5.12, z, 1, 0]); W.addCircle(x, z, 0.3); U.lamps.push({ x: x - side * 1.4, y: y + 5.1, z }); }
    group.add(poles.mesh(propMat())); const bm = new THREE.MeshBasicMaterial({ color: 0xffffff }); U.bulbMesh = instanced(new THREE.SphereGeometry(0.22, 8, 6), bm, bulbs, [1, 1, 1]); U.bulbMesh.userData.noAO = true; group.add(U.bulbMesh);
    U.lampLights = []; if (DOC) for (let i = 0; i < 3; i++) { const L = new THREE.PointLight(0xffc880, 0, 20, 1.6); L.userData.w2 = 1; g.scene.add(L); U.lampLights.push(L); }
    U.lampOn = -1; }

  // ================= water: village pump and tank =================
  { const wx = -11, wz = 42, y = hh(wx, wz), b = new Builder(), steel = col(0x6a7a82), wood = col(0x5a4630);
    b.cyl(0.35, 0.4, 1.0, 8, 0, 0.5, 0, col(0x555a58)); b.box(0.12, 0.8, 0.12, 0, 1.3, 0, steel); b.box(0.8, 0.1, 0.1, 0.3, 1.75, 0, steel, 0, 0, 0.2); b.box(0.3, 0.12, 0.5, -0.35, 1.4, 0, steel);   // hand pump
    b.box(2.0, 0.5, 0.7, 0, 0.25, 2.2, wood); b.box(1.9, 0.12, 0.6, 0, 0.55, 2.2, col(0x2a4a5a));   // trough
    for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) b.box(0.18, 4.6, 0.18, 5 + dx, 2.3, -2 + dz, wood);   // tank tower
    b.cyl(1.7, 1.7, 2.0, 12, 5, 5.6, -2, col(0x7c8a8a)); b.cone(1.8, 0.8, 12, 5, 7.0, -2, col(0x56625f)); b.box(0.5, 1.4, 0.5, 5, 1.5, -2.0, col(0x4a5256));   // tank + pump motor
    place(group, b, wx, wz, 0, y); W.addCircle(wx, wz, 0.5); W.addCircle(wx + 5, wz - 2, 2.2); U.tankPos = [wx + 5, y + 5.6, wz - 2];
    const lv = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.6), new THREE.MeshBasicMaterial({ color: 0x4a8aa8 })); lv.position.set(wx, y + 0.6, wz + 2.2); group.add(lv); U.trough = lv;
    W.interactables.push({ id: 'w2:handpump', kind: 'w2', x: wx, z: wz + 0.9, r: 2.4, label: 'Work the hand pump', onUse() { const w = U.water; if (w.well < 0.05) { say('The hand pump only wheezes. The well needs time to fill again.'); return; } w.well = Math.max(0, w.well - 0.12); g.items.push('Water bottle'); say('You work the iron handle until cold, clear water runs. You fill a bottle.'); if (g.audio && g.audio.thump) g.audio.thump(0.2, 220); g.player.hp = Math.min(100, g.player.hp + 1); } },
      { id: 'w2:pumpmotor', kind: 'w2', x: wx + 5, z: wz + 1.2, r: 3, get label() { return powerOn() ? `Electric pump: tank ${Math.round(U.water.tank * 100)}% · drink` : 'Electric pump (no power)'; }, onUse() { if (!powerOn()) { say('The pump motor is dead. Without power the tank will not fill.'); return; } const w = U.water; if (w.tank < 0.05) { say('The tank is empty. The pump is still working on it.'); return; } w.tank = Math.max(0, w.tank - 0.08); g.player.hp = Math.min(100, g.player.hp + 2); g.items.push('Water bottle'); say('You open the tap on the tank and fill a bottle.'); } }); }

  // ================= fuel station =================
  { const fx = 20, fz = 238, y = hh(fx, fz), b = new Builder(), conc = col(0x8a8a82), red = col(0xb03a2c), white = col(0xe8e4d8);
    b.box(11, 0.14, 24, 0, 0.07, 0, col(0x4a4a48)); b.box(10, 0.4, 23, 0, 4.9, 0, white); b.box(10.2, 0.2, 23.2, 0, 5.2, 0, red);   // apron + canopy
    for (const [dx, dz] of [[-4.2, -10], [4.2, -10], [-4.2, 10], [4.2, 10], [-4.2, 0], [4.2, 0]]) b.cyl(0.2, 0.2, 4.7, 8, dx, 2.35, dz, conc);
    for (const k of [-1, 0, 1]) { b.box(0.9, 0.2, 2.0, 0, 0.24, k * 7, conc); }   // islands
    place(group, b, fx, fz, 0, y); for (const [dx, dz] of [[-4.2, -10], [4.2, -10], [-4.2, 10], [4.2, 10], [-4.2, 0], [4.2, 0]]) W.addCircle(fx + dx, fz + dz, 0.3);
    // shop
    const sb = new Builder(); sb.box(8, 3.4, 6, 0, 1.7, 0, col(0xcfc8b4)); sb.box(8.6, 0.25, 6.6, 0, 3.5, 0, col(0x3c3e44)); sb.box(2.4, 2.2, 0.1, -1.4, 1.1, 3.02, col(0x2a2f33)); sb.box(2.2, 1.0, 0.1, 2.4, 1.9, 3.02, col(0x6a8a98)); sb.box(8.2, 0.5, 0.2, 0, 3.0, 3.1, red);
    place(group, sb, fx + 14, fz + 2, 0, hh(fx + 14, fz + 2)); W.addObb(fx + 14, fz + 2, 4, 3, 0);
    const pb = new Builder(); pb.box(0.4, 7, 0.4, 0, 3.5, 0, col(0x44484a)); place(group, pb, fx - 12, fz - 12, 0, hh(fx - 12, fz - 12)); const pyl = signPlane(labelTex(['FUEL', 'OPEN'], 256, 160, '#a82a22', '#fff6dc', 'bold 54px Georgia'), 3.6, 2.2); pyl.position.set(fx - 12, hh(fx - 12, fz - 12) + 6.4, fz - 12); pyl.rotation.y = -Math.PI / 2; group.add(pyl); const pyl2 = pyl.clone(); pyl2.rotation.y = Math.PI / 2; pyl2.position.x += 0.1; group.add(pyl2); W.addCircle(fx - 12, fz - 12, 0.4);
    // pumps: three, each with its own stock (scarcity); the third is dry
    const stocks = [6, 3, 0]; U.fuel.pumps = [];
    stocks.forEach((st, i) => { const px = fx - 0.0, pz = fz - 7 + i * 7, pbld = new Builder(); pbld.box(0.7, 1.55, 0.5, 0, 0.78, 0, i === 2 ? col(0x6a6a66) : red); pbld.box(0.6, 0.35, 0.1, 0, 1.2, 0.3, col(0x1c2024)); pbld.box(0.08, 0.5, 0.08, 0.4, 1.1, 0.2, col(0x222222)); place(group, pbld, px, pz, 0, hh(px, pz)); W.addObb(px, pz, 0.45, 0.35, 0);
      const c = cvs(128, 64), cx = c.getContext('2d'), P = { id: i, x: px, z: pz, stock: st, cap: 8, canvas: c, ctx: cx, tex: ctex(c), pump: null }; const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: P.tex })); disp.position.set(px, hh(px, pz) + 1.2, pz + 0.36); disp.userData.noAO = true; group.add(disp); U.fuel.pumps.push(P);
      W.interactables.push({ id: 'w2:pump' + i, kind: 'w2', x: px + 1.6, z: pz, r: 2.6, get label() { return !powerOn() ? 'Fuel pump (no power) · hand-crank' : P.stock <= 0 ? 'Fuel pump (dry)' : `Fuel pump · ${P.stock} units left`; }, onUse() { useFuelPump(P); } }); });
    W.interactables.push({ id: 'w2:shop', kind: 'w2', x: fx + 10.4, z: fz + 5.5, r: 3, label: 'Look through the gas station shop', onUse() { const k = 'w2shop'; if (g.flags[k]) { say('The shelves are bare. Someone has been through here already.'); return; } g.flags[k] = true; g.items.push('Empty fuel can', 'Canned food', 'Matches'); say('Behind the counter: a dented empty fuel can, a tin of food and a box of matches.'); } });
    const drawPump = P => { const x = P.ctx; x.fillStyle = '#10181c'; x.fillRect(0, 0, 128, 64); x.fillStyle = P.stock > 0 ? '#7cf09a' : '#f05a4a'; x.font = 'bold 34px monospace'; x.textAlign = 'center'; x.fillText(P.stock > 0 ? String(P.stock).padStart(2, '0') + ' u' : 'EMPTY', 64, 44); P.tex.needsUpdate = true; };
    U.fuel.draw = () => { for (const P of U.fuel.pumps) drawPump(P); }; U.fuel.draw();
    function useFuelPump(P) {
      const power = powerOn(); if (P.stock <= 0) { say('The pump display blinks EMPTY. The tank under the station has run dry.'); return; }
      const amount = power ? 1 : 0.5; let did = false;
      // the car (or a vehicle) near the pump gets 0.25 of a tank per unit
      const near = [g.car, ...(g.vehicles || [])].filter(v => v && Math.hypot(v.x - P.x, v.z - P.z) < 12 && v.fuel < 0.995).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
      if (near) { near.fuel = Math.min(1, near.fuel + 0.25 * amount); P.stock = Math.max(0, +(P.stock - 1).toFixed(2)); did = true; say(`${power ? 'The pump hums' : 'You hand-crank the pump'} and the tank fills to ${Math.round(near.fuel * 100)}%.`); }
      else if (takeItem('Empty fuel can')) { g.items.push('Fuel can'); P.stock = Math.max(0, P.stock - 1); did = true; say('You fill the fuel can at the pump.'); }
      else say('Park the car next to the pump (within a few steps) or bring an empty fuel can.');
      if (did) { U.fuel.draw(); if (g.audio && g.audio.thump) g.audio.thump(0.25, 120); }
    }
    U.useFuelPump = useFuelPump; }

  // ---- tick: fuel burn, lamp state, lights, status lights, tank refill, exhaust
  let accT = 0;
  U.tick = dt => {
    const P = U.power, mins = dt * (g.timeMult || 1) / (g.pack.clock.secPerMin || 3); accT += dt;
    if (P.gen.running && !P.outage) { P.gen.fuel = Math.max(0, P.gen.fuel - mins * 0.00035); if (P.gen.fuel <= 0) { P.gen.running = false; } }
    announce(); const on = powerOn();
    if (on) { U.water.tank = Math.min(1, U.water.tank + mins * 0.004); } U.water.well = Math.min(1, U.water.well + mins * 0.002);
    if (U.genLight) U.genLight.material.color.setHex(on ? 0x40ff60 : P.gen.fuel <= 0 ? 0xff3a2a : 0xa07030);
    if (U.trough) U.trough.scale.y = 0.4 + U.water.tank * 0.9;
    // lamps: lit when dark and powered
    const dark = (g.f ?? 1) < 0.6, lit = on && dark && !g.underground ? 1 : 0;
    if (U.lampOn !== lit && U.bulbMesh) { U.lampOn = lit; const c = new THREE.Color(); for (let i = 0; i < U.lamps.length; i++) { c.setRGB(lit ? 3.2 : 0.18, lit ? 2.4 : 0.18, lit ? 1.2 : 0.2); U.bulbMesh.setColorAt(i, c); } U.bulbMesh.instanceColor.needsUpdate = true; }
    const tn = tierN(), cx = g.camera.position.x, cz = g.camera.position.z;
    if (accT > 0.25 && U.lampLights.length) { accT = 0; const near = U.lamps.map(l => [Math.hypot(l.x - cx, l.z - cz), l]).sort((a, b) => a[0] - b[0]); U.lampLights.forEach((L, i) => { const t = near[i]; if (lit && t && t[0] < 60 && tn >= 1) { L.position.set(t[1].x, t[1].y - 0.3, t[1].z); L.intensity = tn >= 2 ? 90 : 55; } else L.intensity = 0; }); }
    // exhaust puffs while running
    if (U.exhaust && !frozen()) { const e = U.exhaust, t = performance.now() / 1000; e.pts.visible = on && !reduced() && tn >= 1 && Math.hypot(e.x - cx, e.z - cz) < 120; if (e.pts.visible) { for (let i = 0; i < 24; i++) { const a = (t * 0.5 + i / 24) % 1; e.ep[i * 3] = e.x + a * 2.5 + Math.sin(i) * 0.1; e.ep[i * 3 + 1] = e.y + a * 3.5; e.ep[i * 3 + 2] = e.z + Math.cos(i * 2) * 0.12; } e.pts.geometry.attributes.position.needsUpdate = true; e.pts.material.opacity = 0.3; } }
  };
  return U;
}
