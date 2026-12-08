// Systems II: skills (learn by practice), items (durability, repair, rarity, loot tables, spoilage) and the quick-use hotbar (E, Comma, Period).
import { ITEMS, RARITY, LOOT, SKILLS, XP_AT, isPhone, rarityOf, SPOIL_MIN } from './sys2_data.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Skills {
  constructor(S) { this.S = S; this.reset(); }
  reset() { this.data = {}; for (const k in SKILLS) this.data[k] = { xp: 0, lv: 0 }; this.S.g.skills = this.data; }   // g.skills = { cooking: {xp, lv}, ... } for the UI
  toJSON() { const o = {}; for (const k in this.data) o[k] = this.data[k].xp; return o; }
  fromJSON(j) { this.reset(); if (!j) return; for (const k in j) if (this.data[k]) { this.data[k].xp = +j[k] || 0; this.data[k].lv = this.levelFor(this.data[k].xp); } }
  levelFor(xp) { let l = 0; for (let i = 1; i < XP_AT.length; i++) if (xp >= XP_AT[i]) l = i; return l; }
  lv(k) { return (this.data[k] && this.data[k].lv) || 0; }
  gain(k, xp) { const s = this.data[k]; if (!s || !(xp > 0)) return; s.xp += xp; const l = this.levelFor(s.xp); if (l > s.lv) { s.lv = l; this.S.say(`Skill up: ${SKILLS[k].name} ${l}. ${SKILLS[k].perk(l)}.`, 'narrator'); this.S.emit('skill', { skill: k, level: l }); } }
  html() { return `<div class="dim" style="margin-top:10px">Skills</div>` + Object.entries(this.data).map(([k, s]) => { const next = XP_AT[Math.min(5, s.lv + 1)], base = XP_AT[s.lv], pct = s.lv >= 5 ? 100 : Math.round((s.xp - base) / (next - base) * 100); return `<div>${SKILLS[k].name} ${s.lv}/5 <span style="display:inline-block;width:90px;height:6px;background:#333;vertical-align:middle"><i style="display:block;height:6px;width:${pct}%;background:#8fd6a0"></i></span> <span class="dim">${s.lv ? SKILLS[k].perk(s.lv) : 'practice it'}</span></div>`; }).join(''); }
}

