// Story round 2: the hidden puzzle (#39) and the endings (#78).
//   Surface hatch under the inverted tree: nine dials, each A..G or a dash. The solution is the bottle tree melody (eight notes) and a silent ninth.
//   Bunker door in the tunnels: nine dials 0..9, the code is spread over the run as clues (1864, seven altars, three terminals, eight notes, nine dials, silence)
//   and is also broadcast by the numbers station (shifted by a run-specific amount; the shift is written in the lighthouse log).
//   Control room: three terminals (OBSERVER, CARETAKER, ARCHITECT) and three switches (ACCESS, OBSERVATION, RESET). Each switch is an ending.
//   More endings: stay (settle in the town), join (go with the creatures), deal (the Man in Yellow's way out). Endings and perks persist in localStorage 'from.ngplus'.
export const NOTES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', '-'];
export const HATCH = ['A', 'C', 'E', 'D', 'C', 'G', 'A', 'E', '-'];   // = the first eight notes of the nine-note motif in A minor, then silence
export const BUNKER = [1, 8, 6, 4, 7, 3, 8, 9, 0];                     // 1864 · seven altars · three terminals · eight notes · nine dials · silence
const NG_KEY = 'from.ngplus';
const clip = (s, n) => String(s || '').slice(0, n);
export const loadNg = () => { try { return Object.assign({ endings: {}, perks: [], next: false, total: 0 }, JSON.parse(localStorage.getItem(NG_KEY) || '{}')); } catch { return { endings: {}, perks: [], next: false, total: 0 }; } };
const saveNg = ng => { try { localStorage.setItem(NG_KEY, JSON.stringify(ng)); } catch { /* storage blocked */ } };

const PERKS = {
  access: { name: 'Exit memory', text: 'You remember the way down.', apply: R => { R.clues.add('hatch_hint'); R.clues.add('melody_heard'); } },
  observation: { name: 'Observer pass', text: 'You know what the terminals are called.', apply: R => { R.clues.add('three_terminals'); R.clues.add('year_1864'); R.g.items.push('Observer pass'); } },
  reset: { name: 'Echo', text: 'Eight notes follow you into the new run.', apply: R => { R.clues.add('melody_heard'); R.g.items.push('Bandages', 'Bandages'); } },
  stay: { name: 'Roots', text: 'The town remembers you; the pantry starts fuller.', apply: R => { R.g.settlement.meals += 3; R.g.settlement.food += 6; } },
  join: { name: 'Quiet steps', text: 'The creatures are a little less sure of you.', apply: R => { R.g.favor = Math.max(R.g.favor, 0.6); } },
  deal: { name: 'Small print', text: 'You can read the fine print on what is offered.', apply: R => { R.g.items.push('Magnifier'); R.clues.add('yellow_deal'); } },
};

