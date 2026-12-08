// Gameplay layer: passengers, NPC drivers, car damage/drift/lights/horn/trunk, throwables, traps, crafting, barter, daily chores,
// achievements + run summary, difficulty hooks. game.js calls into `g.play` at a handful of well-marked hooks; everything else lives here.
import * as THREE from 'three';
import { clamp } from './util.js';

const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const KEYS = it => String(it).startsWith('Keys');
export const SEATS = [[0.45, -0.3], [-0.45, 0.8], [0.45, 0.8]];   // local x (right), z (back): front passenger, rear left, rear right
export const MAX_PAX = 3;

// ---- seat API: the characters agent provides window.__seatApi = { seatNpc(vehicle, npc, seatIndex), unseatNpc(npc) }. Until then this shim hides the person.
const shim = {
  seatNpc(v, n, i) { n.seatIndex = i; n.h.group.visible = false; return true; },
  unseatNpc(n) { n.seatIndex = null; n.h.group.visible = n.alive !== false; return true; },
};
const seatApi = () => (typeof window !== 'undefined' && window.__seatApi) || shim;

const VALUE = { Bandages: 3, 'Hot meal': 2.5, Planks: 1.5, 'Fuel can': 3, Batteries: 2, 'Canned food': 2, Sandwich: 1.5, 'Canned soup': 1.6, 'Coffee thermos': 1.2, Rope: 1, Matches: 1, Candle: 0.8, 'Tin can': 0.5, Cloth: 0.8, Stone: 0.2, Bottle: 0.5, String: 0.6, Bell: 2, 'Water bucket': 1.5, Firewood: 1.5, Talisman: 6, 'Old compass': 2, Tripwire: 1.3, 'Bell alarm': 3, Torch: 1.4, 'Old photograph': 0.8, 'Kitchen knife': 1.2 };
const NEVER_TRADE = /^(Keys|Pistol|Rifle|Talisman)/;
const RECIPES = [
  { id: 'torch', name: 'Bright torch', need: { Planks: 1, Cloth: 1 }, give: 'Torch', hint: 'A rag-wrapped plank. Burns bright for a few minutes (use it from the inventory).' },
  { id: 'talisman', name: 'Talisman from stone', need: { Stone: 2, String: 1 }, give: 'Talisman', hint: 'Two stones bound with string. Weak, but they keep them away for a while.' },
  { id: 'planks', name: 'Barricade planks (from village stock)', need: {}, stock: 2, give: 'Planks', count: 2, hint: 'Saw two planks from the village wood pile.' },
  { id: 'bandage', name: 'Bandage from cloth', need: { Cloth: 2 }, give: 'Bandages', hint: 'Clean strips of cloth.' },
  { id: 'tripwire', name: 'Tin-can tripwire', need: { 'Tin can': 2, String: 1 }, give: 'Tripwire', hint: 'Cans on a string. Rattles when something crosses it.' },
  { id: 'bell', name: 'Bell alarm', need: { Bell: 1, String: 1 }, give: 'Bell alarm', hint: 'A bell on a string. Loud. They will come to the sound, too.' },
];
const DIFF = { relaxed: { perception: 0.75, damage: 0.6, loot: 1.4, hunger: 0.7 }, normal: { perception: 1, damage: 1, loot: 1, hunger: 1 }, hard: { perception: 1.2, damage: 1.4, loot: 0.75, hunger: 1.3 }, permadeath: { perception: 1.2, damage: 1.5, loot: 0.7, hunger: 1.3 } };
const ACH = [
  ['night1', 'First night', 'Survive a night.'], ['night3', 'Three nights', 'Survive three nights.'], ['night7', 'A week in town', 'Survive seven nights.'],
  ['bury1', 'Gravedigger', 'Bury someone.'], ['bury3', 'Undertaker', 'Bury three people.'], ['creature', 'Unlikely friend', 'Befriend a creature.'], ['loop', 'Round and round', 'Loop the road.'],
  ['pax1', 'Chauffeur', 'Carry a passenger.'], ['pax3', 'Full car', 'Carry three passengers at once.'], ['rescue', 'Safe home', 'Drive someone outside at dusk to a shelter.'], ['ridden', 'Riding shotgun', 'Be driven by a villager.'],
  ['lure', 'Distraction', 'Lure a creature with a thrown object.'], ['trap', 'Early warning', 'Catch a creature in a trap.'], ['craft1', 'Handy', 'Craft something.'], ['craft5', 'Workshop', 'Craft five different things.'],
  ['trade', 'Fair trade', 'Barter with a villager.'], ['chores3', 'Pulling your weight', 'Finish three chores.'], ['drift', 'Sideways', 'Drift for three seconds.'], ['wreck', 'Total loss', 'Wreck a car.'], ['peace', 'Gentle hands', 'Survive three nights without violence.'],
];

