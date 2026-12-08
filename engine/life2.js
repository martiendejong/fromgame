// Round 2: characters and village life II. One orchestrator (g.life2) that the game ticks once per frame (hook in game.js update, next to play.update).
// Sub-systems live in their own modules:  life2_social.js (conversations, gossip, relationships, crowds)  life2_places.js (children, funerals, Colony House board, routines)
//   life2_face.js (hair, expressions, wear, persona, gestures)  life2_text.js (the offline text pool, NL + EN).
// This file: shared helpers, dressing every person, face + wear ticking, idle barks, dialogue portraits with emotions, player emotes (Digit4..9), save data (story.l2).
// Tier gates: g.fx.tier low/medium/high/ultra; every effect also honours window.__settings.reducedMotion. All state is deterministic-free and safe to lose (only story.l2 is saved).
import * as THREE from 'three';
import { P as PEOPLE } from './characters.js';
import * as FA from './life2_face.js';
import * as TX from './life2_text.js';
import { avatarSVG } from './ui_hud.js';
import { Social } from './life2_social.js';
import { Places } from './life2_places.js';

const SIT_Y = -0.05;
export const CAP = { conv: [1, 2, 3, 4], crowd: [3, 5, 8, 10], kids: [3, 4, 5, 5] };
const rnd = Math.random;

