// AI II · items 8 10: siege events (a big night attack on the Colony House or another house with barricades, defenders in position, waves and a
// morning-after report) and the player's fear / sanity (stress, calming actions, the 'from:fear' window event for visual and audio agents).
const pick = a => a[Math.floor(Math.random() * a.length)];
const fire = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch (e) { /* ignore */ } };

export class Siege {
  constructor(a) { this.a = a; this.g = a.g; this.s = null; this.next = null; this.history = []; this.doneDay = {}; this.card = null; }
  pickPlace() {
    const g = this.g, W = g.world, list = Object.values(W.places).filter(p => p.size && p.protected && p.door && p.fp); const col = W.places.colony && W.places.colony.door ? W.places.colony : null;
    if (col && Math.random() < 0.55) return col; return list.sort((x, y) => g.story.occupants(y).length - g.story.occupants(x).length)[0] || col;
  }
  start(pl, opts = {}) {
    const g = this.g; if (this.s) return this.s; pl = pl || this.pickPlace(); if (!pl) return null; const day = g.clock.day, k = this.a.diff('siege');
    const waves = Math.max(2, Math.min(4, Math.round(2 + day / 6 * k))), size = Math.max(2, Math.min(12, Math.round((2.5 + day * 0.45) * k)));
    this.s = { pl, waves, size, wave: 0, t: 0, nextWave: g.clock.abs + (opts.fast ? 0.3 : 25), spawned: [], phase: 'prep', startHp: pl.talisman ? pl.talisman.hp : 0, defenders: [], startAlive: g.npcs.filter(n => n.alive).map(n => n.id), brokenBarr: 0, dmgNpc: 0 };
    g.say('radio', 'Boyd: Something is gathering out in the trees. All of you, ' + pl.name.en + ' tonight. Bring planks, bring lamps, bring your nerve.'); g.dir.note('siege', `siege at ${pl.id}: ${waves} waves of about ${size}`); fire('from:siege', { phase: 'warning', place: pl.id, waves, size }); this.prep();
    return this.s;
  }
  prep() {
    const g = this.g, s = this.s, pl = s.pl, saySv = g.say; if (pl.door && !pl.barricade) { g.say = () => {}; g.items.push('Planks'); try { g.barricade(pl); } catch (e) { /* ignore */ } g.say = saySv; const i = g.items.lastIndexOf('Planks'); if (!pl.barricade && i >= 0) g.items.splice(i, 1); }
    const pool = g.npcs.filter(n => n.alive && !n.raider && !n.ride && !n.inVan && (n.cast.armed || (!n.cast.timid && !n.cast.stranger) || n.cast.veteran)).slice(0, 7); s.defenders = pool;
    pool.forEach((n, i) => { const p = pl.interior ? pl.interior(Math.random) : [pl.at[0], pl.at[1]]; n.override = { pos: p, until: g.clock.abs + 700 }; n.siegeDef = true; });
    for (const n of g.npcs) if (n.alive && !pool.includes(n) && n.cast.home && !n.ride) n.override = { place: pl.id, until: g.clock.abs + 700 };
  }
  spawnWave() {
    const g = this.g, s = this.s, pl = s.pl, n = Math.round(s.size * (1 + s.wave * 0.35) * 0.8); s.wave++;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = 48 + Math.random() * 30, x = pl.at[0] + Math.cos(a) * d, z = pl.at[1] + Math.sin(a) * d, cs = g.spawnCreature(1, x, z); for (const c of cs) { c.siege = pl; c.alertT = 14; c.alertPos = [pl.doorOut[0], pl.doorOut[1]]; s.spawned.push(c); } }
    g.say('narrator', s.wave === 1 ? 'They come out of the trees all at once, smiling.' : `Another wave. ${n} of them this time, and they know where the door is.`); g.audio.bell && g.audio.bell(); fire('from:siege', { phase: 'wave', wave: s.wave, of: s.waves, count: n }); g.tension = 1;
  }
  step(dt) {
    const g = this.g, s = this.s, c = g.clock; if (!s) { this.schedule(); return; } s.t += dt; const pl = s.pl;
    if (s.phase === 'prep' && g.isNight()) s.phase = 'wave'; if (s.phase === 'wave' && s.wave < s.waves && c.abs >= s.nextWave && g.isNight()) { this.spawnWave(); s.nextWave = c.abs + 38 + Math.random() * 20; }
    // keep the besiegers around the house until morning
    for (const k of s.spawned) { if (k.dead || !g.creatures.includes(k)) continue; if (k.state === 'watch' && !k.fleeing) { if (!k.spot || (k.spotAge = (k.spotAge || 0) + dt) > 14 || Math.hypot(k.spot[0] - k.x, k.spot[1] - k.z) < 1.4) { const a = Math.random() * 6.283, d = 3 + Math.random() * 6; k.spot = [pl.at[0] + Math.cos(a) * (pl.size[0] / 2 + d), pl.at[1] + Math.sin(a) * (pl.size[1] / 2 + d)]; k.spotPlace = pl; k.spotAge = 0; } } }
    for (const n of s.defenders) if (n.alive && !n.hostile && g.clock.abs % 4 < 0.1) n.override = { pos: pl.interior ? pl.interior(Math.random) : pl.at, until: c.abs + 12 };
    if (!g.isNight() && s.phase !== 'prep' && c.min > g.pack.clock.sunrise + 4) this.report();
    if (!g.isNight() && s.phase === 'prep' && c.min > g.pack.clock.sunrise + 8) { this.s = null; }
  }
  schedule() {
    const g = this.g, c = g.clock, m = c.min, P = g.pack.clock; if (g.away || g.state !== 'play' || g.underground || c.day < 4 || this.a.diff('siege') < 0.3) return; if (this.next === null) this.next = c.abs + 1440 * (0.5 + Math.random() * 2);
    if (m >= P.sunset - 55 && m < P.sunset && !this.doneDay[c.day] && c.abs >= this.next) { this.doneDay[c.day] = true; this.next = c.abs + 1440 * (3 + Math.random() * 3) / this.a.diff('siege'); this.start(); }
  }
  report() {
    const g = this.g, s = this.s, pl = s.pl; const alive = id => { const n = g.npcs.find(o => o.id === id); return n && n.alive; }; const lost = s.startAlive.filter(id => !alive(id)).map(id => (g.npcs.find(o => o.id === id) || { name: id }).name);
    const gone = s.spawned.filter(k => !g.creatures.includes(k) || k.dead).length, hurt = g.npcs.filter(n => n.alive && n.siegeDef && n.hp < 70).length, tal = pl.talisman ? Math.round(pl.talisman.hp) : 0, bar = pl.barricade ? Math.round(pl.barricade.hp) : 0, win = !!pl.ai2win;
    const lines = [`Morning at ${pl.name.en}. ${s.wave} wave${s.wave === 1 ? '' : 's'}, about ${s.spawned.length} of them.`, `Beaten or burned off: ${gone}. Defenders hurt: ${hurt}. ${lost.length ? 'Lost: ' + lost.join(', ') + '.' : 'Nobody lost.'}`, `Talisman ${tal}% (was ${Math.round(s.startHp)}%). ${pl.barricade ? 'Barricade holds at ' + bar + '.' : 'The barricade is gone.'}${win ? ' A window is broken.' : ''}`];
    for (const l of lines) g.say('narrator', l); this.history.push({ day: g.clock.day, place: pl.id, waves: s.wave, creatures: s.spawned.length, gone, hurt, lost, tal }); fire('from:siege', { phase: 'report', place: pl.id, waves: s.wave, gone, hurt, lost, talisman: tal });
    for (const n of g.npcs) if (n.siegeDef) { n.siegeDef = false; n.override = null; n.trust = (n.trust || 0) + 1; } if (win) { pl.ai2win = false; pl.hash = undefined; }
    this.showCard(lines); g.dir.note('siege', 'morning report: ' + lines.join(' ')); this.s = null;
  }
  showCard(lines) {
    if (typeof document === 'undefined') return; if (!this.card) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:50%;top:14%;transform:translateX(-50%);max-width:min(560px,86vw);background:rgba(10,12,12,.86);color:#e6e0d0;border:1px solid #6a6454;padding:12px 16px;font:13px/1.45 Georgia,serif;z-index:30;pointer-events:none;transition:opacity .8s;opacity:0'; document.body.appendChild(d); this.card = d; }
    this.card.innerHTML = '<b style="letter-spacing:.12em;font-size:11px;color:#c8b98a">THE MORNING AFTER</b><br>' + lines.join('<br>'); this.card.style.opacity = '1'; setTimeout(() => { if (this.card) this.card.style.opacity = '0'; }, 11000);
  }
}

