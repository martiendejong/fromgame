// Systems and player mechanics II (round 2). One entry point: `new Sys2(game)` at the end of the Game constructor. Like engine/ui_plus.js it wraps methods on the
// game INSTANCE (update, stepPlayer, jump, hurtPlayer, useItem, renderInv, computeInteract, pressF, escape, shootGun, newGame, supportAt and a few Play methods),
// so engine/game.js stays almost untouched. Modules: sys2_body (needs, stamina, wounds, vault, climb), sys2_items (skills, durability, loot, hotbar),
// sys2_fire (fire, lanterns), sys2_media (radio, phone camera), sys2_world (searchables, secrets, ladders, stoves, wells, foraging), sys2_colony (village projects),
// sys2_wheel (interaction wheel, Q), sys2_save (save v2), sys2_ui (bars, hotbar, progress bar). Keys: Q wheel, E use selected, Comma/Period cycle (shift+Comma/Period: radio channel).
// Difficulty comes from window.__settings.difficulty; window.__settings.needs === false switches hunger and thirst off. Everything is saved under save.sys2.
import { ITEMS, RARITY, RECIPES2, DIFF2, rarityOf } from './sys2_data.js';
import { Body } from './sys2_body.js';
import { Skills, Items } from './sys2_items.js';
import { Fire } from './sys2_fire.js';
import { Media } from './sys2_media.js';
import { SWorld } from './sys2_world.js';
import { Colony } from './sys2_colony.js';
import { Wheel } from './sys2_wheel.js';
import { SaveV2 } from './sys2_save.js';
import { UI } from './sys2_ui.js';

