// The story engine: a run-specific, seeded, causal event system.
//  - At the start of a run it rolls an opening scenario (who you meet on the road) and generates characters.
//  - Every dusk it plans where each person sleeps (trust, crowding, talismans, randomness), so nights differ.
//  - It keeps an event library (worlds/<id>/events.js + events the game master adds during the run) and picks events by phase,
//    requirements and weights. Events set FLAGS and change RELATIONS; later events require or boost on those, so early choices ripple.
//  - Everything is deterministic from the run seed (saved), and every effect is a whitelisted op the engine executes.
import { rng, fmtTime } from './util.js';
import { skillOf } from './settlement.js';
import { POOLS, SCENARIOS, EVENTS, CAPACITY } from '../worlds/from/events.js';

export const OP_FIELDS = {
  playerWalk: [],
  damage: ['place', 'amount'], project: ['kind'],
  narrate: ['text'], say: ['who', 'text'], radio: ['text'], voice: ['text'], flag: ['key', 'value'], rel: ['who', 'trust', 'fear', 'trustAll'], relNpc: ['a', 'b', 'delta'], mood: ['who', 'mood'],
  kill: ['who'], knock: ['place', 'who', 'text'], crack: ['place', 'amount'], blackout: ['seconds'], apparition: ['kind', 'place'], creature: ['count', 'near', 'place'], openDoor: ['place'],
  item: ['name'], objective: ['text'], tension: ['delta'], revealPoi: ['kind', 'place'], schedule: ['event', 'afterMin'], spawnStranger: ['where', 'walkTo', 'count', 'local'], moveRoadPeople: ['place'], killRoadPeople: [],
  sleepwalk: ['who'], stayOutside: ['who'], burnHouse: ['place'], moveNpcNearPlayer: ['who'],
};
const PHASES = ['morning', 'day', 'dusk', 'night', 'roam', 'arrival', 'sched', 'tunnel'];
const REQ_KEYS = ['minDay', 'maxDay', 'minMin', 'maxMin', 'flags', 'alive', 'dead', 'minAlive', 'rel', 'favorMin', 'tensionMin', 'tensionMax', 'hasItem', 'playerPlace', 'chance', 'aliveRef', 'room'];
const clampN = (v, a, b) => Math.max(a, Math.min(b, +v || 0));

export class Story {
  constructor(game) { this.g = game; this.reset(1); }
  reset(seed) {
    this.seed = seed >>> 0; this.n = 0; this.rand = rng(this.seed); this.cast = []; this.fired = {}; this.lastFired = {}; this.timers = []; this.library = []; this.relN = {}; this.shelter = {}; this.scenario = null; this.people = []; this.follow = true;
    this.trust0 = {}; this.locals = []; this.l2 = null; this.names = new Set(); this.recent = []; this.lastNightAt = -1e9; this.phaseDone = {}; this.gmNew = 0; this.threads = [];
  }
  r() { return this.rand(); }
  pick(a) { return a[Math.floor(this.r() * a.length)]; }
  wpick(items, wf) { let t = 0; for (const i of items) t += wf(i); if (t <= 0) return null; let x = this.r() * t; for (const i of items) { x -= wf(i); if (x <= 0) return i; } return items[items.length - 1]; }
  allCast() { return this.g.pack.cast.concat(this.cast); }
  castEntry(id) { return this.allCast().find(c => c.id === id); }
  npc(id) { return this.g.npcs.find(n => n.id === id); }
  alive() { return this.g.npcs.filter(n => n.alive); }

