// Story round 2: world events (#79): storm, outbreak, fire spread, power loss. Each has a warning, a run and an aftermath.
// State: g.story.r2.wev = { kind, phase: 'warn'|'active'|'after', startAt, endAt, data, log[], lastEnd }. One event at a time; scheduled at dawn from the season
// weights in worlds/from/canon_r2.js, or started by a story event op (worldEvent), or by the game master (world_event, at most one per two days).
// Window events: 'from:power' { on:boolean } is dispatched for the power loss (and by the storm when it takes the power); 'from:thunder' in the storm;
// every phase change also dispatches 'from:r2' { kind: 'worldEvent', event, phase }.
import { seasonOf, SEASON_STATE } from '../worlds/from/canon_r2.js';

const KINDS = ['storm', 'outbreak', 'fire', 'power'];
const LEAD = { storm: 90, outbreak: 0, fire: 30, power: 12 };

export function installWorldEvents(R) {
  const g = R.g, S = () => R.s.wev;
  const houses = () => g.story.houses().filter(h => g.story.talismanOk(h));
  const first = n => (n && n.name ? n.name.split(' ')[0] : 'Someone');
  const boyd = () => { const b = R.npc('boyd'); return b && b.alive ? b : null; };
  const warnLine = (boydText, plain) => { if (boyd()) { R.say('radio', 'Boyd: ' + boydText); g.audio.radio && g.audio.radio(); } else R.say('narrator', plain); };
  const power = on => { g.flags.power_out = !on; try { window.dispatchEvent(new CustomEvent('from:power', { detail: { on, by: 'story_r2' } })); } catch { /* no window */ } };
  const phase = (kind, ph, extra) => { const w = S(); w.phase = ph; R.mem.add('world', `${kind}: ${ph}`); R.event('worldEvent', Object.assign({ event: kind, phase: ph }, extra || {})); };
  const dispatchThunder = () => { try { window.dispatchEvent(new CustomEvent('from:thunder', { detail: { delay: 1.2, distance: 0.4, intensity: 0.8 } })); } catch { /* */ } g.thunder = 0.3; };

  const H = {
    // ------------------------------------------------------------------ storm
    storm: {
      warn(w) { warnLine(`The barometer is dropping fast. A storm is coming, maybe ${Math.round(LEAD.storm / 60 * 10) / 10} hours. Check the roofs and the talismans.`, 'The air goes heavy and the birds fall silent. A storm is coming.'); g.setObjective('A storm is coming: check the roofs and talismans before it hits.'); },
      begin(w) { if (g.weather) { g.weather.type = 'rain'; g.weather.thunderT = 5; } g.flags.storm_active = true; g.tension = Math.min(1, g.tension + 0.15); w.data.hit = []; w.data.step = 0; R.say('narrator', 'The storm breaks. Rain hammers the roofs and the street turns to a river.'); w.endAt = R.abs + 100 + Math.round(R.rngFor('storm', R.day)() * 40); dispatchThunder(); },
      step(w) {
        w.data.step++; dispatchThunder(); const hs = houses().filter(h => !w.data.hit.includes(h.id)); const rr = R.rngFor('stormhit', R.abs | 0);
        if (hs.length && rr() < 0.6) { const h = hs[Math.floor(rr() * hs.length)]; w.data.hit.push(h.id); g.settlement.damage(h.id, 18 + Math.round(rr() * 22)); R.say('narrator', `A branch comes down on ${h.name.en}; you hear the roof give.`); if (rr() < 0.5) g.crackTalisman(h.id, 6 + Math.round(rr() * 8)); }
        if (w.data.step === 3 && rr() < 0.4 && !g.flags.power_out) { power(false); R.say('narrator', 'A pole goes down somewhere. Every light in town dies at once.'); w.data.power = true; }
      },
      end(w) {
        g.flags.storm_active = false; g.flags.storm_day = R.day; if (w.data.power) power(true); const n = w.data.hit.length;
        R.say('narrator', n ? `The storm passes. ${n} building${n > 1 ? 's' : ''} took damage; the street is full of branches and people with ladders.` : 'The storm passes with a lot of noise and no real damage. People stand in doorways, not quite believing it.'); R.clues.add('storm_aftermath');
        for (const o of g.npcs) if (o.alive && o.cast && o.cast.skill === 'repair') o.trust = Math.min(6, (o.trust || 0) + 0.5); g.tension = Math.max(0, g.tension - 0.1);
      },
      stepEvery: 20,
    },
    // ------------------------------------------------------------------ outbreak
    outbreak: {
      warn(w) {
        const c = R.alive().filter(n => n.id !== 'creature' && n.cast && !n.hostile); if (!c.length) { w.data.abort = true; return; } const rr = R.rngFor('sick', R.day), A = c[Math.floor(rr() * c.length)]; A.sick = R.day; A.mood = 'sick'; w.data.cases = [A.id]; w.data.src = 'well'; w.startAt = R.abs + 1;
        R.say('narrator', `${first(A)} coughs into a sleeve in the diner, and it is not a small cough. Their face is the grey of old candles.`); warnLine('Someone is sick. Keep them apart and go to Fatima if you have a fever. Do not drink from the well until I say so.', 'A rumour of fever goes round the street.'); g.setObjective('A fever is spreading. Get medicine from the clinic and treat the sick.');
      },
      begin(w) { if (w.data.abort) return; w.endAt = R.abs + 1440 * 4; g.flags.outbreak_active = true; },
      step(w) { H.outbreak.daily(w); }, stepEvery: 1440,
      daily(w) {
        const sick = R.alive().filter(n => n.sick); const rr = R.rngFor('spread', R.abs | 0);
        const medic = R.npc('fatima'); if (medic && medic.alive && R.s.clinic.stock > 0 && sick.length) { for (const n of sick.slice(0, 2)) { if (R.s.clinic.stock <= 0) break; R.s.clinic.stock--; H.outbreak.cure(n, medic); } }
        for (const n of R.alive().filter(n => n.sick)) {
          if (R.day - n.sick >= 3 && rr() < 0.5 && !w.data.died) { w.data.died = true; R.say('narrator', `${first(n)} did not wake this morning. The fever took them quietly.`); g.killNpc(n, false); continue; }
          const near = R.alive().filter(o => !o.sick && o.id !== n.id && o.cast && Math.hypot(o.x - n.x, o.z - n.z) < 14); if (near.length && rr() < 0.6) { const o = near[Math.floor(rr() * near.length)]; o.sick = R.day; o.mood = 'sick'; w.data.cases.push(o.id); R.say('narrator', `${first(o)} has started to cough too.`); }
        }
        w.data.died = false; if (!R.alive().some(n => n.sick)) w.endAt = R.abs;
      },
      cure(n, by) { n.sick = 0; n.mood = undefined; n.trust = Math.min(6, (n.trust || 0) + 0.8); R.say('narrator', `${first(by)} gives ${first(n)} a dose of medicine. By afternoon the colour is back in their face.`); g.flags.outbreak_cured = (g.flags.outbreak_cured || 0) + 1; },
      end(w) { g.flags.outbreak_active = false; for (const n of g.npcs) if (n.sick) { n.sick = 0; n.mood = undefined; } g.flags.outbreak_day = R.day; R.say('narrator', 'The fever breaks across town like a held breath. People start to touch each other again, carefully.'); R.clues.add('outbreak_source'); g.tension = Math.max(0, g.tension - 0.1); },
    },
    // ------------------------------------------------------------------ fire
    fire: {
      warn(w) {
        const hs = houses().filter(h => !h.inside(g.player.x, g.player.z)); if (!hs.length) { w.data.abort = true; return; } const rr = R.rngFor('fire', R.day), h = hs[Math.floor(rr() * hs.length)]; w.data.target = h.id; w.data.burned = [];
        R.say('narrator', `You smell smoke on the wind, thin and sweet, from the direction of ${h.name.en}.`); warnLine(`I smell smoke near ${h.name.en}. Somebody check it. Everyone keep their buckets close.`, 'Somebody shouts about smoke.'); g.setObjective('Smoke near ' + h.name.en + '. Help put out the fire or save people from the smoke.');
      },
      begin(w) { const h = g.world.places[w.data.target]; if (!h) { w.endAt = R.abs; return; } H.fire.burn(w, h); w.endAt = R.abs + 90; g.flags.fire_active = true; g.tension = Math.min(1, g.tension + 0.2); },
      burn(w, h) { w.data.burned.push(h.id); g.story.burnHouse(h); R.say('narrator', `${h.name.en} is on fire. The talisman is gone from its door, and people run with buckets.`); R.event('fire', { place: h.id }); },
      step(w) {
        if (w.data.burned.length >= 3) return; const last = g.world.places[w.data.burned[w.data.burned.length - 1]]; if (!last) return; const rr = R.rngFor('spread', R.abs | 0);
        if (g.weather && g.weather.type === 'rain') { R.say('narrator', 'Rain falls on the fire and slows it, hissing.'); return; }
        const nx = houses().filter(h => !w.data.burned.includes(h.id) && Math.hypot(h.at[0] - last.at[0], h.at[1] - last.at[1]) < 70).sort((a, b) => Math.hypot(a.at[0] - last.at[0], a.at[1] - last.at[1]) - Math.hypot(b.at[0] - last.at[0], b.at[1] - last.at[1]))[0];
        if (nx && rr() < 0.65 - 0.15 * (g.flags.outbreak_active ? 1 : 0)) H.fire.burn(w, nx); else R.say('narrator', 'A line of people with buckets holds the fire at the last wall.');
      }, stepEvery: 20,
      end(w) {
        g.flags.fire_active = false; g.flags.fire_day = R.day; for (const id of w.data.burned) { const h = g.world.places[id]; if (h) { h.burning = 0; g.settlement.damage(id, 60); } }
        const n = w.data.burned.length; R.say('narrator', `The fire is out. ${n} house${n > 1 ? 's' : ''} burned; what the fire left is black and still smoking. Those who lost their beds are sleeping on the floors of the others.`); R.clues.add('fire_cause'); g.tension = Math.max(0, g.tension - 0.05);
        for (const o of g.npcs) if (o.alive && o.cast && (o.cast.skill === 'guard' || o.cast.skill === 'repair')) o.trust = Math.min(6, (o.trust || 0) + 0.4);
      },
    },
    // ------------------------------------------------------------------ power loss
    power: {
      warn(w) { power(true); try { window.dispatchEvent(new CustomEvent('from:power', { detail: { on: true, flicker: true, by: 'story_r2' } })); } catch { /* */ } R.say('narrator', 'The bulbs flicker and sing. For a moment every lit window in town dims together.'); },
      begin(w) { power(false); const mech = R.alive().some(n => n.cast && n.cast.skill === 'mechanic'); w.endAt = R.abs + Math.round((90 + R.rngFor('pw', R.day)() * 90) * (mech ? 0.6 : 1)); g.blackout(R.abs % 2 ? 4 : 6); g.tension = Math.min(1, g.tension + 0.12); R.say('narrator', 'The lights go out. The hum you did not know you were hearing stops, and the dark settles in like water.'); g.setObjective('The power is out. Candles, torches, and doors held shut.'); },
      step(w) { if (g.isNight() && R.rngFor('pwn', R.abs | 0)() < 0.3) R.say('narrator', 'In the dark the sounds are louder, and nearer, and kinder than they should be.'); }, stepEvery: 30,
      end(w) { power(true); g.flags.power_day = R.day; R.say('narrator', 'The power returns all at once: a lurch, a hum, and a hundred windows turn gold. Somebody laughs, then stops.'); R.clues.add('power_cause'); g.tension = Math.max(0, g.tension - 0.08); },
    },
  };

  const W = {
    KINDS,
    season() { return seasonOf(R.day); },
    seasonState() { return SEASON_STATE[W.season().id]; },
    active() { return S().kind; },
    // start a world event; false when one is already running or the kind is not allowed
    start(kind, opt = {}) {
      if (!KINDS.includes(kind)) return false; const w = S(); if (w.kind) return false; if (g.state !== 'play' && !opt.force) return false;
      Object.assign(w, { kind, phase: 'warn', startAt: R.abs + (opt.immediate ? 1 : LEAD[kind]), endAt: 0, data: {}, by: opt.by || 'story', nextStep: 0 }); R.mem.add('world', `${kind} warning`); R.event('worldEvent', { event: kind, phase: 'warn' });
      try { H[kind].warn(w); } catch (e) { console.warn('wev warn', e); w.kind = null; return false; } if (w.kind && H[kind].stepEvery && !opt.noStep) w.nextStep = w.startAt + H[kind].stepEvery; return true;
    },
    stop() { const w = S(); if (!w.kind) return; const k = w.kind; try { if (w.phase !== 'warn' && !w.data.abort) H[k].end(w); } catch (e) { console.warn('wev end', e); } w.log.push({ kind: k, day: R.day }); w.lastEnd = R.abs; Object.assign(w, { kind: null, phase: null, data: {} }); },
    onMinute(m) {
      const w = S(), c = g.pack.clock; if (g.away || g.state !== 'play') return;
      if (m === c.sunrise + 12 && R.s.wev.kindDay !== R.day) { w.kindDay = R.day; W.schedule(); }
      if (!w.kind) return; const k = w.kind, h = H[k];
      if (w.phase === 'warn' && R.abs >= w.startAt) { phase(k, 'active'); try { h.begin(w); } catch (e) { console.warn('wev begin', e); } if (!w.endAt) w.endAt = R.abs + 60; if (w.data.abort) w.endAt = R.abs; if (w.phase === 'active' && !w.nextStep && h.stepEvery) w.nextStep = R.abs + h.stepEvery; return; }
      if (w.phase === 'active') { if (h.step && w.nextStep && R.abs >= w.nextStep) { w.nextStep = R.abs + h.stepEvery; try { h.step(w); } catch (e) { console.warn('wev step', e); } } if (R.abs >= w.endAt) { phase(k, 'after'); W.stop(); } }
    },
    // dawn: maybe plan an event, weighted by the season, never two in a row, not before day 2
    schedule() {
      try { if (window.__settings && window.__settings.worldEvents === false) return; } catch { /* */ } const w = S(), day = R.day; if (w.kind || day < 2 || R.abs - w.lastEnd < 1440 * 1.2) return; const se = W.season(), rr = R.rngFor('wev', day), p = 0.34 + Math.min(0.2, day * 0.015); if (rr() > p) return;
      const weights = KINDS.map(k => ({ k, w: (se[k] ?? 1) * (k === w.last ? 0.2 : 1) * (k === 'outbreak' && day < 3 ? 0 : 1) * (k === 'fire' && g.flags.fire_day === day - 1 ? 0.2 : 1) })); let t = weights.reduce((a, b) => a + b.w, 0), x = rr() * t, pick = weights[0].k; for (const o of weights) { x -= o.w; if (x <= 0) { pick = o.k; break; } }
      w.last = pick; W.start(pick, { by: 'season' });
    },
    tick(d) {
      const w = S(); if (!w.kind || w.phase !== 'active') return; const P = g.player;
      if (w.kind === 'fire') { for (const id of w.data.burned || []) { const h = g.world.places[id]; if (h && h.inside && h.inside(P.x, P.z)) { w.data.smoke = (w.data.smoke || 0) + d; if (w.data.smoke > 2) { w.data.smoke = 0; g.hurtPlayer && g.hurtPlayer(4, 'fire', 'smoke'); R.say('system', 'Smoke fills your lungs. Get out of the burning house!'); } } } }
      if (w.kind === 'outbreak') { const sick = R.alive().filter(n => n.sick && Math.hypot(n.x - P.x, n.z - P.z) < 3.5); if (sick.length && !g.flags.fever) { w.data.exp = (w.data.exp || 0) + d * sick.length; if (w.data.exp > 20 && R.rngFor('fever', R.abs | 0)() < 0.2) { g.flags.fever = R.day; R.say('narrator', 'Your head is hot and your hands will not stop shaking. You caught it. A dose of medicine from the clinic would clear it.'); } } if (g.flags.fever) { w.data.fv = (w.data.fv || 0) + d; if (w.data.fv > 12 && g.player.hp > 35) { w.data.fv = 0; g.player.hp -= 1.5; } } }
    },
    curePlayer() { if (g.flags.fever) { g.flags.fever = 0; R.say('narrator', 'The fever lets go of you slowly, like a hand off a rope.'); return true; } return false; },
    cureNpc(n) { if (n && n.sick) { H.outbreak.cure(n, { name: 'You' }); return true; } return false; },
    sickList() { return R.alive().filter(n => n.sick); },
  };
  return W;
}
