// Story round 2: places with something to do. Radio tower + lighthouse (#36): numbers-station broadcasts generated per run, answering the radio, the keeper's log.
// Bottle tree (#37): notes tied among the bottles with run-specific content, the melody puzzle. Clinic (#38): healing, medicine, autopsy of a creature sample.
// Church (#41): services, confessions, secrets. Colony House (#42): duty roster with roles (cook, guard, medic). All use panels from the hub (R.panel).
import { HATCH, BUNKER } from './story_r2_puzzle.js';

const NOTE_HZ = { A: 220, B: 246.94, C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392, '-': 0 };
const COLORS = ['green', 'blue', 'amber', 'clear', 'red', 'white', 'brown'], LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const CSS_COL = { green: '#4f8f5a', blue: '#4a74b8', amber: '#c78a2b', clear: '#cfd8dc', red: '#b8463f', white: '#f0ece4', brown: '#7a5232' };
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const CALLSIGNS = ['Lantern', 'Marrow', 'Harrow', 'Quiet Hour', 'Ninefold', 'Low Tide', 'Paper Moon', 'Cold Spring', 'Keeper', 'Orchard'];
const VOICES = ['a calm woman', 'an old man', 'a child reading carefully', 'a voice with no age', 'two voices, one a half-beat behind'];
const clip = (s, n) => String(s || '').slice(0, n);
const SECRETS = {
  boyd: 'writes the name of every person he could not save inside the back cover of his notebook, in order.', kenny: 'writes his mother a letter every week and has never posted one.', donna: 'keeps a second ledger of who leaves Colony House at night, and where they go.',
  jade: 'has measured the same clock for hundreds of nights and no longer trusts her own count.', tabitha: 'can hear the lighthouse lamp reverse before it does.', victor: 'once counted ten figures in his drawing, not nine.', sara: 'still sets two plates at dinner.',
  julie: 'taught her brother the eight notes, and now cannot make him stop.', ethan: 'talks to the ninth bottle, which is not on the tree.', fatima: 'keeps a shelf in the clinic cabinet nobody is allowed to see.', kristi: 'overheard Donna talking at night to nobody, and answering.', thomas: 'was paid to deliver the crate and told never to ask what was knocking.',
};

