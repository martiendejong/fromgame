// AI II · items 7 9 11: stealth takedowns of unaware human enemies, armed raiders (faction AI: approach, demand, rob, flee; the village and
// the heat system react) and rescue missions (a villager stranded outside at dusk, a captive in the nest of the caves).
import * as THREE from 'three';

const NAMES = ['Rook', 'Dutch', 'Slim', 'Marlow', 'Vance', 'Tully', 'Cade', 'Ines', 'Wren', 'Pike'];
const KEEP = /^(Keys|Talisman|Pistol|Rifle|Torch|Map)/;
const ARROWS = ['^', '/>', '>', '\\>', 'v', '<\\', '<', '</'];
const pick = a => a[Math.floor(Math.random() * a.length)];

export class Human {
  constructor(a) {
    this.a = a; this.g = a.g; this.raid = null; this.raidNext = null; this.raids = 0; this.repelled = 0; this.stranded = null; this.captive = null; this.rescued = 0; this.lost = 0; this.stunList = []; this.takedowns = 0; this.dayDone = {}; this.tdCand = null; this.compassEl = null;
  }
  // ---------------------------------------------------------------- stealth takedowns (7)
  isUnaware(n) { return n.raider && n.alive && !n.stunT && !(n.hostile) && !(this.raid && this.raid.alert) && n.rstate !== 'fight'; }
  takedownCandidate() {
    const g = this.g, P = g.player; if (g.state !== 'play' || g.inCar || g.talking || g.dead || P.hp <= 0) return null; let best = null, bd = 2.1;
    for (const n of g.npcs) { if (!this.isUnaware(n)) continue; const dx = P.x - n.x, dz = P.z - n.z, d = Math.hypot(dx, dz); if (d > bd) continue; const fx = -Math.sin(n.a), fz = -Math.cos(n.a), dot = (fx * dx + fz * dz) / (d || 1); if (dot < -0.2) { bd = d; best = n; } }
    return best;
  }
  takedown(n) {
    const g = this.g, P = g.player, lethal = (g.weapon && g.weapon !== 'fists') && g.keys.KeyC; this.takedowns++; P.a = Math.atan2(-(n.x - P.x), -(n.z - P.z));
    g.makeNoise(P.x, P.z, lethal ? 9 : 6); g.audio.thump(0.35, 130); g.dir.note('act', `silent takedown on ${n.name}`); window.dispatchEvent(new CustomEvent('from:takedown', { detail: { id: n.id, lethal: !!lethal } }));
    // witnesses: other raiders that see it turn hostile, villagers who see it approve
    let seen = 0; for (const o of g.npcs) { if (o === n || !o.alive || Math.hypot(o.x - P.x, o.z - P.z) > 15) continue; const fx = -Math.sin(o.a), fz = -Math.cos(o.a), dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz) || 1; if ((fx * dx + fz * dz) / d < -0.2 && o.raider) continue; if (!g.clearShot(o.x, o.z, P.x, P.z)) continue;
      if (o.raider) { seen++; this.alertRaid('witness'); o.hostile = true; o.hostileUntil = g.clock.abs + 200; o.anger = 14; if (o.say <= 0) g.npcSpeak(o, 'He is down! Get them!'); } else { o.trust = (o.trust || 0) + 1; if (!(o.say > 0) && Math.random() < 0.6) g.npcSpeak(o, pick(['Quietly done.', 'Thank you. I did not see that.', 'Good. One less.'])); } }
    if (lethal) { n.hp = 0; g.killNpc(n, true); } else { n.stunT = 18; n.rstate = 'stunned'; n.override = { pos: [n.x, n.z], until: g.clock.abs + 20 }; g.say('narrator', `You get an arm around ${n.name}'s neck and hold until the struggling stops.${seen ? ' Someone saw.' : ' Nobody saw.'}`); if (n.items && n.items.length) { for (const it of n.items) { g.items.push(it); g.say('system', '+ ' + it); } n.items = []; } if (n.cast.armed && !n.looted) { n.looted = true; const k = n.cast.armed; g.ammos[k] = (g.ammos[k] || 0) + 6; const nm = k === 'rifle' ? 'Rifle' : 'Pistol'; if (!g.items.includes(nm)) g.items.push(nm); g.say('system', '+ ' + nm); n.cast.armed = null; } }
  }
  stunStep(dt) { const g = this.g; for (const n of g.npcs) if (n.stunT > 0) { n.stunT -= dt; if (n.alive) { n.override = { pos: [n.x, n.z], until: g.clock.abs + 2 }; n.h.group.rotation.x = -1.45; n.h.group.position.y += 0.18; if (n.stunT <= 0) { n.h.group.rotation.x = 0; n.rstate = 'fight'; n.hostile = true; n.anger = 14; n.hostileUntil = g.clock.abs + 200; this.alertRaid('woke'); } } } }
  // ---------------------------------------------------------------- raiders (9)
  makeRaider(i, x, z, leader) {
    const g = this.g, cs = { id: 'raider' + (++this.raids) + '_' + i, name: pick(NAMES) + (leader ? ' (leader)' : ''), role: 'raider', skill: 'guard', raider: true, canon: 'raider', stranger: true, female: Math.random() < 0.25, timid: false, armed: leader || i === 1 ? 'pistol' : null, home: 'diner', day: [['diner', 480]], keys: [], traits: 'hostile raider', look: { skin: 0.2 + Math.random() * 0.6, shirt: [0.25 + Math.random() * 0.1, 0.22, 0.18], pants: [0.14, 0.13, 0.12], hair: [0.08, 0.06, 0.05], hat: null } };
    const n = g.makeNpc(cs, x, z); n.raider = true; n.arrestFail = true; n.rstate = 'approach'; n.hp = 100; g.placeNpc(n); return n;
  }
  spawnRaid(size) {
    const g = this.g, P = g.player; if (this.raid) return this.raid; const sz = size || Math.max(2, Math.min(5, Math.round((2 + Math.random() * 2.2) * this.a.diff('raid')))), pts = []; let x = 0, z = 0;
    for (let k = 0; k < 14; k++) { const a = Math.random() * 6.283, d = 175 + Math.random() * 40; x = Math.cos(a) * d; z = 30 + Math.sin(a) * d; if (g.world.heightAt(x, z) > 0.3 && Math.hypot(x - P.x, z - P.z) > 50) break; }
    const members = []; for (let i = 0; i < sz; i++) members.push(this.makeRaider(i, x + i * 1.6, z + (i % 2) * 1.4, i === 0)); this.raid = { members, phase: 'approach', t: 0, alert: false, from: [x, z], loot: [], target: null, demandT: 0, born: g.clock.abs };
    g.say('narrator', 'Strangers are coming up the road from the woods. Armed, walking like they already own the place.'); g.dir.note('raid', `${sz} raiders approach the town`); window.dispatchEvent(new CustomEvent('from:raid', { detail: { phase: 'arrive', size: sz } })); this.villagersReact();
    return this.raid;
  }
  alertRaid(why) { const r = this.raid; if (!r || r.alert) return; r.alert = true; for (const m of r.members) if (m.alive && m.rstate === 'approach') m.rstate = 'demand'; void why; }
  villagersReact() { const g = this.g, r = this.raid; if (!r) return; for (const n of g.npcs) if (n.alive && !n.raider && n.cast.timid && !n.ride && n.cast.home) n.override = { place: n.cast.home, until: g.clock.abs + 60 }; void r; }
  raiderSees(r) {
    const g = this.g, P = g.player, px = g.inCar ? g.car.x : P.x, pz = g.inCar ? g.car.z : P.z, sneak = g.keys.KeyC && !g.inCar ? 0.5 : 1, R = (g.inCar ? 24 : 16) * sneak / this.a.diff('raid');
    for (const m of r.members) { if (!m.alive || m.stunT > 0) continue; const dx = px - m.x, dz = pz - m.z, d = Math.hypot(dx, dz); if (d > R) continue; const fx = -Math.sin(m.a), fz = -Math.cos(m.a); if ((fx * dx + fz * dz) / (d || 1) < 0.15 && d > 4) continue; if (g.clearShot(m.x, m.z, px, pz)) return m; }
    for (const m of r.members) for (const o of g.npcs) if (o.raider && (!o.alive || o.stunT > 0) && m.alive && !(m.stunT > 0) && Math.hypot(o.x - m.x, o.z - m.z) < 10 && g.clearShot(m.x, m.z, o.x, o.z)) return m;   // found a body
    return null;
  }
  payToll() {
    const g = this.g, r = this.raid; if (!r) return; const give = g.items.filter(i => !KEEP.test(i)).slice(0, 2); if (give.length < 1) { g.say('system', 'You have nothing they would take.'); return; }
    for (const it of give) { g.items.splice(g.items.indexOf(it), 1); r.loot.push(it); } g.say('narrator', `You hand over ${give.join(' and ')}. The leader weighs it, nods once and waves the others off.`); this.leave('paid'); this.paid = true; g.heat = Math.max(0, g.heat - 0);
  }
  rob(r) {
    const g = this.g, P = g.player, steal = g.items.filter(i => !KEEP.test(i)).slice(0, Math.max(1, Math.round(3 / this.a.diff('raid')))); for (const it of steal) { g.items.splice(g.items.indexOf(it), 1); r.loot.push(it); } const ld = r.members.find(m => m.alive) || r.members[0];
    if (ld) { ld.items = (ld.items || []).concat(r.loot); } g.say('narrator', steal.length ? `They take ${steal.join(', ')} and shove you aside.` : 'They find nothing worth taking and shove you aside.'); if (!g.inCar) g.hurtPlayer(6, ld, 'beaten'); g.dir.note('raid', 'the player was robbed'); window.dispatchEvent(new CustomEvent('from:raid', { detail: { phase: 'rob', items: steal } })); this.leave('robbed');
  }
  leave(why) { const r = this.raid; if (!r) return; r.phase = 'flee'; r.why = why; r.fleeT = 0; for (const m of r.members) if (m.alive) { m.rstate = 'flee'; m.hostile = false; m.anger = 0; } }
  raidStep(dt) {
    const g = this.g, r = this.raid, P = g.player, abs = g.clock.abs; if (!r) return; r.t += dt; const alive = r.members.filter(m => m.alive); r.members = r.members.filter(m => g.npcs.includes(m) || m.alive);
    if (!alive.length) { this.endRaid('dead'); return; }
    const px = g.inCar ? g.car.x : P.x, pz = g.inCar ? g.car.z : P.z, lead = alive[0], dP = Math.hypot(lead.x - px, lead.z - pz);
    // hostile ones fight with the normal NPC code; the others follow the plan
    if (alive.some(m => m.hostile) && r.phase !== 'flee') { r.phase = 'fight'; for (const m of alive) { m.rstate = 'fight'; if (!m.hostile) { m.hostile = true; m.anger = 14; m.hostileUntil = abs + 200; } } }
    if (r.phase === 'approach') {
      const seen = this.raiderSees(r); if (seen) { this.alertRaid('seen'); r.phase = 'demand'; }
      const diner = g.world.places.diner, tx = diner ? diner.doorOut[0] : 0, tz = diner ? diner.doorOut[1] : 30;
      alive.forEach((m, i) => { m.rstate = 'approach'; const t = r.alert ? [px, pz] : [tx + (i - 1) * 2.2, tz + 3]; m.override = { pos: t, until: abs + 2 }; });
      // the guards meet them
      const guards = g.npcs.filter(n => n.alive && n.cast.armed && !n.raider && (n.id === 'boyd' || n.id === 'kenny') && !n.hostile); if (guards.length && Math.hypot(lead.x, lead.z - 30) < 110) for (const gd of guards) { gd.override = { pos: [lead.x * 0.7, 30 + (lead.z - 30) * 0.7], until: abs + 3 }; if (Math.hypot(gd.x - lead.x, gd.z - lead.z) < 16 && alive.length <= 3 + (this.a.diff('raid') < 1 ? 1 : 0) && !r.repel) { r.repel = true; g.npcSpeak(gd, 'That is far enough. Turn around.'); setTimeout(() => { if (this.raid === r && r.phase !== 'fight') { this.repelled++; g.say('narrator', 'The raiders look at the guns, look at each other, and walk back into the woods.'); window.dispatchEvent(new CustomEvent('from:raid', { detail: { phase: 'repelled' } })); this.leave('repelled'); } }, 2500); } }
    } else if (r.phase === 'demand') {
      for (const m of alive) { m.rstate = 'demand'; const t = m === lead ? [px, pz] : [px + Math.cos(m.id.length * 2 + alive.indexOf(m)) * 5, pz + Math.sin(alive.indexOf(m) * 2.1) * 5]; if (!(Math.hypot(m.x - t[0], m.z - t[1]) < (m === lead ? 3.2 : 1.5))) m.override = { pos: t, until: abs + 2 }; else m.override = { pos: [m.x, m.z], until: abs + 2 }; m.a += (Math.atan2(-(px - m.x), -(pz - m.z)) - m.a) * Math.min(1, dt * 4); }
      if (dP < 6) { r.demandT += dt; if (!r.said1) { r.said1 = true; g.npcSpeak(lead, 'Hold it. Supplies on the ground and you keep walking. Press F on me to pay.'); } if (r.demandT > 5 && !r.said2) { r.said2 = true; g.npcSpeak(lead, 'Last chance.'); } if (r.demandT > 9 / (this.a.diff('raid') > 1 ? 1.2 : 0.8)) this.rob(r); }
      else r.demandT = Math.max(0, r.demandT - dt * 0.5);
      if (dP > 60 && r.t > 40) { r.alert = false; r.phase = 'approach'; r.said1 = r.said2 = false; }
    } else if (r.phase === 'flee') {
      r.fleeT += dt; for (const m of alive) { m.override = { pos: [r.from[0] * 1.4, 30 + (r.from[1] - 30) * 1.4], until: abs + 2 }; m.hostile = false; } const far = alive.every(m => Math.hypot(m.x, m.z - 30) > 215); if (far || r.fleeT > 150) this.endRaid(r.why || 'left');
    } else if (r.phase === 'fight') {
      // a lost fight breaks them: when the leader is down the rest run
      if (!r.members[0].alive && alive.length && !r.broke) { r.broke = true; this.leave('broken'); for (const m of alive) m.hostile = false; g.say('narrator', 'The leader falls and the rest of them run.'); }
    }
    if (r.t > 900 && r.phase !== 'fight') this.endRaid('timeout');
  }
  endRaid(why) {
    const g = this.g, r = this.raid; if (!r) return; for (const m of r.members) if (m.alive && Math.hypot(m.x, m.z - 30) > 150) { g.scene.remove(m.h.group); g.npcs = g.npcs.filter(o => o !== m); }
    const killed = r.members.filter(m => !m.alive).length; if (killed && why === 'dead' || (killed && why === 'broken')) { g.heat = Math.max(0, g.heat - 1); window.dispatchEvent(new CustomEvent('from:heat', { detail: { delta: -1, why: 'raiders' } })); }
    g.dir.note('raid', `raid over: ${why}`); window.dispatchEvent(new CustomEvent('from:raid', { detail: { phase: 'end', why, killed } })); this.raid = null; this.raidNext = g.clock.abs + 1440 * (2.2 + Math.random() * 2) / this.a.diff('raid');
  }
  raidSchedule() {
    const g = this.g, c = g.clock; if (this.raid || g.away || g.state !== 'play' || g.underground) return; if (this.raidNext === null) this.raidNext = c.abs + 1440 * (2 + Math.random() * 1.5); const m = c.min;
    if (c.day >= 3 && c.abs >= this.raidNext && m > 9.5 * 60 && m < 16 * 60 && !g.isNight() && !(this.a.diff('raid') < 0.3)) this.spawnRaid();
  }
  // ---------------------------------------------------------------- rescue missions (11)
  strand() {
    const g = this.g, P = g.player; if (this.stranded || this.captive) return; const pool = g.npcs.filter(n => n.alive && !n.raider && !n.ride && !n.drive && !n.hostile && !n.cast.armed && !n.inVan && !n.inScenario && n.cast.canon !== 'raider'); if (!pool.length) return; const n = pick(pool);
    let x = 0, z = 0; for (let k = 0; k < 30; k++) { const a = Math.random() * 6.283, d = 85 + Math.random() * 70; x = Math.cos(a) * d; z = 30 + Math.sin(a) * d; if (g.world.heightAt(x, z) > 0.4 && g.world.roadDist(x, z) > 8 && Math.hypot(x - P.x, z - P.z) > 30 && !g.world.collide(x, z, 0.6, true)[2]) break; }
    n.x = x; n.z = z; n.wp = []; n.destKey = 'x'; n.level = 0; n.override = { pos: [x, z], until: g.clock.abs + 700 }; g.placeNpc(n); this.stranded = { n, x, z, t: 0, following: false, born: g.clock.abs };
    g.say('narrator', `${n.name} did not make it back before dark. Somebody saw them out in the trees, on the wrong side of the light.`); g.dir.note('rescue', `${n.id} is stranded outside at dusk`); window.dispatchEvent(new CustomEvent('from:rescue', { detail: { phase: 'start', id: n.id, x, z } }));
  }
  resMission(dt) {
    const g = this.g, P = g.player, s = this.stranded; if (!s) return; const n = s.n, abs = g.clock.abs; s.t += dt;
    if (!n.alive) { this.lost++; g.say('narrator', `${n.name} is dead. You heard it happen, or you did not, and that is worse.`); this.stranded = null; this.fearBump && this.fearBump(25); return; }
    const d = Math.hypot(n.x - P.x, n.z - P.z);
    if (!s.following) { n.override = { pos: [s.x, s.z], until: abs + 3 }; n.a += (Math.atan2(-(P.x - n.x), -(P.z - n.z)) - n.a) * Math.min(1, dt * 3); s.callT = (s.callT || 0) - dt; if (s.callT <= 0 && d < 70 && d > 4 && !(n.say > 0)) { s.callT = 14 + Math.random() * 10; g.npcSpeak(n, pick(['Help! Over here!', 'Please! I can hear them!', 'Anyone? Please!'])); } if (g.isNight() && g.time % 4 < dt) { /* nothing */ } }
    else { const sx = -Math.sin(P.a), sz = -Math.cos(P.a); if (d > 3.2) n.override = { pos: [P.x - sx * 1.6, P.z - sz * 1.6], until: abs + 2 }; else n.override = { pos: [n.x, n.z], until: abs + 2 }; const pl = g.world.placeAt(n.x, n.z); if ((pl && pl.protected && pl.barrier && !pl.barrier.off) || (!g.isNight() && Math.hypot(n.x, n.z - 30) < 110)) this.rescueDone(s, n); }
    // unrescued by midnight: taken to the nest
    if (!s.following && g.isNight() && g.clock.min > 1 * 60 && g.clock.min < 4 * 60 && !g.underground) { this.capture(n); this.stranded = null; }
    if (!g.isNight() && s.t > 40 && !s.following) { g.say('narrator', `${n.name} made it back on their own at first light, shaking.`); n.override = null; this.stranded = null; }
  }
  rescueDone(s, n) {
    const g = this.g; this.rescued++; n.trust = (n.trust || 0) + 3; const reward = pick(['Bandages', 'Cloth', 'Planks', 'Food', 'Batteries']); g.items.push(reward); g.say('narrator', `${n.name} is safe. They press ${reward} into your hands and will not stop thanking you.`); g.dir.note('rescue', `the player rescued ${n.id}`); n.override = null; n.destKey = null; this.stranded = null; this.captive = this.captive && this.captive.n === n ? null : this.captive;
    if (g.play) { g.play.stats.rescues++; g.play.unlock && g.play.unlock('rescue'); } window.dispatchEvent(new CustomEvent('from:rescue', { detail: { phase: 'done', id: n.id, reward } })); this.calm && this.calm(14);
  }
  capture(n) {
    const g = this.g, T = g.world.tunnels, bed = T.nestBeds[Math.floor(Math.random() * T.nestBeds.length)]; n.x = bed[0] + 1.2; n.z = bed[1] + 1.2; n.wp = []; n.level = 0; n.override = { pos: [n.x, n.z], until: g.clock.abs + 1e6 }; n.captive = true; g.placeNpc(n); this.captive = { n, freed: false, t: 0, at: [n.x, n.z] };
    g.dir.note('rescue', `${n.id} was dragged to the nest`); window.dispatchEvent(new CustomEvent('from:rescue', { detail: { phase: 'captured', id: n.id } }));
    const cb = () => { if (!this.captive || this.captive.n !== n) return; g.say('narrator', `${n.name} never came back. The tracks end at the cave. People say they can still be heard down there, if you want to believe that.`); g.setObjective(`Find ${n.name}. The tracks lead to the cave.`); };
    this.captiveMsg = cb; this.msgDay = g.clock.day;
  }
  freeCaptive() {
    const g = this.g, c = this.captive; if (!c || c.freed) return; const n = c.n; c.freed = true; n.captive = false; g.audio.noiseBurst && g.audio.noiseBurst(0.15, 900, 0.15); const woke = [];
    for (const k of g.creatures) if (k.sleeping && Math.hypot(k.x - n.x, k.z - n.z) < 14 && Math.random() < 0.45 * this.a.diff('rescue')) { g.wakeCreature(k); k.alertT = 8; k.alertPos = [n.x, n.z]; woke.push(k); }
    g.say('narrator', woke.length ? `You cut ${n.name} loose. The rope sings. Something in the nest lifts its head.` : `You cut ${n.name} loose and they cling to your sleeve without a sound.`); g.dir.note('rescue', `freed ${n.id} from the nest`); c.following = true; this.stranded = { n, x: n.x, z: n.z, t: 0, following: true, born: g.clock.abs };
  }
  captiveStep(dt) {
    const g = this.g, c = this.captive; if (!c) return; const n = c.n; if (!n.alive) { this.captive = null; this.lost++; return; } if (this.captiveMsg && !g.isNight() && g.clock.day > (this.msgDay || 0)) { this.captiveMsg(); this.captiveMsg = null; }
    if (!c.freed) { n.override = { pos: c.at, until: g.clock.abs + 5 }; n.h.group.rotation.x = 0; return; }
    // after the rescue: surfacing brings them along
    if (c.freed && !g.underground && Math.hypot(n.x - g.player.x, n.z - g.player.z) > 30 && n.x > 20000) { n.x = g.player.x + 1.6; n.z = g.player.z + 1.2; n.wp = []; g.placeNpc(n); }
    if (!this.stranded || this.stranded.n !== n) { this.captive = null; }
  }
  // ---------------------------------------------------------------- compass marker + interact prompts
  compass() {
    const g = this.g; if (!this.compassEl) this.compassEl = g.ui.hud.querySelector('#compass'); const el = this.compassEl; if (!el) return; const tg = []; if (this.stranded && !this.stranded.following && this.stranded.n.alive) tg.push(['HELP ' + this.stranded.n.name.split(' ')[0], this.stranded.n.x, this.stranded.n.z]);
    if (this.captive && !this.captive.freed && g.underground) tg.push([this.captive.n.name.split(' ')[0] + ' (captive)', this.captive.n.x, this.captive.n.z]); if (this.raid && this.raid.phase !== 'flee') { const m = this.raid.members.find(q => q.alive); if (m) tg.push(['RAIDERS', m.x, m.z]); }
    if (!tg.length) return; let txt = el.textContent; for (const [nm, x, z] of tg) { const vx = x - g.player.x, vz = z - g.player.z, rel = Math.atan2(vx, -vz) + g.camYaw; txt += ` / ${nm} ${ARROWS[((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8]} ${Math.round(Math.hypot(vx, vz))} m`; } el.textContent = txt;
  }
  interactHook() {
    const g = this.g; if (g.talking || g.dead || g.state !== 'play') return; const P = g.player;
    const td = this.takedownCandidate(); if (td) { g.interact = { kind: 'ai2takedown', target: td, label: `Silent takedown: ${td.name} (F${g.weapon && g.weapon !== 'fists' ? ', crouch for lethal' : ''})` }; return; }
    if (g.inCar) return; const r = this.raid; if (r && r.phase === 'demand') { const l = r.members.find(m => m.alive); if (l && Math.hypot(l.x - P.x, l.z - P.z) < 3.5) { g.interact = { kind: 'ai2toll', target: l, label: 'Pay the toll: hand over two things (F)' }; return; } }
    const s = this.stranded; if (s && !s.following && s.n.alive && Math.hypot(s.n.x - P.x, s.n.z - P.z) < 3.2) { g.interact = { kind: 'ai2rescue', target: s.n, label: `Help ${s.n.name} get to safety (F)` }; return; }
    const c = this.captive; if (c && !c.freed && g.underground && Math.hypot(c.n.x - P.x, c.n.z - P.z) < 2.6) g.interact = { kind: 'ai2free', target: c.n, label: `Cut ${c.n.name} free (F, noisy)` };
  }
  pressF(it) {
    if (it.kind === 'ai2takedown') { this.takedown(it.target); return true; } if (it.kind === 'ai2toll') { this.payToll(); return true; }
    if (it.kind === 'ai2rescue') { const s = this.stranded; if (s) { s.following = true; this.g.say('narrator', `${it.target.name} grabs your sleeve. "Which way? Just tell me which way."`); this.g.npcSpeak(it.target, 'Lead. I will follow. Do not leave me.'); } return true; }
    if (it.kind === 'ai2free') { this.freeCaptive(); return true; } return false;
  }
  // ---------------------------------------------------------------- driver
  update(dt) {
    const g = this.g; if (g.state !== 'play') return; this.stunStep(dt); this.raidSchedule(); this.raidStep(dt); this.resMission(dt); this.captiveStep(dt);
    const m = g.clock.min, c = g.pack.clock, day = g.clock.day;
    if (m >= c.sunset - 40 && m < c.sunset + 20 && !this.dayDone['r' + day] && day >= 2 && !g.away) { this.dayDone['r' + day] = true; if (Math.random() < 0.5 * this.a.diff('rescue')) this.strand(); }
  }
  toJSON() { return { raidNext: this.raidNext, rescued: this.rescued, repelled: this.repelled, lost: this.lost, takedowns: this.takedowns }; }
  fromJSON(j) { if (j) Object.assign(this, { raidNext: j.raidNext ?? null, rescued: j.rescued || 0, repelled: j.repelled || 0, lost: j.lost || 0, takedowns: j.takedowns || 0 }); }
}
void THREE;
