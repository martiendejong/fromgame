// AI II coordinator ("creatures and AI, round 2"). Installs itself on the Game with thin wrappers (navGoal, stepCreature, stepNpc, makeNoise,
// hurtPlayer, killNpc, hitNpc, useBandage, act, pressF, computeInteract, updateHud) so the big files stay untouched except two lines in game.js.
//   1 nav A* (ai2_nav)  2 scent + tracks (ai2_scent)  3 4 5 6 packs, climbing, senses, personalities (ai2_creatures)
//   7 9 11 takedowns, raiders, rescues (ai2_human)  8 10 siege + fear (ai2_events)  12 dev overlay + LOD (ai2_debug)
import * as THREE from 'three';
import { Nav } from './ai2_nav.js';
import { Scent } from './ai2_scent.js';
import { Creatures } from './ai2_creatures.js';
import { Human } from './ai2_human.js';
import { Siege, Fear } from './ai2_events.js';
import { Debug } from './ai2_debug.js';

const DIFF2 = {
  relaxed: { sense: 0.75, pack: 0.6, siege: 0.6, raid: 0.5, fear: 0.7, rescue: 1.2 }, normal: { sense: 1, pack: 1, siege: 1, raid: 1, fear: 1, rescue: 1 },
  hard: { sense: 1.25, pack: 1.25, siege: 1.3, raid: 1.4, fear: 1.25, rescue: 0.9 }, permadeath: { sense: 1.35, pack: 1.4, siege: 1.5, raid: 1.5, fear: 1.4, rescue: 0.8 },
};