  // ---------------------------------------------------------------- characters
  // a long-time resident (veteran): lives in a house, knows the rules, has a routine
  genLocal() {
    const e = this.genNpc({ adult: true }), P = POOLS; e.stranger = false; e.veteran = true; e.spawn = 'local'; e.role = this.pick(P.localRoles); e.skill = skillOf(e.role); const homes = Object.values(this.g.world.places).filter(p => p.size && p.kind === 'house' && !/^cabin$/.test(p.id)); const h = homes.length ? this.pick(homes) : null; e.home = h ? h.id : 'diner';
    const day = this.pick([[[e.home, 480], ['diner', 720], [e.home, 800]], [[e.home, 480], ['patrol', 600], ['diner', 740], [e.home, 860]], [['church', 540], ['diner', 720], [e.home, 840]]]); e.day = day;
    e.traits = this.pick(P.traits) + '. A long-time resident, a veteran of the nights. Secret: ' + e.secret + '.'; e.intro = `${e.name}. ${e.role}. I have been here a long time. You are new; I can tell by how you look at the trees.`; return e;
  }
  populateLocals(n) { const out = []; for (let i = 0; i < n; i++) out.push(this.genLocal()); return out; }
  genNpc(o = {}) {
    const P = POOLS; let name; for (let i = 0; i < 20; i++) { name = this.pick(P.names); if (!this.names.has(name) && !this.g.pack.cast.some(c => c.name.startsWith(name))) break; } this.names.add(name);
    const kid = !!o.kid, role = kid ? 'child' : this.pick(P.roles), trait = kid ? 'child, scared, curious, asks too many questions' : this.pick(P.traits), secret = this.pick(P.secrets), look = this.pick(P.looks), hair = this.pick(P.hair);
    const e = { id: 'g' + (this.cast.length + 1), name, role, skill: skillOf(role), stranger: true, spawn: 'story', home: 'diner', canon: 'generated', traits: `${trait}. Secret: ${secret}.`, trait, secret, look: { skin: 0.15 + this.r() * 0.7, shirt: look.shirt, pants: look.pants, hair, hat: null, small: kid }, day: [['diner', 480]],
      timid: kid || /panicky|naive|scared|kind/.test(trait), armed: null, hurt: !!o.hurt, intro: kid ? `I'm ${name}. Are you here to help us? Can we go home now?` : `I'm ${name}. I'm a ${role}. My GPS died and I think we are lost. Where is this?` };
    this.cast.push(e); return e;
  }
  startRun(seed, forceId) {
    this.reset(seed || ((Math.random() * 2 ** 31) | 0)); const sc = (forceId && SCENARIOS.find(s => s.id === forceId)) || this.wpick(SCENARIOS, s => s.weight); this.scenario = sc; this.follow = this.r() < sc.follow; const g = this.g;
    this.people = sc.people.map(p => ({ ref: p.ref, entry: p.named ? this.castEntry(p.named) : p.gen && p.gen.local ? this.genLocal() : this.genNpc(p.gen || {}) }));
    this.locals = this.populateLocals(2 + Math.floor(this.r() * 4));
    for (const p of this.people) { if (p.entry.id === 'thomas') { p.entry.traits = p.entry.traits; } }
    g.flags['scenario:' + sc.id] = true; if (sc.crate) g.flags.crate_sealed = true; if (this.people.some(p => p.entry.stranger)) g.flags.has_stranger = true;
    for (const l of this.locals) l.spawn = this.people.some(p => p.entry === l) ? 'story' : 'local';
    this.initRelations(); this.note('opening', sc.id + ': ' + this.people.map(p => p.entry.name).join(', '));
  }
  initRelations() { const base = { boyd: -1, kenny: -1, donna: -1, jade: 1, tabitha: 1, victor: 0, sara: 0, thomas: 0 }; this.trust0 = base; }
  initNpc(n) { n.trust = (this.trust0[n.id] ?? 0) + Math.round((this.r() - 0.5) * 2); n.fear = 0; }
  relOf(a, b) { return this.relN[a + '|' + b] ?? this.relN[b + '|' + a] ?? 0; }
  setRel(a, b, d) { const k = a + '|' + b; this.relN[k] = clampN((this.relN[k] ?? this.relN[b + '|' + a] ?? 0) + d, -6, 6); }
  note(kind, text) { this.recent.push({ t: Math.round(this.g.clock.abs), kind, text: String(text).slice(0, 160) }); if (this.recent.length > 40) this.recent.shift(); this.g.dir.note('story', kind + ': ' + text); }
  sentiment(n, text) { if (!n || !text) return; const t = text.toLowerCase(); let d = 0; if (/thank|sorry|please|help|friend|trust|safe|together|protect|share/.test(t)) d += 0.5; if (/kill|shoot|hurt|die|stupid|idiot|shut up|liar|hate|dead|threat/.test(t)) d -= 1; if (d) n.trust = clampN((n.trust || 0) + d, -6, 6); }

  // ---------------------------------------------------------------- state queries
  houses() { return Object.values(this.g.world.places).filter(p => p.size && p.protected && CAPACITY[p.kind]); }
  talismanOk(p) { return p.talisman && !p.talisman.taken && p.talisman.hp > 40; }
  occupants(p) { return this.g.npcs.filter(n => n.alive && p.inside(n.x, n.z)); }
  inTown(n) { return Math.hypot(n.x, n.z) < 220; }
  playerPlace() { const P = this.g.player; return this.g.world.placeAt(P.x, P.z); }
  nextSunriseAbs() { const c = this.g.clock, sr = this.g.pack.clock.sunrise; return (c.min < sr ? c.day - 1 : c.day) * 1440 + sr + 10; }