export class Sys2 {
  constructor(g) {
    this.g = g; g.sys2 = this; this.t = 0; this.errors = []; this.lastAbs = null; this.wasInside = false;
    this.skills = new Skills(this); this.items = new Items(this); this.body = new Body(this); this.ui = new UI(this); this.fire = new Fire(this); this.media = new Media(this); this.world = new SWorld(this); this.colony = new Colony(this); this.wheel = new Wheel(this); this.save = new SaveV2(this);
    this.install();
  }
  // ---------------------------------------------------------------- helpers shared by all modules
  diffName() { const s = typeof window !== 'undefined' && window.__settings, d = s && s.difficulty; return DIFF2[d] ? d : 'normal'; }
  d(k) { return DIFF2[this.diffName()][k] ?? 1; }
  say(text, kind = 'system') { this.g.say(kind, text); }
  have(n) { return this.g.items.includes(n); }
  count(n) { let c = 0; for (const i of this.g.items) if (i === n) c++; return c; }
  take(n) { const i = this.g.items.indexOf(n); if (i < 0) return false; this.g.items.splice(i, 1); return true; }
  give(n) { this.g.items.push(n); }
  emit(name, detail) { try { window.dispatchEvent(new CustomEvent('from:' + name, { detail })); } catch { /* no window */ } }
  bar(label, dur, fn, opts) { return this.ui.startJob(label, dur, fn, opts); }
  menu(title, rows, foot) { this.g.play.menu(title, rows, foot); }
  fail(where, e) { this.errors.push(where + ': ' + (e && e.stack || e)); if (this.errors.length < 4) console.error('[sys2]', where, e); }
  safe(where, fn) { try { return fn(); } catch (e) { this.fail(where, e); } }
  // ---------------------------------------------------------------- state
  toJSON() { return { v: 1, body: this.body.toJSON(), skills: this.skills.toJSON(), items: this.items.toJSON(), fire: this.fire.toJSON(), media: this.media.toJSON(), world: this.world.toJSON(), colony: this.colony.toJSON() }; }
  fromJSON(j) {
    this.lastAbs = null; this.ui.cancelJob(); this.fire.reset(); this.wheel.close && this.wheel.close(); j = j && typeof j === 'object' ? j : null;
    this.body.fromJSON(j && j.body); this.skills.fromJSON(j && j.skills); this.items.fromJSON(j && j.items); this.media.fromJSON(j && j.media); this.world.fromJSON(j && j.world); this.colony.fromJSON(j && j.colony); this.fire.fromJSON(j && j.fire);
  }
  onNew() { this.fromJSON(null); for (const n of ['Water bottle', 'Matches']) if (!this.have(n)) this.give(n); }
  // ---------------------------------------------------------------- per frame
  tick(dt) {
    const g = this.g; if (g.state !== 'play') return; this.t += dt; const abs = g.clock.abs; let dm = this.lastAbs == null ? 0 : Math.max(0, abs - this.lastAbs); this.lastAbs = abs; if (g.sleeping === false && dm > 1440 * 6) dm = 1440 * 6;
    const run = (n, f) => { try { f(); } catch (e) { this.fail(n, e); } };
    run('body', () => this.body.update(dt, dm)); run('items', () => this.items.update(dt)); run('fire', () => this.fire.update(dt, dm)); run('media', () => this.media.update(dt, dm)); run('world', () => this.world.update(dt)); run('ui', () => this.ui.update(dt));
    const inside = !!g.world.placeAt(g.player.x, g.player.z); if (this.wasInside && !inside && !g.inCar) run('autosave', () => this.save.autosave('left a building')); this.wasInside = inside;
  }
  // ---------------------------------------------------------------- hooks
  install() {
    const g = this.g, S = this, wrap = (obj, name, fn) => { if (!obj || typeof obj[name] !== 'function') return; const o = obj[name].bind(obj); obj[name] = (...a) => fn(o, ...a); };
    wrap(g, 'update', (o, dt) => { const r = o(dt); S.tick(dt); return r; });
    wrap(g, 'stepPlayer', (o, dt) => { try { return S.body.wrapStep(o, dt); } catch (e) { S.fail('step', e); } });
    wrap(g, 'jump', o => { try { return S.body.wrapJump(o); } catch (e) { S.fail('jump', e); } });
    wrap(g, 'hurtPlayer', (o, dmg, by, why) => { const r = o(dmg, by, why); if (!g.dead) S.safe('hurt', () => S.body.onHurt(dmg, by, why)); return r; });
    wrap(g, 'useBandage', o => { const had = S.count('Bandages'); const r = o(); if (S.count('Bandages') < had) S.safe('bandage', () => S.body.onBandage()); return r; });
    wrap(g, 'useItem', (o, name, how) => {
      try { if (how === 'eat' && ITEMS[name] && (ITEMS[name].food || ITEMS[name].water)) { S.body.consume(name); return; } if (how === 'use' && name === 'Torch') { S.fire.toggleHeld('Torch'); return; }
        if (how === 'eat' && !ITEMS[name]) { const had = S.count(name); o(name, how); if (S.count(name) < had) S.body.hunger = Math.min(100, S.body.hunger + 18); return; } } catch (e) { S.fail('useItem', e); }
      return o(name, how);
    });
    wrap(g, 'renderInv', o => { const r = o(); S.safe('inv', () => S.decorateInv()); return r; });
    wrap(g, 'computeInteract', o => { const r = o(); if (!g.inCar) S.safe('interact', () => S.interactHook()); return r; });
    wrap(g, 'pressF', o => { const it = g.interact; if (it && it.kind === 'sys2' && !g.talking) { S.safe('use', () => S.world.use(it.thing)); return; } return o(); });
    wrap(g, 'escape', o => { if (S.wheel.open) { S.wheel.close(); return; } if (S.ui.modalEl && S.ui.modalEl.isConnected) { S.ui.modalEl.close(); return; } S.ui.cancelJob(); return o(); });
    wrap(g, 'shootGun', o => {
      const w = g.weapon; if (!w || w === 'fists') return o(); const name = w === 'rifle' ? 'Rifle' : 'Pistol', a0 = g.ammos ? g.ammos[w] : 0;
      if (S.items.durOf(name) <= 0) { S.say(`Your ${name.toLowerCase()} is broken. Repair it (gun oil or a repair kit).`); return; } if (S.items.durOf(name) < 25 && Math.random() < 0.25) { S.say('Click. The action jams.'); S.items.wear(name, 0.5); return; }
      const r = o(); if (g.ammos && g.ammos[w] < a0) S.items.wear(name, 1.4); return r;
    });
    wrap(g, 'newGame', (o, ...a) => { const r = o(...a); S.safe('new', () => S.onNew()); return r; });
    wrap(g, 'supportAt', (o, x, z, y) => { let b = o(x, z, y); const pl = S.world.platformAt(x, z); if (pl && y >= pl.y - 0.62 && pl.y > b) b = pl.y; return b; });
    const P = g.play;
    wrap(P, 'loot', (o, item) => { const r = o(item); if (r && Math.random() < 0.4 * Math.min(1.4, S.d('loot'))) { const x = S.items.lootAt(S.items.placeIdHere()); S.give(x); S.say(`You also find: ${x}.`, 'narrator'); } return r; });
    wrap(P, 'diff', (o, k) => { const v = o(k); return k === 'perception' ? v * (1 - 0.04 * S.skills.lv('sneaking')) : v; });
    wrap(P, 'crash', (o, c, sp) => o(c, sp * (1 - 0.05 * S.skills.lv('driving'))));
    wrap(P, 'menu', (o, title, rows, foot) => { if (title === 'Actions' && rows && !(rows[0] && /passenger/.test(rows[0].label || ''))) { try { rows.push(...S.menuRows()); } catch (e) { S.fail('menurows', e); } } return o(title, rows, foot); });
    wrap(P, 'journalHtml', o => o() + S.safe('journal', () => S.journalHtml()));
    addEventListener('keydown', e => S.key(e), true);
  }
  key(e) {
    const g = this.g; if (g.state !== 'play' || g.paused) return; const tag = ((e.target && e.target.tagName) || '').toLowerCase(); if (tag === 'input' || tag === 'textarea') return;
    if (this.ui.modalEl && this.ui.modalEl.isConnected) return;
    if (this.wheel.open) { if (this.wheel.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } return; } if (e.repeat || g.dead || g.talking || (g.play && g.play.menuOpen)) return;
    const c = e.code; try {
      if (c === 'KeyQ') { e.preventDefault(); this.wheel.toggle(); } else if (c === 'KeyE') { e.preventDefault(); this.items.useSelected(); }
      else if (c === 'Comma' || c === 'Period') { e.preventDefault(); const dir = c === 'Comma' ? -1 : 1; if (e.shiftKey && this.media.on) this.media.tune(dir); else this.items.cycle(dir); }
    } catch (err) { this.fail('key', err); }
  }
  interactHook() {
    const g = this.g, P = g.player; if ((P.level || 0) !== 0 || this.body.climb || this.body.vault) { return; } let best = null, bd = 1e9; const cand = (d, it) => { if (d < bd) { bd = d; best = it; } };
    this.world.candidates(cand, P.x, P.z); if (!best) return; const cur = g.interact; if (!cur || ['examine', 'sleep', 'thing', 'plot', 'pickup'].includes(cur.kind) || bd < 1.5 || best.thing.kind === 'ladder') g.interact = best;
  }
  decorateInv() {
    const g = this.g, el = g.ui.inv; if (!el) return;
    el.querySelectorAll('.row').forEach(row => {
      const b = row.querySelector('b'); if (!b) return; const m = b.textContent.match(/^(.*?)( x\d+)?$/), name = m[1]; b.style.color = RARITY[rarityOf(name)].color; if (this.items.hasDur(name)) b.textContent += ` [${Math.round(this.items.durOf(name))}%]`;
      const have = [...row.querySelectorAll('button')].map(x => x.textContent); for (const a of this.items.actionsFor(name)) { if (have.includes(a.label) || (name === 'Bandages') || (name === 'Torch')) continue; const bt = document.createElement('button'); bt.textContent = a.label; bt.onclick = () => { a.fn(); g.renderInv(); }; row.appendChild(bt); have.push(a.label); }
    });
    const st = this.body.summary(), h = el.querySelector('.dim'); if (h) h.textContent += ` / Food ${Math.round(this.body.hunger)} / Water ${Math.round(this.body.thirst)} / Stamina ${Math.round(this.body.stamina)}${st.length ? ' / ' + st.join(', ') : ''}`;
  }
  craft(r) {
    const have = k => this.count(k), ok = Object.entries(r.need).every(([k, n]) => have(k) >= n); if (!ok) { this.say('You are missing something.'); return false; }
    if (r.special === 'campfire') return this.fire.placeCampfire();
    for (const [k, n] of Object.entries(r.need)) for (let i = 0; i < n; i++) this.take(k); for (let i = 0; i < (r.count || 1); i++) this.give(r.give);
    this.skills.gain('repair', 2); this.say(`You make: ${r.give}${r.count > 1 ? ' x' + r.count : ''}.`); this.emit('craft', { id: r.id }); return true;
  }
  menuRows() {
    const g = this.g, rows = [{ head: 'Survival' }], b = this.body;
    rows.push({ label: `Food ${Math.round(b.hunger)} · Water ${Math.round(b.thirst)} · Stamina ${Math.round(b.stamina)}${b.summary().length ? ' · ' + b.summary().join(', ') : ''}`, dim: true, fn: () => {}, keep: () => g.play.mainMenu() });
    if (!g.inCar) {
      rows.push({ head: 'Craft more' }); for (const r of RECIPES2) { const ok = Object.entries(r.need).every(([k, n]) => this.count(k) >= n) && (!r.tool || r.tool.some(t => this.have(t))); rows.push({ label: r.name, sub: Object.entries(r.need).map(([k, n]) => `${n} ${k}`).join(' + ') + (r.tool ? ' + ' + r.tool.join('/') : ''), dim: !ok, id: 'craft2_' + r.id, fn: () => ok ? this.craft(r) : this.say(r.hint), keep: () => g.play.mainMenu() }); }
      rows.push({ head: 'Gather' }); rows.push({ label: 'Forage for berries, mushrooms and firewood', id: 'forage', fn: () => this.world.forage() }); rows.push({ label: 'Fill a bottle or drink at the water', id: 'water', dim: !this.world.nearWater(), fn: () => this.world.fillBottle() });
      const kits = this.items.repairables(); if (this.have('Repair kit') || this.have('Gun oil')) rows.push({ label: 'Repair gear (kit or oil)', id: 'repairgear', dim: !kits.length && !this.items.nearVehicle(), fn: () => this.items.repairMenu(this.have('Repair kit') ? 'Repair kit' : 'Gun oil'), keep: () => g.play.mainMenu() });
      rows.push(...this.colony.rows());
    }
    rows.push({ head: 'Records' }); rows.push({ label: `Photo album (${(g.photos || []).length})`, id: 'album', fn: () => this.albumModal() }); rows.push({ label: 'Export or import save', id: 'saveio', fn: () => this.save.dialog() });
    return rows;
  }
  albumModal() { const m = this.ui.modal(`<h3 style="margin:0 0 6px">Photo album</h3>${this.media.albumHtml()}<div style="margin-top:8px"><button id="s2x">Close</button></div>`); m.querySelector('#s2x').onclick = () => m.close(); return m; }
  journalHtml() {
    const b = this.body, st = b.summary(), g = this.g; return `<div class="dim" style="margin-top:10px">Body</div><div>Food ${Math.round(b.hunger)}% · Water ${Math.round(b.thirst)}% · Stamina ${Math.round(b.stamina)}%${st.length ? ' · ' + st.join(', ') : ''}</div>` + this.skills.html() + this.media.albumHtml() + (g.flags.walls_reinforced ? '<div class="dim" style="margin-top:6px">The village walls are reinforced.</div>' : '');
  }
}
