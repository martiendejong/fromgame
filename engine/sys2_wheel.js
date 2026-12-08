// Systems II: the interaction wheel (Q). A radial menu with several actions per object. DATA DRIVEN: every entry is a record in ACTIONS
// { id, label, types: [target types], when(target, S) -> true | false | 'reason string' (disabled), run(target, S) }.
// Other modules may call registerAction(...) to add entries. Target types: npc, creature, body, vehicle, door, drop, plot, thing, fire, object, self.
import { SKILLS, TEACHERS, ITEMS } from './sys2_data.js';

export const ACTIONS = [];
export const registerAction = a => { const i = ACTIONS.findIndex(x => x.id === a.id); if (i >= 0) ACTIONS[i] = a; else ACTIONS.push(a); return a; };
const R = (id, label, types, run, when, soft) => registerAction({ id, label, types, run, when, soft: !!soft });   // soft: only shown when it can be done
const NEVER = /^(Keys|Pistol|Rifle|Talisman)/;
const facing = (n, p) => { const dx = p.x - n.x, dz = p.z - n.z, d = Math.hypot(dx, dz) || 1; return (-Math.sin(n.a || 0) * dx + -Math.cos(n.a || 0) * dz) / d; };   // 1 = the NPC looks right at you

// ---- people
R('talk', 'Talk', ['npc', 'creature'], (t, S) => S.g.openDialog(t.npc || t.creature));
R('trade', 'Trade', ['npc'], (t, S) => S.g.play.tradeMenu(t.npc), t => t.npc.hostile ? 'hostile' : true);
R('give', 'Give', ['npc'], (t, S) => { const rows = [...new Set(S.g.items)].map(n => ({ label: `Give ${n}`, fn: () => S.g.giveItem(n) })); S.menu(`Give to ${t.npc.name}`, rows, 'Esc closes.'); }, (t, S) => S.g.items.length ? true : 'nothing to give');
R('inspect_npc', 'Inspect', ['npc'], (t, S) => { const n = t.npc, tr = n.trust || 0, held = (n.items || []).length; S.say(`${n.name}${n.cast.role ? ', ' + n.cast.role : ''}. ${tr >= 2 ? 'Trusts you.' : tr <= -2 ? 'Distrusts you.' : 'Wary of you.'} ${n.hp < 60 ? 'Looks hurt.' : 'Looks well.'} ${n.cast.skill ? 'Skilled: ' + (SKILLS[TEACHERS[n.cast.skill]] ? SKILLS[TEACHERS[n.cast.skill]].name : n.cast.skill) + '.' : ''} ${tr >= 2 ? (held ? 'Carries ' + n.items.join(', ') + '.' : 'Carries nothing of note.') : held ? 'Their pockets bulge.' : ''}`, 'narrator'); });
R('steal', 'Steal', ['npc'], (t, S) => steal(t.npc, S), t => t.npc.hostile ? 'hostile' : true);
R('invite', 'Invite', ['npc'], (t, S) => S.g.play.invite(t.npc), (t, S) => S.g.car ? (Math.hypot(S.g.car.x - S.g.player.x, S.g.car.z - S.g.player.z) < 14 || S.g.inCar ? true : 'car too far') : 'no car');
R('treat', 'Treat me', ['npc'], (t, S) => { const n = t.npc, line = S.body.treatBy(n); S.g.npcSpeak(n, line); }, (t, S) => t.npc.cast.skill === 'medicine' ? true : 'not a medic', true);
R('learn', 'Learn', ['npc'], (t, S) => learn(t.npc, S), (t, S) => TEACHERS[t.npc.cast.skill] ? true : 'nothing to teach', true);
R('ask_food', 'Ask for food', ['npc'], (t, S) => { const r = window.__req && window.__req.handleRequest && window.__req.handleRequest(S.g, t.npc, 'can I have some food'); S.g.npcSpeak(t.npc, r || 'I have none to spare.'); });
// ---- creatures and bodies
R('inspect_cr', 'Look closely', ['creature'], (t, S) => S.say('Pale skin, a smile that does not move, eyes that do. It is listening to you breathe.', 'narrator'));
R('throw', 'Throw something', ['creature', 'npc', 'object'], (t, S) => S.g.play.throwItem(false), (t, S) => ['Bottle', 'Stone'].some(i => S.have(i)) ? true : 'nothing to throw', true);
R('photo', 'Photo', ['npc', 'creature', 'body', 'vehicle', 'thing', 'object', 'door', 'self'], (t, S) => S.media.photo(), (t, S) => S.media.hasPhone() ? true : 'no phone', true);
R('loot', 'Search body', ['body'], (t, S) => S.g.lootNpc(t.npc)); R('bury', 'Bury', ['body'], (t, S) => S.g.bury(t.npc));
R('inspect_body', 'Examine', ['body'], (t, S) => S.say(`${t.npc.name} is dead. ${(t.npc.items || []).length ? 'There are things in their pockets.' : 'Their pockets are empty.'}`, 'narrator'));
// ---- vehicles
R('enter', 'Get in', ['vehicle'], (t, S) => { const g = S.g; if (t.v === g.car) g.enterCar(); else if (g.hasKey(t.v)) g.enterVehicle(t.v); }, (t, S) => t.v === S.g.car || S.g.hasKey(t.v) ? true : 'locked');
R('trunk', 'Trunk', ['vehicle'], (t, S) => { const rows = []; S.g.play.trunkRows(rows, t.v); S.menu('Trunk', rows, 'Esc closes.'); });
R('repair_v', 'Repair', ['vehicle'], (t, S) => { const rows = []; S.g.play.repairRow(rows, t.v); if (S.have('Repair kit')) rows.push({ label: 'Use a repair kit', fn: () => S.items.repairMenu('Repair kit') }); if (S.have('Spare parts')) rows.push({ label: 'Fit spare parts', fn: () => S.items.use('Spare parts') }); S.menu('Repair', rows, 'Esc closes.'); }, (t, S) => S.g.play.carHp(t.v) < 99 ? true : 'undamaged');
R('refuel', 'Refuel', ['vehicle'], (t, S) => S.g.useItem('Fuel can', 'fuel'), (t, S) => S.have('Fuel can') ? true : 'no fuel can');
R('horn', 'Horn', ['vehicle'], (t, S) => S.g.play.horn(t.v, 'player'));
// ---- doors, things
R('door', 'Open / close', ['door'], (t, S) => S.g.toggleDoor(t.place)); R('barricade', 'Barricade', ['door'], (t, S) => S.g.barricade(t.place), (t, S) => S.have('Planks') ? true : 'no planks');
R('listen', 'Listen', ['door'], (t, S) => { const g = S.g, p = t.place, c = g.nearestCreature && g.nearestCreature(p.at[0], p.at[1], 40); S.say(c && g.isNight() ? 'Something drags its fingers along the wall outside. Slowly.' : 'You hear nothing but your own heartbeat.', 'narrator'); S.skills.gain('sneaking', 0.5); });
R('knock', 'Knock', ['door'], (t, S) => { S.g.makeNoise(t.place.at[0], t.place.at[1], 14); S.say('Knock, knock. Whoever is inside heard it. So did everything else.'); });
R('pickup', 'Pick up', ['drop'], (t, S) => S.g.pickUpDrop(t.drop)); R('tend', 'Tend crops', ['plot'], (t, S) => S.g.tendPlot(t.plot));
R('use_thing', 'Use', ['thing'], (t, S) => S.world.use(t.thing), (t, S) => t.thing.kind === 'secret' && S.world.state[t.thing.id] === 'looted' ? 'empty' : true);
R('inspect_thing', 'Look', ['thing'], (t, S) => S.say({ search: 'Worth a look. People hide useful things in places like this.', secret: 'Something is off here. The dust on the floor is disturbed.', ladder: 'Rungs, worn smooth. It leads up.', stove: 'A cast-iron stove. It still draws.', well: 'Cold, clean water.', work: 'An unfinished project. It needs hands and planks.' }[t.thing.kind] || 'Nothing special.', 'narrator'));
R('use_obj', 'Use', ['object'], (t, S) => S.g.pressF());
// ---- fires
R('fire_cook', 'Cook', ['fire'], (t, S) => S.menu('Cook', S.fire.cookRows(t.f), 'Esc closes.'), (t, S) => t.f.lit ? true : 'cold');
R('fire_wood', 'Add wood', ['fire'], (t, S) => S.fire.addFuel(t.f), (t, S) => S.have('Firewood') ? true : 'no firewood');
R('fire_douse', 'Put out', ['fire'], (t, S) => S.fire.douse(t.f), t => t.f.lit ? true : 'out'); R('fire_relight', 'Relight', ['fire'], (t, S) => S.fire.relight(t.f), t => !t.f.lit ? true : 'burning');
R('fire_take', 'Take lantern', ['fire'], (t, S) => S.fire.pickUp(t.f), t => t.f.kind === 'lantern' ? true : 'not a lantern');
// ---- self
R('s_eat', 'Eat', ['self'], (t, S) => consumeMenu(S, 'food', 'Eat')); R('s_drink', 'Drink', ['self'], (t, S) => consumeMenu(S, 'water', 'Drink'));
R('s_bandage', 'Bandage', ['self'], (t, S) => S.g.useBandage(), (t, S) => S.have('Bandages') ? true : 'no bandages');
R('s_meds', 'Medicine', ['self'], (t, S) => { const rows = ['Antibiotics', 'Splint', 'Painkillers'].filter(n => S.have(n)).map(n => ({ label: n, fn: () => S.body.take(n) })); S.menu('Medicine', rows, 'Esc closes.'); }, (t, S) => ['Antibiotics', 'Splint', 'Painkillers'].some(n => S.have(n)) ? true : 'none');
R('s_radio', 'Radio', ['self'], (t, S) => { if (!S.media.on) S.media.toggle(); else S.menu('Radio', [{ label: 'Next channel', fn: () => S.media.tune(1) }, { label: 'Previous channel', fn: () => S.media.tune(-1) }, { label: 'Switch off', fn: () => S.media.toggle() }], 'Esc closes.'); }, (t, S) => S.have('Radio') ? true : 'no radio');
R('s_light', 'Light', ['self'], (t, S) => { const f = S.fire; if (f.held && f.held.on) f.held.on = false, S.say('You put the light out.'); else S.have('Lantern') ? f.toggleHeld('Lantern') : f.toggleHeld('Torch'); }, (t, S) => S.have('Lantern') || S.have('Torch') || (S.fire.held && S.fire.held.on) ? true : 'no light');
R('s_camp', 'Campfire', ['self'], (t, S) => S.fire.placeCampfire(), (t, S) => S.count('Firewood') >= 3 && (S.have('Matches') || S.have('Lighter')) ? true : 'needs 3 firewood + matches');
R('s_forage', 'Forage', ['self'], (t, S) => S.world.forage()); R('s_water', 'Water', ['self'], (t, S) => S.world.fillBottle(), (t, S) => S.world.nearWater() ? true : 'no water here');
R('s_skills', 'Skills', ['self'], (t, S) => S.say(Object.entries(S.g.skills).map(([k, v]) => `${SKILLS[k].name} ${v.lv}`).join(' · ') + '. Needs: ' + Math.round(S.body.hunger) + '% fed, ' + Math.round(S.body.thirst) + '% hydrated.', 'narrator'));
function consumeMenu(S, kind, title) { const names = [...new Set(S.g.items)].filter(n => ITEMS[n] && ITEMS[n].kind === kind); if (!names.length) { S.say(kind === 'food' ? 'You have nothing to eat.' : 'You have nothing to drink.'); return; } S.menu(title, names.map(n => ({ label: `${n} (${S.count(n)})`, fn: () => S.body.consume(n) })), 'Esc closes.'); }
function learn(n, S) {
  const sk = TEACHERS[n.cast.skill], g = S.g; if (!sk) return; if (n.hostile || (n.trust || 0) < 0) { g.npcSpeak(n, 'I am not teaching you anything.'); return; } const key = 'lesson:' + n.id; if (S.world.state[key] === g.clock.day) { g.npcSpeak(n, 'We did that today. Come back tomorrow.'); return; }
  S.bar(`${n.name} shows you: ${SKILLS[sk].name}`, 6, () => { S.world.state[key] = g.clock.day; S.skills.gain(sk, 22); n.trust = (n.trust || 0) + 0.2; g.clock.min += 0; g.npcSpeak(n, 'Like this. Again, slower. You will get it.'); }, { at: n });
}
function steal(n, S) {
  const g = S.g, P = g.player, lv = S.skills.lv('sneaking'), look = facing(n, P), crouch = g.keys.KeyC ? 0.15 : 0, items = (n.items || []).filter(i => !NEVER.test(i));
  if (n.hostile) return; if (Math.hypot(n.x - P.x, n.z - P.z) > 2.4) { S.say('Too far to reach.'); return; }
  const chance = Math.max(0.08, Math.min(0.9, 0.5 + 0.08 * lv + crouch - (look > 0.3 ? 0.25 : 0) - (n.say > 0 ? 0.1 : 0) - (g.isNight() ? 0 : 0.05)));
  S.bar('Reaching into a pocket', 2.5, () => {
    if (Math.random() < chance) { S.skills.gain('sneaking', 4); if (!items.length) { S.say('Nothing in the pockets.'); return; } const it = items[Math.floor(Math.random() * items.length)]; n.items.splice(n.items.indexOf(it), 1); S.give(it); S.say(`You lift: ${it}. They do not notice.`, 'narrator'); S.emit('steal', { from: n.id, item: it }); }
    else { n.trust = (n.trust || 0) - 2.5; S.skills.gain('sneaking', 1); g.npcSpeak(n, pick(['Hey! Hands off!', 'Did you just try to rob me?', 'I felt that. Get away from me.'])); for (const o of g.npcs) if (o !== n && o.alive && Math.hypot(o.x - P.x, o.z - P.z) < 14) o.trust = (o.trust || 0) - 0.4; S.emit('steal-fail', { from: n.id }); }
  }, { at: n });
}
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---------------------------------------------------------------- the wheel itself
export class Wheel {
  constructor(S) {
    this.S = S; this.open = false; this.items = []; this.sel = 0; this.target = null; const root = document.getElementById('ui'); if (!root) return;
    const el = document.createElement('div'); el.id = 's2wheel'; el.hidden = true; el.style.cssText = 'position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.42);display:flex;align-items:center;justify-content:center;pointer-events:auto;font:14px Georgia,serif;color:#eee'; root.appendChild(el); this.el = el;
    el.addEventListener('mousemove', e => { if (!this.items.length) return; const r = this.ring.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dz = e.clientY - (r.top + r.height / 2); if (Math.hypot(dx, dz) < 36) return; let a = Math.atan2(dx, -dz); if (a < 0) a += 6.2832; this.sel = Math.round(a / (6.2832 / this.items.length)) % this.items.length; this.paint(); });
    el.addEventListener('mousedown', e => { if (e.target === el) this.close(); });
  }
  pickTarget() {
    const S = this.S, g = S.g, it = g.interact; if (!it) return { type: 'self', title: 'You' };
    switch (it.kind) {
      case 'talk': return { type: 'npc', npc: it.target, title: it.target.name }; case 'talkc': return { type: 'creature', creature: it.target, title: 'Creature' };
      case 'loot': case 'bury': return { type: 'body', npc: it.target, title: it.target.name + ' (dead)' };
      case 'entercar': case 'exitcar': return { type: 'vehicle', v: g.car, title: g.car.label || 'Your car' }; case 'entervehicle': case 'locked': return { type: 'vehicle', v: it.target, title: it.target.label };
      case 'door': case 'barricade': return { type: 'door', place: it.target, title: it.target.name ? it.target.name.en : 'Door' }; case 'pickup': return { type: 'drop', drop: it.target, title: it.target.name }; case 'plot': return { type: 'plot', plot: it.target, title: 'Crops' };
      case 'sys2': { const t = it.thing; if (t.kind === 'fire') return { type: 'fire', f: t.f, title: t.f.kind === 'campfire' ? 'Campfire' : 'Lantern' }; return { type: 'thing', thing: t, title: (t.label || t.kind).replace(/ \(F\).*/, '') }; }
      default: return { type: 'object', title: String(it.label || 'Object').replace(/ \(F\).*/, '') };
    }
  }
  actionsFor(tg) { return ACTIONS.filter(a => a.types.includes(tg.type)).map(a => { let w = true; try { w = a.when ? a.when(tg, this.S) : true; } catch { w = false; } return { a, ok: w === true, why: typeof w === 'string' ? w : '' }; }).filter(x => x.ok || !x.a.soft); }
  show(tg) {
    this.target = tg; this.items = this.actionsFor(tg).slice(0, 10); if (tg.type !== 'self') this.items.push({ a: { id: 'self', label: 'Yourself', run: () => this.show({ type: 'self', title: 'You' }), types: [] }, ok: true, why: '', nav: true });
    this.sel = Math.max(0, this.items.findIndex(i => i.ok)); this.render();
  }
  toggle() { if (this.open) return this.close(); const g = this.S.g; if (g.state !== 'play' || g.dead || g.talking || g.pax || g.sleeping) return; this.S.g.computeInteract && this.S.g.computeInteract(); this.open = true; document.exitPointerLock?.(); this.show(this.pickTarget()); this.el.hidden = false; }
  close() { this.open = false; if (this.el) this.el.hidden = true; if (this.S.g.canvas) this.S.g.canvas.focus(); }
  render() {
    const n = this.items.length, Rr = n > 6 ? 150 : 128; this.el.innerHTML = `<div id="s2ring" style="position:relative;width:${Rr * 2 + 130}px;height:${Rr * 2 + 130}px"></div>`; this.ring = this.el.firstChild;
    const c = document.createElement('div'); c.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:92px;height:92px;border-radius:50%;background:rgba(10,10,12,.92);border:1px solid #777;display:flex;align-items:center;justify-content:center;text-align:center;font-size:13px;padding:6px;box-sizing:border-box'; c.textContent = this.target.title; this.ring.appendChild(c);
    this.items.forEach((it, i) => { const a = i / n * 6.2832, x = Math.sin(a) * Rr, y = -Math.cos(a) * Rr, b = document.createElement('button'); b.dataset.id = it.a.id; b.className = 's2w'; b.textContent = it.a.label; b.title = it.why || ''; b.style.cssText = `position:absolute;left:calc(50% + ${x}px);top:calc(50% + ${y}px);transform:translate(-50%,-50%);min-width:84px;padding:7px 10px;border-radius:18px;border:1px solid #888;background:rgba(14,14,18,.95);color:${it.ok ? '#eee' : '#777'};cursor:pointer;font:13px Georgia,serif`; b.onclick = e => { e.stopPropagation(); this.sel = i; this.activate(); }; this.ring.appendChild(b); });
    const f = document.createElement('div'); f.style.cssText = 'position:absolute;left:0;right:0;bottom:-6px;text-align:center;font-size:12px;color:#999'; f.id = 's2hint'; this.ring.appendChild(f); this.paint();
  }
  paint() { this.ring.querySelectorAll('.s2w').forEach((b, i) => { const on = i === this.sel; b.style.borderColor = on ? '#ffd98a' : '#888'; b.style.boxShadow = on ? '0 0 10px #ffb74a' : 'none'; }); const it = this.items[this.sel], h = this.ring.querySelector('#s2hint'); if (h && it) h.textContent = it.ok ? 'Click or Enter · Q or Esc closes' : (it.why ? `Not now: ${it.why}` : ''); }
  activate() { const it = this.items[this.sel]; if (!it) return; if (!it.ok) { this.S.say(it.why ? `Cannot do that now (${it.why}).` : 'Cannot do that now.'); return; } if (it.nav) { it.a.run(); return; } this.close(); try { it.a.run(this.target, this.S); } catch (e) { this.S.fail('wheel:' + it.a.id, e); } }
  key(e) {
    if (!this.open) return false; const c = e.code; if (c === 'KeyQ' || c === 'Escape') { this.close(); return true; } const n = this.items.length;
    if (c === 'ArrowRight' || c === 'ArrowDown' || c === 'KeyD' || c === 'KeyS') { this.sel = (this.sel + 1) % n; this.paint(); return true; } if (c === 'ArrowLeft' || c === 'ArrowUp' || c === 'KeyA' || c === 'KeyW') { this.sel = (this.sel + n - 1) % n; this.paint(); return true; }
    if (c === 'Enter' || c === 'Space' || c === 'KeyF') { this.activate(); return true; } return true;
  }
}