export class Life2 {
  constructor(g) {
    this.g = g; this.t = 0; this.ref = null; this.acc = 0; this.barkAt = 0; this.cool = new Map(); this.sit = null; this.hooked = false; this.gm = null; this.provider = null; this.stats = { barks: 0, dressed: 0, emotes: 0, portraits: 0 };
    this.social = new Social(this); this.places = new Places(this);
    window.__life2 = this; this.installKeys();
  }
  // ---------------------------------------------------------------- state that is saved (story.l2): relationships, facts, funerals, Colony House ledger, Victor's drawings
  get S() { const st = this.g.story; return st.l2 || (st.l2 = { v: 1, bonds: {}, facts: [], funerals: [], colony: { earn: {}, day: 0, lost: [] }, drawings: 2, log: [] }); }
  // ---------------------------------------------------------------- helpers shared by the sub-systems
  tier() { return FA.tierOf(this.g); }
  reduced() { return FA.reduced(); }
  lang() { return this.g.lang === 'nl' ? 'nl' : 'en'; }
  mins(sec) { return sec / (this.g.pack.clock.secPerMin || 3); }
  dP(n) { const P = this.g.inCar ? this.g.car : this.g.player; return Math.hypot(n.x - P.x, n.z - P.z); }
  placeOf(n) { return this.g.world.placeAt(n.x, n.z); }
  free(n) {   // nobody else owns this person right now
    const g = this.g; return !!n && n.alive && !n.hostile && !n.afraid && !n.drive && !n.ride && !n.inVan && !n.carrying && g.talking !== n && !n.round && !(n.fleeUntil > g.clock.abs) && !n._l2 && !(n.override && n.override.until > g.clock.abs) && !(n.errand) && !n.dutyTarget && !(n.job && !g.isNight()) && !(n.h._seat) && n.h.people && !n.h._actv;
  }
  freeLoose(n) { const a = n.h && n.h._actv; if (a && a.l2) return false; const sv = n.h._actv; if (sv) n.h._actv = null; const r = this.free(n); if (sv) n.h._actv = sv; return r; }   // like free(), but an ordinary idle activity (sit, read) does not count
  lock(n, tag) { n._l2 = { tag, t: this.g.time }; }
  unlock(n) { if (n._l2 && n.override && n._l2.walk) { n.override = null; n.destKey = null; n.wp = []; } if (n._l2 && n._l2.hold) { n.destKey = null; n.wp = []; } n._l2 = null; n._lookAt = null; if (n.h) { this.endAct(n); FA.lie(n.h, false); n.h._off = { x: 0, y: 0, z: 0 }; } }
  hold(n) { if (!n._l2) n._l2 = { tag: 'hold' }; n._l2.hold = true; n._l2.go = null; n._l2.walk = false; n.override = null; n.destKey = null; n.wp = []; }   // stand still: stepNpc skips the person (hook in game.js), the schedule does not walk them away
  walkTo(n, x, z, secs = 40) { if (n._l2) { n._l2.hold = false; n._l2.go = null; n._l2.walk = true; } n.override = { pos: [x, z], until: this.g.clock.abs + this.mins(secs) }; n.destKey = null; }   // the game's own router (doors, roads)
  goto(n, x, z) {   // walk inside a building along the indoor A* path (the game's router would send a person out of the door first)
    const g = this.g, pl = this.placeOf(n); if (!n._l2) n._l2 = { tag: 'hold' }; let path = pl && pl.plan ? g.world.navPath(pl, 0, n.x, n.z, x, z) : null; if (path && !path.length) path = null; n._l2.hold = true; n._l2.walk = false; n.override = null; n.destKey = null; n.wp = []; n._l2.go = { path: (path ? path.slice() : [[x, z]]), x, z };
  }
  move(n, x, z, secs = 40) { const g = this.g, a = this.placeOf(n), b = g.world.placeAt(x, z); if (a && b && a.id === b.id) this.goto(n, x, z); else this.walkTo(n, x, z, secs); }
  holdStep(n, dt) {   // called from stepNpc for people with _l2.hold: optional A* walk, then stand and animate
    const g = this.g, W = g.world, go = n._l2.go; n.t += dt; if (n.say > 0) n.say -= dt; let sp = 0;
    if (go && go.path.length) { const w = go.path[0], dx = w[0] - n.x, dz = w[1] - n.z, d = Math.hypot(dx, dz); if (d < 0.35) go.path.shift(); else { sp = 1.5; let da = Math.atan2(-dx, -dz) - n.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; n.a += da * Math.min(1, dt * 7); const r = W.collide(n.x - Math.sin(n.a) * sp * dt, n.z - Math.cos(n.a) * sp * dt, 0.3, false, true); n.x = r[0]; n.z = r[1]; } if (!go.path.length) n._l2.go = null; }
    n.speed = sp; g.peopleAnim(n, sp); n.h.pose(n.t, sp); g.placeNpc(n); return true;
  }
  say(n, text, force) {   // subtitle + bubble only when the player is near enough to hear; always returns whether it was heard
    const g = this.g; if (!text) return false; if (this.dP(n) > 22 && !force) return false; if (this.g.talking === n) return false; g.npcSpeak(n, text); return true;
  }
  faceTo(n, x, z) { n.a = Math.atan2(-(x - n.x), -(z - n.z)); this.g.placeNpc(n); }
  setAct(n, kind, def, meshes = []) {   // a pseudo activity for charprops.npcTick: it keeps the state / held item / props until `bad` conditions end it
    const p = n.h, now = performance.now() / 1000; if (p._actv) p.endActivity();
    const A = { kind, def, meshes, t0: now, nextB: now + 2 + rnd() * 3, l2: true }; p._actv = A; if (def.held) p.setHeld(def.held);
    const o = def.off || [0, 0, 0]; p._off = { x: o[0], y: (def.state === 'sit' ? SIT_Y : 0) + o[1], z: o[2] }; p.setState(def.state); return A;
  }
  endAct(n) { const p = n.h; if (p && p._actv) p.endActivity(); }
  actOf(n) { const A = n.h && n.h._actv; return A && A.l2 ? A : null; }
  cooldown(n, key, secs) { this.cool.set(n.id + ':' + key, this.g.time + secs); }
  cooling(n, key) { return (this.cool.get(n.id + ':' + key) || 0) > this.g.time; }
  fact(f) { const S = this.S; f.id = f.id || 'f' + (S.facts.length + 1) + '_' + this.g.clock.day; f.day = this.g.clock.day; f.knows = f.knows || []; S.facts.push(f); if (S.facts.length > 24) S.facts.shift(); return f; }
  note(text) { const S = this.S; S.log.push({ day: this.g.clock.day, min: Math.floor(this.g.clock.min), text }); if (S.log.length > 40) S.log.shift(); try { this.g.dir.note('life', text); } catch { /* */ } }
  playerName() { return this.g.lang === 'nl' ? 'de nieuwkomer' : 'the newcomer'; }