export class Items {
  constructor(S) { this.S = S; this.reset(); }
  reset() { this.dur = {}; this.born = {}; this.hot = []; this.sel = 0; this.syncT = 0; }
  toJSON() { return { dur: this.dur, born: this.born, hot: this.hot, sel: this.sel }; }
  fromJSON(j) { this.reset(); if (!j) return; this.dur = j.dur || {}; this.born = j.born || {}; this.hot = Array.isArray(j.hot) ? j.hot.slice(0, 6) : []; this.sel = j.sel | 0; }
  // ---- durability (one tracked instance per item name)
  durOf(n) { if (this.dur[n] === undefined) this.dur[n] = (ITEMS[n] && ITEMS[n].dur) || 100; return this.dur[n]; }
  hasDur(n) { return !!(ITEMS[n] && ITEMS[n].dur !== undefined); }
  wear(n, amt) { if (!this.hasDur(n)) return; const old = this.durOf(n), v = clamp(old - amt * this.S.d('wear') * (1 - 0.05 * this.S.skills.lv('repair')), 0, 100); this.dur[n] = v; if (old > 25 && v <= 25) this.S.say(`Your ${n.toLowerCase()} is badly worn.`); if (old > 0 && v <= 0) this.S.say(`Your ${n.toLowerCase()} is broken. It needs repairing.`); }
  fix(n, amt) { const S = this.S; if (!this.hasDur(n)) return false; const was = this.durOf(n); this.dur[n] = Math.min(100, was + amt * (1 + 0.15 * S.skills.lv('repair'))); S.skills.gain('repair', 3); S.say(`You repair the ${n.toLowerCase()}: ${Math.round(was)}% to ${Math.round(this.dur[n])}%.`); S.emit('repair', { item: n }); return true; }
  repairables() { return Object.keys(ITEMS).filter(n => this.hasDur(n) && this.S.have(n) && this.durOf(n) < 99); }
  nearVehicle() { const g = this.S.g, p = g.play; return p && p.nearVehicle ? p.nearVehicle(7) : null; }
  repairMenu(kit) {
    const S = this.S, rows = [], items = this.repairables().filter(n => kit === 'Gun oil' ? ITEMS[n].kind === 'weapon' : true), v = kit === 'Gun oil' ? null : this.nearVehicle();
    for (const n of items) rows.push({ label: `${n} (${Math.round(this.durOf(n))}%)`, sub: kit === 'Gun oil' ? '+50%' : '+40%', fn: () => { if (S.take(kit)) this.fix(n, kit === 'Gun oil' ? 50 : 40); } });
    if (v && kit === 'Repair kit' && S.g.play.carHp(v) < 99) rows.push({ label: `${v.label} (${Math.round(v.hp)}%)`, sub: '+30%', fn: () => { if (S.take(kit)) { S.g.play.repair(v, 30 * (1 + 0.15 * S.skills.lv('repair')), 'You patch it up with the kit.'); S.skills.gain('repair', 3); } } });
    if (!rows.length) { S.say('Nothing needs repairing.'); return; } S.menu(`Use ${kit}`, rows, 'Esc closes.');
  }
  // ---- rarity and loot tables by location
  rarityName(n) { return RARITY[rarityOf(n)]; }
  lootAt(placeId) {
    const g = this.S.g, W = g.world, pl = placeId && W.places[placeId], key = (placeId || '') + ' ' + (pl && pl.name ? pl.name.en : '') + ' ' + (pl && pl.kind || '');
    const table = (LOOT.find(([re]) => re.test(key.toLowerCase())) || LOOT[LOOT.length - 1])[1]; const lf = this.S.d('loot'); let tot = 0; const w = {};
    for (const n in table) { const x = table[n] * (rarityOf(n) >= 2 ? lf * lf : rarityOf(n) === 1 ? lf : 1); w[n] = x; tot += x; } let r = Math.random() * tot;
    for (const n in w) { r -= w[n]; if (r <= 0) return n; } return 'Canned food';
  }
  placeIdHere() { const g = this.S.g, P = g.player, pl = g.world.placeAt(P.x, P.z); if (pl) return pl.id; let best = null, bd = 60; for (const id in g.world.places) { const q = g.world.places[id]; if (!q.at) continue; const d = Math.hypot(q.at[0] - P.x, q.at[1] - P.z); if (d < bd) { bd = d; best = id; } } return best; }
  // ---- spoilage: a ledger of when each perishable item was acquired (survives saves and absence because it uses the absolute game clock)
  syncLedger() {
    const S = this.S, g = S.g, abs = g.clock.abs, cnt = {}; for (const i of g.items) if (ITEMS[i] && ITEMS[i].spoil) cnt[i] = (cnt[i] || 0) + 1;
    for (const n in cnt) { const b = this.born[n] || (this.born[n] = []); while (b.length < cnt[n]) b.push(abs); while (b.length > cnt[n]) b.shift(); }
    for (const n in this.born) if (!cnt[n]) delete this.born[n];
    const slow = 1 + 0.08 * S.skills.lv('cooking'); let rotted = 0;
    for (const n in this.born) { const b = this.born[n], lim = ITEMS[n].spoil * SPOIL_MIN * slow / Math.max(0.5, S.d('need') > 1 ? 1.15 : 1); for (let i = b.length - 1; i >= 0; i--) if (abs - b[i] > lim) { b.splice(i, 1); const at = g.items.indexOf(n); if (at >= 0) { g.items.splice(at, 1); g.items.push('Rotten food'); rotted++; } } }
    if (rotted) S.say(`${rotted > 1 ? 'Some of your food has' : 'Some food has'} gone bad.`);
  }
  update(dt) { this.syncT -= dt; if (this.syncT <= 0) { this.syncT = 1; this.syncLedger(); this.refreshHot(); } }
  // ---- actions per item
  count(n) { return this.S.count(n); }
  actionsFor(n) {
    const S = this.S, d = ITEMS[n], a = [], g = S.g; if (isPhone(n)) a.push({ id: 'photo', label: 'Take a photo', fn: () => S.media.photo() });
    if (!d) return a;
    if (d.kind === 'food') a.push({ id: 'eat', label: 'Eat', fn: () => S.body.consume(n) }); if (d.kind === 'water') a.push({ id: 'drink', label: 'Drink', fn: () => S.body.consume(n) });
    if (n === 'Bandages') a.push({ id: 'use', label: 'Bandage', fn: () => g.useBandage() });
    if (['Antibiotics', 'Splint', 'Painkillers'].includes(n)) a.push({ id: 'use', label: n === 'Splint' ? 'Splint leg' : 'Take', fn: () => S.body.take(n) });
    if (n === 'Lantern' || n === 'Torch') a.push({ id: 'hold', label: S.fire.held && S.fire.held.kind === n.toLowerCase() ? 'Put out' : 'Light', fn: () => S.fire.toggleHeld(n) });
    if (n === 'Lamp oil' || n === 'Candle') a.push({ id: 'fuel', label: 'Refuel lantern', fn: () => S.fire.refuelLantern(n) });
    if (n === 'Radio') a.push({ id: 'radio', label: S.media.on ? 'Switch off' : 'Switch on', fn: () => S.media.toggle() });
    if (n === 'Firewood' || n === 'Matches' || n === 'Lighter') a.push({ id: 'camp', label: 'Light a campfire', fn: () => S.fire.placeCampfire() });
    if (n === 'Repair kit' || n === 'Gun oil') a.push({ id: 'repair', label: 'Repair', fn: () => this.repairMenu(n) });
    if (n === 'Spare parts') a.push({ id: 'parts', label: 'Fit to car', fn: () => { const v = this.nearVehicle(); if (!v) S.say('Stand next to a car.'); else if (S.take(n)) { g.play.repair(v, 35 * (1 + 0.15 * S.skills.lv('repair')), 'You swap a worn part.'); S.skills.gain('repair', 3); } } });
    if (n === 'Salt') a.push({ id: 'salt', label: 'Sprinkle on talisman', fn: () => { if (!g.carried) S.say('You are not carrying a talisman.'); else if (S.take(n)) { g.carried.hp = Math.min(100, g.carried.hp + 25); S.say('A line of salt. The talisman steadies.'); } } });
    if (n === 'Water bucket') a.push({ id: 'douse', label: 'Douse fire', fn: () => S.fire.douseNearest(n) });
    if (n === 'Empty bottle') a.push({ id: 'fill', label: 'Fill at water', fn: () => S.world.fillBottle() });
    return a;
  }
  usable(n) { return n !== 'Rotten food' && this.actionsFor(n).length > 0; }
  use(n) { const a = this.actionsFor(n)[0]; if (!a) return false; a.fn(); return true; }
  // ---- hotbar: 6 slots; auto-filled with usable items, newest-first priority by kind
  priority(n) { const k = (ITEMS[n] && ITEMS[n].kind) || (isPhone(n) ? 'tool' : 'x'); return (n === 'Empty bottle' ? 9 : { medicine: 0, water: 1, food: 2, light: 3, tool: 4, repair: 5, fuel: 6, part: 7 }[k] ?? 9); }
  refreshHot() {
    const g = this.S.g, have = new Set(g.items), cur = this.hot[this.sel]; const pinned = this.hot.filter(n => n && have.has(n) && this.usable(n)), fresh = [...new Set(g.items)].filter(n => this.usable(n) && !pinned.includes(n));
    this.hot = [...pinned, ...fresh].map((n, i) => ({ n, i })).sort((a, b) => this.priority(a.n) - this.priority(b.n) || a.i - b.i).slice(0, 6).map(x => x.n);
    const at = this.hot.indexOf(cur); this.sel = at >= 0 ? at : Math.min(this.sel, Math.max(0, this.hot.length - 1));
  }
  cycle(dir) { this.refreshHot(); if (!this.hot.length) { this.S.say('Nothing to cycle.'); return; } this.sel = (this.sel + dir + this.hot.length) % this.hot.length; this.S.ui.hotbar(); }
  useSelected() { this.refreshHot(); const n = this.hot[this.sel]; if (!n) { this.S.say('Nothing selected. Pick up something usable.'); return false; } const ok = this.use(n); this.S.ui.hotbar(); return ok; }
}