  // ---------------------------------------------------------------- requirements, slots, templating
  check(req = {}, slots = {}) {
    const g = this.g, c = g.clock; if (req.minDay && c.day < req.minDay) return false; if (req.maxDay && c.day > req.maxDay) return false; if (req.minMin !== undefined && c.min < req.minMin) return false; if (req.maxMin !== undefined && c.min > req.maxMin) return false;
    for (const f of req.flags || []) { if (f[0] === '!' ? g.flags[f.slice(1)] : !g.flags[f]) return false; }
    for (const id of req.alive || []) { const n = this.npc(id); if (!n || !n.alive) return false; } for (const id of req.dead || []) { const n = this.npc(id); if (n && n.alive) return false; }
    for (const ref of req.aliveRef || []) { const p = this.people.find(p => p.ref === ref); const n = p && this.npc(p.entry.id); if (!n || !n.alive) return false; }
    if (req.room && g.tunnelRoom !== req.room) return false; if (req.minAlive && this.alive().length < req.minAlive) return false; if (req.favorMin && g.favor < req.favorMin) return false;
    if (req.tensionMin !== undefined && g.tension < req.tensionMin) return false; if (req.tensionMax !== undefined && g.tension > req.tensionMax) return false; if (req.hasItem && !g.items.includes(req.hasItem)) return false;
    for (const r of req.rel || []) { const n = slots[r.who] ? slots[r.who].npc : this.npc(r.who); if (!n) return false; const v = n[r.key || 'trust'] || 0; if (r.op === '>=' ? v < r.val : r.op === '<=' ? v > r.val : r.op === '>' ? v <= r.val : v >= r.val) return false; }
    if (req.playerPlace) { const pl = this.playerPlace(); const k = pl ? (pl.protected ? 'safe' : 'inside') : 'outside'; if (req.playerPlace !== k && !(req.playerPlace === 'inside' && k === 'safe')) return false; }
    if (req.chance !== undefined && this.r() > req.chance) return false; return true;
  }
  fillSlots(slots = {}) {
    const out = {}, g = this.g, P = g.player;
    for (const k in slots) {
      const s = slots[k];
      if (s.house) { let c = this.houses().filter(p => this.talismanOk(p)); if (s.occupied) c = c.filter(p => this.occupants(p).length > 0); if (s.busiest) { const mx = Math.max(0, ...c.map(p => this.occupants(p).length)); c = c.filter(p => this.occupants(p).length === mx); } if (!c.length) return null; out[k] = { place: this.pick(c) }; continue; }
      if (s.npc) {
        let c = this.alive().filter(n => !n.inScenario || s.anywhere);
        if (!s.anywhere) c = c.filter(n => this.inTown(n)); if (s.trait) c = c.filter(n => (n.cast.traits || '').includes(s.trait) || (n.cast.trait || '').includes(s.trait)); if (s.stranger) c = c.filter(n => n.cast.stranger);
        if (s.notSame) c = c.filter(n => !s.notSame.some(r => out[r] && out[r].npc === n)); if (s.relMin !== undefined) c = c.filter(n => (n.trust || 0) >= s.relMin);
        if (s.hostileToPlayer) c = c.filter(n => n.hostile || (n.trust || 0) <= -2); if (s.inHouse) c = c.filter(n => { const pl = g.world.placeAt(n.x, n.z); return pl && pl.protected; });
        if (s.notInHouse && out[s.notInHouse]) c = c.filter(n => !out[s.notInHouse].place.inside(n.x, n.z)); if (s.notNearPlayer) c = c.filter(n => Math.hypot(n.x - P.x, n.z - P.z) > 60);
        if (!c.length) return null; out[k] = { npc: this.pick(c) };
      }
    }
    return out;
  }
  fmt(text, slots) {
    const g = this.g; const t0 = this.people[0] ? this.people[0].entry.name : 'the stranger';
    return String(text).replace(/\{(\w+)(?:\.(\w+))?\}/g, (m, k, sub) => {
      if (k === 'time') return fmtTime(g.clock.min); if (k === 'day') return String(g.clock.day); if (k === 'weather') return (g.weather && g.weather.type) || 'clear';
      if (k === 'T') return t0; if (k === 'SECRET') { const a = slots.A && slots.A.npc; return a && a.cast.secret ? a.cast.secret : 'have not been honest with you'; } if (k === 'S') { const s = this.npc(g.flags.sleepwalker_id); return s ? s.name : 'someone'; }
      const s = slots[k]; if (!s) return m; if (s.npc) { if (sub === 'house') { const pl = g.world.placeAt(s.npc.x, s.npc.z); return pl ? pl.name.en : 'the house'; } return s.npc.name; } if (s.place) return s.place.name.en; return m;
    });
  }
  placeOf(ref, slots) { const g = this.g; if (!ref || ref === 'player') { const pl = this.playerPlace(); if (pl && pl.protected) return pl; return this.houses().sort((a, b) => Math.hypot(a.at[0] - g.player.x, a.at[1] - g.player.z) - Math.hypot(b.at[0] - g.player.x, b.at[1] - g.player.z))[0]; }
    if (slots[ref] && slots[ref].place) return slots[ref].place; const m = /^(\w+)\.house$/.exec(ref); if (m && slots[m[1]] && slots[m[1]].npc) { const n = slots[m[1]].npc; return g.world.placeAt(n.x, n.z) || g.world.places[n.cast.home]; } return g.world.places[ref] || null; }
  npcOf(ref, slots) { if (!ref) return null; if (slots[ref] && slots[ref].npc) return slots[ref].npc; if (ref === 'T' || ref === 'X' || ref === 'Y') { const p = this.people.find(p => p.ref === ref); return p ? this.npc(p.entry.id) : null; } return this.npc(ref); }