export class AI2 {
  constructor(g) {
    this.g = g; this.frame = 0; this.aiMs = 0; this.frameMs = 0; this.budgetMs = 5; this.lodBoost = 1; this.enabled = true;
    this.nav = new Nav(g); this.scent = new Scent(this); this.cr = new Creatures(this); this.human = new Human(this); this.siege = new Siege(this); this.fearSys = new Fear(this); this.dbg = new Debug(this);
    this.human.fearBump = x => this.fearSys.bump(x); this.human.calm = x => this.fearSys.calm(x); this.install();
  }
  diff(k) { const s = typeof window !== 'undefined' && window.__settings, n = s && DIFF2[s.difficulty] ? s.difficulty : 'normal'; return DIFF2[n][k]; }
  placeDrop(name, x, z) {
    const g = this.g, grp = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), new THREE.MeshLambertMaterial({ color: 0x9a7a4a })); m.position.y = 0.12; grp.add(m); grp.position.set(x, g.world.heightAt(x, z), z); g.scene.add(grp);
    g.drops.push({ name, x, z, g: grp, t: g.time, by: 'creature' });
  }
  install() {
    const g = this.g, self = this;
    const navGoal0 = g.navGoal.bind(g); g.navGoal = (c, gx, gz, dt) => {
      const o = navGoal0(c, gx, gz, dt); if (!self.enabled || c.ug || o[0] !== gx || o[1] !== gz || !c.ai2) return o; if (g.world.placeAt(c.x, c.z)) return o;
      const r = self.cr.goal(c, gx, gz); const w = self.nav.steer(c, r[0], r[1], dt); return w || r;
    };
    const sc0 = g.stepCreature.bind(g); g.stepCreature = (c, dt) => {
      if (!self.enabled) return sc0(c, dt);
      const d = Math.hypot(c.x - g.player.x, c.z - g.player.z), hot = c.vault || c.state === 'hunt' && d < 70 || c.claw > 0 || c.sleeping && d < 20 || g.talking === c; const k = self.dbg.stride(d, hot);
      if (k > 1) { c.lodAcc = (c.lodAcc || 0) + dt; if ((self.frame + (c.cid8 || (c.cid8 = Math.floor(Math.random() * 8)))) % k) return; dt = Math.min(0.3, c.lodAcc); c.lodAcc = 0; } else c.lodAcc = 0;
      const t0 = performance.now(); self.cr.pre(c, dt); const th0 = c.think; sc0(c, dt); self.cr.post(c, dt); self.scent.creatureStep(c);
      if (th0 <= 0 && !c.ug && !c.sleeping && c.state === 'watch' && !c.tgt && g.isNight() && !g.inCar) { const p = self.scent.follow(c); if (p) { c.alertT = Math.max(c.alertT || 0, 2.2); c.alertPos = p; c.scented = (c.scented || 0) + 1; } }
      self.frameMs += performance.now() - t0;
    };
    const sn0 = g.stepNpc.bind(g); g.stepNpc = (n, dt) => {
      if (!self.enabled) return sn0(n, dt); const d = Math.hypot(n.x - g.player.x, n.z - g.player.z), hot = n.ride || n.drive || n.hostile || n.raider || n.siegeDef || n.stunT > 0 || g.talking === n || n.say > 0 || d < 70; const k = self.dbg.stride(d, hot) > 1 ? Math.min(4, self.dbg.stride(d, hot)) : 1;
      if (k > 1) { n.lodAcc = (n.lodAcc || 0) + dt; if ((self.frame + (n.lod8 || (n.lod8 = Math.floor(Math.random() * 8)))) % k) return; dt = Math.min(0.3, n.lodAcc); n.lodAcc = 0; } else n.lodAcc = 0;
      const t0 = performance.now(); sn0(n, dt); self.frameMs += performance.now() - t0;
    };
    const mn0 = g.makeNoise.bind(g); g.makeNoise = (x, z, r) => { mn0(x, z, r); const h = self.human; if (h.raid && h.raid.phase !== 'flee' && !h.raid.alert) for (const m of h.raid.members) if (m.alive && Math.hypot(m.x - x, m.z - z) < r * 0.6) { h.alertRaid('noise'); break; } };
    const hp0 = g.hurtPlayer.bind(g); g.hurtPlayer = (dmg, by, why) => { self.fearSys.bump(5 + dmg * 0.12); return hp0(dmg, by, why); };
    const kn0 = g.killNpc.bind(g); g.killNpc = (n, byPlayer) => {
      if (!n.raider) { self.fearSys.bump(byPlayer ? 28 : 16); return kn0(n, byPlayer); }
      const s = { heat: g.heat, favor: g.favor, ramp: g.flags.rampage, trust: g.npcs.map(o => [o, o.trust]), da: g.dirAsk }; g.dirAsk = () => {}; try { kn0(n, byPlayer); } finally { g.dirAsk = s.da; }
      if (byPlayer) { g.heat = Math.max(0, s.heat - 1); g.favor = s.favor; g.flags.rampage = s.ramp; delete g.flags['killed_' + n.id]; for (const [o, t] of s.trust) { if (!o.raider) o.trust = (t || 0) + (Math.hypot(o.x - n.x, o.z - n.z) < 80 ? 1 : 0); } self.fearSys.bump(6); }
    };
    const hn0 = g.hitNpc.bind(g); g.hitNpc = (n, dmg, how) => {
      if (!n.raider) return hn0(n, dmg, how);
      const s = { heat: g.heat, favor: g.favor, v: g.flags.violence, gv: g.flags.gunViolence, hs: g.npcs.map(o => [o, o.hostile, o.anger]), da: g.dirAsk }; g.dirAsk = () => {}; try { hn0(n, dmg, how); } finally { g.dirAsk = s.da; }
      g.heat = s.heat; g.favor = s.favor; g.flags.violence = s.v; g.flags.gunViolence = s.gv; for (const [o, h, a] of s.hs) if (!o.raider) { o.hostile = h; o.anger = a; } n.hostile = true; n.anger = Math.max(n.anger || 0, 14); n.hostileUntil = g.clock.abs + 200; n.rstate = 'fight'; self.human.alertRaid('hit');
    };
    const ub0 = g.useBandage.bind(g); g.useBandage = () => { const had = g.items.includes('Bandages'); ub0(); if (had) self.cr.onBandage(); };
    const act0 = g.act.bind(g); g.act = text => { try { self.actHook(String(text || '')); } catch (e) { console.warn('ai2 act', e); } return act0(text); };
    const pf0 = g.pressF.bind(g); g.pressF = () => { const it = g.interact; if (it && typeof it.kind === 'string' && it.kind.startsWith('ai2') && !g.talking) { if (self.human.pressF(it)) return; } return pf0(); };
    const ci0 = g.computeInteract.bind(g); g.computeInteract = () => { ci0(); try { self.human.interactHook(); } catch (e) { console.warn('ai2 interact', e); } };
    const uh0 = g.updateHud.bind(g); g.updateHud = dt => { uh0(dt); try { self.human.compass(); } catch (e) { /* ignore */ } };
    const ie0 = g.initEntities.bind(g); g.initEntities = (a, b) => { const r = ie0(a, b); self.reset(); return r; };
    window.addEventListener('keydown', e => { if (e.code === 'KeyU' && !e.repeat && g.inCar && g.state === 'play') self.cr.onHorn(); });
    window.addEventListener('from:sound', e => { const d = e.detail || {}; self.cr.onSound(d.kind || 'sound', d.x ?? g.player.x, d.z ?? g.player.z, d.r || 30); });
  }
  actHook(t) {
    const g = this.g, P = g.player; if (/\b(sing|hum)\b/i.test(t)) { this.fearSys.sing(); this.cr.onSound('singing', P.x, P.z, 22); }
    if (/\b(radio|music|harmonica|guitar|play a song|turn up)\b/i.test(t)) this.cr.onSound('music', P.x, P.z, 40); if (/\b(cook|roast|fry|grill|bake|campfire|light a fire)\b/i.test(t)) this.cr.onSound('cook', P.x, P.z, 30);
  }
  reset() { const g = this.g; this.human.raid = null; this.human.raidNext = null; this.human.stranded = null; this.human.captive = null; this.human.dayDone = {}; this.siege.s = null; this.siege.next = null; this.siege.doneDay = {}; this.fearSys.v = 8; this.scent.pts = []; this.scent.last = null; this.scent.mesh.count = 0; this.scent.pn = 0; this.scent.prints = []; this.nav.cache.clear(); this.nav.paths.clear(); void g; }
  update(dt) {
    const g = this.g; if (!this.enabled || g.state !== 'play') return; this.frame++; this.nav.frame(dt);
    this.aiMs += (this.frameMs - this.aiMs) * 0.08; this.frameMs = 0; this.lodBoost = this.aiMs > this.budgetMs * 1.4 ? 2 : this.aiMs > this.budgetMs ? 1.5 : 1;
    try { this.scent.update(dt); this.cr.update(dt); this.human.update(dt); this.siege.step(dt); this.fearSys.step(dt); } catch (e) { if (!this.errLogged) { this.errLogged = true; console.error('ai2 update', e); } window.__ai2err = String(e && e.stack || e); }
    this.dbg.update(dt);
  }
}