// ---- fear and sanity (10) ----
export class Fear {
  constructor(a) { this.a = a; this.g = a.g; this.v = 8; this.stage = 0; this.sendT = 0; this.lastSent = -1; this.singT = 0; this.whT = 12; this.bar = null; this.fn = null; }
  get level() { return Math.max(0, Math.min(1, this.v / 100)); }
  bump(x) { this.v = Math.min(100, this.v + x * this.a.diff('fear')); }
  calm(x) { this.v = Math.max(0, this.v - x); }
  sing() { this.singT = 10; this.calm(10); this.g.say('narrator', 'You hum something low and steady. It sounds smaller out here than you hoped, but your hands stop shaking.'); }
  step(dt) {
    const g = this.g, P = g.player; if (g.state !== 'play' || g.dead || P.hp <= 0 || g.sleeping) return; const k = this.a.diff('fear'), night = g.isNight(), pl = g.world.placeAt(P.x, P.z), safe = pl && pl.protected && pl.barrier && !pl.barrier.off && !g.inCar; let dv = 0;
    if (night && !safe) dv += g.torchOn ? 0.35 : 0.6; if (g.underground) dv += g.torchOn ? 0.3 : 0.8; if (safe) dv -= 0.3; if (!night && !g.underground) dv -= 1.4; if (g.inCar && !night) dv -= 0.6;
    let near = 99, n3 = 0; for (const c of g.creatures) { if (c.sleeping || c.down > 0) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < 28 && g.clearShot(c.x, c.z, P.x, P.z)) { dv += (28 - d) / 28 * 2.6 * (c.pers === 'aggressive' ? 1.2 : 1); n3++; } near = Math.min(near, d); } void n3;
    dv *= dv > 0 ? k : 1; if (g.talking && g.talking.alive !== false && !g.creatures.includes(g.talking)) dv -= 4; else { let friend = false; for (const n of g.npcs) if (n.alive && !n.hostile && !n.raider && (n.trust || 0) > 0 && Math.hypot(n.x - P.x, n.z - P.z) < 6) { friend = true; break; } if (friend) dv -= 0.9; }
    if (this.singT > 0) { this.singT -= dt; dv -= 2; } if (g.torchOn && night) dv -= 0.15; this.v = Math.max(0, Math.min(100, this.v + dv * dt)); if (near < 40 && night) g.tension = Math.max(g.tension, 0.15 + this.level * 0.5);
    const st = this.v < 22 ? 0 : this.v < 48 ? 1 : this.v < 75 ? 2 : 3; if (st !== this.stage) { this.stage = st; this.send(true); if (st >= 2 && !this.warned) { this.warned = true; g.say('narrator', 'Your breath comes short. Every shadow has a smile in it.'); } if (st === 0) this.warned = false; }
    this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 0.5; if (Math.abs(this.level - this.lastSent) > 0.02) this.send(false); }
    if (st >= 3) { this.whT -= dt; if (this.whT <= 0) { this.whT = 18 + Math.random() * 18; g.say('narrator', pick(['Something said your name, close to your ear. Nothing is there.', 'You are sure the tree moved. It did not.', 'Your own footsteps have a second set under them.'])); g.audio.thump && g.audio.thump(0.35, 60); } }
    this.ui();
  }
  send(force) { this.lastSent = this.level; fire('from:fear', { level: this.level, stage: this.stage, value: this.v, calming: this.singT > 0 }); void force; }
  ui() {
    if (typeof document === 'undefined') return; if (!this.bar) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:12px;bottom:12px;width:90px;font:10px Georgia,serif;color:#b8b2a0;letter-spacing:.1em;z-index:5;pointer-events:none;opacity:0;transition:opacity .6s'; d.innerHTML = 'NERVES<div style="height:4px;background:#2b2b2b;margin-top:2px"><div style="height:4px;width:0;background:#a8473a"></div></div>'; document.body.appendChild(d); this.bar = d; this.fn = d.querySelector('div > div'); }
    const lv = this.level, show = lv > 0.2 && this.g.state === 'play'; this.bar.style.opacity = show ? '0.9' : '0'; if (this.fn) { this.fn.style.width = Math.round(lv * 100) + '%'; this.fn.style.background = lv > 0.75 ? '#c0392b' : lv > 0.48 ? '#c9812e' : '#8a8f6a'; }
  }
}
