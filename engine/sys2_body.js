// Systems II: the body. Hunger and thirst, stamina and sprint limits, jumping/vaulting/climbing, wounds (bleeding, fractures, infection) and medicine.
import { ITEMS } from './sys2_data.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Body {
  constructor(S) { this.S = S; this.reset(); }
  reset() {
    this.hunger = 82; this.thirst = 82; this.stamina = 100; this.exhausted = false; this.sickT = 0; this.vault = null; this.climb = null; this.warn = {};
    this.w = { bleed: 0, open: 0, fracture: false, splint: false, fracT: 0, infection: 0, infOn: false, abx: 0, pain: 0, fever: false };
  }
  toJSON() { return { hunger: this.hunger, thirst: this.thirst, stamina: this.stamina, sickT: this.sickT, w: { ...this.w } }; }
  fromJSON(j) { this.reset(); if (!j) return; for (const k of ['hunger', 'thirst', 'stamina', 'sickT']) if (typeof j[k] === 'number') this[k] = j[k]; if (j.w) Object.assign(this.w, j.w); }
  needsOn() { const s = typeof window !== 'undefined' && window.__settings; return !(s && s.needs === false); }
  get wounded() { const w = this.w; return w.bleed > 0 || w.fracture || w.infOn; }
  // ---------------------------------------------------------------- per frame
  update(dt, dm) {
    const S = this.S, g = S.g, w = this.w, P = g.player; if (g.dead) return;
    if (dm > 0) this.tickMinutes(dm);
    this.sprintHold = false;
    // fatigue messages
    if (this.exhausted && !this.warn.ex) { this.warn.ex = 1; S.say('You are out of breath. Walk for a moment.'); } if (!this.exhausted) this.warn.ex = 0;
    if (this.hungry() && !(g.time - (g.hurtAt || -99) < 3)) { /* no regeneration while starving, bleeding or feverish */ }
    if (w.bleed > 0 || w.infection > 60 || this.hunger <= 0 || this.thirst <= 0) g.hurtAt = Math.max(g.hurtAt || 0, g.time - 5);
    if (w.bleed > 0 && Math.random() < dt * 0.35 * w.bleed && !g.inCar) S.dropBlood && S.dropBlood(P.x, P.z);
    // sneaking practice: crouch near something that could notice you
    const k = g.keys; if (k.KeyC && !g.inCar && P.speed > 0.3 && g.nearestCreature && (g.nearestCreature(P.x, P.z, 28) || g.npcs.some(n => n.alive && Math.hypot(n.x - P.x, n.z - P.z) < 12))) S.skills.gain('sneaking', dt * 0.12);
    if (g.inCar && !g.pax && Math.abs(g.car.v) > 9) S.skills.gain('driving', dt * 0.1);
  }
  hungry() { return this.needsOn() && (this.hunger < 20 || this.thirst < 20); }
  // game-minute tick: needs, wounds
  tickMinutes(dm) {
    const S = this.S, g = S.g, w = this.w; dm = Math.min(dm, 1440 * 4);
    if (this.needsOn()) {
      const sleep = g.sleeping ? 0.6 : 1, n = S.d('need') * sleep;
      this.hunger = clamp(this.hunger - dm * (100 / (3.2 * 1440)) * n, 0, 100); this.thirst = clamp(this.thirst - dm * (100 / (1.8 * 1440)) * n * (g.weather && g.weather.type === 'rain' ? 0.8 : 1), 0, 100);
      const line = (key, lvl, text) => { if (!this.warn[key + lvl] && this[key] < lvl) { this.warn[key + lvl] = 1; S.say(text); } if (this[key] > lvl + 12) this.warn[key + lvl] = 0; };
      line('hunger', 40, 'Your stomach growls.'); line('hunger', 15, 'You are starving. You need to eat.'); line('thirst', 40, 'Your mouth is dry.'); line('thirst', 15, 'You are parched. Find water.');
      const drain = (this.hunger <= 0 ? 0.1 : 0) + (this.thirst <= 0 ? 0.22 : 0); if (drain > 0) this.harm(drain * dm * S.d('need'), 'hunger');
    }
    if (this.sickT > 0) { this.sickT = Math.max(0, this.sickT - dm); if (Math.floor(this.sickT) % 40 === 0 && this.sickT > 0) S.say('You feel nauseous.'); if (this.sickT > 0) { this.hunger = Math.max(0, this.hunger - dm * 0.03); this.thirst = Math.max(0, this.thirst - dm * 0.05); } }
    // wounds
    if (w.bleed > 0) { this.harm(w.bleed * 0.45 * dm * S.d('wound'), 'blood'); w.open += dm; if (w.open > 180 && !w.infOn && Math.random() < 0.0025 * dm * S.d('infect')) { w.infOn = true; w.infection = Math.max(w.infection, 4); S.say('The wound looks angry and red. It might get infected.'); } if (Math.random() < 0.01 * dm && w.bleed > 0 && w.open > 120) w.bleed = Math.max(0.5, w.bleed - 0.25); }
    if (w.infOn) {
      const rate = (100 / (2 * 1440)) * S.d('infect') * (w.abx > 0 ? 0.15 : 1); w.infection = clamp(w.infection + dm * rate, 0, 100); w.abx = Math.max(0, w.abx - dm);
      if (w.infection > 35 && !w.fever) { w.fever = true; S.say('You are burning up. The wound is infected. You need antibiotics or a medic.'); }
      if (w.infection >= 100) this.harm(0.12 * dm, 'fever');
      if (w.infection <= 0) { w.infOn = false; w.fever = false; S.say('The fever breaks. The infection is gone.'); }
    }
    if (w.fracture) { w.fracT -= dm; if (w.fracT <= 0) { w.fracture = false; w.splint = false; S.say('Your leg has healed enough to walk on.'); } }
    w.pain = Math.max(0, w.pain - dm);
  }
  harm(amount, why) {
    const g = this.S.g, P = g.player; if (amount <= 0 || g.dead) return; const hard = /hard|perma/.test(this.S.diffName()), floor = hard ? -1 : 1;   // relaxed and normal: hunger and blood alone never finish you
    if (why === 'hunger' || why === 'blood') { P.hp = Math.max(floor, P.hp - amount); if (P.hp <= 0) g.die && g.die(why === 'hunger' ? 'starved' : 'bled', null); return; }
    P.hp = Math.max(floor, P.hp - amount); if (P.hp <= 0 && floor < 0) g.die && g.die('fever', null);
  }
  // ---------------------------------------------------------------- eating, drinking
  consume(name) {
    const S = this.S, g = S.g, d = ITEMS[name]; if (!d || !(d.food || d.water || d.hp)) return false; if (!S.take(name)) return false;
    const cl = S.skills.lv('cooking'), sk = d.cook === undefined && /Hot|Cooked/.test(name) ? 1 + 0.1 * cl : 1;
    this.hunger = clamp(this.hunger + (d.food || 0) * sk, 0, 100); this.thirst = clamp(this.thirst + (d.water || 0), 0, 100); if (d.hp) g.player.hp = Math.min(100, g.player.hp + d.hp);
    if (d.empty) S.give(d.empty); S.say(`${d.water && !d.food ? 'You drink' : 'You eat'} the ${name.toLowerCase()}.`, 'narrator');
    if (d.sick && Math.random() < d.sick * (1 - 0.08 * S.skills.lv('firstaid'))) { this.sickT = 90; this.harm(6, 'food'); S.say('That was a mistake. Your stomach turns.', 'narrator'); }
    S.emit('consume', { name }); return true;
  }
  // ---------------------------------------------------------------- wounds
  onHurt(dmg, by, why) {
    const S = this.S, w = this.w, f = S.d('wound'); if (dmg < 8) return;
    if (why === 'fall' && dmg >= 8 && Math.random() < 0.5 * f) { if (!w.fracture) S.say('Something in your leg gives way. It is broken.', 'narrator'); w.fracture = true; w.splint = false; w.fracT = 3 * 1440 / Math.max(0.6, f); }
    else if ((why === 'creature' || why === 'shot') && dmg >= 24 && Math.random() < 0.16 * f && !w.fracture) { w.fracture = true; w.splint = false; w.fracT = 3 * 1440; S.say('A bone cracks. You cannot run on that leg.', 'narrator'); }
    if (Math.random() < clamp(dmg / 55, 0.12, 0.75) * f) { const was = w.bleed; w.bleed = Math.min(3, w.bleed + (dmg > 28 ? 2 : 1)); w.open = was ? w.open : 0; if (!was) S.say('You are bleeding. Use bandages (B).', 'narrator'); }
  }
  onBandage() {
    const S = this.S, w = this.w; const q = 1 + 0.1 * S.skills.lv('firstaid'); S.skills.gain('firstaid', 4);
    if (w.bleed > 0) { w.bleed = 0; S.say('The bandage soaks through, but the bleeding stops.'); if (w.infOn === false && Math.random() < 0.3 / q) { /* stays clean */ } }
    if (w.infOn && w.infection < 20) { w.infection = 0; w.infOn = false; w.fever = false; }
    w.open = 0; S.g.player.hp = Math.min(100, S.g.player.hp + 8 * (q - 1));
  }
  take(name) {
    const S = this.S, w = this.w; if (!S.have(name)) return false;
    if (name === 'Antibiotics') { if (!w.infOn) { S.say('You are not infected. Save them.'); return true; } S.take(name); w.infection = Math.max(0, w.infection - 55); w.abx = 1440; if (w.infection <= 0) { w.infOn = false; w.fever = false; } S.say('You swallow the antibiotics. The fever eases.', 'narrator'); S.skills.gain('firstaid', 3); return true; }
    if (name === 'Splint') { if (!w.fracture) { S.say('Nothing is broken.'); return true; } if (w.splint) { S.say('It is already splinted.'); return true; } S.take(name); w.splint = true; w.fracT = Math.min(w.fracT, 1.5 * 1440 / (1 + 0.1 * S.skills.lv('firstaid'))); S.say('You bind the splint. You can limp, but not run.', 'narrator'); S.skills.gain('firstaid', 4); return true; }
    if (name === 'Painkillers') { S.take(name); w.pain = 240; S.say('The pain dulls. You can push harder for a while.', 'narrator'); this.stamina = Math.min(100, this.stamina + 25); return true; }
    return false;
  }
  // a villager who knows medicine treats you
  treatBy(n) {
    const S = this.S, g = S.g, w = this.w; if (!n || !n.alive) return 'Nobody to ask.'; if (n.hostile || n.afraid) return `${n.name} backs away from you.`; if (n.cast.skill !== 'medicine') return `${n.name} is no medic. Try the clinic.`;
    if ((n.trust || 0) < -1) return 'I will not help you. Not after what you did.'; if (!this.wounded && g.player.hp > 90) return 'You look fine to me.';
    const st = g.settlement && g.settlement.stock; if (st && (st.Bandages || 0) >= 0.5) st.Bandages -= 0.5;
    w.bleed = 0; w.open = 0; if (w.fracture) { w.splint = true; w.fracT = Math.min(w.fracT, 1440); } if (w.infOn) { w.infection = Math.max(0, w.infection - 70); w.abx = 720; if (w.infection <= 0) { w.infOn = false; w.fever = false; } } g.player.hp = Math.min(100, g.player.hp + 20); n.trust = (n.trust || 0) + 0.2;
    S.skills.gain('firstaid', 2); S.emit('treated', { by: n.id }); return 'Hold still. There. You will live.';
  }
  summary() { const w = this.w, a = []; if (w.bleed > 0) a.push('bleeding'); if (w.fracture) a.push(w.splint ? 'splinted leg' : 'broken leg'); if (w.infOn) a.push('infected ' + Math.round(w.infection) + '%'); if (this.sickT > 0) a.push('sick'); if (this.hungry()) a.push(this.hunger < 20 ? 'starving' : 'thirsty'); if (this.exhausted) a.push('winded'); return a; }
  // ---------------------------------------------------------------- movement (wrapped around stepPlayer / jump)
  wrapStep(orig, dt) {
    const S = this.S, g = S.g, p = g.player, k = g.keys, w = this.w; if (!p) return orig(dt);
    if (this.climb) return this.stepClimb(dt, p); if (this.vault) return this.stepVault(dt, p);
    if (g.inCar || g.talking || g.sleeping || g.dead) { this.regen(dt, 0.5); return orig(dt); }
    const moving = k.KeyW || k.KeyA || k.KeyS || k.KeyD || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight, ctrl = k.ControlLeft;
    if (ctrl && (this.exhausted || this.stamina <= 0 || w.fracture || (this.needsOn() && this.hunger <= 0))) k.ControlLeft = false;
    const x0 = p.x, z0 = p.z; orig(dt); k.ControlLeft = ctrl;
    const sprint = ctrl && moving && p.speed > 5;
    if (sprint) { this.stamina = Math.max(0, this.stamina - 20 * dt * S.d('stam') * (w.pain > 0 ? 0.5 : 1)); if (this.stamina <= 0) this.exhausted = true; }
    else this.regen(dt, moving ? 0.55 : 1);
    if (this.exhausted && this.stamina >= 30) this.exhausted = false;
    if (w.fracture) { const f = w.splint ? 0.8 : 0.58, nx = x0 + (p.x - x0) * f, nz = z0 + (p.z - z0) * f; p.x = nx; p.z = nz; p.speed *= f; }
  }
  regen(dt, k) { const w = this.w; let r = 15 * k; if (this.needsOn()) { if (this.hunger < 20) r *= 0.5; if (this.thirst < 20) r *= 0.5; } if (w.fever) r *= 0.5; if (w.bleed > 0) r *= 0.7; this.stamina = Math.min(100, this.stamina + r * dt); }
  wrapJump(orig) {
    const S = this.S, g = S.g, p = g.player, w = this.w; if (g.state !== 'play' || g.inCar || g.talking || g.sleeping || g.dead || this.climb || this.vault || !p.grounded) return;
    if (w.fracture && !w.splint) { S.say('Your leg will not take a jump.'); return; } if (this.exhausted || this.stamina < 10) { S.say('You are too winded to jump.'); return; }
    if (this.tryVault()) return;
    orig(); if (!p.grounded) { this.stamina = Math.max(0, this.stamina - 8 * S.d('stam')); S.emit('jump', {}); }
  }
  // vault over low obstacles (fences, benches, crates, logs): needs a thin non-wall obstacle in front and free ground behind it, outdoors
  tryVault() {
    const S = this.S, g = S.g, p = g.player, W = g.world, k = g.keys; if (!(k.KeyW || k.ArrowUp) || !W.collide) return false;
    const fx = -Math.sin(p.a), fz = -Math.cos(p.a); if (W.placeAt(p.x, p.z)) return false;
    W.lastHit = null; const r = W.collide(p.x + fx * 0.8, p.z + fz * 0.8, 0.38); if (!r[2]) return false; const o = W.lastHit; if (!o || o.t === 0 || o.barrier || o.door || o.lv !== undefined) return false;
    if (Math.min(o.hx, o.hz) > 0.75 || Math.max(o.hx, o.hz) > 7) return false;   // a house or a long wall is not low
    for (const d of [1.4, 1.8, 2.2, 2.6]) { const q = W.collide(p.x + fx * d, p.z + fz * d, 0.38); if (!q[2] && !W.placeAt(q[0], q[1]) && Math.abs(W.heightAt(q[0], q[1]) - p.y) < 1.2) { this.vault = { x0: p.x, z0: p.z, x1: q[0], z1: q[1], t: 0, dur: 0.55, y0: p.y }; this.stamina = Math.max(0, this.stamina - 12 * S.d('stam')); S.skills.gain('sneaking', 0.2); S.emit('vault', {}); return true; } }
    return false;
  }
  stepVault(dt, p) {
    const v = this.vault; v.t += dt / v.dur; const t = Math.min(1, v.t), s = t * t * (3 - 2 * t); p.x = v.x0 + (v.x1 - v.x0) * s; p.z = v.z0 + (v.z1 - v.z0) * s; p.vy = 0; p.grounded = true;
    const ground = this.S.g.world.heightAt(p.x, p.z); p.y = Math.max(v.y0 * (1 - s) + ground * s, ground) + Math.sin(t * Math.PI) * 0.85; p.t += dt * 2.5; p.h.pose(p.t, 4.4); p.h.group.position.set(p.x, p.y, p.z); p.h.group.rotation.y = p.a; p.speed = 4;
    if (t >= 1) { this.vault = null; p.y = this.S.g.supportAt ? this.S.g.supportAt(p.x, p.z, p.y) : ground; }
  }
  // ladders: S.world calls startClimb(ladder, up). The player is carried up the rungs, then placed on the platform (or the ground)
  startClimb(c) { const S = this.S, p = S.g.player; if (this.climb || this.vault) return false; if (this.stamina < 15) { S.say('You are too tired to climb.'); return false; } this.climb = { ...c, t: 0, y0: p.y, x0: p.x, z0: p.z }; this.stamina = Math.max(0, this.stamina - 10 * S.d('stam')); S.skills.gain('sneaking', 0.1); return true; }
  stepClimb(dt, p) {
    const c = this.climb; c.t += dt / c.dur; const t = Math.min(1, c.t); p.vy = 0; p.grounded = true;
    if (t < 0.15) { p.x = c.x0 + (c.lx - c.x0) * (t / 0.15); p.z = c.z0 + (c.lz - c.z0) * (t / 0.15); } else if (t < 0.85) { p.x = c.lx; p.z = c.lz; p.y = c.y0 + (c.y1 - c.y0) * ((t - 0.15) / 0.7); } else { const u = (t - 0.85) / 0.15; p.x = c.lx + (c.ex - c.lx) * u; p.z = c.lz + (c.ez - c.lz) * u; p.y = c.y1; }
    p.a = c.face; p.t += dt * 3; p.h.pose(p.t, 3.2); p.h.group.position.set(p.x, p.y, p.z); p.h.group.rotation.y = p.a; p.speed = 0;
    if (t >= 1) { this.climb = null; p.lx = p.x; p.lz = p.z; }
  }
}