  // ---------------------------------------------------------------- reset when a new run starts (the npc list is replaced)
  reset() {
    this.cool.clear(); this.sit = null; this.social.reset(); this.places.reset(); TX.resetUsed(); this.dressed = new WeakSet();
  }
  // ---------------------------------------------------------------- per-frame
  update(dt) {
    const g = this.g; if (g.state !== 'play' || !PEOPLE.ready) return; if (this.ref !== g.npcs) { this.ref = g.npcs; this.reset(); }
    if (!this.hooked) this.lateHooks();
    dt = Math.min(dt, 0.1); this.t += dt; const tier = this.tier();
    // dress the cast (hair, face, persona) a couple per frame
    let budget = 2; for (const n of g.npcs) { if (budget <= 0) break; if (n.h && n.h.people && !n.h._f2done && n.alive !== undefined) { FA.dress(n.h, n, g); const per = n.h._f2 && n.h._f2.persona; if (per) { n.voice = { pitch: per.pitch, rate: per.rate }; (window.__voices = window.__voices || {})[n.id] = n.voice; } this.stats.dressed++; budget--; } }
    if (tier >= 1) for (const n of g.npcs) { const F = n.h && n.h._f2; if (F && F.persona && !F.propsDone && !n.h.creature) { FA.setPersona(n.h, n.id, tier); break; } }   // signature props from the medium tier up
    if (g.player && g.player.h && g.player.h.people && !g.player.h._f2done) FA.dress(g.player.h, { id: 'player', noHair: true, cast: { look: {} } }, g);
    // faces + wear for people near the camera
    const cp = g.camera.position; this.acc += dt;
    for (const n of g.npcs) {
      if (!n.h || !n.h._f2done || !n.alive) continue; const d = Math.hypot(n.x - cp.x, n.z - cp.z); if (d > 45) continue;
      FA.setEmotion(n.h, n.h.state === 'die' ? 'neutral' : FA.emotionOf(g, n)); FA.tickFace(n.h, dt, tier, n.say > 0, g.time);
      if (n._hp0 !== undefined && n.hp < n._hp0 - 6) { FA.addBlood(n.h, 0.4 + (100 - n.hp) / 150); if (rnd() < 0.55) FA.addTear(n.h); FA.feel(n, n.afraid ? 'fear' : 'sad', 5); } n._hp0 = n.hp;
    }
    if (this.acc > 0.4) { const a = this.acc; this.acc = 0; for (const n of g.npcs) { if (!n.h || !n.h._f2done || !n.alive || this.dP(n) > 60) continue; FA.wearTick(n.h, a, g, n, { rain: g.rain || 0, outdoors: !this.placeOf(n) }, tier); } }
    this.social.update(dt); this.places.update(dt); this.barks(dt); this.sitUpdate(dt);
  }
  // ---------------------------------------------------------------- idle talk: short lines when you pass by, depending on mood, time of day, weather and trust (no repeats within a day)
  barks(dt) {
    const g = this.g; this.barkAt -= dt; if (this.barkAt > 0 || g.talking || g.inCar) return; this.barkAt = 5 + rnd() * 6;
    const c = g.npcs.filter(n => n.alive && n.h && !n.hostile && n.h.state !== 'die' && !n.ride && !(n._l2 && n._l2.tag !== 'bark') && !n.h._seat && n.say <= 0 && this.dP(n) < 5 && this.dP(n) > 1.2 && !this.cooling(n, 'bark'));
    if (!c.length) return; const n = c[Math.floor(rnd() * c.length)]; this.cooldown(n, 'bark', 60 + rnd() * 60); if (rnd() > 0.55) return;
    const L = TX.idleLine(g, n, rnd); if (this.say(n, L.text)) { this.stats.barks++; this.lastBark = { id: n.id, cat: L.cat, text: L.text }; if (rnd() < 0.4) FA.gesture(n.h, ['shrug', 'nod', 'point'][Math.floor(rnd() * 3)]); }
  }
  // ---------------------------------------------------------------- dialogue: portrait with an emotion, updated while the NPC speaks
  lateHooks() {
    const g = this.g; this.hooked = true;
    const od = g.openDialog.bind(g); g.openDialog = n => { od(n); this.portrait(n); };
    const os = g.npcSpeak.bind(g); g.npcSpeak = (n, t) => { os(n, t); try { this.onSpeak(n, String(t || '')); } catch { /* */ } };
    const mk = g.makeNoise.bind(g); g.makeNoise = (x, z, r) => { mk(x, z, r); if (r >= 35) this.social.event('gunshot', x, z); };
    const sh = g.shout.bind(g); g.shout = t => { const P = g.player; this.social.event('shout', P.x, P.z); return sh(t); };
  }
  emoFromText(n, t) {
    if (n.hostile && !n.afraid) return 'anger'; if (n.afraid || n.mood === 'afraid') return 'fear'; const base = FA.emotionOf(this.g, n); if (base !== 'neutral') return base;
    if (/!/.test(t)) return /run|help|get inside|rennen|naar binnen|schot|kijk/i.test(t) ? 'surprise' : 'joy'; if (/sorry|lost|gone|dead|miss|verloren|weg|dood/i.test(t)) return 'sad'; if (/thank|good|fine|welcome|dank|goed|welkom/i.test(t)) return 'joy'; return 'neutral';
  }
  onSpeak(n, text) { const emo = this.emoFromText(n, text); if (emo !== 'neutral' && n.h && n.h._f2) FA.feel(n, emo, 3.5); if (this.g.talking === n) this.portrait(n, emo); }
  portrait(n, emo) {
    const g = this.g, el = g.ui && g.ui.dlg && g.ui.dlg.querySelector('.portrait'); if (!el || !n) return; emo = emo || this.emoFromText(n, ''); const svg = FA.portraitSVG(avatarSVG(n), emo); el.innerHTML = svg; el.dataset.emo = emo; this.stats.portraits++; this.lastPortrait = emo;
  }
  // ---------------------------------------------------------------- player emotes: Digit4 wave, 5 nod, 6 point, 7 sit, 8 hug, 9 beckon
  installKeys() {
    const MAP = { Digit4: 'wave', Digit5: 'nod', Digit6: 'point', Digit7: 'sit', Digit8: 'hug', Digit9: 'beckon' };
    addEventListener('keydown', e => {
      const k = MAP[e.code]; if (!k || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return; const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const g = this.g; if (g.state !== 'play' || g.paused || g.talking || g.inCar || g.dead || !g.player || !g.player.h) return; this.emote(k);
    });
  }
  emote(kind) {
    const g = this.g, P = g.player; this.stats.emotes++; if (this.sit && kind !== 'sit') this.standUp();
    const pp = P.h, fwd = [-Math.sin(g.camYaw), -Math.cos(g.camYaw)], me = { x: P.x, z: P.z };
    const near = (r, cone) => g.npcs.filter(n => n.alive && n.h && !n.hostile && !n.ride && n.h.state !== 'die' && !n.h._seat && !n.afraid).map(n => { const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz) || 1, dot = (dx * fwd[0] + dz * fwd[1]) / d; return { n, d, dot }; }).filter(o => o.d < r && o.dot > cone).sort((a, b) => a.d - b.d);
    const react = (o, gest, key, trust) => { const n = o.n; if (n._l2 && n._l2.tag !== 'bark' && n._l2.tag !== 'beckon') return; if (gest) FA.gesture(n.h, gest); this.faceTo(n, P.x, P.z); n._lookAt = { x: P.x, z: P.z, y: P.y || 0, eye: 1.5, until: performance.now() / 1000 + 3 }; n.trust = Math.min(6, (n.trust || 0) + trust); if (key) { const L = TX.T.REACT[key]; this.say(n, TX.fill(L[this.lang()][Math.floor(rnd() * L[this.lang()].length)]), true); } };
    if (kind === 'wave' || kind === 'nod') {
      FA.gesture(pp, kind); const c = near(16, 0.25).filter(o => (o.n.trust || 0) >= -1 && !this.cooling(o.n, 'emote')).slice(0, 4);
      c.forEach((o, i) => { this.cooldown(o.n, 'emote', 12); setTimeout(() => { if (g.state === 'play') react(o, kind, kind, 0.05); }, 500 + i * 450); FA.feel(o.n, 'joy', 3); });
      this.lastEmote = { kind, reacted: c.map(o => o.n.id) }; return;
    }
    if (kind === 'point') {
      FA.gesture(pp, 'point'); const tx = P.x + fwd[0] * 10, tz = P.z + fwd[1] * 10; const c = near(18, -0.2).slice(0, 5); const cr = g.nearestCreature ? g.nearestCreature(P.x + fwd[0] * 8, P.z + fwd[1] * 8, 14) : null;
      for (const o of c) { o.n._lookAt = { x: tx, z: tz, y: 0, eye: 1.3, until: performance.now() / 1000 + 4 }; if (cr) { FA.feel(o.n, 'fear', 4); } else FA.feel(o.n, 'surprise', 1.5); }
      if (c[0]) this.say(c[0].n, TX.T.REACT.point[this.lang()][Math.floor(rnd() * 3)], true); if (cr && c[0]) this.social.event('creature', cr.x, cr.z);
      this.lastEmote = { kind, reacted: c.map(o => o.n.id), creature: !!cr }; return;
    }
    if (kind === 'beckon') {
      FA.gesture(pp, 'beckon'); const c = near(20, 0.3).filter(o => (o.n.trust || 0) >= -0.5 && this.free(o.n) && !this.cooling(o.n, 'emote')).slice(0, 3);
      c.forEach((o, i) => { const n = o.n; this.lock(n, 'beckon'); this.cooldown(n, 'emote', 20); const tx = P.x + fwd[0] * (2 + i * 0.9) + (i - 1) * 0.8, tz = P.z + fwd[1] * (2 + i * 0.9); this.walkTo(n, tx, tz, 9); n._l2.until = g.time + 9; this.say(n, TX.T.REACT.beckon[this.lang()][Math.floor(rnd() * 3)], true); });
      this.lastEmote = { kind, reacted: c.map(o => o.n.id) }; return;
    }
    if (kind === 'hug') {
      const c = near(3.4, -1).filter(o => !this.cooling(o.n, 'emote'))[0]; FA.gesture(pp, 'hug');
      if (!c) { this.lastEmote = { kind, reacted: [] }; return; } const n = c.n, friend = (n.trust || 0) >= 1.5 || this.social.bondKind('player', n.id) === 'friend';
      this.cooldown(n, 'emote', 25); this.faceTo(n, P.x, P.z); if (friend || (n.trust || 0) >= 0) { FA.gesture(n.h, 'hug'); FA.feel(n, 'joy', 4); if (c.d > 1.3) { n.x += (P.x - n.x) * 0.3; n.z += (P.z - n.z) * 0.3; } n.trust = Math.min(6, (n.trust || 0) + (friend ? 0.5 : 0.15)); this.social.bumpBond('player', n.id, 0.08, 'hug'); this.say(n, TX.T.REACT.hug[this.lang()][Math.floor(rnd() * 3)], true); }
      else { FA.feel(n, 'anger', 3); n.trust = (n.trust || 0) - 0.15; this.say(n, TX.T.REACT.hugBad[this.lang()][Math.floor(rnd() * 3)], true); }
      this.lastEmote = { kind, reacted: [n.id], friend }; return;
    }
    if (kind === 'sit') { this.sitDown(); return; }
  }
  // ---- sitting on benches, chairs and pews (anchors come from the building plans; outdoors from the village props)
  seatAnchors() {
    const g = this.g, W = g.world, out = [], P = g.player;
    for (const id in W.places) { const pl = W.places[id]; if (!pl.plan || !pl.fp) continue; if (Math.hypot(pl.at[0] - P.x, pl.at[1] - P.z) > Math.max(pl.size[0], pl.size[1])) continue; const lvl = pl.plan.levels[0]; if (!lvl) continue; const c = Math.cos(pl.a), s = Math.sin(pl.a), toW = (lx, lz) => [pl.at[0] + lx * c + lz * s, pl.at[1] - lx * s + lz * c];
      for (const it of lvl.items) { if (!['chair', 'bench', 'stool', 'pew'].includes(it.t)) continue; const dir = it.dir || 0, len = it.t === 'pew' ? (it.len || 2.4) : it.t === 'bench' ? (it.len || 1.8) : 0.4; const seats = it.t === 'pew' || it.t === 'bench' ? Math.max(1, Math.floor(len / 0.8)) : 1;
        for (let k = 0; k < seats; k++) { const off = seats === 1 ? 0 : (k - (seats - 1) / 2) * 0.8, rot = (px, pz) => dir === 0 ? [px, pz] : dir === 1 ? [pz, -px] : dir === 2 ? [-px, -pz] : [-pz, px], [rx, rz] = rot(off, 0.0), faceL = it.t === 'pew' ? rot(0, -1) : it.t === 'bench' ? rot(0, 1) : rot(0, -1), [wx, wz] = toW(it.x + rx, it.z + rz), fw = [faceL[0] * c + faceL[1] * s, -faceL[0] * s + faceL[1] * c]; out.push({ x: wx, z: wz, a: Math.atan2(-fw[0], -fw[1]), kind: it.t, place: id, y: pl.group.position.y + 0.09 }); } } }
    for (const b of this.places.benches || []) out.push(...b.seats);
    return out;
  }
  sitDown() {
    const g = this.g, P = g.player, c = this.seatAnchors().map(s => ({ s, d: Math.hypot(s.x - P.x, s.z - P.z) })).filter(o => o.d < 3.6).sort((a, b) => a.d - b.d)[0];
    if (this.sit) { this.standUp(); return; } if (!c) { g.say('system', this.lang() === 'nl' ? 'Hier is niets om op te zitten.' : 'There is nothing to sit on here.'); this.lastEmote = { kind: 'sit', seat: null }; return; }
    const s = c.s, h = P.h; this.sit = { x: s.x, z: s.z, a: s.a, from: [P.x, P.z], kind: s.kind, t: 0 }; P.x = s.x; P.z = s.z; P.a = s.a; h.setState('sit'); h._off = { x: 0, y: SIT_Y + (s.kind === 'bench' || s.kind === 'pew' ? -0.02 : 0), z: 0.12 }; h.group.rotation.y = s.a;
    for (const n of g.npcs) if (n.alive && !n.hostile && this.dP(n) < 8 && n.say <= 0 && rnd() < 0.3) { this.say(n, TX.T.REACT.sit[this.lang()][Math.floor(rnd() * 2)], false); break; }
    this.lastEmote = { kind: 'sit', seat: s.kind };
  }
  standUp() { const g = this.g, P = g.player, h = P.h; if (!this.sit) return; const s = this.sit; this.sit = null; h.setState('idle'); h._off = { x: 0, y: 0, z: 0 }; P.x = s.x - Math.sin(s.a) * 0.7; P.z = s.z - Math.cos(s.a) * 0.7; }
  sitUpdate(dt) {
    const g = this.g, k = g.keys; if (!this.sit) return; const P = g.player; this.sit.t += dt;
    if (g.inCar || g.dead || k.KeyW || k.KeyA || k.KeyS || k.KeyD || k.Space || k.ShiftLeft || g.hurtAt > g.time - 0.2) { this.standUp(); return; }
    P.x = this.sit.x; P.z = this.sit.z; if (P.h.state !== 'sit') P.h.setState('sit');
  }
  // ---------------------------------------------------------------- UI data: relationships for the journal (the board tab calls this)
  bondsHtml() {
    const g = this.g, nl = g.lang === 'nl', S = this.S, esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])), name = id => id === 'player' ? (nl ? 'Jij' : 'You') : ((g.npcs.find(n => n.id === id) || { name: id }).name || id).split(' ')[0];
    const KIND = { friend: [nl ? 'vrienden' : 'friends', '#8fd6a0'], rival: [nl ? 'rivalen' : 'rivals', '#ff8a5c'], romance: [nl ? 'liefde' : 'romance', '#ff8fb8'], family: [nl ? 'familie' : 'family', '#9ab8e8'], cold: [nl ? 'ruzie' : 'quarrel', '#e6c34a'] };
    const rows = Object.values(S.bonds).filter(b => b.kind !== 'none' && (b.seen > 0 || b.kind === 'romance' || b.kind === 'family' || b.kind === 'rival')).sort((a, b) => Math.abs(b.v) + b.love - Math.abs(a.v) - a.love).slice(0, 14).map(b => { const k = b.cold && b.cold > g.clock.abs ? 'cold' : b.kind, [lab, col] = KIND[k] || KIND.friend; return `<div class="l2bond"><span style="color:${col}">&#9679;</span> <b>${esc(name(b.a))}</b> &amp; <b>${esc(name(b.b))}</b> <span class="dim">${lab}${b.log && b.log.length ? ' · ' + esc(b.log[b.log.length - 1].text) : ''}</span></div>`; }).join('');
    const funerals = S.funerals.slice(-3).map(f => `<div class="l2bond dim">${nl ? 'Uitvaart' : 'Funeral'}: ${esc(f.name)} · ${f.attendees.length} ${nl ? 'aanwezig' : 'present'}</div>`).join('');
    return `<div id="l2bonds" style="margin-top:10px"><h4 style="margin:6px 0">${nl ? 'Relaties' : 'Relationships'}</h4>${rows || '<div class="dim">-</div>'}${funerals}</div>`;
  }
}