export class Play {
  constructor(g) { this.g = g; this.t = 0; this.reset(); this.build(); }
  reset() {
    this.traps = []; this.thrown = []; this.smoke = []; this.ach = {}; this.stats = { nights: 0, pax: 0, maxPax: 0, crafted: {}, trades: 0, chores: 0, lures: 0, trapHits: 0, drift: 0, rescues: 0, crashes: 0, throws: 0, rides: 0, km: 0 };
    this.lights = 'auto'; this.pending = null; this.chore = null; this.lastChoreDay = 0; this.menuOpen = false; this.scrapT = 0; this.checkT = 0; this.hornCd = 0; this.driftT = 0; this.scav = {};
  }
  // ---------------------------------------------------------------- difficulty
  diffName() { const s = typeof window !== 'undefined' && window.__settings; const d = s && s.difficulty; return DIFF[d] ? d : 'normal'; }
  diff(k) { return DIFF[this.diffName()][k]; }
  hungerMult() { return this.diff('hunger'); }
  loot(item) { const l = this.diff('loot'); if (l < 1 && Math.random() > l) { this.g.say('narrator', 'The shelf is nearly bare. You find nothing worth taking.'); return 0; } this.g.items.push(item); if (l > 1 && Math.random() < l - 1) { this.g.items.push(item); this.g.say('system', '+ ' + item + ' (and a spare)'); } return 1; }
  // ---------------------------------------------------------------- DOM
  build() {
    const root = typeof document !== 'undefined' && document.getElementById('ui'); if (!root) return;
    const mk = (id, css) => { const d = document.createElement('div'); d.id = id; d.hidden = true; d.style.cssText = css; root.appendChild(d); return d; };
    this.hud = mk('playhud', 'position:absolute;left:12px;bottom:92px;font-size:13px;color:#e8e4d8;text-shadow:0 1px 2px #000;pointer-events:none;max-width:260px'); this.hud.hidden = false;
    this.menuEl = mk('playmenu', 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(8,8,10,.94);border:1px solid #666;border-radius:8px;padding:14px;width:min(520px,94vw);max-height:84vh;overflow:auto;font-size:14px;color:#e8e4d8;z-index:40;pointer-events:auto');
  }
  menu(title, rows, foot) {
    const el = this.menuEl; if (!el) return; document.exitPointerLock?.(); el.innerHTML = ''; const h = document.createElement('h3'); h.textContent = title; h.style.margin = '0 0 8px'; el.appendChild(h);
    if (!rows.length) { const d = document.createElement('div'); d.className = 'dim'; d.textContent = 'Nothing here.'; el.appendChild(d); }
    for (const r of rows) { if (r.head) { const d = document.createElement('div'); d.className = 'dim'; d.style.margin = '8px 0 2px'; d.textContent = r.head; el.appendChild(d); continue; } const row = document.createElement('div'); row.className = 'row'; row.style.cssText = 'display:flex;gap:6px;align-items:center;margin:3px 0'; const b = document.createElement('button'); b.textContent = r.label; b.dataset.id = r.id || ''; b.style.cssText = 'flex:1;text-align:left;padding:5px 8px'; if (r.dim) b.style.opacity = 0.5; b.onclick = () => { try { r.fn(); } finally { if (r.keep) r.keep(); else this.closeMenu(); } }; row.appendChild(b); if (r.sub) { const s = document.createElement('span'); s.className = 'dim'; s.textContent = r.sub; row.appendChild(s); } el.appendChild(row); }
    const f = document.createElement('div'); f.className = 'dim'; f.style.marginTop = '8px'; f.textContent = foot || 'P or Esc closes.'; el.appendChild(f); el.hidden = false; this.menuOpen = true;
  }
  closeMenu() { if (this.menuEl && !this.menuEl.hidden) { this.menuEl.hidden = true; this.menuOpen = false; if (this.g.canvas) this.g.canvas.focus(); } this.menuOpen = false; }
  // ---------------------------------------------------------------- keys
  key(e) {
    const g = this.g; if (g.dead || g.talking) return; const c = e.code;
    if (c === 'KeyT') this.throwItem(e.shiftKey); else if (c === 'KeyU') this.horn(g.car, 'player'); else if (c === 'KeyJ') this.toggleLights(); else if (c === 'KeyH' && g.inCar) this.inviteNearby();
    else if (c === 'KeyO') { if (g.inCar && !g.pax) this.dropOff(); else if (!g.inCar) this.placeTrap(); } else if (c === 'KeyP') { if (this.menuOpen) this.closeMenu(); else this.mainMenu(); }
  }
  // H in the car (shout 'Hey!'): wave everybody close by in (up to the free seats); each person decides for themselves (trust, fear, night)
  inviteNearby() {
    const g = this.g; if (!g.inCar || g.pax) return; const v = g.car;
    if (Math.abs(v.v) > 6) { g.say('system', 'Slow down first.'); return; }
    const near = g.npcs.filter(n => n.alive && !n.ride && !n.hostile && !n.afraid && !n.drive && !n.inVan && !n.boarding && n.h.group.visible && Math.hypot(n.x - v.x, n.z - v.z) < 16).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z));
    if (!near.length) { g.say('system', 'Nobody close enough to invite.'); return; }
    let n = 0; for (const o of near) { if (this.freeSeat(v) - n < 0 && n >= MAX_PAX - this.ridersOf(v).length) break; if (this.invite(o)) n++; }
    g.say('system', n ? `${n} coming along. Wait for them to get in.` : 'Nobody wants a ride right now.');
  }
  // one-time hint when you stop next to people
  hintInvite(dt) {
    const g = this.g; if (!g.inCar || g.pax || this.hintN >= 3) return; this.hintCd = (this.hintCd || 0) - dt; if (this.hintCd > 0 || Math.abs(g.car.v) > 1.5) return;
    const n = g.npcs.find(o => o.alive && !o.ride && !o.hostile && !o.afraid && !o.drive && !o.inVan && o.h.group.visible && Math.hypot(o.x - g.car.x, o.z - g.car.z) < 9 && this.freeSeat(g.car) >= 0);
    if (n) { this.hintN = (this.hintN || 0) + 1; this.hintCd = 60; g.say('system', `Press H to invite ${n.name} to ride along.`); }
  }
  mainMenu() {
    const g = this.g, rows = [], P = g.inCar ? g.car : g.player;
    if (g.pax) { rows.push({ label: 'You are a passenger. F to get out when it stops.', fn: () => {} }); this.menu('Actions', rows); return; }
    if (g.inCar) {
      rows.push({ head: 'Passengers' });
      for (const n of g.npcs) if (n.alive && !n.ride && !n.hostile && !n.afraid && !n.drive && !n.inVan && Math.hypot(n.x - P.x, n.z - P.z) < 9) {
        rows.push({ label: `Invite ${n.name} to ride along`, fn: () => this.invite(n) });
        rows.push({ label: `Ask ${n.name} to drive`, fn: () => this.say(n, this.askDrive(n, '')) });
      }
      for (const n of this.ridersOf(g.car)) rows.push({ label: `Let ${n.name} out here`, fn: () => this.unseat(n, { why: 'dropoff' }) });
      if (this.ridersOf(g.car).length) rows.push({ label: 'Drop everybody off (O)', fn: () => this.dropOff() });
      rows.push({ head: 'Car' }); rows.push({ label: `Headlights: ${this.lights} (J)`, fn: () => this.toggleLights() }); rows.push({ label: 'Horn (U)', fn: () => this.horn(g.car, 'player') });
      this.trunkRows(rows, g.car); this.repairRow(rows, g.car);
    } else {
      rows.push({ head: 'Craft' }); for (const r of RECIPES) if (!r.hidden) rows.push(this.recipeRow(r));
      rows.push({ head: 'Gather' }); rows.push({ label: 'Pick up stones and scraps here', fn: () => this.scavenge() });
      const th = ['Bottle', 'Stone'].filter(i => g.items.includes(i)); rows.push({ head: 'Noise and traps' }); rows.push({ label: `Throw ${th[0] || 'something'} (T)${th.length ? '' : ' - nothing to throw'}`, dim: !th.length, fn: () => this.throwItem(false) });
      for (const k of ['Tripwire', 'Bell alarm']) rows.push({ label: `Place ${k} (O)${g.items.includes(k) ? '' : ' - none'}`, dim: !g.items.includes(k), fn: () => this.placeTrap(k) });
      const v = this.nearVehicle(6); if (v) { this.trunkRows(rows, v); this.repairRow(rows, v); }
      const n = this.nearNpc(4); if (n) { rows.push({ head: 'Talk' }); rows.push({ label: `Trade with ${n.name}`, fn: () => this.tradeMenu(n) }); }
      if (this.chore) rows.push({ head: 'Chore' }), rows.push({ label: this.chore.text, fn: () => {}, dim: true });
    }
    this.menu('Actions', rows);
  }
  recipeRow(r) {
    const g = this.g, have = k => g.items.filter(i => i === k).length, ok = Object.entries(r.need).every(([k, n]) => have(k) >= n) && (!r.stock || g.settlement.materials >= r.stock) && (r.id !== 'talisman' || !g.carried);
    const need = Object.entries(r.need).map(([k, n]) => `${n} ${k}`).concat(r.stock ? [`${r.stock} village wood`] : []).join(' + ');
    return { label: r.name, sub: need, dim: !ok, id: 'craft_' + r.id, fn: () => this.craft(r), keep: () => this.mainMenu() };
  }
  // ---------------------------------------------------------------- passengers
  ridersOf(v) { return this.g.npcs.filter(n => n.ride && n.ride.v === v); }
  seatCoord(v, i) { const [lx, lz] = SEATS[i], c = Math.cos(v.a), s = Math.sin(v.a); return [v.x + lx * c + lz * s, v.z - lx * s + lz * c]; }
  freeSeat(v) { const used = new Set(this.ridersOf(v).map(n => n.ride.seat)); for (let i = 0; i < MAX_PAX; i++) if (!used.has(i)) return i; return -1; }
  say(n, text) { if (text) this.g.npcSpeak(n, text); }
  placeName(id) { const p = this.g.world.places[id]; return p && p.name ? (p.name[this.g.lang] || p.name.en) : id; }
  shelterOfNight(n) { const S = this.g.story, d = S.shelter && S.shelter[this.g.clock.day]; return (d && d[n.id]) || n.cast.home; }
  isDusk() { const g = this.g, m = g.clock.min, c = g.pack.clock; return g.isNight() || m > c.sunset - 70; }
  canRide(n, v) {
    const g = this.g; if (!n.alive || n.ride || n.inVan || n.drive) return { ok: false, line: '' };
    if (n.hostile || n.afraid) return { ok: false, line: pick(['Stay away from me.', 'Not with you.']) };
    if (this.freeSeat(v) < 0) return { ok: false, line: 'There is no room left.' };
    const exposed = !g.world.placeAt(n.x, n.z) && this.isDusk(), cr = g.nearestCreature(n.x, n.z, 40); let need = 0.2; if (/suspicious|controlling|hoards/i.test(n.cast.traits || '')) need += 0.8; if (/kind|naive|trusts|gentle/i.test(n.cast.traits || '')) need -= 0.8; if (exposed) need -= 1.5; if (cr && g.isNight()) need -= 3; if (g.flags.rampage) need += 3; if (g.heat >= 3) need += 1;
    if ((n.trust || 0) >= need) return { ok: true, line: exposed ? pick(['Yes! Please. Before they find us.', 'Thank God. Go, go.']) : pick(['Sure. Where are we going?', 'If you do not mind. Thanks.', 'All right. Let me grab my things.']) };
    return { ok: false, line: (n.trust || 0) < need - 2 ? pick(['No. I do not know you.', 'I will walk.']) : pick(['Maybe later. I do not know you well enough yet.', 'I would rather stay here for now.']) };
  }
  invite(n) {
    const g = this.g, v = g.car; if (!n || !v) return false; if (!g.inCar && Math.hypot(v.x - g.player.x, v.z - g.player.z) > 14) { this.say(n, 'Where is your car?'); return false; }
    const d = this.canRide(n, v); this.say(n, d.line); if (!d.ok) return false; n.boarding = { v, until: this.t + 30 }; n.override = null; n.destKey = null; n.rideDest = this.shelterOfNight(n); return true;
  }
  seat(n, v, i) {
    const g = this.g; if (i === undefined || i < 0) i = this.freeSeat(v); if (i < 0) return false; n.ride = { v, seat: i, since: this.t, fear: 0, chat: this.t + 12 + Math.random() * 10, calm: 0 }; n.boarding = null; n.override = null; n.wp = []; n.destKey = null; n.level = 0; seatApi().seatNpc(v, n, i);
    n.wasExposed = !g.world.placeAt(n.x, n.z) && this.isDusk(); this.sync(n); this.stats.pax++; if (v === g.car) { this.stats.maxPax = Math.max(this.stats.maxPax, this.ridersOf(v).length); if (!n.rideDest) n.rideDest = this.shelterOfNight(n); }
    g.dir.note('act', `${n.id} got into ${v.label}`); return true;
  }
  unseat(n, o = {}) {
    const g = this.g, r = n.ride; if (!r) return; const v = r.v; n.ride = null; seatApi().unseatNpc(n); const side = r.seat === 1 ? -2.4 : 2.4;
    const q = g.world.collide(v.x + Math.cos(v.a) * side, v.z - Math.sin(v.a) * side + (r.seat ? 0.8 : 0), 0.35, false, true); n.x = q[0]; n.z = q[1]; n.h.group.visible = n.alive && !g.away; n.wp = []; n.destKey = null; g.placeNpc(n);
    const dest = n.rideDest || this.shelterOfNight(n), dd = g.world.places[dest]; n.override = { place: dest, until: g.clock.abs + 120 }; n.hurry = true;
    if (o.why === 'dropoff' || o.why === 'arrive') {
      const safe = dd && dd.protected && Math.hypot(dd.doorOut[0] - n.x, dd.doorOut[1] - n.z) < 40;
      if (n.wasExposed && safe) { this.stats.rescues++; this.unlock('rescue'); n.trust = Math.min(6, (n.trust || 0) + 1); this.say(n, pick(['You saved my life. I will not forget it.', 'Thank you. Truly.'])); g.dir.note('act', `drove ${n.id} to safety`); }
      else { n.trust = Math.min(6, (n.trust || 0) + 0.2); this.say(n, o.why === 'arrive' ? pick(['This is fine. Thank you for the ride.', 'Here is good. Thanks.']) : pick(['Thanks for the ride.', 'I will walk from here.'])); }
    } else if (o.why === 'panic') { n.trust = (n.trust || 0) - 0.5; this.say(n, 'I am getting out! You drive like a lunatic!'); }
    else if (o.why === 'dead') { n.override = null; }
    n.wasExposed = false; n.rideDest = null; return true;
  }
  dropOff() { const g = this.g, r = this.ridersOf(g.car); if (!r.length) { g.say('system', 'Nobody is riding with you.'); return; } if (Math.abs(g.car.v) > 4) { g.say('system', 'Stop the car first.'); return; } for (const n of r) this.unseat(n, { why: 'dropoff' }); }
  sync(n) {
    const r = n.ride, v = r.v, [x, z] = this.seatCoord(v, r.seat); n.x = x; n.z = z; n.gy = v.g.position.y + 0.35; n.a = v.a; n.level = 0; n.speed = Math.abs(v.v);
    if (seatApi() === shim) { n.h.group.visible = false; n.h.group.position.set(x, n.gy, z); n.h.group.rotation.y = v.a; }
  }
  // passengers react to the drive: speed, creatures, the dusk, small talk, the destination
  rideStep(n, dt) {
    const g = this.g, r = n.ride, v = r.v; if (!n.alive) { r.v && this.unseat(n, { why: 'dead' }); return; } this.sync(n);
    const sp = Math.abs(v.v), night = g.isNight(), cr = g.nearestCreature(n.x, n.z, 45), near = cr && !(cr.down > 0) && !cr.sleeping ? Math.hypot(cr.x - n.x, cr.z - n.z) : 1e9, own = v === g.car, pdrive = own && !g.pax;
    r.calm += dt; r.fear = Math.max(0, r.fear - dt * 0.25); r.chat -= dt; r.cool = Math.max(0, (r.cool || 0) - dt);
    if (pdrive && sp > 17) r.fear += dt * (n.cast.timid ? 1.0 : 0.6) * (sp > 24 ? 1.5 : 1); r.scare = Math.max(0, (r.scare || 0) - dt * 0.3); if (night && near < 18) { r.scare += dt * 0.9; r.seenCr = this.t; }
    if (r.seenCr && this.t - r.seenCr < 14 && near > 45 && sp > 8 && !r.thanked) { r.thanked = true; n.trust = Math.min(6, (n.trust || 0) + 0.4); this.say(n, pick(['You got us out of there. Thank you.', 'That was close. Good driving.'])); }
    if (near > 60) r.thanked = false;
    if (r.cool <= 0) {
      if (r.fear > 1.2 && r.fear < 2.6 && sp > 17) { r.cool = 9; this.say(n, pick(['Slow down!', 'Please, slower!', 'You are going to kill us!'])); n.trust = (n.trust || 0) - 0.15; }
      else if (night && near < 20 && sp > 0) { r.cool = 8; this.say(n, pick(['Creature! Drive!', 'Do not stop! Do not stop!', 'It is right there. Go!'])); }
    }
    if (r.fear >= 2.6 && pdrive) { if (!r.panicAt) { r.panicAt = this.t; this.say(n, 'Stop the car! Let me out!'); } if (sp < 3 || this.t - r.panicAt > 20) { this.unseat(n, { why: 'panic' }); return; } } else r.panicAt = 0;
    if (r.calm > 55 && !r.calmGiven && r.fear < 0.3 && pdrive) { r.calmGiven = true; n.trust = Math.min(6, (n.trust || 0) + 0.15); }
    if (r.chat <= 0 && pdrive) { r.chat = 30 + Math.random() * 40; const pl = g.world.placeAt(g.car.x, g.car.z); this.say(n, night ? pick(['It is dark out here. Keep the lights on.', 'I hate the road at night.']) : g.rain > 0.3 ? 'The rain makes everything look the same.' : sp < 1 ? pick(['Are we waiting for something?', 'Fine by me. I could use the rest.']) : pick(['Nice car. Keeps the wind out.', 'I have not been out this way since the road closed.', 'You know where you are going, right?', 'The trees all look the same out here.'])); }
    if (own && !g.inCar) { r.alone = (r.alone || 0) + dt; if (r.alone > 25) { this.unseat(n, { why: 'dropoff' }); return; } } else r.alone = 0;
    // arrived? (stopped near where they wanted to go)
    const dest = n.rideDest && g.world.places[n.rideDest]; if (pdrive && dest && dest.doorOut && sp < 1.5 && Math.hypot(dest.doorOut[0] - v.x, dest.doorOut[1] - v.z) < 22) { r.arrive = (r.arrive || 0) + dt; if (r.arrive > 2.5) { this.say(n, `This is ${this.placeName(n.rideDest)}. I will get out here.`); this.unseat(n, { why: 'arrive' }); } } else r.arrive = 0;
  }
  // a dusk call: people in the car are outside the shelter plan
  duskCar(m) {
    const g = this.g, c = g.pack.clock;
    for (const n of g.npcs) { if (!n.ride) continue; if (m === c.sunset - 60) this.say(n, `It is getting late. We should get to ${this.placeName(this.shelterOfNight(n))}.`);
      if (m === c.sunset - 15 && !g.world.placeAt(n.x, n.z)) { n.trust = (n.trust || 0) - 0.4; this.say(n, 'Please. We cannot be out here when it gets dark.'); }
      if (m === c.sunset) { n.rideExposed = true; n.wasExposed = true; if (!g.world.placeAt(n.x, n.z)) { n.trust = (n.trust || 0) - 0.4; g.say('narrator', `${n.name} is still in your car as the sun goes. Their bed in the shelter plan stays empty tonight.`); g.dir.note('act', `${n.id} was in the car at nightfall`); } } }
  }
  // the player switched cars or the world is reset
  carSwitch(old) { for (const n of this.ridersOf(old)) this.unseat(n, { why: 'dropoff' }); }
  onExit() { const g = this.g; for (const n of this.ridersOf(g.car)) this.unseat(n, { why: 'dropoff' }); }
  releaseNpcRides() { const g = this.g; for (const n of g.npcs) if (n.ride && n.ride.v !== g.car) this.unseat(n, {}); }
  onKill(n) { if (n.ride) this.unseat(n, { why: 'dead' }); }
  // NPCs that want a lift ask when you stop with room in the car
  askLoop(dt) {
    const g = this.g; this.askT = (this.askT || 0) - dt; if (this.askT > 0) return; this.askT = 3; if (this.pending && (this.t > this.pending.until || !this.pending.n.alive)) this.pending = null;
    if (this.pending || !g.inCar || g.pax || Math.abs(g.car.v) > 2 || this.freeSeat(g.car) < 0 || g.state !== 'play') return;
    for (const n of g.npcs) { if (!n.alive || n.ride || n.hostile || n.afraid || n.drive || n.inVan || n.boarding || (n.rideCd || 0) > this.t || Math.hypot(n.x - g.car.x, n.z - g.car.z) > 14 || g.world.placeAt(n.x, n.z) && !this.isDusk()) continue;
      const home = n.cast.home, dest = this.shelterOfNight(n), dd = g.world.places[dest], far = dd && dd.doorOut && Math.hypot(dd.doorOut[0] - n.x, dd.doorOut[1] - n.z) > 90; if (!(far && (this.isDusk() || Math.random() < 0.35))) { n.rideCd = this.t + 60; continue; }
      if (!this.canRide(n, g.car).ok) { n.rideCd = this.t + 90; continue; } n.rideCd = this.t + 120; this.pending = { n, dest, until: this.t + 28 }; n.rideDest = dest; this.say(n, this.isDusk() ? `Can I ride with you? I need to be at ${this.placeName(dest)} before dark.` : `Are you heading toward ${this.placeName(dest)}? Mind if I ride along?`); break; }
  }
  acceptAsk() { const p = this.pending; this.pending = null; if (!p || !p.n.alive) return; p.n.boarding = { v: this.g.car, until: this.t + 30 }; p.n.override = null; p.n.destKey = null; this.say(p.n, 'Thanks!'); }
  boardLoop(n) {
    const g = this.g, b = n.boarding; if (!n.alive || this.t > b.until) { n.boarding = null; return; } if (Math.abs(b.v.v) > 3) { this.say(n, 'Wait for me!'); n.boarding = null; return; }
    const d = Math.hypot(b.v.x - n.x, b.v.z - n.z); n.override = { pos: [b.v.x + Math.cos(b.v.a) * 2.4, b.v.z - Math.sin(b.v.a) * 2.4], until: g.clock.abs + 3 }; n.destKey = null; if (d < 3.6) this.seat(n, b.v);
  }
  // ---------------------------------------------------------------- NPC drivers and the player as passenger
  keysFor(n, v) { return (n.items || []).includes('Keys: ' + v.label); }
  startDrive(n, v, dest, why, extra) {
    const g = this.g; if (!n.alive || n.drive || v.driver || n.hostile || n.ride || n.inVan || (v === g.car && !(extra && extra.pax))) return false;
    n.drive = Object.assign({ v, dest, phase: 'walk', why }, extra || {}); v.driver = n; n.override = null; n.destKey = null; n.driveCd = this.t + 120; return true;
  }
  placeFromText(t) {
    const W = this.g.world; t = String(t || '').toLowerCase(); let best = null, bl = 0;
    for (const id in W.places) { const p = W.places[id]; if (!p.doorOut) continue; const names = [id, p.name && p.name.en, p.name && p.name.nl].filter(Boolean).map(s => String(s).toLowerCase()); for (const nm of names) if (nm.length > 2 && t.includes(nm) && nm.length > bl) { bl = nm.length; best = p; } }
    if (!best) { if (/\b(home|house)\b/.test(t)) return 'home'; if (/\b(shelter|safe)\b/.test(t)) return 'safe'; } return best;
  }
  askDrive(n, text) {
    const g = this.g, P = g.inCar ? g.car : g.player;
    if (n.hostile || n.afraid) return pick(['Stay away from me.']); if ((n.trust || 0) < 0.8) return pick(['I do not know you well enough to let you in my car. Or to drive yours.', 'Not yet. Earn it first.']);
    let v = null, own = false; if (/\b(my|your|the)\s+car\b|you drive|drive my/.test(String(text).toLowerCase()) || !this.keyVehicle(n)) { if (Math.hypot(g.car.x - P.x, g.car.z - P.z) < 12 && !g.car.broken) { v = g.car; own = true; } } if (!v) v = this.keyVehicle(n);
    if (!v) return 'I have no car, and yours is too far away.'; if (v.driver) return 'It is already being driven.'; if (v.fuel <= 0.02) return 'There is no fuel in it.'; if (v.broken) return 'It will not start.';
    let dest = this.placeFromText(text); const night = this.isDusk(); const home = g.world.places[this.shelterOfNight(n)];
    if (dest === 'home' || dest === 'safe' || (!dest && night)) dest = g.world.places[this.shelterOfNight(n)]; else if (!dest || typeof dest === 'string') dest = g.world.places[g.navTarget] || g.world.places.sheriff;
    if (!dest || !dest.doorOut) return 'I do not know where that is.';
    if (Math.hypot(dest.doorOut[0] - v.x, dest.doorOut[1] - v.z) < 40) return 'It is right there. Just walk.';
    if (!this.startDrive(n, v, [dest.doorOut[0], dest.doorOut[1]], 'player', { pax: true, own, waitT: 0 })) return 'Not now.'; this.stats.rides++;
    return `All right. Get in, I will take you to ${this.placeName(dest.id)}.`;
  }
  keyVehicle(n) { const g = this.g; return g.vehicles.find(c => !c.driver && !c.broken && this.keysFor(n, c) && Math.hypot(c.x - n.x, c.z - n.z) < 90) || null; }
  // called by npcDriveStep when the driver reaches the vehicle: wait for the player if they asked for a ride
  beforeDrive(n, D, dt) {
    const g = this.g; if (!D.pax) return true; const P = g.inCar && g.car === D.v ? g.car : g.player, near = g.inCar && g.car === D.v || Math.hypot(P.x - D.v.x, P.z - D.v.z) < 8;
    if (near) { this.boardPlayer(n, D); return true; }
    D.waitT = (D.waitT || 0) + dt; if (!D.warned && D.waitT > 8) { D.warned = true; this.say(n, 'Get in, or I leave without you.'); }
    if (D.waitT > 25) { this.say(n, 'Never mind then.'); n.drive = null; D.v.driver = null; return false; } n.a += angDiff(n.a, Math.atan2(-(P.x - n.x), -(P.z - n.z))) * Math.min(1, dt * 4); n.h.pose(n.t, 0); return false;
  }
  boardPlayer(n, D) {
    const g = this.g, v = D.v, old = g.car; if (g.pax) return; let swapped = false;
    if (v !== old) { this.carSwitch(old); old.v = 0; g.vehicles = g.vehicles.filter(o => o !== v); g.vehicles.push(old); g.car = v; swapped = true; } else for (const r of this.ridersOf(v)) { /* keep passengers */ }
    g.pax = { driver: n, v, old, swapped, own: !!D.own }; g.inCar = true; g.player.h.group.visible = false; g.camYaw = v.a; this.stats.rides++; this.say(n, 'Buckle up.'); g.say('system', `${n.name} drives. Look around with the mouse. F to get out when it stops.`);
  }
  exitPax() {
    const g = this.g, p = g.pax; if (!p) return false; const v = p.v; if (Math.abs(v.v) > 4) { g.say('system', 'Wait until it slows down.'); return true; }
    const side = 2.4, q = g.world.collide(v.x + Math.cos(v.a) * side, v.z - Math.sin(v.a) * side, 0.4); g.player.x = q[0]; g.player.z = q[1]; g.player.a = v.a; g.inCar = false; g.player.h.group.visible = true; v.v = 0;
    if (p.swapped) { g.vehicles = g.vehicles.filter(o => o !== p.old); g.vehicles.push(v); g.car = p.old; } g.pax = null; return true;
  }
  // the NPC driver took the route to its end: hand control back where it is yours to drive
  afterDrive(n, D) {
    const g = this.g, v = D.v; for (const r of this.ridersOf(v)) { if (r === n) continue; this.say(r, 'Thanks for the lift.'); r.rideDest = r.rideDest || this.shelterOfNight(r); this.unseat(r, { why: 'arrive' }); }
    if (g.pax && g.pax.v === v) { this.unlock('ridden'); this.say(n, 'We are here.'); if (g.pax.own || g.hasKey(v)) g.pax = null; else g.say('system', 'Press F to get out.'); if (n.trust !== undefined) n.trust = Math.min(6, (n.trust || 0) + 0.3); }
    if (D.why === 'pickup' && D.pickupN) { const b = D.pickupN; if (b.ride) this.unseat(b, { why: 'arrive' }); }
  }
  driveStep(n, D, dt) {
    const g = this.g, v = D.v, W = g.world; let w = D.route[D.ri];
    if (!w) {
      if (D.pickupN && !D.picked) { v.v = Math.max(0, v.v - 14 * dt); const b = D.pickupN; if (!b.alive || b.ride) { D.picked = true; } else { D.stopT = (D.stopT || 0) + dt; b.override = { pos: [v.x, v.z], until: g.clock.abs + 3 }; b.destKey = null; if (Math.hypot(b.x - v.x, b.z - v.z) < 4 || D.stopT > 20) { if (D.stopT <= 20 && this.seat(b, v)) { this.say(b, 'Thank you!'); D.picked = true; D.route = g.driveRoute(v, D.dest2); D.ri = 0; D.why = 'pickup'; } else D.picked = true; } } this.moveVehicle(v, dt); return true; }
      D.phase = 'exit'; return true;
    }
    const prev = D.ri > 0 ? D.route[D.ri - 1] : [v.x, v.z], last = D.ri >= D.route.length - 1; let fx = w[0] - prev[0], fz = w[1] - prev[1]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const tx = w[0] + (last ? 0 : -fz * 1.7), tz = w[1] + (last ? 0 : fx * 1.7), dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
    if (Math.hypot(w[0] - v.x, w[1] - v.z) < 3.5 || (d < 2.5)) { D.ri++; return true; }
    const err = angDiff(v.a, Math.atan2(-dx, -dz)); v.a += err * Math.min(1, dt * 2.4);
    let tv = clamp(10.5 - Math.abs(err) * 7, 3, 10.5); if (D.ri >= D.route.length - 3) tv = Math.min(tv, 4); if (D.why === 'flee') tv = Math.min(tv + 3, 14);
    // look ahead: the player, creatures, other cars, people
    const c = Math.cos(v.a), s = Math.sin(v.a), ff = [-s, -c], P = g.inCar ? g.car : g.player; let gap = 1e9, who = null; D.ignore = Math.max(0, (D.ignore || 0) - dt);
    const look = (o, w2 = 2.6) => { if (!o || o === v || D.ignore > 0) return; const rx = o.x - v.x, rz = o.z - v.z, al = rx * ff[0] + rz * ff[1], lat = rx * c - rz * s; if (al > 0 && al < 24 && Math.abs(lat) < w2 + (al > 8 ? 0.5 : 0) && al - 2.6 < gap) { gap = al - 2.6; who = o; } };
    if (!(g.pax && g.pax.v === v)) look(P, 2.8); for (const cr of g.creatures) if (!(cr.down > 0) && !cr.sleeping) look(cr, 3.4); for (const o of g.vehicles) look(o, 2.4); if (g.car !== v) look(g.car, 2.6); for (const o of g.npcs) if (o !== n && o.alive && !o.ride && o.h.group.visible && !o.drive) look(o, 2.2);
    if (who) { tv = Math.min(tv, Math.max(0, gap * 0.75)); D.blockT = (D.blockT || 0) + dt; if (D.blockT > 1.6 && !(D.honkT > this.t)) { D.honkT = this.t + 3.5; this.horn(v, 'npc'); } if (D.blockT > 14) { D.ignore = 3; D.blockT = 0; } } else D.blockT = Math.max(0, (D.blockT || 0) - dt);
    v.v += (tv - v.v) * Math.min(1, dt * (tv < v.v ? 2.8 : 1.4)); if (v.v < 0) v.v = 0; if (who && gap < 1.5) v.v = Math.max(0, v.v - 16 * dt); v.fuel = Math.max(0, v.fuel - Math.abs(v.v) * dt * 0.000011);
    this.moveVehicle(v, dt); return true;
  }
  moveVehicle(v, dt) { const W = this.g.world; v.x += -Math.sin(v.a) * v.v * dt; v.z += -Math.cos(v.a) * v.v * dt; v.g.position.set(v.x, W.heightAt(v.x, v.z), v.z); v.g.rotation.order = 'YXZ'; v.g.rotation.y = v.a; for (const wh of v.g.userData.wheels || []) wh.rotation.x -= v.v * dt * 2.6; }
  // reasons for villagers to drive: errands, flee the night, go to work, pick up someone stranded at dusk
  driveReasons(m) {
    const g = this.g, c = g.pack.clock, W = g.world, abs = g.clock.abs; if (g.away || g.state !== 'play') return; const free = g.npcs.filter(n => n.alive && !n.drive && !n.ride && !n.hostile && !n.afraid && !n.inVan && (n.driveCd || 0) < this.t && n.h.group.visible && this.keyVehicleAny(n));
    if (!free.length) return;
    const day = !g.isNight() && m < c.sunset - 70;
    if (day && m % 40 === 11) { const n = pick(free); if (Math.random() < 0.45 && g.talking !== n) { const v = this.keyVehicleAny(n), cand = Object.values(W.places).filter(p => p.doorOut && Math.hypot(p.doorOut[0] - n.x, p.doorOut[1] - n.z) > 90 && Math.hypot(p.doorOut[0] - n.x, p.doorOut[1] - n.z) < 600 && !p.hidden && p.size), p = cand.length && pick(cand); if (p && this.startDrive(n, v, [p.doorOut[0], p.doorOut[1]], 'errand')) this.nearSay(n, pick([`I need something from ${p.name.en}. Back soon.`, `Errand to ${p.name.en}. I am taking the car.`])); } }
    if (day) for (const n of free) { const j = n.job; if (j && n.override && n.override.pos && Math.hypot(j.x - n.x, j.z - n.z) > 120 && Math.random() < 0.3) { const v = this.keyVehicleAny(n); if (v && this.startDrive(n, v, [j.x, j.z], 'work')) this.nearSay(n, 'Too far to walk. I will drive out to the job.'); } }
    if (m >= c.sunset - 55 && m < c.sunset - 15 && m % 7 === 3) for (const a of free) { const b = g.npcs.find(o => o !== a && o.alive && !o.ride && !o.drive && !o.hostile && !o.inVan && o.h.group.visible && !W.placeAt(o.x, o.z) && (o.trust || 0) > -2 && Math.hypot(o.x - a.x, o.z - a.z) < 260 && (() => { const hp = W.places[this.shelterOfNight(o)]; return hp && hp.doorOut && Math.hypot(hp.doorOut[0] - o.x, hp.doorOut[1] - o.z) > 130; })()); if (b) { const v = this.keyVehicleAny(a), hp = W.places[this.shelterOfNight(b)]; if (this.startDrive(a, v, [b.x, b.z], 'pickup', { pickupN: b, dest2: [hp.doorOut[0], hp.doorOut[1]] })) { this.nearSay(a, `${b.name} is still out there. I am going to get them.`); a.driveCd = this.t + 400; break; } } }
  }
  keyVehicleAny(n) { return this.keyVehicle(n); }
  nearSay(n, t) { const g = this.g; if (Math.hypot(n.x - g.player.x, n.z - g.player.z) < 60) g.npcSpeak(n, t); else g.dir.note('act', `${n.id}: ${t}`); }
  // creatures near a villager with a car: flee by car at night
  fleeByCar(dt) {
    const g = this.g; this.fleeT = (this.fleeT || 0) - dt; if (this.fleeT > 0 || !g.isNight() || g.away) return; this.fleeT = 1.5;
    for (const n of g.npcs) { if (!n.alive || n.drive || n.ride || n.hostile || n.inVan || g.world.placeAt(n.x, n.z) || (n.driveCd || 0) > this.t) continue; const cr = g.nearestCreature(n.x, n.z, 40); if (!cr || cr.down > 0 || cr.sleeping || Math.hypot(cr.x - n.x, cr.z - n.z) < 7) continue; const v = this.keyVehicle(n); if (!v || Math.hypot(v.x - n.x, v.z - n.z) > 20) continue;
      let best = null, bd = 1e9; for (const id in g.world.places) { const p = g.world.places[id]; if (!p.size || !p.protected || !p.talisman || p.talisman.taken || p.talisman.hp <= 15) continue; const d = Math.hypot(p.doorOut[0] - n.x, p.doorOut[1] - n.z); if (d > 60 && d < bd) { bd = d; best = p; } }
      if (best && this.startDrive(n, v, [best.doorOut[0], best.doorOut[1]], 'flee')) { this.nearSay(n, 'Get away from there! I am taking the car!'); break; } }
  }
  // ---------------------------------------------------------------- car: crash, drift, lights, horn, smoke, trunk, repair
  carHp(v) { if (v.hp === undefined) v.hp = 100; return v.hp; }
  crash(c, sp) {
    const g = this.g; if (sp < 4 || (c.crashCd || 0) > this.t) return; c.crashCd = this.t + 0.6; this.stats.crashes++; const dmg = Math.min(60, (sp - 3) * 1.7 * this.diff('damage')); this.carHp(c); c.hp = Math.max(0, c.hp - dmg);
    if (sp > 8) g.hurtT = Math.max(g.hurtT || 0, 0.15);
    for (const n of this.ridersOf(c)) { n.ride.fear += 1.4; if (sp > 6) n.trust = (n.trust || 0) - 0.3; if (sp > 12) { n.hp -= (sp - 10) * 1.6; this.say(n, 'Ow! Watch it!'); if (n.hp <= 0) { g.killNpc(n, false); } } else this.say(n, pick(['Careful!', 'Hey!'])); }
    if (c.hp < 35 && !c.warned35) { c.warned35 = true; g.say('narrator', 'Steam hisses from under the hood.'); }
    if (c.hp <= 0 && !c.broken) { c.broken = true; c.v *= 0.4; g.say('narrator', 'The engine coughs and dies. The car is wrecked until somebody fixes it.'); this.unlock('wreck'); }
  }
  repair(v, amount, how) { this.carHp(v); v.hp = Math.min(100, v.hp + amount); if (v.hp > 20) v.broken = false; if (v.hp > 40) v.warned35 = false; this.g.say('system', `${how} The car is at ${Math.round(v.hp)}%.`); }
  repairRow(rows, v) {
    const g = this.g; if (this.carHp(v) >= 99) return; const ok = g.items.filter(i => i === 'Planks').length >= 1 && g.items.includes('Tin can') || g.items.filter(i => i === 'Planks').length >= 2;
    rows.push({ label: `Patch up ${v.label} (${Math.round(v.hp)}%)`, sub: '2 Planks, or Planks + Tin can', dim: !ok, fn: () => { if (!ok) return; const rm = k => g.items.splice(g.items.indexOf(k), 1); rm('Planks'); if (g.items.includes('Tin can')) rm('Tin can'); else rm('Planks'); this.repair(v, 40, 'You hammer the dents out.'); } });
  }
  handbrake(c, steer, dt) {
    const g = this.g, k = g.keys; if (!g.inCar || g.pax) return false; const sp = Math.abs(c.v);
    if (k.Space && sp > 9 && steer) { c.drift = Math.min(1, (c.drift || 0) + dt * 4); c.v -= Math.sign(c.v) * Math.min(sp, 7 * dt); this.driftT += dt; this.stats.drift += dt; if (this.stats.drift > 3) this.unlock('drift'); this.puff(c, 0x9a9a98, 0.5); return true; }
    c.drift = Math.max(0, (c.drift || 0) - dt * 3); return false;
  }
  toggleLights() { const g = this.g; this.lights = this.lights === 'auto' ? 'on' : this.lights === 'on' ? 'off' : 'auto'; g.say('system', `Headlights: ${this.lights}.`); }
  horn(v, who) {
    const g = this.g; if (!v || this.hornCd > this.t) return; this.hornCd = this.t + 0.5; const A = typeof window !== 'undefined' && window.__audio; if (A && A.horn) A.horn(); else if (!(typeof window !== 'undefined' && window.__audioHorn)) this.beep();
    g.makeNoise(v.x, v.z, who === 'player' ? 42 : 30); g.dir.note('act', `${who} honked`); for (const n of g.npcs) if (n.alive && !n.ride && !n.drive && Math.hypot(n.x - v.x, n.z - v.z) < 14 && n.say <= 0 && Math.random() < 0.25) n.a = Math.atan2(-(v.x - n.x), -(v.z - n.z));
  }
  beep() { try { const AC = window.AudioContext || window.webkitAudioContext; this.ac = this.ac || new AC(); const ctx = this.ac; for (const f of [349, 440]) { const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = 'square'; o.frequency.value = f; gn.gain.value = 0.05; gn.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 0.45); o.connect(gn); gn.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.45); } } catch { /* no audio */ } }
  puff(c, color, a) {
    const g = this.g; if (this.smoke.length > 30 || Math.random() > 0.35) return; const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: a, depthWrite: false })), bx = -Math.sin(c.a), bz = -Math.cos(c.a), back = color === 0x9a9a98 ? -1.5 : 1.7;
    m.position.set(c.x + bx * back + (Math.random() - 0.5) * 0.8, (c.g.position.y || 0) + 0.8, c.z + bz * back + (Math.random() - 0.5) * 0.8); g.scene.add(m); this.smoke.push({ m, life: 1.4, a });
  }
  smokeStep(dt) {
    const g = this.g, c = g.car; for (const s of this.smoke) { s.life -= dt; s.m.position.y += dt * 1.1; s.m.scale.multiplyScalar(1 + dt * 1.2); s.m.material.opacity = Math.max(0, s.a * s.life / 1.4); } this.smoke = this.smoke.filter(s => { if (s.life > 0) return true; g.scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); return false; });
    for (const v of [c, ...g.vehicles]) { if (v.hp !== undefined && v.hp < 35 && Math.abs(v.x - g.camera.position.x) < 90 && Math.abs(v.z - g.camera.position.z) < 90) this.puff(v, v.broken ? 0x1c1c1c : 0x777777, 0.55); }
  }
  trunkRows(rows, v) {
    const g = this.g; v.trunk = v.trunk || []; rows.push({ head: `Trunk of ${v.label} (${v.trunk.length}/12)` });
    const uniq = a => [...new Set(a)]; for (const it of uniq(g.items.filter(i => !KEYS(i) && i !== 'Talisman'))) rows.push({ label: `Store ${it}`, dim: v.trunk.length >= 12, fn: () => { if (v.trunk.length >= 12) return; const i = g.items.indexOf(it); if (i >= 0) { g.items.splice(i, 1); v.trunk.push(it); } }, keep: () => this.mainMenu() });
    for (const it of uniq(v.trunk)) rows.push({ label: `Take ${it}`, fn: () => { const i = v.trunk.indexOf(it); if (i >= 0) { v.trunk.splice(i, 1); g.items.push(it); } }, keep: () => this.mainMenu() });
  }
  nearVehicle(r) { const g = this.g; let b = null, bd = r; for (const v of [g.car, ...g.vehicles]) { const d = Math.hypot(v.x - g.player.x, v.z - g.player.z); if (d < bd && (v === g.car || g.hasKey(v))) { bd = d; b = v; } } return b; }
  nearNpc(r) { const g = this.g; let b = null, bd = r; for (const n of g.npcs) if (n.alive && !n.ride && !n.hostile && !n.afraid) { const d = Math.hypot(n.x - g.player.x, n.z - g.player.z); if (d < bd) { bd = d; b = n; } } return b; }
  // ---------------------------------------------------------------- throwables and noise
  throwItem(far) {
    const g = this.g; if (g.state !== 'play' || g.inCar || g.talking || this.menuOpen) return false; const kind = ['Bottle', 'Stone'].find(i => g.items.includes(i)); if (!kind) { g.say('system', 'You have nothing to throw. P > pick up stones.'); return false; }
    g.items.splice(g.items.indexOf(kind), 1); const P = g.player, yaw = g.camYaw, R = far ? 26 : 16, fx = -Math.sin(yaw), fz = -Math.cos(yaw), tx = P.x + fx * R, tz = P.z + fz * R, m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'Bottle' ? 0.1 : 0.12, 6, 5), new THREE.MeshLambertMaterial({ color: kind === 'Bottle' ? 0x4f8a5a : 0x77746c })); m.position.set(P.x, 1.5, P.z); g.scene.add(m);
    this.thrown.push({ m, kind, x0: P.x, z0: P.z, x1: tx, z1: tz, t: 0, T: 0.35 + R / 40 }); this.stats.throws++; P.h.parts.armR.rotation.x = -2.2; g.audio.thump(0.15, 260); g.dir.note('act', 'threw a ' + kind.toLowerCase()); return true;
  }
  thrownStep(dt) {
    const g = this.g; for (const o of this.thrown) { o.t += dt; const k = Math.min(1, o.t / o.T), x = o.x0 + (o.x1 - o.x0) * k, z = o.z0 + (o.z1 - o.z0) * k, y = g.world.heightAt(x, z) + 0.2 + Math.sin(k * Math.PI) * 4 + (1 - k) * 1.3; o.m.position.set(x, y, z); if (k >= 1 && !o.done) { o.done = true; this.impact(o); } }
    this.thrown = this.thrown.filter(o => { if (!o.done) return true; g.scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); return false; });
  }
  impact(o) {
    const g = this.g, bottle = o.kind === 'Bottle', r = bottle ? 40 : 26; g.makeNoise(o.x1, o.z1, r); if (bottle) g.audio.noiseBurst(0.25, 2400, 0.3); else g.audio.thump(0.3, 200);
    for (const n of g.npcs) if (n.alive && !n.ride && Math.hypot(n.x - o.x1, n.z - o.z1) < 18 && !n.hostile && n.say <= 0) { n.a = Math.atan2(-(o.x1 - n.x), -(o.z1 - n.z)); if (Math.random() < 0.3) g.npcSpeak(n, bottle ? 'What was that?' : 'Who is throwing things?'); }
    for (const c of g.creatures) if (!(c.down > 0) && c.alertPos && Math.hypot(c.alertPos[0] - o.x1, c.alertPos[1] - o.z1) < 3 && Math.hypot(c.x - o.x1, c.z - o.z1) < r) { this.stats.lures++; this.unlock('lure'); g.dir.note('act', 'a creature went to investigate a thrown ' + o.kind.toLowerCase()); break; }
  }
  // ---------------------------------------------------------------- traps and alarms
  placeTrap(kind) {
    const g = this.g; if (g.state !== 'play' || g.inCar || g.talking) return false; kind = kind || (g.items.includes('Tripwire') ? 'Tripwire' : g.items.includes('Bell alarm') ? 'Bell alarm' : null); if (!kind || !g.items.includes(kind)) { g.say('system', 'You have no trap to place. P > craft a tripwire or a bell alarm.'); return false; }
    const P = g.player; let x = P.x - Math.sin(P.a) * 1.2, z = P.z - Math.cos(P.a) * 1.2, at = null, bd = 4.2; for (const id in g.world.places) { const p = g.world.places[id]; if (p.door) { const d = Math.hypot(p.door.wx - P.x, p.door.wz - P.z); if (d < bd) { bd = d; at = p; } } }
    if (at) { const dx = at.doorOut[0] - at.door.wx, dz = at.doorOut[1] - at.door.wz, L = Math.hypot(dx, dz) || 1; x = at.door.wx + dx / L * 1.5; z = at.door.wz + dz / L * 1.5; }
    g.items.splice(g.items.indexOf(kind), 1); this.addTrap(kind === 'Bell alarm' ? 'bell' : 'wire', x, z, at && at.id); g.say('narrator', at ? `You rig the ${kind.toLowerCase()} across the approach to ${at.name.en}.` : `You set the ${kind.toLowerCase()} on the ground.`); g.dir.note('act', `placed a ${kind}`); return true;
  }
  addTrap(kind, x, z, place) {
    const g = this.g, grp = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0x8a8a84 }); const line = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0xc8c0a0 })); line.position.y = 0.3; grp.add(line);
    for (const s of [-1.2, 1.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), mat); p.position.set(s, 0.2, 0); grp.add(p); }
    const obj = new THREE.Mesh(kind === 'bell' ? new THREE.ConeGeometry(0.12, 0.2, 8) : new THREE.CylinderGeometry(0.05, 0.05, 0.1, 8), new THREE.MeshLambertMaterial({ color: kind === 'bell' ? 0xc9a33a : 0xb9b9b0 })); obj.position.set(0, 0.2, 0); grp.add(obj);
    grp.position.set(x, g.world.heightAt(x, z), z); grp.rotation.y = place ? Math.atan2(g.world.places[place].doorOut[0] - g.world.places[place].door.wx, g.world.places[place].doorOut[1] - g.world.places[place].door.wz) + Math.PI / 2 : g.player.a + Math.PI / 2; g.scene.add(grp); const t = { kind, x, z, g: grp, cd: 0, place: place || null, born: this.t }; this.traps.push(t); return t;
  }
  trapStep(dt) {
    const g = this.g; for (const t of this.traps) { if (t.cd > 0) { t.cd -= dt; continue; } if (g.away) continue;
      for (const c of g.creatures) { if (c.down > 0 || c.sleeping || Math.hypot(c.x - t.x, c.z - t.z) > 1.4) continue; this.trigger(t, c); break; } }
    this.traps = this.traps.filter(t => { if (!t.gone) return true; g.scene.remove(t.g); return false; });
  }
  trigger(t, c) {
    const g = this.g; t.cd = 14; this.stats.trapHits++; this.unlock('trap'); const near = Math.hypot(t.x - g.player.x, t.z - g.player.z); g.makeNoise(t.x, t.z, t.kind === 'bell' ? 46 : 30); if (t.kind === 'bell') g.audio.bell(); else g.audio.noiseBurst(0.35, 1900, 0.3);
    const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(Math.atan2(t.x - g.player.x, -(t.z - g.player.z)) / (Math.PI / 4)) % 8) + 8) % 8], where = t.place ? g.world.places[t.place].name.en : `the ${dir}`;
    if (near < (t.kind === 'bell' ? 170 : 90)) g.say('narrator', t.kind === 'bell' ? `A bell rings out at ${where}. Something is there.` : `Tin cans clatter at ${where}. Something crossed the wire.`);
    if (t.place) { const occ = g.story.occupants(g.world.places[t.place]); if (occ.length) { const o = occ[0]; if (o.say <= 0) g.npcSpeak(o, 'Something tripped the alarm. Quiet. Nobody open the door.'); } }
    g.dir.note('creature', `a ${t.kind} alarm went off`); if (t.kind === 'wire' && Math.random() < 0.5) t.gone = true;
  }
  // ---------------------------------------------------------------- crafting and scavenging
  craft(r) {
    const g = this.g, have = k => g.items.filter(i => i === k).length; if (!Object.entries(r.need).every(([k, n]) => have(k) >= n) || (r.stock && g.settlement.materials < r.stock)) { g.say('system', 'You lack the materials.'); return false; } if (r.id === 'talisman' && g.carried) { g.say('system', 'You already carry a talisman.'); return false; }
    for (const [k, n] of Object.entries(r.need)) for (let i = 0; i < n; i++) g.items.splice(g.items.indexOf(k), 1); if (r.stock) g.settlement.materials -= r.stock;
    if (r.id === 'talisman') { g.carried = { hp: 38 }; g.items.push('Talisman'); g.say('narrator', 'You bind the stones with string. It is crude, but the stone feels cold in a way that is not natural.'); } else { for (let i = 0; i < (r.count || 1); i++) g.items.push(r.give); g.say('narrator', `You make: ${r.give}${r.count > 1 ? ' x' + r.count : ''}.`); }
    this.stats.crafted[r.id] = (this.stats.crafted[r.id] || 0) + 1; this.unlock('craft1'); if (Object.keys(this.stats.crafted).length >= 5) this.unlock('craft5'); g.dir.note('act', 'crafted ' + r.give); return true;
  }
  useCraft(name) { const g = this.g; if (name === 'Torch') { const i = g.items.indexOf('Torch'); if (i >= 0) { g.items.splice(i, 1); g.torchBoost = g.time + 240; g.say('narrator', 'The torch flares. The light carries further for a while.'); return true; } } return false; }
  scavenge() {
    const g = this.g; if (g.inCar || g.underground) return; const P = g.player; let near = null, bd = 22; for (const id in g.world.places) { const p = g.world.places[id]; if (!p.at) continue; const d = Math.hypot(p.at[0] - P.x, p.at[1] - P.z); if (d < bd) { bd = d; near = id; } }
    const k = (near || 'wild') + '_' + g.clock.day; if (this.scav[k] >= 2) { g.say('narrator', 'You have picked this place clean today.'); return; } this.scav[k] = (this.scav[k] || 0) + 1;
    const pool = near && /diner|chapel|church|colony|sheriff|clinic/.test(near) ? ['Stone', 'Bottle', 'Cloth', 'Tin can', 'String', 'Bell', 'Bottle'] : ['Stone', 'Stone', 'Bottle', 'Cloth', 'Tin can', 'String', 'Tin can'];
    for (let i = 0; i < 2; i++) { const it = pick(pool); if (it === 'Bell' && Math.random() < 0.6) { this.loot('Stone'); continue; } this.loot(it); } g.say('narrator', 'You gather what you can: stones, scraps, odds and ends.');
  }
  // ---------------------------------------------------------------- barter
  valueOf(n) { return VALUE[n] ?? 1; }
  theirs(n) { const g = this.g, S = g.settlement, out = (n.items || []).filter(i => !NEVER_TRADE.test(i)).slice(); if (S) { if (n.cast.skill === 'medicine' && (S.stock.Bandages || 0) >= 1) out.push('Bandages'); if ((n.cast.skill === 'cooking' || n.cast.home === 'diner') && S.meals >= 1) out.push('Hot meal'); if (n.cast.skill === 'repair' && S.materials >= 2) out.push('Planks'); if (n.cast.skill === 'mechanic') out.push('Fuel can'); } return [...new Set(out)]; }
  tradeHint(n) { return this.theirs(n).length || this.g.items.length ? ' Maybe we can trade. Offer me something.' : ''; }
  barter(n, offer, want) {
    const g = this.g; if (n.hostile || n.afraid) return { ok: false, line: 'Stay away from me.' }; if (NEVER_TRADE.test(offer) || NEVER_TRADE.test(want)) return { ok: false, line: 'That is not something I would trade.' };
    if (!g.items.includes(offer)) return { ok: false, line: `You do not have ${offer}.` }; if (!this.theirs(n).includes(want)) return { ok: false, line: `I have no ${want.toLowerCase()} to trade.` };
    let need = this.valueOf(want) * (0.9 + (/suspicious|hoards|controlling/i.test(n.cast.traits || '') ? 0.35 : 0) - (/kind|naive|trusts|gentle/i.test(n.cast.traits || '') ? 0.2 : 0)), got = this.valueOf(offer) * (1 + 0.12 * (n.trust || 0)); if (g.flags.hunger && /meal|food|soup|sandwich/i.test(want)) need *= 1.4;
    if (got + 0.001 < need) return { ok: false, line: got > need * 0.6 ? 'Close. Add a little more and we have a deal.' : pick(['That is not worth it to me.', 'No. That does not even come close.']) };
    g.items.splice(g.items.indexOf(offer), 1); const own = (n.items || []).indexOf(want); if (own >= 0) n.items.splice(own, 1); else if (want === 'Bandages') g.settlement.stock.Bandages -= 1; else if (want === 'Hot meal') g.settlement.meals -= 1; else if (want === 'Planks') g.settlement.materials -= 2;
    g.items.push(want); (n.items = n.items || []).push(offer); n.trust = Math.min(6, (n.trust || 0) + 0.25); this.stats.trades++; this.unlock('trade'); g.say('system', `Traded ${offer} for ${want}.`); g.dir.note('act', `traded ${offer} for ${want} with ${n.id}`); return { ok: true, line: pick(['Deal.', 'Fair enough.', 'Pleasure doing business.']) };
  }
  tradeMenu(n) {
    const g = this.g, rows = [], mine = [...new Set(g.items.filter(i => !NEVER_TRADE.test(i)))], their = this.theirs(n);
    if (!their.length) { this.say(n, 'I have nothing to spare.'); return; }
    for (const w of their) { rows.push({ head: `${n.name} has ${w}` }); for (const o of mine) rows.push({ label: `Offer ${o} for ${w}`, sub: this.valueOf(o) >= this.valueOf(w) ? 'looks fair' : '', fn: () => { const r = this.barter(n, o, w); this.say(n, r.line); } }); }
    this.menu(`Trade with ${n.name}`, rows);
  }
  findItem(t, list) { t = t.toLowerCase(); let best = null; for (const i of list) { const l = i.toLowerCase(); if (t.includes(l) || (l.endsWith('s') && t.includes(l.slice(0, -1))) || (l.split(' ').length > 1 && t.includes(l.split(' ')[1]) && l.split(' ')[1].length > 3)) if (!best || i.length > best.length) best = i; } return best; }
  // text requests from the dialogue: ride along, drive me, barter, fix my car
  request(n, raw) {
    const g = this.g, t = String(raw || '').toLowerCase(); if (!n || !n.alive || !n.cast) return null;
    if (/\b(can you drive|drive me|you drive|take me (to|home|there)|give me a (ride|lift)|can you take me)\b/.test(t)) return this.askDrive(n, t);
    if (/\b(get in|hop in|jump in|come along|come with me|ride with me|want a ride|want a lift|give you a (ride|lift)|get in the car)\b/.test(t)) { const v = g.car; if (Math.hypot(v.x - n.x, v.z - n.z) > 30 && Math.hypot(v.x - g.player.x, v.z - g.player.z) > 14) return 'Where is your car?'; const d = this.canRide(n, v); if (!d.ok) return d.line; n.boarding = { v, until: this.t + 30 }; n.override = null; n.destKey = null; n.rideDest = this.shelterOfNight(n); return d.line + ' I will meet you at the car.'; }
    if (n.ride && /\b(get out|drop me|let me out|stop here|i.ll get out)\b/.test(t)) { this.unseat(n, { why: 'dropoff' }); return null; }
    if (n.cast.skill === 'mechanic' && /\b(fix|repair|mend)\b.*\b(car|truck|engine|van)\b|\bmy car\b/.test(t)) { const v = [g.car, ...g.vehicles].filter(c => this.carHp(c) < 99).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))[0]; if (!v) return 'Nothing wrong with the cars that I can see.'; if (Math.hypot(v.x - n.x, v.z - n.z) > 40) return 'Bring it here and I will have a look.'; if ((n.trust || 0) < 0) return 'Not for you. Not now.'; this.repair(v, 60, `${n.name} fixes the engine.`); return 'Give it a minute... There. Do not drive it into a tree again.'; }
    if (/\b(trade|swap|barter|exchange|offer)\b|\bfor (your|some|a|an|the)\b/.test(t)) {
      const m = t.match(/(?:trade|swap|barter|exchange|offer|give you)\s+(?:you\s+)?(?:my\s+|the\s+|a\s+|an\s+|some\s+)?(.+?)\s+for\s+(?:your\s+|some\s+|a\s+|an\s+|the\s+)?(.+)/) || t.match(/(?:my\s+|a\s+|an\s+|the\s+)?(.+?)\s+for\s+(?:your\s+|some\s+|a\s+|an\s+|the\s+)?(.+)/);
      if (m) { const o = this.findItem(m[1], g.items), w = this.findItem(m[2], [...new Set([...this.theirs(n), ...Object.keys(VALUE)])]); if (!o) return 'What are you offering? You do not seem to have that.'; if (!w) return 'What do you want in return?'; return this.barter(n, o, w).line; }
      const th = this.theirs(n); return th.length ? `I could part with: ${th.join(', ')}. Say "trade <your item> for <mine>".` : 'I have nothing to spare, sorry.';
    }
    return null;
  }
  // typed free-text actions
  act(text) {
    const g = this.g, t = String(text || '').toLowerCase().trim(), P = g.inCar ? g.car : g.player;
    if (/^(get in|hop in|jump in|come along)\b|^invite\b/.test(t)) { const n = g.npcs.filter(o => o.alive && !o.ride && !o.hostile && !o.inVan && Math.hypot(o.x - P.x, o.z - P.z) < 14).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; g.say('you', text); if (!n) g.say('system', 'Nobody is close enough.'); else this.invite(n); return true; }
    if (/^(drop (them )?off|let (them|everyone|everybody) out|get out everybody)/.test(t)) { g.say('you', text); this.dropOff(); return true; }
    if (/^throw\b/.test(t)) { this.throwItem(/far/.test(t)); return true; } if (/^(craft|make)\b/.test(t)) { const r = RECIPES.find(q => !q.hidden && t.includes(q.id)) || RECIPES.find(q => !q.hidden && t.includes(q.give.toLowerCase().split(' ')[0])); if (r) { g.say('you', text); this.craft(r); return true; } this.mainMenu(); return true; }
    return false;
  }
  // ---------------------------------------------------------------- daily jobs: Boyd's rounds, Donna's rules, chores
  minute(m) {
    const g = this.g, c = g.pack.clock; this.duskCar(m); if (g.away) return; this.driveReasons(m);
    if (m === c.sunset - 60) this.startRounds(); if (m === c.sunrise + 70 && g.clock.day !== this.lastChoreDay) this.giveChore(); if (this.chore && g.clock.abs > this.chore.until) { g.say('narrator', `${this.chore.who} does the job themselves. Maybe next time.`); this.chore = null; }
    if (m === c.sunset - 25) { const d = g.npcs.find(n => n.id === 'donna' && n.alive); if (d && !g.world.placeAt(g.player.x, g.player.z) && Math.hypot(d.x - g.player.x, d.z - g.player.z) < 60 && !g.pax) { d.trust = (d.trust || 0) - 0.3; g.npcSpeak(d, 'Rule one: nobody is outside at dusk. Get in. I will not say it twice.'); } }
  }
  startRounds() {
    const g = this.g, b = g.npcs.find(n => n.id === 'boyd' && n.alive && !n.hostile && !n.drive); if (!b) return; const houses = g.story.houses().filter(h => h.talisman && !h.talisman.taken && h.doorOut).sort((a, c) => a.talisman.hp - c.talisman.hp).slice(0, 4); if (!houses.length) return;
    b.round = { list: houses, i: 0, until: g.clock.abs + 55, t: 0 }; g.npcSpeak(b, Math.hypot(b.x - g.player.x, b.z - g.player.z) < 50 ? 'Rounds. I check every talisman before dark. Come along if you want to help.' : 'Time for the rounds.'); g.dir.note('act', 'Boyd started the talisman rounds');
  }
  roundsStep(dt) {
    const g = this.g, b = g.npcs.find(n => n.id === 'boyd'); if (!b || !b.round || !b.alive || g.away) { if (b && b.round && !b.alive) b.round = null; return; } const R = b.round;
    if (g.clock.abs > R.until || R.i >= R.list.length || b.hostile || b.drive) { b.round = null; b.override = null; b.destKey = null; if (g.clock.min > g.pack.clock.sunset - 35) b.override = { place: this.shelterOfNight(b), until: g.story.nextSunriseAbs ? g.story.nextSunriseAbs() : g.clock.abs + 700 }; return; }
    const h = R.list[R.i], tx = h.doorOut[0], tz = h.doorOut[1]; b.override = { pos: [tx, tz], until: g.clock.abs + 4 }; b.destKey = null;
    if (Math.hypot(tx - b.x, tz - b.z) < 2.4) { R.t += dt; if (R.t > 4) { R.t = 0; const t = h.talisman; const was = t.hp; t.hp = Math.min(100, t.hp + 12); if (h.barrier) h.barrier.off = t.hp <= 0; g.npcSpeak(b, was < 50 ? `${h.name.en}: this one is thin. I have strengthened it.` : `${h.name.en}: holding.`); if (Math.hypot(b.x - g.player.x, b.z - g.player.z) < 5) { b.trust = Math.min(6, (b.trust || 0) + 0.2); } R.i++; } }
  }
  giveChore() {
    const g = this.g; if (this.chore) return; const who = ['donna', 'sara', 'jim'].map(id => g.npcs.find(n => n.id === id && n.alive && !n.hostile)).find(Boolean); if (!who) return; this.lastChoreDay = g.clock.day; const kind = g.clock.day % 2 ? 'water' : 'wood';
    this.chore = { kind, from: who.id, who: who.name, until: g.clock.abs + 360, got: false, text: kind === 'water' ? `${who.name} needs a bucket of water from the lake.` : `${who.name} needs split firewood.` }; g.say('narrator', `${who.name} has a small job for you, if you want it: ${this.chore.text.toLowerCase()} (optional, a little trust in it).`); g.dir.note('act', 'chore: ' + this.chore.kind);
    this.ensureSpots();
  }
  ensureSpots() {
    const g = this.g, W = g.world; if (this.spots) return; const L = g.pack.lake, a = Math.atan2(30 - L.at[1], 0 - L.at[0]), r = L.r * 1.02, lx = L.at[0] + Math.cos(a) * r, lz = L.at[1] + Math.sin(a) * r; const jim = W.places[(g.npcs.find(n => n.id === 'jim') || { cast: { home: 'sheriff' } }).cast.home] || W.places.sheriff; const wx = jim.doorOut[0] + 4, wz = jim.doorOut[1] + 3;
    const mk = (x, z, color, geo) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color })); m.position.set(x, W.heightAt(x, z) + 0.25, z); g.scene.add(m); return m; };
    this.spots = { water: { x: lx, z: lz, m: mk(lx, lz, 0x6a7f90, new THREE.CylinderGeometry(0.22, 0.17, 0.4, 8)) }, wood: { x: wx, z: wz, m: mk(wx, wz, 0x6a4a2e, new THREE.BoxGeometry(1.1, 0.5, 0.6)) } };
  }
  choreCand(cand, cx, cz) {
    const c = this.chore; if (!c || !this.spots) return; const s = this.spots[c.kind]; const d = Math.hypot(s.x - cx, s.z - cz);
    if (!c.got && d < 3.2) cand(d, { kind: 'chore', label: c.kind === 'water' ? 'Fill the bucket (F)' : 'Split the firewood (F)' });
    const who = this.g.npcs.find(n => n.id === c.from); if (c.got && who && who.alive && Math.hypot(who.x - cx, who.z - cz) < 3.4) cand(Math.hypot(who.x - cx, who.z - cz) - 0.3, { kind: 'chore', deliver: true, label: `Hand over the ${c.kind === 'water' ? 'water' : 'firewood'} to ${who.name} (F)` });
  }
  doChore(it) {
    const g = this.g, c = this.chore; if (!c) return; if (it.deliver) { const who = g.npcs.find(n => n.id === c.from), item = c.kind === 'water' ? 'Water bucket' : 'Firewood', i = g.items.indexOf(item); if (i >= 0) g.items.splice(i, 1); who.trust = Math.min(6, (who.trust || 0) + 0.8); g.settlement.materials += c.kind === 'wood' ? 1 : 0; g.settlement.food += c.kind === 'water' ? 1 : 0; this.stats.chores++; if (this.stats.chores >= 3) this.unlock('chores3'); g.npcSpeak(who, c.kind === 'water' ? 'Cold and clean. Thank you.' : 'That will keep the stove going. Thank you.'); this.chore = null; return; }
    c.work = (c.work || 0) + 1; if (c.kind === 'wood' && c.work < 3) { g.audio.thump(0.4, 150); g.say('system', `Chop... (${c.work}/3)`); return; } c.got = true; g.items.push(c.kind === 'water' ? 'Water bucket' : 'Firewood'); g.say('narrator', c.kind === 'water' ? 'You fill the bucket at the lake.' : 'You split the logs into neat firewood.'); c.text = `Take the ${c.kind === 'water' ? 'water' : 'firewood'} to ${c.who}.`;
  }
  // ---------------------------------------------------------------- interactions and F
  interact(cand, cx, cz, inCar) {
    const g = this.g;
    if (inCar) { if (this.pending && !g.pax) { const d = Math.hypot(this.pending.n.x - cx, this.pending.n.z - cz); cand(0.5, { kind: 'rideask', label: `${this.pending.n.name} asks for a lift to ${this.placeName(this.pending.dest)}: F to let them in` }); } return; }
    this.choreCand(cand, cx, cz); for (const t of this.traps) { const d = Math.hypot(t.x - cx, t.z - cz); if (d < 1.8) cand(d + 0.3, { kind: 'trap', target: t, label: `Take down the ${t.kind === 'bell' ? 'bell alarm' : 'tripwire'} (F)` }); }
  }
  pressF(it) {
    const g = this.g; if (it.kind === 'rideask') this.acceptAsk(); else if (it.kind === 'chore') this.doChore(it); else if (it.kind === 'trap') { it.target.gone = true; g.items.push(it.target.kind === 'bell' ? 'Bell alarm' : 'Tripwire'); g.say('system', 'You take the trap down.'); }
  }
  // ---------------------------------------------------------------- achievements, summary, link
  unlock(id) { if (this.ach[id]) return; const a = ACH.find(x => x[0] === id); if (!a) return; this.ach[id] = this.g.clock.abs || 1; this.g.say('system', `Achievement: ${a[1]} - ${a[2]}`); this.g.dir.note('achievement', a[1]); }
  checkAch() {
    const g = this.g, s = this.stats; if (s.nights >= 1) this.unlock('night1'); if (s.nights >= 3) this.unlock('night3'); if (s.nights >= 7) this.unlock('night7'); const bur = g.npcs.filter(n => n.buried).length; if (bur >= 1) this.unlock('bury1'); if (bur >= 3) this.unlock('bury3');
    if (g.favor >= 2) this.unlock('creature'); if (g.flags.looped) this.unlock('loop'); if (s.pax >= 1) this.unlock('pax1'); if (s.maxPax >= 3) this.unlock('pax3'); if (!g.flags.violence && s.nights >= 3) this.unlock('peace');
  }
  onDawn() { this.stats.nights++; this.checkAch(); }
  journalHtml() {
    const g = this.g, got = ACH.filter(a => this.ach[a[0]]), link = this.runLink();
    return `<hr><div><b>Achievements ${got.length}/${ACH.length}</b></div>${ACH.map(a => `<div class="jl ${this.ach[a[0]] ? '' : 'dim'}">${this.ach[a[0]] ? '[x]' : '[ ]'} ${a[1]} <span class="dim">${a[2]}</span></div>`).join('')}${this.chore ? `<hr><div>Chore: ${this.chore.text}</div>` : ''}<hr><div class="dim">Difficulty: ${this.diffName()} / Run seed ${g.story.seed}${g.story.scenario ? ' / ' + g.story.scenario.id : ''} <button id="copylink">Copy run link</button></div>`;
  }
  bindJournal(el) { const b = el.querySelector && el.querySelector('#copylink'); if (b) b.onclick = () => this.copyLink(); }
  runLink() { const g = this.g, base = typeof location !== 'undefined' ? location.origin + location.pathname : ''; return `${base}?seed=${g.story.seed}${g.story.scenario ? '&scenario=' + g.story.scenario.id : ''}`; }
  copyLink() { const l = this.runLink(); try { navigator.clipboard.writeText(l).then(() => this.g.say('system', 'Run link copied: ' + l), () => this.g.say('system', 'Run link: ' + l)); } catch { this.g.say('system', 'Run link: ' + l); } return l; }
  summaryHtml() {
    const g = this.g, s = this.stats, got = ACH.filter(a => this.ach[a[0]]), dead = g.npcs.filter(n => !n.alive).length, alive = g.npcs.filter(n => n.alive).length;
    return `<div id="runsum" style="margin-top:12px;font-size:13px;text-align:left"><b>Run summary</b><div>Days survived: ${g.clock.day} · nights survived: ${s.nights}</div><div>Villagers alive: ${alive} · lost: ${dead}</div><div>Passengers carried: ${s.pax} · rescues: ${s.rescues} · crashes: ${s.crashes}</div><div>Crafted: ${Object.values(s.crafted).reduce((a, b) => a + b, 0)} · trades: ${s.trades} · chores: ${s.chores} · traps sprung: ${s.trapHits}</div><div>Achievements: ${got.length}/${ACH.length}${got.length ? ' (' + got.map(a => a[1]).join(', ') + ')' : ''}</div><div>Difficulty: ${this.diffName()} · seed ${g.story.seed}</div><div><button id="copylink2">Copy run link</button></div></div>`;
  }
  onDeath() {
    const g = this.g; try { const d = g.ui.death; if (d) { const old = d.querySelector('#runsum'); if (old) old.remove(); d.insertAdjacentHTML('beforeend', this.summaryHtml()); const b = d.querySelector('#copylink2'); if (b) b.onclick = e => { e.stopPropagation(); this.copyLink(); }; } } catch { /* ui missing */ }
    if (this.diffName() === 'permadeath') { try { localStorage.removeItem('from.save'); } catch { /* blocked */ } g.saved = null; }
  }
  // ---------------------------------------------------------------- frame
  update(dt) {
    const g = this.g; this.t += dt; if (this.menuOpen && g.state !== 'play') this.closeMenu();
    for (const n of g.npcs) { if (n.ride) this.rideStep(n, dt); else if (n.boarding) this.boardLoop(n); }
    if (g.state === 'play' && !g.dead) { this.askLoop(dt); this.hintInvite(dt); this.fleeByCar(dt); this.roundsStep(dt); }
    this.thrownStep(dt); this.trapStep(dt); this.smokeStep(dt);
    this.checkT -= dt; if (this.checkT <= 0) { this.checkT = 1; this.checkAch(); this.hudStep(); }
    // headlights: J cycles auto / on / off for the car you drive
    if (this.lights === 'off') g.headL.intensity = 0; else if (this.lights === 'on' && g.inCar && !g.pax) { g.headL.intensity = 700; if (g.car.g.userData.lampMat) g.car.g.userData.lampMat.color.setHex(0xffeeaa); }
    if (g.inCar && !g.pax) { const c = g.car; this.stats.km += Math.abs(c.v) * dt / 1000; if (c.hp === undefined) c.hp = 100; }
  }
  hudStep() {
    const g = this.g; if (!this.hud) return; const p = []; const v = g.car; if (g.inCar) { const hp = Math.round(this.carHp(v)), w = clamp(hp, 0, 100); p.push(`<div>${v.broken ? 'WRECKED' : 'Car'} <span style="display:inline-block;width:90px;height:7px;background:#333;vertical-align:middle"><span style="display:block;height:7px;width:${w}%;background:${hp > 55 ? '#6a6' : hp > 25 ? '#cb4' : '#c44'}"></span></span> ${hp}%${this.lights !== 'auto' ? ' · lights ' + this.lights : ''}${g.pax ? ' · passenger' : ''}</div>`); }
    const r = this.ridersOf(v); if (r.length && g.inCar) p.push(`<div>Passengers: ${r.map(n => n.name.split(' ')[0]).join(', ')} <span class="dim">(O drops off)</span></div>`); if (this.pending && g.inCar) p.push(`<div>${this.pending.n.name} wants a ride (F)</div>`);
    if (this.chore) p.push(`<div class="dim">Chore: ${this.chore.text}</div>`); const h = p.join(''); if (h !== this.hudHtml) { this.hudHtml = h; this.hud.innerHTML = h; }
  }
  // ---------------------------------------------------------------- save and load
  toJSON() {
    const g = this.g; return { ach: this.ach, stats: this.stats, lights: this.lights, chore: this.chore ? { ...this.chore } : null, lastChoreDay: this.lastChoreDay, traps: this.traps.filter(t => !t.gone).map(t => ({ kind: t.kind, x: t.x, z: t.z, place: t.place })), riders: g.npcs.filter(n => n.ride).map(n => ({ id: n.id, vid: n.ride.v.id, seat: n.ride.seat, dest: n.rideDest, exp: !!n.wasExposed })), veh: [g.car, ...g.vehicles].map(v => ({ id: v.id, hp: v.hp, broken: !!v.broken, trunk: v.trunk || [] })) };
  }
  fromJSON(j) {
    const g = this.g; for (const t of this.traps) g.scene.remove(t.g); this.reset(); if (!j) return; this.ach = j.ach || {}; this.stats = Object.assign(this.stats, j.stats || {}); this.lights = j.lights || 'auto'; this.chore = j.chore || null; this.lastChoreDay = j.lastChoreDay || 0; for (const t of j.traps || []) this.addTrap(t.kind, t.x, t.z, t.place);
    const all = [g.car, ...g.vehicles]; for (const q of j.veh || []) { const v = all.find(o => o.id === q.id); if (v) { v.hp = q.hp; v.broken = q.broken; v.trunk = q.trunk || []; } } if (this.chore) this.ensureSpots();
    for (const r of j.riders || []) { const n = g.npcs.find(o => o.id === r.id), v = all.find(o => o.id === r.vid); if (n && v && n.alive) { this.seat(n, v, r.seat); n.rideDest = r.dest; n.wasExposed = r.exp; this.stats.pax = Math.max(0, this.stats.pax - 1); } }
  }
}
