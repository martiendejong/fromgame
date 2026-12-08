// Round 2 social layer: NPC-to-NPC conversations (stand close, gesture, short generated lines, subtitles when near), gossip that spreads facts and shifts trust,
// relationships (friend / rival / romance / family, kept in story.l2.bonds), hugs, arguments, jealousy and make-ups, and crowd behaviour
// (the diner queue at mealtimes, group reactions to gunshots / creatures / shouts, panic flow with separation and obstacle avoidance).
import * as FA from './life2_face.js';
import * as TX from './life2_text.js';
import { CAP } from './life2.js';

const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
const key = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const SEED = [   // [a, b, kind, v, love]
  ['boyd', 'kenny', 'friend', 0.6, 0], ['donna', 'kristi', 'friend', 0.5, 0], ['victor', 'ethan', 'friend', 0.6, 0], ['jade', 'fatima', 'friend', 0.4, 0],
  ['jim', 'tabitha', 'romance', 0.8, 0.8], ['kenny', 'jade', 'romance', 0.7, 0.55], ['jim', 'julie', 'family', 0.5, 0], ['jim', 'ethan', 'family', 0.5, 0], ['tabitha', 'julie', 'family', 0.5, 0], ['tabitha', 'ethan', 'family', 0.5, 0], ['julie', 'ethan', 'family', 0.4, 0],
  ['boyd', 'donna', 'rival', -0.4, 0], ['jim', 'boyd', 'rival', -0.3, 0], ['sara', 'kristi', 'friend', 0.4, 0],
];
const MEALS = [[7, 8.5], [12, 13.5], [17.5, 19]];