  // ---------------------------------------------------------------- effects
  run(fx, slots = {}) { for (const op of fx) { try { this.op(op, slots); } catch (e) { console.warn('story op failed', op, e); } } }
  op(o, slots) {
    const g = this.g, T = t => this.fmt(t, slots), P = g.player;
    if (g.capture) { // the player is far away: events still change the world, but nothing is seen, heard or spawned in front of them
      switch (o.op) {
        case 'knock': { const pl = this.placeOf(o.place, slots); g.capture.push({ kind: 'narrator', text: pl ? `Somebody knocked at ${pl.name.en} in the night.` : 'Somebody knocked at a door in the night.' }); return; }
        case 'crack': { const pl = this.placeOf(o.place, slots); if (pl && pl.talisman && !pl.talisman.taken) pl.talisman.hp = Math.max(1, pl.talisman.hp - clampN(o.amount, 1, 40)); return; }
        case 'radio': case 'voice': g.say('radio', T(o.text)); return;
        case 'burnHouse': if (g.capture.burned) return; g.capture.burned = true; break;   // at most one fire per absence
        case 'blackout': case 'apparition': case 'creature': case 'openDoor': case 'moveNpcNearPlayer': case 'objective': case 'item': case 'moveRoadPeople': case 'killRoadPeople': return;
      }
    }
    switch (o.op) {
      case 'narrate': g.say('narrator', T(o.text)); break;
      case 'say': { const n = this.npcOf(o.who, slots); if (n && n.alive) g.npcSpeak(n, T(o.text)); else g.say('npc', T(o.text), o.who); break; }
      case 'radio': g.say('radio', T(o.text)); g.audio.radio(); break; case 'voice': g.say('voice', T(o.text)); g.audio.voice(); break;
      case 'flag': { const key = String(o.key).replace(/\{(\w+)\}/g, (m, k) => (slots[k] && slots[k].npc ? slots[k].npc.id : m)); g.flags[key] = o.value === undefined ? true : o.value; if (key === 'sleepwalked' && slots.A) g.flags.sleepwalker_id = slots.A.npc.id; break; }
      case 'rel': { if (o.trustAll) { for (const n of this.alive()) n.trust = clampN((n.trust || 0) + o.trustAll, -6, 6); break; } const n = this.npcOf(o.who, slots); if (n) { n.trust = clampN((n.trust || 0) + (o.trust || 0), -6, 6); n.fear = clampN((n.fear || 0) + (o.fear || 0), -6, 6); } break; }
      case 'relNpc': { const a = this.npcOf(o.a, slots), b = this.npcOf(o.b, slots); if (a && b) this.setRel(a.id, b.id, clampN(o.delta, -4, 4)); break; }
      case 'mood': { const n = this.npcOf(o.who, slots); if (n) n.mood = String(o.mood).slice(0, 20); break; }
      case 'kill': { const n = this.npcOf(o.who, slots); if (n && n.alive) g.killNpc(n, false); break; }
      case 'knock': { const pl = this.placeOf(o.place, slots); if (pl) g.knockAt(pl.id, true, T(o.text || '')); break; }
      case 'crack': { const pl = this.placeOf(o.place, slots); if (pl) g.crackTalisman(pl.id, clampN(o.amount, 1, 40)); break; }
      case 'blackout': g.blackout(clampN(o.seconds, 2, 12)); break; case 'apparition': g.apparition(o.kind === 'creature' ? 'creature' : o.kind === 'yellow' ? 'yellow' : 'girl', o.place ? (this.placeOf(o.place, slots) || {}).id : undefined); break;
      case 'creature': { const n = clampN(o.count, 1, 4); const pl = o.near === 'place' ? this.placeOf(o.place, slots) : null; for (let i = 0; i < n; i++) { const a = this.r() * 6.283, d = 26 + this.r() * 14, bx = pl ? pl.doorOut[0] : P.x, bz = pl ? pl.doorOut[1] : P.z; g.spawnCreature(1, bx + Math.cos(a) * d, bz + Math.sin(a) * d); } break; }
      case 'openDoor': { const pl = this.placeOf(o.place, slots); if (pl && pl.door) { pl.door.target = 1; g.audio.creak(); } break; }
      case 'item': if (o.name && !g.items.includes(o.name)) { g.items.push(String(o.name).slice(0, 40)); g.say('system', '+ ' + o.name); } break;
      case 'objective': g.setObjective(T(o.text)); break; case 'tension': g.tension = clampN(g.tension + (+o.delta || 0), 0, 1); break;
      case 'revealPoi': this.revealPoi(o, slots); break;
      case 'schedule': this.timers.push({ at: g.clock.abs + clampN(o.afterMin, 1, 3000), event: String(o.event) }); break;
      case 'spawnStranger': this.spawnStrangers(o); break;
      case 'moveRoadPeople': this.moveRoadPeople(o.place || 'diner'); break; case 'killRoadPeople': this.killRoadPeople(); break;
      case 'sleepwalk': this.sleepwalk(this.npcOf(o.who, slots)); break;
      case 'stayOutside': { const n = this.npcOf(o.who, slots); if (n) { n.wp = []; n.override = { pos: [n.x, n.z], until: this.nextSunriseAbs() }; n.destKey = null; } break; }
      case 'burnHouse': this.burnHouse(this.placeOf(o.place, slots)); break;
      case 'playerWalk': g.playerSleepwalk(true); break;
      case 'damage': { const pl = this.placeOf(o.place, slots); if (pl) g.settlement.damage(pl.id, clampN(o.amount || 20, 1, 90)); break; }
      case 'project': g.settlement.startProject(o.kind && ['greenhouse', 'watchtower', 'woodshed'].includes(o.kind) ? o.kind : undefined); break;
      case 'moveNpcNearPlayer': { const n = this.npcOf(o.who, slots); if (n) { const a = this.r() * 6.283; n.x = P.x + Math.cos(a) * 14; n.z = P.z + Math.sin(a) * 14; n.wp = []; n.destKey = null; n.override = { pos: [P.x, P.z], until: g.clock.abs + 40 }; g.placeNpc(n); } break; }
    }
  }
  revealPoi(o, slots) {
    const g = this.g; if (o.place) { const pl = g.world.places[o.place]; if (pl) { g.revealAround(pl.at[0], pl.at[1], 160); g.say('system', `Marked on your map: ${pl.name.en}.`); } return; }
    const pois = g.world.allPois().filter(p => !g.knownPois.has(p.id + ':' + Math.round(p.x))); const far = Object.values(g.world.places).filter(p => !p.size && p.name && !p.hidden && !g.discovered.has(Math.floor(p.at[0] / 60) * 100003 + Math.floor(p.at[1] / 60)));
    const c = [...pois.map(p => ({ x: p.x, z: p.z, name: p.name.en, poi: p })), ...far.map(p => ({ x: p.at[0], z: p.at[1], name: p.name.en }))]; if (!c.length) return; const t = this.pick(c); g.revealAround(t.x, t.z, 160); if (t.poi) g.knownPois.add(t.poi.id + ':' + Math.round(t.poi.x)); g.say('system', `Marked on your map: ${t.name}.`);
  }
  spawnStrangers(o) {
    const g = this.g, n = clampN(o.count, 1, 3), P = g.player; g.flags.has_stranger = true;
    for (let i = 0; i < n; i++) {
      const e = o.local ? this.genLocal() : this.genNpc({ adult: true }); let x, z; if (o.where === 'player' || o.where === 'forest') { const a = this.r() * 6.283; x = P.x + Math.cos(a) * 22; z = P.z + Math.sin(a) * 22; } else { g.pathAt(0); const s = g.pathAt(g.cum[g.cum.length - 1] - 230 - i * 4); x = s[0]; z = s[1]; }
      const npc = g.makeNpc(e, x, z); this.initNpc(npc); npc.inScenario = false; npc.x = x; npc.z = z; npc.wp = []; const to = o.walkTo === 'player' ? [P.x, P.z] : (g.world.places[o.walkTo] || g.world.places.diner).doorOut; npc.override = o.walkTo === 'player' ? { pos: to, until: g.clock.abs + 30 } : { place: o.walkTo || 'diner', until: this.nextSunriseAbs() + 1440 * 5 }; npc.destKey = null; g.placeNpc(npc);
      this.note('arrival', e.name + ' (' + e.role + ')');
    }
  }
  peopleNpcs() { return this.people.map(p => this.npc(p.entry.id)).filter(Boolean); }
  moveRoadPeople(place) { const g = this.g; g.pathAt(0); let i = 0; for (const n of this.peopleNpcs()) { if (!n.alive) continue; const s = g.pathAt(g.cum[g.cum.length - 1] - 120 - i * 3); n.x = s[0]; n.z = s[1]; n.wp = []; n.destKey = null; n.override = { place, until: this.nextSunriseAbs() + 1440 * 5 }; n.inScenario = false; g.placeNpc(n); i++; } }
  killRoadPeople() { for (const n of this.peopleNpcs()) if (n.alive && this.g.world.placeAt(n.x, n.z) === null && Math.hypot(n.x, n.z) > 200) this.g.killNpc(n, false); }
  sleepwalk(n) {
    if (!n || !n.alive) return; const g = this.g, pl = g.world.placeAt(n.x, n.z); if (pl && pl.door) { pl.door.target = 1; g.audio.creak(); }
    const a = this.r() * 6.283, d = 50 + this.r() * 30; n.wp = []; n.destKey = null; n.override = { pos: [n.x + Math.cos(a) * d, n.z + Math.sin(a) * d], until: this.nextSunriseAbs() }; n.mood = 'entranced';
  }
  burnHouse(pl) {
    if (!pl) return; const g = this.g; if (pl.talisman) pl.talisman.hp = 0; if (pl.door) pl.door.target = 1; pl.burning = 1; const others = this.houses().filter(h => h !== pl && this.talismanOk(h));
    for (const n of this.occupants(pl)) { const h = others.length ? others[Math.floor(this.r() * others.length)] : null; n.wp = []; n.destKey = null; n.override = h ? { place: h.id, until: this.nextSunriseAbs() } : { pos: [n.x + 6, n.z + 6], until: this.nextSunriseAbs() }; n.hurry = true; }
    g.crackTalisman(pl.id, 100);
  }

