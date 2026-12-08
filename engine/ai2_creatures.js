// AI II · items 3 4 5 6: pack roles (alpha, scouts, flankers, followers, retreat when the alpha is hurt), crowd separation, climbing and
// vaulting (low obstacles, windows when a talisman is weak), richer senses (blood, cooking, music, horns) and creature personalities with
// a memory of you (curious, aggressive, shy, mimic-masters).
const PERS = ['aggressive', 'curious', 'shy', 'mimic'];
const WHISPER = ['Behind you. Behind you.', 'Come out. We only want to talk.', 'Your name is warm.', 'Do not run. Running is rude.', 'I can hear your heart.', 'Look at me. Look.'];
const rot = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];

export class Creatures {
  constructor(a) { this.a = a; this.g = a.g; this.packT = 0; this.senseT = 0; this.nestLoot = []; this.breaks = 0; this.vaults = 0; }
  // ---- personalities and memory (6) ----
  setup(c) {
    if (c.ai2) return; const r = Math.random(), pers = r < 0.26 ? 'aggressive' : r < 0.55 ? 'curious' : r < 0.8 ? 'shy' : 'mimic';
    c.ai2 = true; c.pers = pers; c.baseSpeed = c.speed; c.role = 'alpha'; c.mem = { seen: 0, hits: 0, lastSeen: -99, hp: c.hp, drag: 0, meets: 0 }; c.whisperT = 8 + Math.random() * 14; c.curT = 0;
    const sc = pers === 'aggressive' ? 1.06 : pers === 'shy' ? 0.95 : 1; if (c.h && c.h.group) c.h.group.scale.multiplyScalar(sc); c.speed = c.baseSpeed * (pers === 'aggressive' ? 1.12 : pers === 'shy' ? 0.96 : 1);
    if (pers === 'mimic') c.lureT = 6 + Math.random() * 15;
  }
  memory(c, dt) {
    const m = c.mem, g = this.g; if (c.hp < m.hp - 0.5) { m.hits++; if (c.pers === 'shy' && m.hits >= 2) { c.pers = 'aggressive'; g.dir.note('creature', 'a shy creature turned aggressive after being hurt'); } }
    m.hp = c.hp; if (c.state === 'hunt' && c.tgt && c.tgt[2] === 'player') { if (m.seen === 0) m.meets++; m.seen += dt; m.lastSeen = g.time; }
    c.speed = c.baseSpeed * (c.pers === 'aggressive' ? 1.12 : c.pers === 'shy' ? 0.96 : 1) * (1 + 0.05 * Math.min(6, m.hits) + 0.01 * Math.min(10, m.meets)) * (c.packBoost || 1) * (1 + 0.05 * (this.a.diff('pack') - 1));
  }
  // ---- steering: roles, personalities, scares (3, 6) ----
  goal(c, gx, gz) {
    if (c.ug || c.sleeping) return [gx, gz]; const g = this.g, P = g.player, px = g.inCar ? g.car.x : P.x, pz = g.inCar ? g.car.z : P.z, hunting = c.state === 'hunt' && c.tgt && c.tgt[2] === 'player', d = Math.hypot(px - c.x, pz - c.z);
    if (c.scare > g.time && c.scareFrom) { const dx = c.x - c.scareFrom[0], dz = c.z - c.scareFrom[1], l = Math.hypot(dx, dz) || 1; return [c.x + dx / l * 10, c.z + dz / l * 10]; }
    if (!hunting) return [gx, gz];
    if (c.pers === 'shy' || c.role === 'scout') { const keep = c.role === 'scout' ? 17 : 14 + Math.min(6, c.mem.hits * 2); if (d < keep - 1.5) return [c.x + (c.x - px) / (d || 1) * 6, c.z + (c.z - pz) / (d || 1) * 6]; if (d < keep + 3) return [c.x, c.z]; }
    if (c.pers === 'curious' && c.mem.seen < 5 + c.mem.meets && d < 24 && d > 5) { const o = rot(c.x - px, c.z - pz, 0.4 * (c.rnd < 0.5 ? 1 : -1)), l = Math.hypot(o[0], o[1]) || 1, R = Math.max(7, d * 0.93); return [px + o[0] / l * R, pz + o[1] / l * R]; }
    if (c.role === 'flank' && d > 8 && d < 55) { const o = rot(c.x - px, c.z - pz, (c.side2 || 1) * 0.75), l = Math.hypot(o[0], o[1]) || 1, R = Math.max(6, d * 0.88); return [px + o[0] / l * R, pz + o[1] / l * R]; }
    if (c.role === 'follow' && c.alphaRef && !c.alphaRef.dead && Math.hypot(c.alphaRef.x - c.x, c.alphaRef.z - c.z) < 30) { const al = c.alphaRef; return [al.x + Math.cos(c.angleOff) * 3, al.z + Math.sin(c.angleOff) * 3]; }
    return [gx, gz];
  }
  // ---- pack logic (3) ----
  pack(dt) {
    const g = this.g, cs = g.creatures, hunters = cs.filter(c => !c.ug && !c.sleeping && !(c.down > 0) && c.state === 'hunt' && c.tgt && c.tgt[2] === 'player'), pk = this.a.diff('pack');
    for (const c of cs) { if (c.role !== 'alpha' && !hunters.includes(c)) { c.role = 'alpha'; c.alphaRef = null; c.packBoost = 1; } }
    const done = new Set();
    for (const h of hunters) {
      if (done.has(h)) continue; const grp = hunters.filter(o => !done.has(o) && Math.hypot(o.x - h.x, o.z - h.z) < 45); grp.forEach(o => done.add(o));
      if (grp.length < 2 || pk < 0.7) { for (const o of grp) { o.role = 'alpha'; o.alphaRef = null; } continue; }
      let alpha = grp[0]; for (const o of grp) if (o.hp + (o.mem ? o.mem.seen : 0) + o.rnd * 6 > alpha.hp + (alpha.mem ? alpha.mem.seen : 0) + alpha.rnd * 6) alpha = o; if (alpha.grpAlpha !== true) alpha.grpAlpha = true;
      const rest = grp.filter(o => o !== alpha), P = g.player; rest.sort((x, y) => Math.hypot(x.x - P.x, x.z - P.z) - Math.hypot(y.x - P.x, y.z - P.z)); alpha.role = 'alpha'; alpha.alphaRef = null; alpha.packBoost = 1.05;
      rest.forEach((o, i) => { const want = grp.length >= 3 && i === 0 ? 'scout' : i % 2 === 0 ? 'flank' : 'follow'; if (o.role !== want) { o.role = want; o.side2 = i % 4 < 2 ? 1 : -1; if (want === 'scout' && !o.howled) { o.howled = true; this.howl(o); } } o.alphaRef = alpha; o.packBoost = 1; });
      if ((alpha.hp < 16 || alpha.down > 0) && !alpha.packRetreat) { alpha.packRetreat = true; let n = 0; for (const o of rest) if (Math.hypot(o.x - alpha.x, o.z - alpha.z) < 40 && Math.random() < 0.6 * pk) { o.fleeing = true; n++; } if (n && Math.hypot(alpha.x - P.x, alpha.z - P.z) < 70) g.say('narrator', 'The leader falters, and the others lose their nerve. They melt back into the trees.'); }
    }
    // the others obey a hunting alpha: idle creatures nearby come to where it is looking
    for (const h of hunters) if (h.role === 'alpha') for (const o of cs) if (o !== h && !o.ug && !o.sleeping && !(o.down > 0) && o.state === 'watch' && Math.hypot(o.x - h.x, o.z - h.z) < 35) { o.alertT = Math.max(o.alertT || 0, 3); o.alertPos = [h.tgt[0], h.tgt[1]]; }
  }
  howl(c) { const g = this.g; for (const o of g.creatures) if (o !== c && !o.ug && Math.hypot(o.x - c.x, o.z - c.z) < 70) { o.alertT = Math.max(o.alertT || 0, 6); o.alertPos = [g.player.x, g.player.z]; } if (Math.hypot(c.x - g.player.x, c.z - g.player.z) < 90) { g.audio.noiseBurst && g.audio.noiseBurst(0.5, 700, 0.2); g.say('narrator', 'Somewhere out in the trees a thin voice calls, and answers come back from every side.'); } }
  // keep creatures from stacking on top of each other
  separate() { const cs = this.g.creatures; for (let i = 0; i < cs.length; i++) { const a = cs[i]; if (a.ug || a.sleeping || (a.vault)) continue; for (let j = i + 1; j < cs.length; j++) { const b = cs[j]; if (b.ug || b.sleeping || b.vault) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 1.0 && d > 1e-4) { const k = (1.0 - d) * 0.35 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } } } }
  // ---- climbing and vaulting (4) ----
  canLand(c, x, z) {
    const g = this.g, W = g.world; if (W.collide(x, z, 0.45, true)[2]) return false; const pl = W.placeAt(x, z); if (pl && !(pl.ai2win && g.isNight())) { if (!pl.ai2win) return false; } return true;
  }
  tryVault(c) {
    const g = this.g, W = g.world, dx = -Math.sin(c.a), dz = -Math.cos(c.a), here = W.placeAt(c.x, c.z); if (here && !here.ai2win) return false;
    for (const dist of [1.4, 2.0, 2.7, 3.4]) { const x = c.x + dx * dist, z = c.z + dz * dist; if (this.canLand(c, x, z)) { c.vault = { t: 0, dur: 0.55 + dist * 0.12, x0: c.x, z0: c.z, x1: x, z1: z, h: 1.0 + dist * 0.15 }; this.vaults++; return true; } }
    return false;
  }
  vaultStep(c, dt) {
    const v = c.vault, g = this.g; v.t += dt; const k = Math.min(1, v.t / v.dur), s = k * k * (3 - 2 * k); c.x = v.x0 + (v.x1 - v.x0) * s; c.z = v.z0 + (v.z1 - v.z0) * s; const y0 = g.world.heightAt(c.x, c.z); c.y = y0 + Math.sin(k * Math.PI) * v.h; c.vy = 0; c.h.group.position.set(c.x, c.y, c.z);
    if (c.h.parts && c.h.parts.armR) { c.h.parts.armR.rotation.x = -2.2; c.h.parts.armL && (c.h.parts.armL.rotation.x = -2.2); }
    if (k >= 1) { c.vault = null; c.y = y0; c.stuck = 0; if (c.vaultHome) c.vaultHome = null; }
  }
  windows(c, dt) {
    const g = this.g, pl = c.spotPlace; if (!pl || !pl.fp || c.ug || !g.isNight() || c.vault) { c.winT = 0; return; }
    const weak = !pl.talisman || pl.talisman.hp <= 0 || pl.talisman.taken || pl.talisman.hp < 28, occ = g.story.occupants(pl); if (!weak && !(pl.barricade && pl.talisman && pl.talisman.hp < 50)) { c.winT = 0; return; }
    if (!occ.length || !pl.inside(c.x, c.z, 2.6)) { c.winT = 0; return; }
    c.winT = (c.winT || 0) + dt * this.a.diff('pack');
    if (!pl.ai2win && c.winT > 7) { pl.ai2win = true; pl.hash = false; this.breaks++; c.winT = 0; g.audio.noiseBurst(0.35, 3200, 0.35); g.say('narrator', `Glass shatters at ${pl.name.en}. A window is gone, and something is already reaching through it.`); g.dir.note('creature', 'a creature broke a window of ' + pl.id); window.dispatchEvent(new CustomEvent('from:window_break', { detail: { place: pl.id } }));
      for (const n of occ) if (!(n.say > 0)) g.npcSpeak(n, 'The window! Get away from the window!'); g.makeNoise(c.x, c.z, 30); }
    if (pl.ai2win && c.winT > 2.5 && !(c.vaultCd > g.time)) { const fp = pl.fp, tx = fp.cx, tz = fp.cz; c.vaultCd = g.time + 8; const l = Math.hypot(tx - c.x, tz - c.z) || 1, d = Math.min(l, 3.6); c.vault = { t: 0, dur: 0.9, x0: c.x, z0: c.z, x1: c.x + (tx - c.x) / l * d, z1: c.z + (tz - c.z) / l * d, h: 1.3 }; if (!this.canLand(c, c.vault.x1, c.vault.z1)) c.vault = null; }
  }
  // ---- senses (5) ----
  alertAll(x, z, r, filter, t = 8) { let n = 0; for (const c of this.g.creatures) if (!(c.down > 0) && !c.ug && !c.sleeping && Math.hypot(c.x - x, c.z - z) < r && (!filter || filter(c))) { c.alertT = Math.max(c.alertT || 0, t); c.alertPos = [x, z]; n++; } return n; }
  onBandage() { const g = this.g, P = g.player; if (g.underground) return; const r = (24 + Math.max(0, 70 - P.hp) * 0.5) * this.a.diff('sense'), n = this.alertAll(P.x, P.z, r, null, 9); if (n) { g.say('narrator', 'The smell of blood carries. Something has lifted its head.'); g.dir.note('creature', 'blood smell drew ' + n + ' creatures'); } }
  onSound(kind, x, z, r) { const g = this.g, sense = this.a.diff('sense'); const n = this.alertAll(x, z, r * sense, c => kind !== 'cook' || c.pers !== 'shy', 8); if (n) { g.dir.note('creature', `${kind} drew ${n} creatures`); for (const c of g.creatures) if (c.pers === 'curious' && Math.hypot(c.x - x, c.z - z) < r * sense) c.curT = 6; } return n; }
  onHorn() { const g = this.g, P = g.player, x = g.car.x, z = g.car.z; for (const c of g.creatures) { if (c.ug || c.sleeping || Math.hypot(c.x - x, c.z - z) > 60) continue; if (c.pers === 'shy') { c.scare = g.time + 6; c.scareFrom = [x, z]; } else if (c.pers === 'aggressive') { c.alertT = Math.max(c.alertT || 0, 8); c.alertPos = [x, z]; } } void P; }
  senses(dt) {
    const g = this.g, P = g.player; this.senseT -= dt; if (this.senseT > 0) return; this.senseT = 0.7; if (!g.isNight() || g.underground) return;
    if (P.hp < 55) { const pl = g.world.placeAt(P.x, P.z), sealed = pl && pl.protected && pl.barrier && !pl.barrier.off, r = (55 - P.hp) * 0.4 * this.a.diff('sense') * (sealed ? 0.25 : 1); if (r > 3) this.alertAll(P.x, P.z, r, null, 3); }
    // NPCs cooking after dark: a warm smell (the kitchen of the diner)
    const di = g.world.places.diner; if (di && g.story.occupants(di).some(n => n.cast.skill === 'cooking') && g.clock.min > 17 * 60 && g.clock.min < 21 * 60) this.alertAll(di.at[0], di.at[1], 26 * this.a.diff('sense'), c => c.pers === 'curious', 4);
    for (const c of g.creatures) {
      if (c.ug || c.sleeping || c.down > 0 || !c.ai2) continue; const d = Math.hypot(c.x - P.x, c.z - P.z);
      // snatch dropped items and drag them to the caves
      if (!c.loot && (c.pers === 'curious' || c.pers === 'shy') && c.mem.drag < 2) for (const dr of g.drops) if (g.time - dr.t > 6 && Math.hypot(dr.x - c.x, dr.z - c.z) < 2.2 && !dr.name.startsWith('Keys')) { g.scene.remove(dr.g); g.drops = g.drops.filter(o => o !== dr); c.loot = dr.name; c.mem.drag++; c.fleeing = true; this.nestLoot.push(dr.name); if (d < 35) g.say('narrator', `A creature snatches the ${dr.name} and drags it off into the dark.`); g.dir.note('creature', 'a creature dragged away ' + dr.name); break; }
    }
  }
  // chatter: whispers from a distance, mimicry
  talk(c, dt) {
    const g = this.g; if (c.ug || c.sleeping || c.down > 0 || !g.isNight()) return; c.whisperT -= dt; if (c.whisperT > 0) return; const P = g.player, d = Math.hypot(c.x - P.x, c.z - P.z); c.whisperT = 14 + Math.random() * 14; if (d > 32 || d < 4 || c.say > 0) return;
    if (c.pers === 'shy' && c.state === 'hunt') { c.say = 4; g.npcSpeak(c, WHISPER[Math.floor(Math.random() * WHISPER.length)]); }
    else if (c.pers === 'mimic' && !g.inCar) { const V = g.npcs.filter(n => n.alive && Math.hypot(n.x - P.x, n.z - P.z) > 40); if (V.length) { const v = V[Math.floor(Math.random() * V.length)]; c.say = 4; g.npcSpeak(c, [`${v.name}? Over here. Please.`, `It's me, ${v.name}. I'm hurt.`, `${P.name || 'Hey'}, it's ${v.name}. Come quick.`][Math.floor(Math.random() * 3)]); c.mem.mimic = (c.mem.mimic || 0) + 1; g.tension = Math.min(1, g.tension + 0.08); } }
    else if (c.pers === 'curious' && d < 18 && c.state === 'hunt') { c.say = 3; g.npcSpeak(c, ['Hm?', 'What are you?', 'Hello.'][Math.floor(Math.random() * 3)]); }
  }
  // ---- hooks from the creature tick ----
  pre(c, dt) { this.setup(c); this.memory(c, dt); if (c.loot && c.down > 0) { const nm = c.loot; c.loot = null; const k = this.nestLoot.indexOf(nm); if (k >= 0) this.nestLoot.splice(k, 1); this.a.placeDrop(nm, c.x, c.z); } }
  post(c, dt) {
    if (c.vault) this.vaultStep(c, dt);
    else if (!c.ug && !c.sleeping && !(c.down > 0)) { if (c.stuck > 0.3 && (c.state === 'hunt' || c.state === 'investigate' || c.state === 'search') && !(c.vaultCd > this.g.time) && this.a.diff('pack') > 0.5) { c.vaultCd = this.g.time + 3; this.tryVault(c); } this.windows(c, dt); }
    this.talk(c, dt);
  }
  update(dt) { this.packT -= dt; if (this.packT <= 0) { this.packT = 0.6; this.pack(dt); } this.senses(dt); this.separate(); }
}