export function installPlaces(R) {
  const g = R.g, W = () => g.world, ROLES = ['cook', 'guard', 'medic'], SKILL_ROLE = { cooking: 'cook', guard: 'guard', medicine: 'medic' };
  const first = n => (n && n.name ? n.name.split(' ')[0] : 'Someone'), day = () => R.day, hour = () => g.clock.min / 60;
  const pl = id => g.world.places[id];
  const inv = k => g.items.includes(k), take = k => { const i = g.items.indexOf(k); if (i >= 0) g.items.splice(i, 1); return i >= 0; };
  const note = (hz, dt = 0) => { const A = g.audio; if (A && A.ctx && A.pluck && hz) A.pluck(hz, A.ctx.currentTime + dt, 0.1); };
  const P = {
    // ============================================================ radio
    key() { const r = R.s.radio; if (!r.key) r.key = 1 + Math.floor(R.rngFor('radiokey')() * 9); return r.key; },
    callsign() { return CALLSIGNS[Math.floor(R.rngFor('callsign')() * CALLSIGNS.length)]; },
    digitsFor() { const k = P.key(); return BUNKER.map(d => (d + k) % 10); },
    spoken(ds) { const gr = [ds.slice(0, 3), ds.slice(3, 6), ds.slice(6, 9)]; return gr.map((x, i) => `Group ${WORDS[i + 1]}: ${x.map(d => WORDS[d]).join(' ')}.`).join(' '); },
    // kinds: numbers | voice | weather | static | dead. Returns the line (also spoken into the log as radio).
    broadcast(kind = 'numbers') {
      const s = R.s, rr = R.rngFor('bc' + kind, (R.abs | 0) + s.radio.answered), cs = P.callsign(), who = VOICES[Math.floor(rr() * VOICES.length)]; let text = '';
      if (g.flags.power_out && kind !== 'static') kind = 'static';
      if (kind === 'numbers') { const ds = P.digitsFor(); text = `${cs}. ${who}, reading: ${P.spoken(ds)} Repeat. Do not respond.`; const clue = s.clues.numbers_heard; const line = `Heard on day ${day()}: ${ds.join(' ')}.`; if (!clue) R.clues.add('numbers_heard', { text: `A calm voice read groups of nine digits. ${line} (Shifted by the same amount every night.)` }); else clue.text = clip(clue.text.split(' Heard')[0] + ' ' + line, 230); s.radio.heardDays[day()] = ds.join(''); R.event('broadcast', { kind }); }
      else if (kind === 'voice' || kind === 'dead') {
        const dead = g.npcs.filter(n => n.cast && !n.alive), told = Object.values(s.told).flat().filter(t => t.secretive), live = R.alive().filter(n => n.cast && n.id !== 'creature');
        if (kind === 'dead' && dead.length) { const d = dead[Math.floor(rr() * dead.length)]; text = `${first(d)}'s voice, thin and sure: "Is anybody there? I am still at the diner. Please tell them the door was open."`; }
        else if (told.length && rr() < 0.5) text = `${who} says, almost kindly: "Somebody said, ${clip(told[Math.floor(rr() * told.length)].text, 70)}. We are listening."`;
        else if (live.length) { const n = live[Math.floor(rr() * live.length)]; text = `${who} reads a list of names. ${first(n)} is on it, twice. Then the list stops mid-name.`; }
        else text = `${who} counts to eight, and stops.`;
        R.event('broadcast', { kind });
      } else if (kind === 'weather') { const se = R.wev.season(); text = `${cs} weather: ${se.radio}. Visibility poor after dusk. ${R.s.wev.kind === 'storm' ? 'A storm cell is expected over the valley.' : 'No storms expected, which is what we said last time.'}`; }
      else text = `Static, in a rhythm: long, long, short. ${rr() < 0.5 ? 'Under it, someone breathes in, as if to speak.' : 'Under it, very faint, eight notes.'}`;
      R.say('radio', text); g.audio.radio && g.audio.radio(); return text;
    },
    // the radio on the sheriff's desk also picks up the stations: at night numbers or voices, by day the weather (once per hour of game time)
    sheriffRadio() { const w = R.s.radio; if (R.abs - (w.deskAt || -999) < 60) return; w.deskAt = R.abs; const rr = R.rngFor('desk', R.abs | 0)(); R.later(2.5, () => P.broadcast(g.isNight() ? (rr < 0.6 ? 'numbers' : rr < 0.85 ? 'voice' : 'dead') : (rr < 0.7 ? 'weather' : 'static'))); },
    answer(opt, input) {
      const s = R.s.radio; s.answered++; let res = '';
      if (opt === 'name') { res = 'The voice pauses, as if writing it down. "Thank you. That is the name we have." The static feels warmer, which is worse.'; g.tension = Math.min(1, g.tension + 0.05); g.flags.radio_answered = true; }
      else if (opt === 'who') { res = '"We are the ones who keep the numbers," says the voice. "You are the one who keeps the count." A very long pause. "The signal comes from below you."'; R.clues.add('signal_below', { title: 'The signal comes from below', text: 'The radio voice said the signal comes from beneath the tower, not from above it.', kind: 'radio' }); }
      else if (opt === 'repeat') { const ds = String(input || '').replace(/[^0-9]/g, '').split('').map(Number); if (ds.length >= 9 && ds.slice(0, 9).every((d, i) => d === BUNKER[i])) { res = '"Acknowledged," says the voice. "Door two of two." Somewhere underground a bolt shifts. You have the right code.'; R.clues.add('bunker_code'); g.flags.radio_confirmed = true; } else if (ds.length >= 9 && ds.slice(0, 9).every((d, i) => d === P.digitsFor()[i])) res = '"That is what we said," says the voice, patiently. "Now say it the way it is meant."'; else res = '"No," says the voice, not unkindly. "Again, from the start. Do not hurry."'; }
      else if (opt === 'boyd') { const b = R.npc('boyd'); res = b && b.alive ? 'Boyd comes on the other channel, flat and tired: "Stop playing with the tower. Every time you key it, it keys back."' : 'The sheriff\'s channel is empty.'; }
      R.say('radio', res); s.replies.push(clip(res, 60)); if (s.replies.length > 6) s.replies.shift(); return res;
    },
    radioPanel() {
      const w = R.s.radio; R.clues.add('tower_visit', { title: 'The radio tower', text: 'A transmitter shed at the foot of the tower, wired to a cable that goes down, not out.', kind: 'place' });
      R.panel('Radio tower', () => {
        const out = g.flags.power_out && !(w.gen && w.gen > R.abs);
        return {
          html: `<p>A transmitter shed with a microphone on a coiled cord. The tower hums over your head. ${out ? '<b>The panel is dark: no power.</b>' : 'The panel glows green.'}</p><p><input id="r2num" placeholder="digits you heard" style="width:60%;padding:6px;background:#10161a;color:#ddd;border:1px solid #556"> <span class="dim">repeat the numbers back</span></p><p class="dim">Last replies: ${w.replies.slice(-3).map(x => '"' + x + '"').join(' · ') || 'none'}</p>`,
          buttons: [
            { label: 'Fuel the generator', disabled: !out || !inv('Fuel can'), fn: () => { take('Fuel can'); w.gen = R.abs + 150; R.say('narrator', 'The generator coughs and catches. The panel lights.'); } },
            { label: 'Listen', disabled: out, fn: () => { P.broadcast(g.isNight() ? (R.rngFor('tune', R.abs | 0)() < 0.6 ? 'numbers' : 'voice') : 'weather'); } },
            { label: 'Tune to the numbers', disabled: out, fn: () => { P.broadcast('numbers'); } },
            { label: 'Say your name', disabled: out, fn: () => { P.answer('name'); } },
            { label: 'Ask who is speaking', disabled: out, fn: () => { P.answer('who'); } },
            { label: 'Repeat the numbers', disabled: out, fn: () => { const el = document.querySelector('.r2panel #r2num'); P.answer('repeat', el ? el.value : ''); } },
            { label: 'Call the sheriff', disabled: out, fn: () => { P.answer('boyd'); } }],
        };
      });
    },
    lighthousePanel() {
      const key = P.key(); R.clues.add('lighthouse_log');
      R.panel('Lighthouse', () => ({
        html: `<p>The keeper's table at the foot of the stairs. A heavy log, the cover soft with handling. Inside the front cover, in a careful hand:</p><blockquote style="border-left:3px solid #776;padding-left:10px"><i>Radio shift: take ${WORDS[key]} from every digit (wrap past zero). The count is for the door in the dark, not the door in the tree.</i></blockquote><p class="dim">The margin has tide tables for a lake that has no tide. ${R.s.wev.kind === 'storm' ? 'The barometer on the wall is falling.' : 'The lamp room above is quiet.'}</p>`,
        buttons: [{ label: 'Signal with the lamp', disabled: !g.isNight(), fn: () => { g.tension = Math.min(1, g.tension + 0.06); R.say('narrator', 'You work the shutter by hand: three long, three short. Far away, over the hill, a green light blinks back once.'); P.broadcast('voice'); } }, { label: 'Copy the shift into your notes', fn: () => { R.clues.add('radio_shift', { text: `Radio shift: take ${key} from every digit of the broadcast to get the door code.` }); R.say('system', 'Noted.'); } }],
      }));
    },
    // ============================================================ bottle tree
    bottleMap() { const rr = R.rngFor('bottlemap'), cols = COLORS.slice(); for (let i = cols.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [cols[i], cols[j]] = [cols[j], cols[i]]; } const m = {}; LETTERS.forEach((l, i) => { m[l] = cols[i]; }); return m; },
    genNotes() {
      const b = R.s.bottles; if (b.day === day() && b.notes.length) return b.notes; b.day = day(); const rr = R.rngFor('notes', day()), map = P.bottleMap(), dead = g.npcs.filter(n => n.cast && !n.alive), live = R.alive().filter(n => n.cast && n.trust >= 2), notes = [];
      if (dead.length) { const d = dead[Math.floor(rr() * dead.length)]; notes.push({ kind: 'memorial', text: `For ${first(d)}. This bottle is for when you want to come home. We left the door open.` }); } else if (live.length) { const n = live[Math.floor(rr() * live.length)]; notes.push({ kind: 'thanks', text: `For ${first(n)}: thank you for the soup, and for not asking.` }); } else notes.push({ kind: 'prayer', text: 'Please keep the lamp on tonight. Please keep us all.' });
      const warn = [[g.flags.stragglers_dead, 'Do not leave anyone on the road. We did once.'], [g.favor >= 1, 'Someone here is feeding them. We know by the smiles.'], [R.s.wev.kind === 'storm', 'The glass is falling. Tie down what you love.'], [g.flags.fire_day === day() - 1, 'Ash on the wind means the next house is ours.'], [Object.keys(R.s.told).length > 2, 'Whisper at the well and the well will repeat it by dawn.'], [g.flags.power_out, 'When the light goes, the quiet gets loud.'], [true, 'Nine bottles. Eight are enough to leave.'], [true, 'Do not follow the child who is not casting a shadow.']].filter(x => x[0]); const w = warn[Math.floor(rr() * (warn.length - 1))] || warn[warn.length - 1]; notes.push({ kind: 'warning', text: w[1] });
      const k = Math.min(7, b.hints || 0), L = HATCH[k]; b.hints = (b.hints || 0) + 1; if (L && L !== '-') notes.push({ kind: 'hint', text: `Note ${k + 1} of the tune: the ${map[L]} bottle. Strike it.` }); else notes.push({ kind: 'hint', text: 'And then stop. The ninth is the gap. Do not fill it.' });
      if (day() >= 5) notes.push({ kind: 'cryptic', text: R.rngFor('cr', day())() < 0.5 ? 'The one who is not a boy says: the bottles remember the order.' : 'Every bottle holds something said once.' });
      b.notes = notes; R.clues.add('bottle_notes'); return notes;
    },
    bottlePanel() {
      const map = P.bottleMap(), b = R.s.bottles, seq = b.seq = [];
      R.panel('The bottle tree', () => {
        const notes = P.genNotes();
        return {
          html: `<p>Hundreds of bottles hang from the branches by wire, clinking in no wind. Paper is tied among them.</p>${notes.map(n => `<p><i>${n.kind}:</i> "${n.text}"</p>`).join('')}<hr><p>Strike the bottles in order (${seq.length}/8): ${seq.map(c => `<span style="color:${CSS_COL[c]}">&#9679;</span>`).join(' ') || '<span class="dim">none yet</span>'}</p><p class="dim">${b.msg || ''}</p>`,
          buttons: [...COLORS.map(c => ({ label: `<span style="color:${CSS_COL[c]}">&#9679;</span> ${c}`, disabled: seq.length >= 8 || b.solved, fn: () => { seq.push(c); const l = LETTERS.find(x => map[x] === c); note(NOTE_HZ[l]); if (seq.length === 8) P.checkMelody(seq, map); } })), { label: 'Clear', fn: () => { seq.length = 0; b.msg = ''; } }],
        };
      });
    },
    checkMelody(seq, map) {
      const b = R.s.bottles; b.tries++; const got = seq.map(c => LETTERS.find(l => map[l] === c)); const ok = got.filter((l, i) => l === HATCH[i]).length;
      if (ok === 8) { b.solved = true; b.msg = 'The tree sings it back, all eight notes, and then the ninth place is a silence you can feel.'; got.forEach((l, i) => note(NOTE_HZ[l], i * 0.55 + 0.3)); R.clues.add('melody_notes'); R.clues.add('ninth_silent'); g.flags.melody_solved = true; const ivt = pl('invertedtree'); if (ivt) { g.revealAround(ivt.at[0], ivt.at[1], 160); R.say('system', 'Something below the north-east hum answers. A place is marked on your map.'); } g.tension = Math.min(1, g.tension + 0.08); R.event('melody'); }
      else { b.msg = `${ok} of eight notes ring clear. The rest fall flat.`; seq.length = 0; g.tension = Math.min(1, g.tension + 0.01); }
    },
    // ============================================================ clinic
    healer() { const f = R.npc('fatima'); return f && f.alive ? f : R.alive().find(n => n.cast && n.cast.skill === 'medicine') || null; },
    clinicPanel() {
      const c = R.s.clinic; R.panel('Clinic', () => {
        const h = P.healer(), sick = P.nearSick(), hurt = g.player.hp < 95;
        return {
          html: `<p>Two cots, a table with a drain, a locked cabinet. ${h ? first(h) + ' is here, hands already washed.' : 'Nobody is on duty. The cabinet is held shut with wire.'}</p><p class="dim">Medicine on the shelf: ${c.stock}. You carry: ${g.items.filter(i => /Medicine|Bandages|Antiseptic|Creature sample/.test(i)).join(', ') || 'nothing useful'}.${g.flags.fever ? ' <b>You have a fever.</b>' : ''}${sick.length ? ' Sick nearby: ' + sick.map(first).join(', ') + '.' : ''}</p>`,
          buttons: [
            { label: 'Rest on a cot', disabled: !hurt, fn: () => { if (h && c.restDay !== day()) { c.restDay = day(); g.player.hp = Math.min(100, g.player.hp + 45); c.rests++; R.say('narrator', `${first(h)} cleans the worst of it and makes you lie still for an hour. You feel better.`); } else if (take('Bandages')) { g.player.hp = Math.min(100, g.player.hp + 20); R.say('narrator', 'You bind yourself up with bandages and rest a while.'); } else R.say('narrator', 'You lie on the cot, but nobody is here to help and you have no bandages. It does not do much.'); } },
            { label: 'Ask for medicine', disabled: !h || c.stock < 1 || (g.items.filter(i => i === 'Medicine').length > 0) || ((h.trust || 0) < -1), fn: () => { c.stock--; g.items.push('Medicine'); R.say('narrator', `${first(h)} counts the dose out twice and hands it over. "Sick people first," she says.`); } },
            { label: 'Search the cabinet', disabled: !!h || c.scav[day()], fn: () => { c.scav[day()] = true; const r = R.rngFor('cab', R.abs | 0)(); if (r < 0.5) { g.items.push('Medicine'); R.say('narrator', 'Behind the wire: a single sealed dose of Medicine.'); } else if (r < 0.8) { g.items.push('Bandages'); R.say('narrator', 'You find a roll of bandages.'); } else R.say('narrator', 'The cabinet is empty, and somebody has already put the empty bottles back in alphabetical order.'); } },
            { label: 'Use medicine on yourself', disabled: !g.flags.fever || !inv('Medicine'), fn: () => { take('Medicine'); R.wev.curePlayer(); } },
            { label: 'Treat a sick person', disabled: !sick.length || !inv('Medicine'), fn: () => { take('Medicine'); R.wev.cureNpc(sick[0]); } },
            { label: 'Autopsy a creature sample', disabled: !inv('Creature sample') || c.autopsies >= 3 || g.isNight(), fn: () => P.autopsy() }],
        };
      });
    },
    nearSick() { return R.wev.sickList().filter(n => Math.hypot(n.x - g.player.x, n.z - g.player.z) < 12); },
    autopsy() {
      const c = R.s.clinic, h = P.healer(), jade = R.npc('jade'); if (!inv('Creature sample')) return; if (!h && !(jade && jade.alive)) { R.say('narrator', 'There is nobody here who could do this safely.'); return; }
      take('Creature sample'); c.autopsies++; const n = c.autopsies, by = h && jade && jade.alive ? `${first(h)} cuts and ${first(jade)} takes notes` : first(h || jade) + ' works alone, slowly'; R.clues.add('autopsy_' + n);
      const T = ['No blood. No stomach contents. The skin sits on the muscle like a glove a size too large.', 'The smile is a set muscle, not an expression. The dental work matches a missing-persons card dated 1864, and the teeth are far newer than the card.', 'Where a heart should sit is a small sealed unit, stamped with a serial number and a single word: CARETAKER.'][n - 1];
      R.say('narrator', `${by}. ${T}`); if (n === 3) { R.topics.unlock('control_room'); g.flags.autopsy_done = true; R.say('narrator', `${first(jade && jade.alive ? jade : h)} says nothing for a long time, then: "Somebody built these. Somebody maintains them. We are not the only ones who live here."`); } g.tension = Math.min(1, g.tension + 0.05);
    },
    onCreatureDown(c) { if (g.state === 'play' && Math.hypot(c.x - g.player.x, c.z - g.player.z) < 5 && R.rngFor('cs', R.abs | 0)() < 0.45 && !inv('Creature sample')) { g.items.push('Creature sample'); R.say('narrator', 'A scrap of the creature stays in your hand when it falls: cold, dry, not quite flesh. A sample. Fatima or Jade might be able to read it.'); R.clues.add('creature_sample'); } },
    // ============================================================ church
    serviceDay() { return day() % 3 === 0; },
    churchPanel() {
      const ch = R.s.church, min = g.clock.min, svc = P.serviceDay() && min >= 520 && min < 640, priest = R.npc('tabitha') && R.npc('tabitha').alive ? R.npc('tabitha') : R.alive().find(n => n.cast && /faith/.test(n.cast.skill || '')) || null; R.clues.add('church_register');
      R.panel('Chapel', () => ({
        html: `<p>Plain pews, a lectern with a register, a small booth against the wall with its curtain half drawn. ${svc ? 'A service is under way.' : P.serviceDay() ? 'The service is at nine; it is not now.' : 'Services are every third day, at nine.'}</p><p class="dim">${ch.msg || ''}</p>`,
        buttons: [
          { label: 'Attend the service', disabled: !svc || ch.lastService === day(), fn: () => P.service() },
          { label: 'Confess in the booth', disabled: ch.lastConf === day(), fn: () => P.confess(priest) },
          { label: 'Listen from the second pew', disabled: ch.lastListen === day(), fn: () => P.listen() },
          { label: 'Read the register', fn: () => { R.clues.add('church_register'); ch.msg = 'Names from 1864 to a date left blank. Several match people in town today. The handwriting never changes.'; } }],
      }));
    },
    service() {
      const ch = R.s.church; ch.lastService = day(); ch.sermons++; const dead = g.npcs.filter(n => n.cast && !n.alive).map(first), at = R.alive().filter(n => n.cast && Math.hypot(n.x - g.player.x, n.z - g.player.z) < 40);
      const text = dead.length ? `The sermon is short and names ${dead.slice(0, 3).join(', ')} among those not at the pew today. "We keep our doors for the ones who cannot come back," it ends.` : 'The sermon is about doors, and what we owe to those on the other side of them, which is a kind of courtesy.';
      for (const n of at) n.trust = Math.min(6, (n.trust || 0) + 0.3); g.tension = Math.max(0, g.tension - 0.1); ch.msg = text; R.say('narrator', text); R.mem.add('church', 'attended the service');
    },
    confess(priest) {
      const ch = R.s.church; ch.lastConf = day(); ch.confessions++; const heavy = g.flags.rampage || g.flags.gunViolence || g.npcs.some(n => n.cast && !n.alive && n.diedByPlayer); const text = heavy ? 'You tell the curtain what you did. The silence on the other side is long, and then: "Thank you for telling me. It does not make it smaller. It makes it yours."' : 'You say the small things: the lie at the diner, the door you did not open. The voice behind the curtain says only, "That is what everyone brings. It is enough."';
      ch.msg = text; R.say('narrator', text); g.tension = Math.max(0, g.tension - 0.15); if (priest) priest.trust = Math.min(6, (priest.trust || 0) + 0.5);
      const others = R.alive().filter(n => n.cast && n !== priest && n.id !== 'creature'); if (others.length && R.rngFor('conf', R.abs | 0)() < 0.4) { const o = others[Math.floor(R.rngFor('conf2', R.abs | 0)() * others.length)]; (R.s.heard[o.id] = R.s.heard[o.id] || []).push({ from: priest ? priest.id : 'booth', text: heavy ? 'I confessed what I did to someone in town.' : 'I confessed a lie at the chapel.', d: day() }); R.say('system', 'The booth walls are thin. You wonder who heard.'); }
      R.mem.add('church', 'confessed in the chapel'); R.clues.add('confessional');
    },
    listen() {
      const ch = R.s.church; ch.lastListen = day(); const cand = R.alive().filter(n => n.cast && n.id !== 'creature' && !ch.secrets[n.id] && (SECRETS[n.id] || n.cast.secret)); const rr = R.rngFor('listen', day());
      if (!cand.length) { ch.msg = 'The booth is quiet. Everyone who comes here has already told you.'; R.say('narrator', ch.msg); return; }
      const n = cand[Math.floor(rr() * cand.length)], sec = SECRETS[n.id] || n.cast.secret; ch.secrets[n.id] = day(); g.flags['secret_known_' + n.id] = true; const text = `From the second pew you hear ${first(n)} in the booth. The curtain does not quite hide it: ${first(n)} ${sec}`;
      ch.msg = text; R.say('narrator', text); R.clues.add('secret_' + n.id, { title: `${first(n)}'s secret`, text: `${first(n)} ${sec} (overheard in the chapel)`, kind: 'overheard', from: n.id }); R.mem.add('secret', `learned ${first(n)}'s secret at the chapel`); n.trust = Math.max(-6, (n.trust || 0) - 0.2);
    },
    // ============================================================ Colony House roles
    keeper() { const d = R.npc('donna'); if (d && d.alive) return d; const k = R.npc('kristi'); return k && k.alive ? k : null; },
    autoAssign() { const r = R.s.roles; for (const n of R.alive()) { if (!n.cast || n.id === 'creature') continue; const role = SKILL_ROLE[n.cast.skill]; if (role && !r.npc[n.id]) r.npc[n.id] = role; if (!n.alive) delete r.npc[n.id]; } for (const id in r.npc) { const n = R.npc(id); if (!n || !n.alive) delete r.npc[id]; } },
    rolesPanel() {
      P.autoAssign(); const r = R.s.roles, k = P.keeper();
      R.panel('Colony House: duty ledger', () => {
        const list = Object.entries(r.npc).map(([id, role]) => `${first(R.npc(id))}: ${role}`).join(' · ') || 'nobody yet', can = !!k && (k.trust || 0) >= -1 && R.abs - r.since >= 1440;
        return {
          html: `<p>A ledger on the hall wall, columns of names and chores in a neat hand. ${k ? first(k) + ' keeps it.' : 'Nobody keeps it; the pen is dry.'}</p><p>Roles in town: ${list}.</p><p>Your role: <b>${r.player || 'none'}</b></p><p class="dim">Cook: +2 meals each dawn. Guard: the colony talismans gain strength each night. Medic: restock the clinic and treat the sick. A role can be changed once a day.</p>`,
          buttons: [...ROLES.map(x => ({ label: `Take the ${x} role`, disabled: !can || r.player === x, fn: () => { r.player = x; r.since = R.abs; R.say('npc', `Put your name next to ${x}. Do the job and nobody asks questions.`, k.id); k.trust = Math.min(6, (k.trust || 0) + 0.3); R.mem.add('role', 'took the colony ' + x + ' role'); } })), { label: 'Leave your role', disabled: !r.player, fn: () => { r.player = null; r.since = R.abs; R.say('narrator', 'You cross your name off the ledger.'); } }],
        };
      });
    },
    dawnRoles() {
      P.autoAssign(); const r = R.s.roles, S = g.settlement; let cooks = Object.values(r.npc).filter(x => x === 'cook').length + (r.player === 'cook' ? 2 : 0), guards = Object.values(r.npc).filter(x => x === 'guard').length + (r.player === 'guard' ? 1 : 0), medics = Object.values(r.npc).filter(x => x === 'medic').length + (r.player === 'medic' ? 1 : 0);
      if (cooks) { S.meals += cooks; } if (guards) for (const t of g.world.talismans) if (t.place === 'colony' && t.hp > 0 && !t.taken) t.hp = Math.min(100, t.hp + 6 * guards);
      if (medics) { R.s.clinic.stock = Math.min(6, R.s.clinic.stock + 1); const sick = R.wev.sickList(); if (sick.length && R.s.clinic.stock > 0) { R.s.clinic.stock--; R.wev.cureNpc(sick[0]); } }
      if (r.player && g.state === 'play') R.say('system', `Colony duty (${r.player}) done for the day.`);
    },
    // ============================================================ registration + clock
    registerThings() {
      const w = g.world.places, add = (id, x, z, rad, label, fn) => R.addThing(id, x, z, rad, label, fn);
      const tower = w.radiotower; if (tower) add('radio', tower.at[0] + 3, tower.at[1] + 3, 6, 'Go into the transmitter shed', () => P.radioPanel());
      const lh = w.lighthouse; if (lh) add('lh_log', lh.doorOut[0], lh.doorOut[1], 4, 'Read the keeper\'s log', () => P.lighthousePanel());
      const bt = w.bottletree; if (bt) add('bottles', bt.at[0] + 2, bt.at[1] + 2, 6, 'Read the notes among the bottles', () => P.bottlePanel());
      const cl = w.clinic; if (cl) add('clinic', cl.doorIn[0], cl.doorIn[1], 3.6, 'Clinic: rest, medicine, autopsy', () => P.clinicPanel());
      const ch = w.church; if (ch) add('church', ch.doorIn[0], ch.doorIn[1], 3.6, 'Chapel: service, confession', () => P.churchPanel());
      const co = w.colony; if (co) add('roles', co.doorIn[0], co.doorIn[1], 4, 'Colony House: the duty ledger', () => P.rolesPanel());
    },
    onNewGame(cont) { if (R.s) R.s.bottles.hints = R.s.bottles.hints || 0; },
    onMinute(m) {
      const c = g.pack.clock, s = R.s; if (g.away) return;
      if (m === c.sunrise + 20) { P.dawnRoles(); if (R.rngFor('stock', day())() < 0.4 && P.healer()) s.clinic.stock = Math.min(6, s.clinic.stock + 1); if (R.s.clinic.stock > 6) s.clinic.stock = 6; }
      if (m === 520 && P.serviceDay() && day() >= 3) { const ch = pl('church'), cand = R.alive().filter(n => n.cast && n.id !== 'creature' && !n.hostile && ((n.cast.skill && /faith/.test(n.cast.skill)) || (n.trust || 0) >= 0)).slice(0, 4); if (ch) for (const n of cand) { n.wp = []; n.destKey = null; n.override = { place: 'church', until: R.abs + 100 }; } }
      if (m === 120 && g.isNight()) { const P0 = g.player, near = pl('sheriff') && pl('sheriff').inside(P0.x, P0.z) || (pl('radiotower') && Math.hypot(P0.x - pl('radiotower').at[0], P0.z - pl('radiotower').at[1]) < 60); if (near && !s.radio.heardDays[day()]) P.broadcast(R.rngFor('night', day())() < 0.55 ? 'numbers' : 'voice'); }
    },
    tick(d) {
      const s = R.s; P.lt = (P.lt || 0) + d; if (P.lt < 20) return; P.lt = 0; const lh = pl('lighthouse'), p = g.player;
      if (lh && g.isNight() && R.s.radio.lhDay !== day() && Math.hypot(p.x - lh.at[0], p.z - lh.at[1]) < 45 && R.rngFor('lhv', day())() < 0.7) { s.radio.lhDay = day(); R.say('voice', 'Lamp one, lamp two, lamp three... lamp nine is dark. Who forgot lamp nine?'); g.audio.voice && g.audio.voice(); }
    },
  };
  return P;
}