export class Social {
  constructor(L) { this.L = L; this.reset(); }
  reset() { this.convs = []; this.pairAt = 0; this.factAt = 0; this.queue = []; this.qWin = ''; this.alerts = []; this.panic = new Set(); this.calmAt = 0; this.lastEvent = 0; this._favor = 0; this.jealAt = 0; this.maybeSeed = true; this.stats = { convs: 0, gossips: 0, hugs: 0, arguments: 0, makeups: 0, panics: 0, queued: 0, events: 0 }; this.lastConv = null; }
  get g() { return this.L.g; }
  // ---------------------------------------------------------------- bonds
  bonds() { const S = this.L.S; if (this.maybeSeed && !Object.keys(S.bonds).length) for (const [a, b, kind, v, love] of SEED) { if (a === 'player' || this.g.npcs.some(n => n.id === a) && this.g.npcs.some(n => n.id === b)) S.bonds[key(a, b)] = { a: a < b ? a : b, b: a < b ? b : a, kind, v, love, seen: 0, log: [], cold: 0 }; } this.maybeSeed = false; return S.bonds; }
  bond(a, b, create = true) {
    const B = this.bonds(), k = key(a, b); let r = B[k]; if (!r && create) { const rel = a !== 'player' && b !== 'player' ? this.g.story.relOf(a, b) : 0; r = B[k] = { a: a < b ? a : b, b: a < b ? b : a, kind: rel >= 2 ? 'friend' : rel <= -2 ? 'rival' : 'none', v: rel * 0.15, love: 0, seen: 0, log: [], cold: 0 }; } return r;
  }
  bondKind(a, b) { const r = this.bond(a, b, false); return r ? r.kind : 'none'; }
  bumpBond(a, b, dv, why) {
    const r = this.bond(a, b), old = r.kind; r.v = Math.max(-1, Math.min(1, r.v + dv)); r.seen++; if (why === 'hug' || why === 'makeup') r.love = Math.min(1, r.love + 0.05);
    if (r.kind === 'none' && r.v > 0.55) r.kind = 'friend'; else if (r.kind === 'none' && r.v < -0.5) r.kind = 'rival'; else if (r.kind === 'friend' && r.v > 0.85 && r.love > 0.3 && this.nameOf(a) && rnd() < 0.15 && a !== 'player' && b !== 'player') r.kind = 'romance';
    else if (r.kind === 'rival' && r.v > 0.2) r.kind = 'none'; else if (r.kind === 'friend' && r.v < -0.2) r.kind = 'none';
    if (r.kind !== old) { const t = `${this.nameOf(r.a)} & ${this.nameOf(r.b)}: ${old} -> ${r.kind}`; r.log.push({ day: this.g.clock.day, text: r.kind }); this.L.note(t); }
    return r;
  }
  nameOf(id) { if (id === 'player') return this.L.lang() === 'nl' ? 'Jij' : 'You'; const n = this.g.npcs.find(o => o.id === id); return n ? n.name.split(' ')[0] : id; }
  npc(id) { return this.g.npcs.find(n => n.id === id); }
  // ---------------------------------------------------------------- facts and gossip
  scanFacts() {
    const g = this.g, L = this.L, S = L.S, alive = g.npcs.filter(n => n.alive), P = g.player;
    for (const n of g.npcs) if (!n.alive && !S.facts.some(f => f.kind === 'death' && f.of === n.id)) { const w = alive.slice().sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))[0]; L.fact({ kind: 'death', of: n.id, d: n.name.split(' ')[0], knows: w ? [w.id] : [] }); }
    const recent = k => S.facts.some(f => f.kind === k && g.clock.day - f.day < 1);
    if ((g.heat >= 1 || g.flags.rampage) && !recent('violence')) { const w = alive.filter(n => Math.hypot(n.x - P.x, n.z - P.z) < 70).sort(() => rnd() - 0.5)[0]; if (w) L.fact({ kind: 'violence', knows: [w.id] }); }
    if (g.favor > this._favor + 0.4 && !recent('help')) { const w = alive.filter(n => (n.trust || 0) > 0).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (w) L.fact({ kind: 'help', knows: [w.id], other: (alive.find(o => o !== w) || w).name.split(' ')[0] }); } this._favor = g.favor || 0;
    if (!recent('creature') && !g.isNight()) for (const c of g.creatures) { const w = alive.find(n => !L.placeOf(n) && Math.hypot(n.x - c.x, n.z - c.z) < 25); if (w) { L.fact({ kind: 'creature', knows: [w.id] }); break; } }
    for (const b of Object.values(S.bonds)) if (b.kind === 'romance' && b.love > 0.6 && !S.facts.some(f => f.kind === 'romance' && f.pair === b.a + b.b) && alive.some(n => n.id === b.a) && alive.some(n => n.id === b.b)) L.fact({ kind: 'romance', pair: b.a + b.b, a: this.nameOf(b.a), b: this.nameOf(b.b), knows: [b.a] });
  }
  gossipFor(a, b) { const S = this.L.S; return S.facts.filter(f => f.knows.includes(a.id) && !f.knows.includes(b.id) && f.of !== b.id && !(f.pair && f.pair.includes(b.id))).sort((x, y) => y.day - x.day)[0] || null; }
  // ---------------------------------------------------------------- conversations
  active(n) { return this.convs.some(c => c.a === n || c.b === n); }
  update(dt) {
    const g = this.g, L = this.L, tier = L.tier(); this.factAt -= dt; this.pairAt -= dt;
    if (this.factAt <= 0) { this.factAt = 4; this.scanFacts(); }
    for (const c of this.convs.slice()) this.stepConv(c, dt);
    if (this.pairAt <= 0) { this.pairAt = 2.5; if (this.convs.length < CAP.conv[tier] && g.tension < 0.85 && !(g.clock.min < g.pack.clock.sunrise + 20)) this.findPair(); this.jealousyScan(); this.makeupScan(); }
    this.crowd(dt); this.stepAlerts(dt);
  }
  findPair() {
    const g = this.g, L = this.L, c = g.npcs.filter(n => L.free(n) && L.dP(n) < 38 && !L.cooling(n, 'conv') && n.h.state === 'idle' && n.speed < 0.2 && (!g.isNight() || L.placeOf(n)));
    if (c.length < 2) return; let best = null, bw = 0;
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
      const a = c[i], b = c[j], d = Math.hypot(a.x - b.x, a.z - b.z); if (d > 16) continue; const pa = L.placeOf(a), pb = L.placeOf(b); if ((pa && pa.id) !== (pb && pb.id)) continue;
      const r = this.bond(a.id, b.id), w = (r.kind === 'friend' || r.kind === 'romance' ? 3 : r.kind === 'rival' ? 2 : r.kind === 'family' ? 2 : 1) * (1 + rnd()) / (1 + d / 8); if (w > bw) { bw = w; best = [a, b, r]; }
    }
    if (!best) return; const [a, b, r] = best; let kind = 'chat'; const f = this.gossipFor(a, b), f2 = this.gossipFor(b, a);
    if ((r.kind === 'friend' || r.kind === 'romance') && !L.cooling(a, 'greet') && !L.cooling(b, 'greet')) { kind = 'hug'; L.cooldown(a, 'greet', 400); L.cooldown(b, 'greet', 400); }
    else if (r.kind === 'rival' && rnd() < 0.45) kind = 'argue'; else if ((f || f2) && rnd() < 0.7) kind = 'gossip'; if (kind === 'gossip' && !f && f2) this.startConv(b, a, kind, { fact: f2 }); else this.startConv(a, b, kind, { fact: f });
  }
  startConv(a, b, kind = 'chat', extra = {}) {
    const g = this.g, L = this.L; if (this.active(a) || this.active(b)) return null;
    const gap = { hug: 0.95, argue: 1.3, makeup: 0.95, gossip: 0.95, chat: 1.5 }[kind] ?? 1.5, r = this.bond(a.id, b.id); const c = { id: ++this.stats.convs, a, b, kind, gap: r.kind === 'romance' ? Math.min(gap, 0.9) : r.kind === 'friend' ? Math.min(gap, 1.1) : gap, state: 'walk', t: 0, i: 0, next: 0, lines: [], ...extra };
    L.lock(a, 'conv'); L.lock(b, 'conv'); L.endAct(a); L.endAct(b);
    const d = Math.hypot(a.x - b.x, a.z - b.z) || 1, tx = b.x + (a.x - b.x) / d * c.gap, tz = b.z + (a.z - b.z) / d * c.gap; const q = g.world.collide ? g.world.collide(tx, tz, 0.32) : [tx, tz]; L.move(a, q[0], q[1], 25); L.hold(b);
    this.convs.push(c); this.lastConv = { kind, a: a.id, b: b.id }; return c;
  }
  buildLines(c) {
    const lang = this.L.lang(), g = this.g, A = c.a.name.split(' ')[0], B = c.b.name.split(' ')[0], v = { a: A, b: B, p: this.L.playerName(), c: c.c || '?', d: '' }, out = [];
    const add = (who, t) => out.push([who, TX.fill(t, v)]);
    if (c.kind === 'hug') { const H = TX.T.HUG[lang]; add(0, H[0]); add(1, H[1]); if (rnd() < 0.6) add(0, H[2]); }
    else if (c.kind === 'makeup') { const M = TX.T.MAKEUP[lang]; M.forEach((t, i) => add(i % 2, t)); }
    else if (c.kind === 'argue') { const set = TX.T.ARGUE[lang], i = TX.pickFresh(g, 'argue', set.length); set[i].forEach((t, k) => add(k % 2, t)); }
    else if (c.kind === 'gossip' && c.fact) { const f = c.fact; v.d = f.d || ''; v.a = f.a || A; v.b = f.b || B; const pool = TX.T.GOSSIP[f.kind], i = TX.pickFresh(g, 'gossip:' + f.kind, pool.en.length); add(0, pool[lang][i]); const R = rnd() < 0.7 ? TX.T.GOSSIP_REPLY.agree : TX.T.GOSSIP_REPLY.doubt; add(1, pick(R[lang])); }
    else { const cats = Object.keys(TX.T.CHAT), cat = pick(cats.filter(k => !(k === 'kids' && !g.npcs.some(n => n.cast.look && n.cast.look.small)))), ex = TX.T.CHAT[cat], gi = TX.pickFresh(g, 'chat:' + cat, ex.en.length); ex[lang][gi].forEach((t, k) => add(k % 2, t)); }
    return out;
  }
  stepConv(c, dt) {
    const g = this.g, L = this.L, a = c.a, b = c.b; c.t += dt;
    const bad = !a.alive || !b.alive || a.hostile || b.hostile || a.afraid || b.afraid || g.talking === a || g.talking === b || (a.fleeUntil > g.clock.abs) || (b.fleeUntil > g.clock.abs) || !a._l2 || !b._l2 || a._l2.tag !== 'conv' || b._l2.tag !== 'conv' || L.dP(a) > 70;
    if (bad) { this.endConv(c, true); return; }
    if (c.state === 'walk') {
      const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < c.gap + 1.0 && (!a.wp || !a.wp.length || c.t > 4)) { const q = g.world.collide(b.x + (a.x - b.x) / (d || 1) * c.gap, b.z + (a.z - b.z) / (d || 1) * c.gap, 0.3); if (!q[2]) { a.x = q[0]; a.z = q[1]; } L.hold(a); c.state = 'talk'; c.lines = this.buildLines(c); c.i = 0; c.next = 0.4; this.startTalk(c); } else if (c.t > 28) this.endConv(c, true); return;
    }
    L.faceTo(a, b.x, b.z); L.faceTo(b, a.x, a.z);
    if (c.state === 'talk') {
      c.next -= dt; if (c.next <= 0) {
        if (c.i >= c.lines.length) { c.state = 'end'; c.endT = 1.6 + (c.kind === 'hug' || c.kind === 'makeup' ? 1.6 : 0); if (c.kind === 'hug' || c.kind === 'makeup') { FA.gesture(a.h, 'hug'); FA.gesture(b.h, 'hug'); FA.feel(a, 'joy', 4); FA.feel(b, 'joy', 4); this.stats.hugs++; } return; }
        const [who, text] = c.lines[c.i++], s = who ? b : a, l = who ? a : b; this.setSpeaker(c, s, l); L.say(s, text); s.say = Math.max(s.say, 3); c.next = 2.7 + text.length * 0.035;
        if (c.kind === 'argue') { FA.feel(a, 'anger', 4); FA.feel(b, 'anger', 4); FA.gesture(s.h, 'point', 1.4); } else if (c.kind === 'hug' && c.i === 1) { FA.feel(a, 'joy', 3); FA.feel(b, 'joy', 3); } else if (rnd() < 0.3) FA.gesture(s.h, pick(['shrug', 'point', 'nod']), 1.3);
      }
    } else if (c.state === 'end') { c.endT -= dt; if (c.endT <= 0) this.endConv(c, false); }
  }
  startTalk(c) { const L = this.L, defA = { state: 'idle' }, defB = { state: 'idle' }; L.setAct(c.a, 'chat', defA); L.setAct(c.b, 'chat', defB); c.defs = [defA, defB]; }
  setSpeaker(c, s, l) { const ds = s === c.a ? c.defs[0] : c.defs[1], dl = l === c.a ? c.defs[0] : c.defs[1]; ds.state = 'talk'; dl.state = c.kind === 'argue' ? 'idle' : 'fold'; }
  endConv(c, aborted) {
    const L = this.L, a = c.a, b = c.b; this.convs = this.convs.filter(x => x !== c); const abs = this.g.clock.abs;
    if (!aborted) {
      const r = this.bond(a.id, b.id);
      if (c.kind === 'chat') this.bumpBond(a.id, b.id, 0.04); else if (c.kind === 'hug') this.bumpBond(a.id, b.id, 0.07, 'hug');
      else if (c.kind === 'gossip' && c.fact) { this.applyGossip(c.fact, a, b); this.bumpBond(a.id, b.id, 0.02); }
      else if (c.kind === 'argue') { r.v = Math.max(-1, r.v - 0.12); r.love = Math.max(0, r.love - 0.1); r.cold = abs + 180; r.needMakeup = r.kind === 'romance' || r.kind === 'friend' || r.kind === 'family'; r.log.push({ day: this.g.clock.day, text: this.L.lang() === 'nl' ? 'ruzie' : 'quarrel' }); this.stats.arguments++; this.bumpBond(a.id, b.id, 0); FA.feel(a, 'sad', 8); FA.feel(b, 'sad', 8); this.L.note(`${this.nameOf(a.id)} and ${this.nameOf(b.id)} argued`); }
      else if (c.kind === 'makeup') { r.cold = 0; r.needMakeup = false; r.v = Math.min(1, r.v + 0.15); r.love = Math.min(1, r.love + 0.08); r.log.push({ day: this.g.clock.day, text: this.L.lang() === 'nl' ? 'verzoend' : 'made up' }); this.stats.makeups++; this.L.note(`${this.nameOf(a.id)} and ${this.nameOf(b.id)} made up`); }
    }
    const away = c.kind === 'argue' && !aborted; for (const n of [a, b]) { L.cooldown(n, 'conv', 90 + rnd() * 60); L.unlock(n); if (away && n === b) { /* the one who is left behind walks off */ } }
    if (away) { const d = Math.hypot(a.x - b.x, a.z - b.z) || 1; a._l2 = { tag: 'sulk', walk: true }; L.walkTo(a, a.x + (a.x - b.x) / d * 7, a.z + (a.z - b.z) / d * 7, 12); setTimeout(() => { if (a._l2 && a._l2.tag === 'sulk') { a.override = null; a._l2 = null; } }, 9000); }
  }
  applyGossip(f, teller, listener) {
    const L = this.L, g = this.g; if (!f.knows.includes(listener.id)) f.knows.push(listener.id); f.spread = (f.spread || 0) + 1; this.stats.gossips++;
    if (f.kind === 'violence') listener.trust = Math.max(-6, (listener.trust || 0) - 0.25); else if (f.kind === 'help') listener.trust = Math.min(6, (listener.trust || 0) + 0.2); else if (f.kind === 'creature') { listener.fear = (listener.fear || 0) + 0.4; g.tension = Math.min(1, g.tension + 0.03); } else if (f.kind === 'death') FA.feel(listener, 'sad', 10);
    L.note(`${teller.name.split(' ')[0]} told ${listener.name.split(' ')[0]} (${f.kind})`);
  }
  // ---------------------------------------------------------------- jealousy: a romance partner sees their love talking closely with a third person
  jealousyScan() {
    const g = this.g, L = this.L, abs = g.clock.abs; if (this.convs.some(c => c.kind === 'argue')) return;
    for (const r of Object.values(L.S.bonds)) {
      if (r.kind !== 'romance' || r.cold > abs) continue; const A = this.npc(r.a), B = this.npc(r.b); if (!A || !B || !A.alive || !B.alive) continue;
      for (const [J, P] of [[A, B], [B, A]]) {
        const c = this.convs.find(x => (x.a === P || x.b === P) && x.state === 'talk' && (x.kind === 'chat' || x.kind === 'hug' || x.kind === 'gossip')); if (!c) continue; const C = c.a === P ? c.b : c.a; if (C === J || (this.bond(P.id, C.id).kind === 'family')) continue;
        if (Math.hypot(J.x - P.x, J.z - P.z) < 22 && L.free(J)) { if (rnd() < 0.25) { this.jealousy(J.id, P.id, C.id); return; } }
      }
    }
  }
  jealousy(jId, pId, cId) {   // J is jealous of C talking to their partner P
    const L = this.L, g = this.g, J = this.npc(jId), P = this.npc(pId), C = this.npc(cId); if (!J || !P || !C) return false;
    for (const c of this.convs.filter(x => x.a === P || x.b === P || x.a === J || x.b === J)) this.endConv(c, true); if (!L.free(J) && J._l2) L.unlock(J); if (P._l2) L.unlock(P);
    L.say(J, TX.fill(pick(TX.T.JEALOUS[L.lang()]).replace('{b}', P.name.split(' ')[0]), { c: C.name.split(' ')[0], a: J.name.split(' ')[0], b: P.name.split(' ')[0] }));
    FA.feel(J, 'anger', 8); this.L.note(`${J.name.split(' ')[0]} is jealous of ${C.name.split(' ')[0]}`); const c = this.startConv(J, P, 'argue', { c: C.name.split(' ')[0] }); if (c) c.jealous = true; return !!c;
  }
  makeupScan() {
    const g = this.g, L = this.L, abs = g.clock.abs; if (this.convs.length >= CAP.conv[L.tier()]) return;
    for (const r of Object.values(L.S.bonds)) { if (!r.needMakeup || r.cold > abs) continue; const A = this.npc(r.a), B = this.npc(r.b); if (!A || !B || !L.free(A) || !L.free(B) || Math.hypot(A.x - B.x, A.z - B.z) > 40 || L.dP(A) > 40) continue; this.startConv(A, B, 'makeup'); return; }
  }
  // ---------------------------------------------------------------- crowds: the diner queue at mealtimes
  mealSlot() { const hr = this.g.clock.min / 60; for (let i = 0; i < MEALS.length; i++) if (hr >= MEALS[i][0] && hr < MEALS[i][1]) return i; return -1; }
  queueSpot(i) {
    const g = this.g, W = g.world, d = W.places.diner; if (!d) return null; const ctr = W.interactables.find(o => o.id === 'diner:counter') || { x: d.at[0], z: d.at[1] }, vx = d.doorIn[0] - ctr.x, vz = d.doorIn[1] - ctr.z, L = Math.hypot(vx, vz) || 1;
    const lat = i % 2 ? 0.45 : -0.45, x = ctr.x + vx / L * (1.15 + i * 0.8) + (-vz / L) * lat * 0.4, z = ctr.z + vz / L * (1.15 + i * 0.8) + (vx / L) * lat * 0.4, q = W.collide(x, z, 0.3); return { x: q[0], z: q[1], cx: ctr.x, cz: ctr.z };
  }
  crowd(dt) {
    const g = this.g, L = this.L, tier = L.tier(), slot = this.mealSlot(), win = g.clock.day + ':' + slot, d = g.world.places.diner; this.qT = (this.qT || 0) - dt; if (this.qT > 0) { this.stepQueue(dt); return; } this.qT = 0.25;
    if (slot < 0 || !d || g.isNight()) { if (this.queue.length) this.releaseQueue(); this.qWin = ''; this.stepQueue(0.25); return; }
    if (this.qWin !== win) { this.qWin = win; this.ate = new Set(); }
    const max = CAP.crowd[tier]; if (this.queue.length < max && (this.pickAt = (this.pickAt || 0) - 0.25) <= 0 && L.dP({ x: d.at[0], z: d.at[1] }) < 160) {
      this.pickAt = 1.2; const c = g.npcs.filter(n => L.free(n) && !this.ate.has(n.id) && !L.cooling(n, 'conv') && !this.active(n) && Math.hypot(n.x - d.at[0], n.z - d.at[1]) < 150 && !n.cast.skill).sort((a, b) => Math.hypot(a.x - d.at[0], a.z - d.at[1]) - Math.hypot(b.x - d.at[0], b.z - d.at[1]))[0];
      if (c) { L.lock(c, 'queue'); this.queue.push({ n: c, t: 0, state: 'go', eat: 0 }); this.stats.queued++; }
    }
    this.stepQueue(0.25);
  }
  releaseQueue() { for (const q of this.queue) { this.ate && this.ate.add(q.n.id); if (q.n._l2 && q.n._l2.tag === 'queue') this.L.unlock(q.n); } this.queue = []; }
  stepQueue(dt) {
    const g = this.g, L = this.L; if (!dt) return; this.queue = this.queue.filter(q => { const n = q.n; if (!n.alive || n.hostile || n.afraid || !n._l2 || n._l2.tag !== 'queue') { if (n._l2 && n._l2.tag === 'queue') L.unlock(n); return false; } return true; });
    // people who are eating leave the line; the others close up
    const line = this.queue.filter(q => q.state !== 'eat'); this.queue.forEach(q => { q.t += dt; const n = q.n;
      if (q.state === 'eat') { q.eat += dt; if (q.eat > 22) { this.ate.add(n.id); L.unlock(n); q.done = true; } return; }
      const i = line.indexOf(q), s = this.queueSpot(i); if (!s) return; q.i = i; const d = Math.hypot(n.x - s.x, n.z - s.z);
      if (d > 0.9) { if (!q.tgt || Math.hypot(q.tgt[0] - s.x, q.tgt[1] - s.z) > 0.3 || (!n._l2.go && !n.override)) { L.move(n, s.x, s.z, 40); q.tgt = [s.x, s.z]; } q.state = 'go'; if (L.actOf(n)) L.endAct(n); }
      else { q.state = 'wait'; if (!n._l2.hold || n._l2.go) L.hold(n); if (!L.actOf(n)) { L.setAct(n, 'queue', { state: i % 2 ? 'fold' : 'idle' }); } L.faceTo(n, s.cx, s.cz); q.wait = (q.wait || 0) + dt; if (i === 0 && q.wait > 3) { q.state = 'eat'; L.endAct(n); L.setAct(n, 'eatstand', { state: 'idle', held: 'plate', burst: 'Consume', every: [3, 6] }); L.hold(n); this.L.say(n, pick(TX.T.ROUTINE.queue[L.lang()])); } }
    });
    this.queue = this.queue.filter(q => !q.done);
    if (this.queue.length && rnd() < dt * 0.06) { const q = pick(this.queue); if (q.state === 'wait') L.say(q.n, pick(TX.T.ROUTINE.queue[L.lang()])); }
  }
  // ---------------------------------------------------------------- group reactions: gunshot, creature sighting, shouts
  event(kind, x, z) {
    const g = this.g, L = this.L; if (g.state !== 'play') return; this.stats.events++; const R = { gunshot: 55, creature: 40, shout: 25 }[kind] || 30, now = g.time; if (now - (this.lastEventAt?.[kind] || -99) < 1.5) return; (this.lastEventAt = this.lastEventAt || {})[kind] = now; this.lastEvent = now; this.calmAt = now + 25;
    const who = g.npcs.filter(n => n.alive && n.h && n.h.people && !n.ride && !n.hostile && !n.h._seat && Math.hypot(n.x - x, n.z - z) < R); if (!who.length) return; this.lastCrowd = { kind, n: who.length };
    const heard = who.filter(n => L.dP(n) < 24).sort((a, b) => L.dP(a) - L.dP(b)); let shouts = 0;
    for (const n of who) {
      for (const c of this.convs.filter(q => q.a === n || q.b === n)) this.endConv(c, true); this.queue = this.queue.filter(q => q.n !== n || (L.unlock(n), false));
      if (n._l2 && n._l2.tag !== 'alert' && n._l2.tag !== 'panic') L.unlock(n); if (n.h._actv && !n.h._actv.l2) n.h.endActivity(); if (L.actOf(n)) L.endAct(n); if (n.h._f2) FA.lie(n.h, false); n.h._off = { x: 0, y: 0, z: 0 };
      n._lookAt = { x, z, y: 0, eye: 1.3, until: performance.now() / 1000 + 4 }; L.faceTo(n, x, z); FA.feel(n, kind === 'shout' ? 'surprise' : 'fear', 5);
      if (kind === 'creature' && shouts < 2 && n === heard[0]) FA.gesture(n.h, 'point', 1.6);
      if (heard.includes(n) && shouts < 2 && (kind !== 'shout' || shouts < 1)) { const S = TX.T.SHOUT[kind]; if (S) { setTimeout(() => { if (g.state === 'play' && n.alive) L.say(n, pick(S[L.lang()]), true); }, shouts * 650); shouts++; } }
      const d = Math.hypot(n.x - x, n.z - z); if (kind !== 'shout' && (d < (kind === 'gunshot' ? 38 : 30) || n.cast.timid)) this.alerts.push({ n, t: 0.9 + rnd() * 0.8, kind, x, z });
    }
  }
  stepAlerts(dt) {
    const g = this.g, L = this.L, W = g.world;
    for (const a of this.alerts.slice()) { a.t -= dt; if (a.t > 0) continue; this.alerts = this.alerts.filter(q => q !== a); const n = a.n; if (!n.alive || n.hostile) continue; this.startPanic(n, a); }
    for (const n of [...this.panic]) {
      if (!n.alive || !n._l2 || n._l2.tag !== 'panic') { this.panic.delete(n); continue; }
      const pl = L.placeOf(n); if (pl && pl.protected && g.time > n._l2.t + 4) { if (!n._l2.in) { n._l2.in = g.time; L.hold(n); L.setAct(n, 'hide', { state: 'crouch' }); FA.feel(n, 'fear', 20); } }
      else {   // separation from the people around (crowd flow) and from walls: nudge, then let the collision resolver push out of obstacles
        let sx = 0, sz = 0; for (const o of g.npcs) { if (o === n || !o.alive) continue; const dx = n.x - o.x, dz = n.z - o.z, d = Math.hypot(dx, dz); if (d < 0.85 && d > 0.001) { const k = (0.85 - d) / 0.85; sx += dx / d * k; sz += dz / d * k; } }
        if (sx || sz) { const r = W.collide(n.x + sx * 2.2 * dt, n.z + sz * 2.2 * dt, 0.35, false, true); n.x = r[0]; n.z = r[1]; this.stats.sep = (this.stats.sep || 0) + 1; }
        n.fleeUntil = g.clock.abs + L.mins(3);
      }
      if (g.time - n._l2.t > 70) { L.unlock(n); this.panic.delete(n); }
    }
    if (this.panic.size && g.time > this.calmAt) { const list = [...this.panic]; let said = 0; for (const n of list) { if (said < 1 && L.dP(n) < 24) { L.say(n, pick(TX.T.SHOUT.calm[L.lang()]), true); said++; } FA.feel(n, 'neutral', 0.1); L.unlock(n); n.fleeUntil = 0; } this.panic.clear(); }
  }
  startPanic(n, a) {
    const g = this.g, L = this.L, W = g.world; const cand = Object.values(W.places).filter(p => p.size && p.protected && p.doorOut && p.doorIn);
    let best = null, bs = 1e9; for (const p of cand) { const d = Math.hypot(p.doorIn[0] - n.x, p.doorIn[1] - n.z), ds = Math.hypot(p.doorIn[0] - a.x, p.doorIn[1] - a.z); const s = d + (ds < 14 ? 40 : 0); if (s < bs) { bs = s; best = p; } }
    if (L.placeOf(n) && L.placeOf(n).protected) { L.lock(n, 'panic'); this.panic.add(n); n._l2.in = g.time; L.setAct(n, 'hide', { state: 'crouch' }); return; }
    if (!best) return; L.lock(n, 'panic'); this.panic.add(n); this.stats.panics++; n.fleeUntil = g.clock.abs + L.mins(25); L.walkTo(n, best.doorIn[0], best.doorIn[1] - 0.0, 40); n._l2.t = g.time;
  }
}