  // ---------------------------------------------------------------- the shelter plan: where does everybody sleep tonight?
  planShelter() {
    const g = this.g, day = g.clock.day, houses = this.houses().filter(h => this.talismanOk(h)), load = new Map(houses.map(h => [h, 0])), plan = {}, order = this.alive().filter(n => n.id !== 'creature' && !n.hostile).sort(() => this.r() - 0.5), player = this.playerPlace();
    const roleBias = { boyd: 'sheriff', kenny: 'sheriff', donna: 'colony', tabitha: 'church' };
    for (const n of order) {
      let best = null, bs = -1e9;
      for (const h of houses) { const cap = CAPACITY[h.kind] || 3; if ((load.get(h) || 0) >= cap) continue; let sc = (h.id === n.cast.home ? 2.4 : 0) + (roleBias[n.id] === h.id ? 3 : 0) + this.r() * 2 - Math.hypot(h.at[0] - n.x, h.at[1] - n.z) / 90;
        for (const [id, hh] of Object.entries(plan)) if (hh === h) { const o = this.npc(id); if (o) sc += (this.relOf(n.id, id) + 0.15 * ((n.trust || 0) + (o.trust || 0))) * 0.7; }
        if (h === player || (player && h.id === player.id)) sc += (n.trust || 0) * 0.5; if (g.flags.colony_closed && h.id === 'colony' && n.id !== 'donna' && !g.flags['member_' + n.id]) sc -= 5; if (h.burning) sc -= 9; if (sc > bs) { bs = sc; best = h; } }
      if (best) { plan[n.id] = best; load.set(best, (load.get(best) || 0) + 1); n.wp = []; n.destKey = null; n.override = { place: best.id, until: this.nextSunriseAbs() }; n.hurry = true; }
    }
    { const P = g.player; for (const n of order) { if ((n.trust || 0) >= 2 && plan[n.id] && Math.hypot(n.x - P.x, n.z - P.z) < 40 && this.r() < 0.6) { g.flags.invited_to = plan[n.id].id; g.npcSpeak(n, `It is getting dark. Come and stay at ${plan[n.id].name.en} with me.`); g.setObjective(`Be at ${plan[n.id].name.en} before dark (${n.name} invited you).`); break; } } }
    this.shelter[day] = Object.fromEntries(Object.entries(plan).map(([id, h]) => [id, h.id])); this.note('shelter', Object.entries(this.shelter[day]).map(([a, b]) => `${a}→${b}`).join(', '));
  }