export function installPuzzle(R) {
  const g = R.g;
  const names = list => list.length ? list.slice(0, 4).join(', ') + (list.length > 4 ? ' and others' : '') : 'nobody';
  const stats = () => {
    const npcs = g.npcs.filter(n => n.cast && n.id !== 'creature'), alive = npcs.filter(n => n.alive), dead = npcs.filter(n => !n.alive), allies = alive.filter(n => (n.trust || 0) >= 2);
    return { days: R.day, alive, dead, allies, clues: Object.keys(R.s.clues).length, favor: g.favor, attempts: R.s.puz.attempts, topics: Object.keys(R.s.topics).filter(k => R.s.topics[k].state === 'learned').length };
  };
  // ---- endings
  const ENDS = {
    access: { title: 'The Door', over: true, perk: 'access', body: st => [
      'You throw the first switch. Somewhere above you every talisman in town goes dark at once, and nothing comes out of the woods to take advantage of it.',
      st.allies.length ? `${names(st.allies.map(n => n.name.split(' ')[0]))} follow${st.allies.length > 1 ? '' : 's'} you up the ladder, and you hold the hatch for them one by one.` : 'You climb up the ladder alone, and hold the hatch for nobody, because nobody comes.',
      `The road is a road again. It is a long walk to the first sign, and it says Millbrook, and the number on it is a number you recognise. ${st.dead.length ? `${st.dead.length} you knew stay behind, and you do not look back at the trees.` : 'Nobody you knew is left behind.'} Somewhere a clock is wrong by exactly the amount you would expect.`] },
    observation: { title: 'The Watcher', over: true, perk: 'observation', body: st => [
      'You throw the second switch. The terminals brighten, and a hundred small windows open on the town: every porch, every kitchen, every sleeper.',
      `You can see ${st.alive.length} people who think they are alone. You know what each of them said to you, and what they said about you. The room is warm, and it keeps the nights short for those you choose.`,
      'Nobody comes to relieve you. In time you stop counting days, which is a kind of staying and a kind of leaving.'] },
    reset: { title: 'Reset', over: true, perk: 'reset', body: st => [
      'You throw the third switch. The hum climbs to a note you can feel in your teeth, then to a silence that has a shape.',
      `When it ends the town is exactly as it was on the first evening. ${st.allies.length ? `${names(st.allies.map(n => n.name.split(' ')[0]))} greet you as a stranger, with the same kindness as before.` : 'Everyone greets you as a stranger.'}`,
      'You remember the eight notes. Perhaps that is enough to begin differently.'] },
    stay: { title: 'The Town', over: false, perk: 'stay', body: st => [
      `You stop looking at the road. You count the stones, you learn who sleeps badly, you carry the water. After ${st.days} days the nights are something you do rather than endure.`,
      `${st.alive.length} people are alive in town, ${st.allies.length} of them would open a door for you in the dark. That is a better wage than most places pay.`,
      'You could still go. The hatch is still there. But you plant something in the plot by the diner, and it comes up.'] },
    join: { title: 'The Smile', over: true, perk: 'join', body: st => [
      'You step off the porch at dusk and the creatures do not part for you; they close around you, gently, like a congregation.',
      'They are warm, which you did not expect. They tell you what each of them was, and the names are the names on the chapel register.',
      `The town hears you walk out. ${st.alive.length} doors stay shut. In the morning there are one fewer footprints in the street than there should be, and one more bottle on the tree.`] },
    deal: { title: 'The Small Print', over: false, perk: 'deal', body: st => [
      'You say yes before the man in yellow finishes the sentence, and he looks a little disappointed, which you did not know he could.',
      'The way out is real. It is also not the way he said. You step through, and the town shrinks into a snow globe on a shelf that has your handwriting on the label.',
      `You are free, and you owe. ${st.days} days of a life are left in a pocket you cannot find. The shelf is long, and you are told there are many others.`] },
  };
  const P = {
    endings: { defs: ENDS, trigger(id) { return P.end(id); } },
    // ---- dial helpers
    cycle(kind, i) { const t = R.s.puz.trial; const a = t[kind] = t[kind] || new Array(9).fill(0); a[i] = (a[i] + 1) % (kind === 'hatch' ? NOTES.length : 10); return a; },
    tryHatch(code) { const s = R.s.puz, arr = (code || []).map(c => String(c).toUpperCase()); let ok = 0; for (let i = 0; i < 9; i++) if (arr[i] === HATCH[i]) ok++; s.tries++; return { ok, open: ok === 9 }; },
    tryBunker(code) { const s = R.s.puz; let ok = 0; for (let i = 0; i < 9; i++) if (+(code || [])[i] === BUNKER[i]) ok++; s.tries++; return { ok, open: ok === 9 }; },
    openHatch() { const s = R.s.puz; if (s.hatch) return; s.hatch = 1; g.flags.hatch_open = true; R.clues.add('hatch_seen'); R.clues.add('hatch_open'); R.clues.add('melody_notes'); R.say('narrator', 'The nine dials settle with a sound like a held breath let go. The hatch lifts a hand\'s width on its own, and warm air rises with a hum in it.'); g.tension = Math.min(1, g.tension + 0.1); R.event('hatch'); },
    openBunker() { const s = R.s.puz; if (s.bunker) return; s.bunker = 1; g.flags.bunker_open = true; R.clues.add('bunker_open'); R.say('narrator', 'The dials fall into line. A bolt the size of an arm slides back inside the steel, and the door breathes out cold air that smells of dust and machine oil.'); g.tension = Math.min(1, g.tension + 0.1); R.event('bunker'); },
    registerThings() {
      const W = g.world, tree = W.places.invertedtree, at = tree && tree.at || [330, -310];
      R.addThing('hatch', at[0] + 2, at[1] + 2, 6, 'Examine the roots and the hatch', () => P.hatchPanel());
      const sealed = W.interactables.find(i => i.id === 'ug:sealed'); if (sealed) { sealed.kind = 'r2'; sealed.r2 = 'bunker'; sealed.label = 'Examine the sealed steel door'; R.things.set('bunker', { it: sealed, run: () => P.bunkerPanel() }); }
    },
    dialPanel(title, intro, kind, solved, onSolve, onOpen) {
      const sym = i => kind === 'hatch' ? NOTES[(R.s.puz.trial[kind] || [])[i] || 0] : String((R.s.puz.trial[kind] || [])[i] || 0), msg = { t: '' };
      R.panel(title, () => solved() ? ({ html: '<p>The dials stand aligned. The way is open, and the hum behind it is waiting.</p>', buttons: [{ label: 'Go in', cls: 'pri', fn: () => { P.enterControl(); return 'close'; } }] }) : ({
        html: `<p>${intro()}</p><p class="dim">${msg.t}</p>`, buttons: [
          ...Array.from({ length: 9 }, (_, i) => ({ label: `<b style="font-size:22px">${sym(i)}</b>`, style: 'width:30%', fn: () => { P.cycle(kind, i); R.g.audio.pluck && R.g.audio.ctx && R.g.audio.pluck(220 * Math.pow(2, (((R.s.puz.trial[kind] || [])[i] || 0)) / 7), R.g.audio.ctx.currentTime, 0.05); } })),
          { label: solved() ? 'It is open' : 'Try the dials', cls: 'pri', fn: () => { const a = (R.s.puz.trial[kind] || new Array(9).fill(0)), code = kind === 'hatch' ? a.map(x => NOTES[x]) : a; const r = onSolve(code); if (r.open) { msg.t = 'Click. Click. Click.'; onOpen(); } else { msg.t = r.ok >= 7 ? `${r.ok} of nine dials seat themselves; the rest feel almost right.` : r.ok >= 4 ? `${r.ok} of nine dials click into place.` : `Only ${r.ok} of nine dials click. The rest turn freely.`; g.tension = Math.min(1, g.tension + 0.01); } } }]
      }));
    },
    hatchPanel() {
      R.clues.add('hatch_seen'); const s = R.s.puz;
      if (s.hatch) return R.panel('The hatch', () => ({ html: '<p>The hatch stands open. A steel ladder drops into a hum you feel in your chest. The tree above you grows downward into the dark and does not seem to mind.</p>', buttons: [{ label: 'Climb down', cls: 'pri', fn: () => { P.enterControl(); return 'close'; } }] }));
      P.dialPanel('A hatch among the roots', () => 'Among the roots of the tree that grows downward is a steel hatch with nine dials in a grid. Each dial turns through A to G and a blank. Eight of them are notes. The ninth, the book on the lectern said, never sings.', 'hatch', () => !!s.hatch, c => P.tryHatch(c), () => P.openHatch());
    },
    bunkerPanel() {
      R.clues.add('bunker_door_seen'); const s = R.s.puz;
      if (s.bunker) return P.enterControl();
      P.dialPanel('The sealed steel door', () => 'A steel door in the rock with nine round dials in a grid. Each turns from 0 to 9. Behind it, a very faint hum. People have tried birthdays, phone numbers, the number of nights. Nobody has asked what the numbers are <i>for</i>.', 'bunker', () => !!s.bunker, c => P.tryBunker(c), () => P.openBunker());
    },
    // ---- the control room
    terminalText(which) {
      const st = stats(), L = R.s.mem.lines.filter(l => l.k !== 'death').slice(-7).map(l => `&gt; day ${l.d}: ${l.t}`).join('<br>');
      if (which === 'OBSERVER') return `<pre style="white-space:pre-wrap">OBSERVER / SUBJECT LOG
&gt; subject arrived day 1 by road, opening "${R.g.story.scenario ? R.g.story.scenario.id : 'unknown'}"
&gt; days observed: ${st.days}; clues gathered: ${st.clues}; escape attempts: ${st.attempts}
&gt; residents recorded alive: ${st.alive.length}; recorded dead: ${st.dead.length} (${names(st.dead.map(n => n.name.split(' ')[0]))})
${L}
&gt; note: nothing here is hidden from the observer. It is hidden from the observed.</pre>`;
      if (which === 'CARETAKER') return `<pre style="white-space:pre-wrap">CARETAKER / MAINTENANCE
&gt; talisman units: permission tokens for door access control. They are not charms. Wear: 0.05 per minute near a creature.
&gt; night population: reconstructed residents of the original settlement (reg. 1864), rebuilt each dusk from stored patterns, smiling by default.
&gt; they cannot cross a valid token. They can be taught to ask politely.
&gt; unit stamped CARETAKER found in sample: ${R.s.clinic.autopsies >= 3 ? 'confirmed' : 'not yet examined'}.
&gt; season state: ${R.wev.season().label}; events raised this cycle: ${R.s.wev.log.length}.</pre>`;
      return '';
    },
    architect: [
      ['Who built this place?', 'A committee, long ago, which no longer meets. Its minutes are the only residents who have never left.'],
      ['Why am I here?', 'You were selected by a process that is neither cruel nor kind. It is a schedule, and you are on it.'],
      ['Can I leave?', 'Yes. At a cost that is different for every observer. There are three switches, and each is a way out. None is the way you came in.'],
    ],
    controlRender() {
      const cr = R.s.puz.cr; cr.read = cr.read || {}; cr.asked = cr.asked || []; const done = !!(cr.read.OBSERVER && cr.read.CARETAKER); R.clues.add('three_terminals');
      const mark = n => { cr.read[n] = true; R.clues.add('control_' + n.toLowerCase()); };
      if (cr.view === 'confirm') { const sw = cr.pick, d = { ACCESS: 'Every token in town goes dark and the way up opens. Those who trust you may follow. Nothing here is the same afterwards.', OBSERVATION: 'You take the chair. The town is yours to see and, a little, to steer. You do not leave.', RESET: 'The town starts again from the first evening. Everything you learned stays with you and nobody else.' }[sw];
        return { html: `<p><b>${sw}</b></p><p>${d}</p><p class="dim">There will be no second switch.</p>`, buttons: [{ label: 'Throw the switch', cls: 'pri', fn: () => { R.closePanel(); P.end({ ACCESS: 'access', OBSERVATION: 'observation', RESET: 'reset' }[sw]); return 'close'; } }, { label: 'Step back', fn: () => { cr.view = null; } }] }; }
      if (cr.view === 'OBSERVER' || cr.view === 'CARETAKER') { mark(cr.view); return { html: P.terminalText(cr.view), buttons: [{ label: 'Back', fn: () => { cr.view = null; } }] }; }
      if (cr.view === 'ARCHITECT') { const asked = cr.asked; return { html: `<pre>ARCHITECT / PRESENCE</pre>${asked.map(i => `<p><i>${P.architect[i][0]}</i><br>${P.architect[i][1]}</p>`).join('')}${asked.length >= 2 ? '<p class="dim">AUTHORISATION GRANTED. THE CONSOLE IS UNLOCKED.</p>' : '<p class="dim">Ask more.</p>'}`, buttons: [...P.architect.map((q, i) => ({ label: q[0], disabled: asked.includes(i), fn: () => { asked.push(i); if (asked.length >= 2) mark('ARCHITECT'); } })), { label: 'Back', fn: () => { cr.view = null; } }] }; }
      const hasTok = g.items.includes('Talisman') || !!g.carried, auth = !!cr.read.ARCHITECT;
      return {
        html: `<p>A long room under the hill. Cold light, a steady hum, the smell of a machine that has been patient for a very long time. Three terminals along one wall. A console with three switches under glass.</p><p class="dim">${auth ? 'The glass is open.' : 'The glass is locked: ARCHITECT AUTHORISATION REQUIRED.'}${auth && !hasTok ? ' ACCESS needs a permission token (a talisman).' : ''}</p>`,
        buttons: [{ label: `OBSERVER ${cr.read.OBSERVER ? '(read)' : ''}`, fn: () => { cr.view = 'OBSERVER'; } }, { label: `CARETAKER ${cr.read.CARETAKER ? '(read)' : ''}`, fn: () => { cr.view = 'CARETAKER'; } }, { label: `ARCHITECT ${auth ? '(read)' : done ? '' : '(locked)'}`, disabled: !done, fn: () => { cr.view = 'ARCHITECT'; } },
          ...['ACCESS', 'OBSERVATION', 'RESET'].map(sw => ({ label: `Switch: ${sw}`, cls: 'pri', disabled: !auth || (sw === 'ACCESS' && !hasTok), fn: () => { cr.view = 'confirm'; cr.pick = sw; } }))],
      };
    },
    enterControl() { R.panel('The control room', () => P.controlRender()); },
    // ---- ending screen + new game+
    end(id) {
      const def = ENDS[id], s = R.s; if (!def || (s.end && s.end.id === id)) return false; const st = stats(); s.end = { id, day: R.day, abs: R.abs }; g.flags['ending_' + id] = true; R.mem.add('ending', def.title);
      const ng = loadNg(); ng.endings[id] = (ng.endings[id] || 0) + 1; ng.total = (ng.total || 0) + 1; if (!ng.perks.includes(def.perk)) ng.perks.push(def.perk); saveNg(ng); R.event('ending', { id });
      R.closePanel(); const was = g.paused; g.paused = true; try { document.exitPointerLock && document.exitPointerLock(); } catch { /* */ }
      const el = document.createElement('div'); el.className = 'modal upx r2end'; el.style.background = 'rgba(2,3,5,.94)'; const paras = def.body(st).map(t => `<p>${t}</p>`).join('');
      const seen = Object.keys(ng.endings).map(k => ENDS[k] ? ENDS[k].title : k).join(', ');
      el.innerHTML = `<div class="panel" style="max-width:660px;max-height:88vh;overflow:auto"><div class="dim" style="letter-spacing:.2em">ENDING ${Object.keys(ng.endings).length} OF ${Object.keys(ENDS).length}</div><h1 style="margin:.2em 0">${def.title}</h1>${paras}<hr><div class="dim" style="font-size:13px">Day ${st.days} · alive ${st.alive.length} · lost ${st.dead.length} · clues ${st.clues} · topics ${st.topics}<br>Endings seen: ${seen}</div><div class="btnrow r2btns" style="margin-top:12px;display:flex;gap:6px;flex-wrap:wrap"></div></div>`;
      (document.getElementById('ui') || document.body).appendChild(el); const row = el.querySelector('.r2btns'); el.close = () => { el.remove(); g.paused = was; };
      const add = (label, fn, cls) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = label; b.onclick = fn; row.appendChild(b); };
      add('New game+', () => { const n = loadNg(); n.next = true; saveNg(n); el.close(); g.forceSeed = null; g.forceScenario = null; g.newGame(); }, 'pri');
      if (!def.over) add('Keep playing', () => { el.close(); });
      add('Back to title', () => { location.reload(); });
      R.endEl = el; return true;
    },
    onNewGame(cont) {
      const s = R.s; s.puz.trial = {}; if (cont) return; const ng = loadNg(); if (!ng.next) return; ng.next = false; saveNg(ng); g.flags.ng_plus = true; const got = [];
      for (const p of ng.perks) { const def = PERKS[p]; if (def) { try { def.apply(R); got.push(def.name); } catch (e) { console.warn('perk', p, e); } } }
      if (got.length) R.later(4, () => R.say('system', 'New game+: ' + got.join(', ')));
    },
    perks() { return loadNg(); },
    // ending offers (stay, join, deal) open a modal; automated browsers (navigator.webdriver) and window.__settings.storyOffers === false never get them, so other test runs are not blocked
    offersOff() { try { return !R.forceOffers && ((window.__settings && window.__settings.storyOffers === false) || navigator.webdriver === true); } catch { return false; } },
    // ---- ending offers: stay, join, deal
    onMinute(m) {
      const s = R.s, c = g.pack.clock, o = s.puz.offer = s.puz.offer || {}; if (s.end || g.state !== 'play' || g.dead || g.sleeping || R.cur || g.away || g.underground || P.offersOff()) return;
      const day = R.day, town = Math.hypot(g.player.x, g.player.z) < 230;
      if (m === c.sunrise + 40 && town && day >= 8 && day - (o.stay || 0) >= 3 && g.story.alive().length >= 3) { o.stay = day; R.panel('A quiet morning', () => ({ html: '<p>Nothing came to the door last night that was not expected. The town has a rhythm now, and you are part of it. You could stop looking for the way out.</p><p class="dim">This ends your journey, but you may keep playing afterwards.</p>', buttons: [{ label: 'Settle in the town', cls: 'pri', fn: () => { R.closePanel(); P.end('stay'); return 'close'; } }, { label: 'Not yet', fn: () => 'close' }] })); }
      if (g.flags.deal_offered && day >= 5 && day - (o.deal || 0) >= 4 && m === c.sunset - 20 && town) { o.deal = day; R.say('narrator', 'At the end of the street stands a tall man in a yellow coat. He lifts one hand, as if hailing a taxi.'); R.later(2, () => R.panel('The Man in Yellow', () => ({ html: '<p>"I can tell you the way out. It is a real one. I will only ask that you sign here, in the margin, where the small print is smallest."</p><p class="dim">He smiles with everything but his eyes.</p>', buttons: [{ label: 'Accept the deal', cls: 'pri', fn: () => { R.closePanel(); P.end('deal'); return 'close'; } }, { label: 'Decline', fn: () => 'close' }] }))); }
    },
    tick(d) {
      const s = R.s, o = s.puz.offer = s.puz.offer || {}; if (g.looping && !s.puz.latch) { s.puz.latch = true; s.puz.attempts++; R.mem.add('escape', 'tried to drive out; the road looped'); if (s.puz.attempts === 1) R.clues.add('road_loops', { title: 'The road loops', text: 'You drove out and came back in the same way. The road does not lead out.', kind: 'place' }); } if (!g.looping) s.puz.latch = false;
      if (s.end || g.state !== 'play' || g.dead || R.cur || g.talking || P.offersOff()) return;
      if (g.isNight() && g.favor >= 2.5 && R.day >= 3 && R.day - (o.join || 0) >= 3) { const c = g.nearestCreature(g.player.x, g.player.z, 12); if (c && !(c.down > 0) && !g.world.placeAt(g.player.x, g.player.z)) { o.join = R.day; R.panel('The creatures wait', () => ({ html: '<p>The creature stops an arm\'s length away and does not smile. It kneels, which is worse. "You feed us well," it says. "Come with us. It is warm. Nobody will be afraid of you again."</p>', buttons: [{ label: 'Go with them', cls: 'pri', fn: () => { R.closePanel(); P.end('join'); return 'close'; } }, { label: 'Refuse', fn: () => { g.tension = Math.min(1, g.tension + 0.1); return 'close'; } }] })); } }
    },
  };
  return P;
}