  // ---------------------------------------------------------------- scheduling
  lib() { return EVENTS.concat(this.library); }
  eventById(id) { return this.lib().find(e => e.id === id); }
  eligible(phase) {
    const out = [], c = this.g.clock;
    for (const e of this.lib()) { if (e.phase !== phase) continue; if (e.once && this.fired[e.id]) continue; if (e.cooldownDays && this.lastFired[e.id] !== undefined && c.day - this.lastFired[e.id] < e.cooldownDays) continue;
      const slots = this.fillSlots(e.slots); if (e.slots && !slots) continue; if (!this.check(e.req, slots || {})) continue; out.push({ e, slots: slots || {} }); }
    return out;
  }
  weight(e) { let w = e.weight ?? 1; const g = this.g; for (const b of e.boost || []) { if (b.flag && g.flags[b.flag]) w *= b.mult || 1; if (b.tensionMin !== undefined && g.tension >= b.tensionMin) w *= b.mult || 1; } if (this.fired[e.id]) w *= 1 / (1 + this.fired[e.id]); return w; }
  fire(e, slots) {
    this.fired[e.id] = (this.fired[e.id] || 0) + 1; this.lastFired[e.id] = this.g.clock.day; this.note('event', e.id + (Object.values(slots).length ? ' [' + Object.values(slots).map(s => (s.npc ? s.npc.name : s.place.name.en)).join(', ') + ']' : ''));
    let fx = e.fx || [];
    if (e.variants && e.variants.length) { // the same event never plays out the same way twice in a row: pick a variant that fits the situation and was not the last one
      this.lastVariant = this.lastVariant || {}; const all = e.variants.map((v, i) => ({ v, i })), fit = all.filter(x => this.check(Object.assign({}, x.v.when || {}, { chance: undefined }), slots) && (x.v.when && x.v.when.chance !== undefined ? this.r() <= x.v.when.chance : true)), pool = fit.length ? fit : all, last = this.lastVariant[e.id], cands = pool.length > 1 ? pool.filter(x => x.i !== last) : pool, pick = this.wpick(cands, x => x.v.weight ?? 1);
      if (pick) { this.lastVariant[e.id] = pick.i; fx = fx.concat(pick.v.fx || []); this.note('variant', e.id + '#' + pick.i); }
    }
    this.run(fx, slots);
  }
  runPhase(phase, count = 1) { for (let i = 0; i < count; i++) { const c = this.eligible(phase); if (!c.length) return; const pick = this.wpick(c, x => this.weight(x.e)); if (!pick) return; this.fire(pick.e, pick.slots); } }
  fireById(id) { const e = this.eventById(id); if (!e) return; const slots = this.fillSlots(e.slots) || {}; if (this.check(e.req, slots)) this.fire(e, slots); }
  // called once per game minute by the game
  onMinute(m) {
    const g = this.g, c = g.pack.clock, abs = g.clock.abs, day = g.clock.day, night = g.isNight(), tension = g.tension;
    for (const t of this.timers.filter(t => t.at <= abs)) { this.timers.splice(this.timers.indexOf(t), 1); this.fireById(t.event); }
    const once = (k, fn) => { const key = day + ':' + k; if (!this.phaseDone[key]) { this.phaseDone[key] = true; fn(); } };
    if (m === c.sunrise + 25) once('morning', () => this.runPhase('morning', 1 + (this.r() < 0.5 ? 1 : 0)));
    if (m === c.sunrise + 70) once('arrival', () => { const arrivals = this.eligible('arrival'); if (arrivals.length) { const p = this.wpick(arrivals, x => this.weight(x.e)); if (p) this.fire(p.e, p.slots); } });
    if (m === 11 * 60 || m === 15 * 60) once('day' + m, () => this.runPhase('day', this.r() < 0.7 ? 1 : 0));
    if (m === c.sunset - 70) once('shelter', () => { this.planShelter(); this.runPhase('dusk', this.r() < 0.7 ? 1 : 0); });
    if (night && ((m + 1440 - c.sunset) % 75 === 20) && abs - this.lastNightAt > 40) { if (this.r() < 0.55 + tension * 0.3) { this.lastNightAt = abs; this.runPhase('night', 1 + (tension > 0.6 && this.r() < 0.5 ? 1 : 0)); } }
  }
  // first time in each cave room of this run: maybe something happens there
  onTunnelRoom(room) { this.seenRooms = this.seenRooms || new Set(); if (this.seenRooms.has(room.id)) return; this.seenRooms.add(room.id); if (this.r() < 0.8) this.runPhase('tunnel', 1); }
  // forest encounters: called by the game every few seconds while the player is far from town
  onRoam() { if (this.g.clock.day < 1 || this.r() > 0.35) return; this.runPhase('roam', 1); }

  // ---------------------------------------------------------------- game master additions: validated, whitelisted, data-only
  validateEvent(e) {
    if (!e || typeof e !== 'object' || !PHASES.includes(e.phase) || !Array.isArray(e.fx) || !e.fx.length) return null;
    const out = { id: 'gm_' + String(e.id || 'ev' + this.n++).replace(/[^\w]/g, '').slice(0, 30), phase: e.phase, weight: clampN(e.weight ?? 1, 0.1, 3), once: e.once !== false, req: {}, fx: [] };
    for (const k of REQ_KEYS) if (e.req && e.req[k] !== undefined) { const v = e.req[k]; if (k === 'flags' || k === 'alive' || k === 'dead' || k === 'aliveRef') out.req[k] = (Array.isArray(v) ? v : []).slice(0, 6).map(x => String(x).slice(0, 40)); else if (k === 'rel') out.req.rel = (Array.isArray(v) ? v : []).slice(0, 3).map(r => ({ who: String(r.who).slice(0, 20), key: r.key === 'fear' ? 'fear' : 'trust', op: ['>=', '<=', '>', '<'].includes(r.op) ? r.op : '>=', val: clampN(r.val, -6, 6) })); else if (k === 'hasItem') out.req.hasItem = String(v).slice(0, 40); else if (k === 'playerPlace') out.req.playerPlace = ['inside', 'outside', 'safe'].includes(v) ? v : undefined; else out.req[k] = clampN(v, -2000, 2000); }
    if (e.slots && typeof e.slots === 'object') { out.slots = {}; for (const k of Object.keys(e.slots).slice(0, 3)) { const s = e.slots[k] || {}; if (s.house) out.slots[k] = { house: true, occupied: !!s.occupied, busiest: !!s.busiest }; else out.slots[k] = { npc: true, trait: s.trait ? String(s.trait).slice(0, 20) : undefined, stranger: !!s.stranger, notSame: Array.isArray(s.notSame) ? s.notSame.slice(0, 2) : undefined, inHouse: !!s.inHouse, anywhere: !!s.anywhere }; } }
    for (const o of e.fx.slice(0, 5)) { const f = OP_FIELDS[o && o.op]; if (!f) continue; const c = { op: o.op }; for (const k of f) if (o[k] !== undefined) c[k] = typeof o[k] === 'string' ? o[k].slice(0, 300) : typeof o[k] === 'number' ? clampN(o[k], -2000, 2000) : o[k] === true || o[k] === false ? o[k] : undefined; out.fx.push(c); }
    return out.fx.length ? out : null;
  }
  addEvents(list) { let n = 0; for (const e of (Array.isArray(list) ? list : []).slice(0, 3)) { const v = this.validateEvent(e); if (v && !this.lib().some(x => x.id === v.id)) { this.library.push(v); n++; this.note('library+', v.id + ' (' + v.phase + ')'); } } if (this.library.length > 30) this.library.splice(0, this.library.length - 30); return n; }

  // ---------------------------------------------------------------- summary for the game master + persistence
  summary() { return { seed: this.seed, opening: this.scenario && this.scenario.id, people: this.people.map(p => p.entry.name), recentEvents: this.recent.slice(-8).map(r => r.text), shelterTonight: this.shelter[this.g.clock.day] || null, libraryAdded: this.library.map(e => e.id), pendingTimers: this.timers.map(t => t.event) }; }
  castExtra() { return this.cast.map(c => ({ id: c.id, name: c.name, role: c.role, traits: c.traits })); }
  toJSON() { return { seed: this.seed, n: this.n, cast: this.cast, fired: this.fired, lastFired: this.lastFired, timers: this.timers, library: this.library, relN: this.relN, l2: this.l2, shelter: this.shelter, scenario: this.scenario && this.scenario.id, people: this.people.map(p => ({ ref: p.ref, id: p.entry.id })), follow: this.follow, names: [...this.names], recent: this.recent.slice(-20), phaseDone: this.phaseDone, trust0: this.trust0 }; }
  fromJSON(j) {
    if (!j) return; this.reset(j.seed); this.n = j.n || 0; this.cast = j.cast || []; this.fired = j.fired || {}; this.lastFired = j.lastFired || {}; this.timers = j.timers || []; this.library = j.library || []; this.relN = j.relN || {}; this.l2 = j.l2 || null; this.shelter = j.shelter || {}; this.scenario = SCENARIOS.find(s => s.id === j.scenario) || null;
    this.people = (j.people || []).map(p => ({ ref: p.ref, entry: this.castEntry(p.id) })).filter(p => p.entry); this.follow = j.follow !== false; this.names = new Set(j.names || []); this.recent = j.recent || []; this.phaseDone = j.phaseDone || {}; this.trust0 = j.trust0 || {}; this.rand = rng((this.seed ^ (Object.keys(this.fired).length * 7919)) >>> 0);
  }
}
