// Story round 2: GM long-term memory (#76), NPC memory of what you told them + leaks + overheard talk (#77), dialogue topics (#12 of the round 2 list).
// State lives in g.story.r2 (mem, told, heard, topics, asked). Everything here has an offline fallback; the LLM game master only receives a compact digest.
import { fmtTime } from './util.js';

const SECRET_RE = /secret|don't tell|do not tell|between us|promise|crate|kill|killed|stole|steal|hid|hidden|key|gun|talisman|cave|bunker|hatch|tree|dial|noem het niet|geheim/i;
const PROMISE_RE = /\b(i promise|i swear|i will (bring|get|come|help|protect|return|find|fix|bury|save|keep)|i'll (bring|get|come|help|protect|be back|find|fix|bury|save|keep)|ik beloof|ik breng|ik kom terug)\b/i;
const KEPT_RE = /\b(here you go|i brought|i got it|done|i kept|as promised|i came back|ik heb het)\b/i;
const clip = (s, n) => String(s || '').slice(0, n);

// ---- topics: key -> { re, know (cast ids | 'all' | 'vet'), trust (min), parent, follow[], en (reply), clue (id) }
export const TOPICS = {
  night: { re: /night|dark|sunset|dusk|creature|monster|nacht|wezens/i, know: 'all', en: 'After sunset they walk. Be indoors, by a stone that holds. That is all anyone knows for certain.', follow: ['talisman', 'caves', 'power'] },
  talisman: { re: /talisman|stone|ward|steen/i, know: 'vet', en: 'The stones keep them out as long as they stay whole. A crowd at one door wears it thin. Whoever carved the symbols never signed them.', follow: ['symbols', 'door_rules'] },
  door_rules: { re: /voice at|knock|answer the door|stem bij de deur/i, know: 'vet', parent: 'talisman', en: 'Never open to a voice. They borrow the ones we have lost, and they are very good at it.', follow: [] },
  caves: { re: /cave|tunnel|nest|underground|below the town|grot/i, know: 'vet', en: 'Under the town the tunnels run further than anyone has walked. They sleep there by day. There are doors down there, and one has no handle.', follow: ['bunker'] },
  bunker: { re: /bunker|steel door|sealed door|nine dials|stalen deur/i, know: ['jade', 'boyd', 'victor', 'kenny'], trust: 1, parent: 'caves', en: 'A steel door with nine round dials in a grid, worn smooth. Plenty of people tried numbers. Nobody asked what the numbers were for.', follow: ['numbers', 'year'], clue: 'bunker_door_heard' },
  symbols: { re: /symbol|carving|marking|extra line|symbolen/i, know: ['julie', 'jade', 'tabitha', 'victor'], parent: 'talisman', en: 'Every stone carries the same carving with one line different. Julie thinks the extra line is a signature, or a serial number.', follow: ['melody'], clue: 'symbols_talisman' },
  melody: { re: /melody|song|tune|hum|notes|violin|bottle|melodie|flessen/i, know: ['victor', 'ethan', 'tabitha', 'julie'], en: 'Eight notes, rising and falling. Strike the right bottles at the bottle tree in the right order and the tree sings them back.', follow: ['ninth', 'bottle_tree'], clue: 'melody_heard' },
  bottle_tree: { re: /bottle tree|flessenboom|notes (tied|on the tree)/i, know: ['victor', 'ethan', 'tabitha'], parent: 'melody', en: 'People tie notes to the tree. Some are prayers. Some are written by somebody who knows what you did yesterday.', follow: [] },
  ninth: { re: /ninth|nine notes|missing note|negende/i, know: ['victor', 'ethan'], trust: 1, parent: 'melody', en: 'The ninth never sings. If you try to sing it, something answers from under the ground.', follow: ['hatch'], clue: 'ninth_silent' },
  hatch: { re: /hatch|inverted|upside|trapdoor|omgekeerde/i, know: ['victor', 'jade'], trust: 2, parent: 'ninth', en: 'A tree growing downward, north-east of the chapel and beyond the stones. Under it a hatch with nine dials. Victor says it opens to what the bottles sing.', follow: ['control_room'], clue: 'hatch_hint' },
  control_room: { re: /control room|terminal|observer|caretaker|architect|switch/i, know: ['jade'], trust: 3, parent: 'hatch', en: 'If my reading is right there is a room under the hill with three terminals and three switches. I would not touch a switch without knowing what it costs.', follow: [], clue: 'three_terminals' },
  year: { re: /1864|founded|oldest|history|register|stichting/i, know: ['tabitha', 'jade', 'victor', 'fatima'], en: '1864 is on the oldest gravestone, on the chapel register and on Victor\'s drawings. Everything here either begins that year or pretends to.', follow: [], clue: 'year_1864' },
  clocks: { re: /clock|time|watch|klok|tijd/i, know: ['jade', 'boyd'], en: 'No two clocks agree and the disagreement repeats every nine nights. That is not decay. That is a schedule.', follow: [] },
  radio: { re: /radio|static|broadcast|transmission|station/i, know: ['boyd', 'kenny', 'jade', 'fatima'], en: 'The sheriff\'s radio picks things up at night. Sometimes a calm voice reading numbers. Boyd writes them down.', follow: ['numbers', 'lighthouse'] },
  numbers: { re: /number|digits|counting|cipher|getallen/i, know: ['boyd', 'jade', 'kenny'], parent: 'radio', en: 'Groups of nine digits, repeated. Shifted by the same amount every night, I think. The lighthouse keeper wrote the shift down somewhere.', follow: [], clue: 'numbers_pattern' },
  lighthouse: { re: /lighthouse|vuurtoren|lamp|keeper/i, know: ['tabitha', 'boyd', 'jade', 'kenny'], en: 'Climb it by daylight. The lamp reverses when it wants to. The keeper\'s log is on the table at the bottom.', follow: ['logbook'] },
  logbook: { re: /log ?book|keeper'?s log|inside cover/i, know: ['tabitha', 'jade'], parent: 'lighthouse', en: 'The keeper wrote the radio shift on the inside cover, the way you write a recipe you are afraid of forgetting.', follow: [], clue: 'logbook_hint' },
  yellow: { re: /yellow|man in yellow|gele/i, know: ['victor', 'tabitha', 'jade'], en: 'Polite, amused, never rushed. He asks for small things. Do not ask what they cost until after you have said no.', follow: ['deal'] },
  deal: { re: /deal|bargain|price|offer|handel/i, know: ['victor', 'tabitha'], trust: 2, parent: 'yellow', en: 'He offers a way out, or a night back, or a field that never fails. Whatever you take, you owe him the shape of it later.', follow: [] },
  autopsy: { re: /autopsy|sample|dissect|remains|lijkschouw/i, know: ['fatima', 'jade'], en: 'Bring me something that was one of them, and Jade and I can open it. My hands, her notes. Do not bring it in the dark.', follow: [], clue: 'autopsy_offer' },
  medicine: { re: /medicine|sick|ill|fever|cure|dokter|medicijn/i, know: ['fatima', 'jade', 'kristi'], en: 'The clinic has a little real medicine and a lot of habit. Sick people first, then the rest. If there is an outbreak, tell me at once.', follow: ['autopsy'] },
  colony: { re: /colony|donna|kolonie/i, know: ['donna', 'kristi'], en: 'Colony House works on trust and rosters. Everyone has a job and a bed, and Donna keeps count of both.', follow: ['roles'] },
  roles: { re: /role|job|duty|roster|cook|guard|medic|rooster/i, know: ['donna', 'kristi'], parent: 'colony', en: 'Cooks, guards, medics. Pick one and keep it; the roster does not like surprises. Ask Donna at the ledger in the hall.', follow: [] },
  confession: { re: /confess|booth|pray|biecht|kapel/i, know: ['tabitha', 'julie', 'sara'], en: 'The chapel booth is still used. People say things in it they cannot say anywhere else, and some of it carries through the wall.', follow: ['secrets'] },
  secrets: { re: /secret|hiding|geheim/i, know: ['tabitha', 'julie'], trust: 2, parent: 'confession', en: 'Everyone here is hiding something. Mostly it is grief. Sometimes it is a key.', follow: [] },
  boy: { re: /boy in white|white boy|jongen in wit/i, know: ['victor', 'tabitha', 'ethan'], en: 'He watches. He leads if you follow, and the places he leads are the places that matter.', follow: [] },
  power: { re: /power|electric|generator|lights|stroom/i, know: 'all', parent: 'night', en: 'The grid hums on its own schedule. When it drops, fuel for the tower generator is worth more than food.', follow: [] },
};

export function installMemory(R) {
  const g = R.g;
  const M = {
    // ------------------------------------------------------------ memory (GM long-term, #76)
    add(kind, text) { const s = R.s; if (!s || !text) return; const l = s.mem.lines, last = l[l.length - 1], d = R.day; if (last && last.t === clip(text, 140)) return; l.push({ d, k: kind, t: clip(text, 140) }); if (l.length > 40) l.splice(0, l.length - 40); },
    fromNote(kind, text) {
      if (kind !== 'event' && kind !== 'arrival' && kind !== 'opening') return; const t = String(text).split(' [')[0].replace(/^r2_|^gm_/, '').replace(/_/g, ' ');
      if (/^(morning argument|morning reconcile|coffee rumor|dew footprints)$/.test(t)) return; M.add(kind === 'arrival' ? 'arrival' : 'event', kind === 'arrival' ? 'arrived: ' + text : t);
    },
    onDeath(n, by) { M.add('death', `${n.name} died${by ? ' (you were involved)' : ''}`); },
    openPromises() { return R.s.mem.promises.filter(p => p.kept === null); },
    // The offline summariser: a compact digest of the run, never more than ~900 chars. The GM may overwrite the narrative part (mem.gm) at dawn.
    summarize() {
      const s = R.s, d = R.day, npcs = g.npcs.filter(n => n.cast), alive = npcs.filter(n => n.alive), dead = npcs.filter(n => !n.alive).map(n => n.name.split(' ')[0]);
      const friends = alive.filter(n => (n.trust || 0) >= 2).map(n => n.name.split(' ')[0]).slice(0, 5), foes = alive.filter(n => (n.trust || 0) <= -2 || n.hostile).map(n => n.name.split(' ')[0]).slice(0, 5);
      const ev = s.mem.lines.filter(l => l.k !== 'death').slice(-6).map(l => `d${l.d} ${l.t}`).join('; '), pr = M.openPromises().slice(-3).map(p => `${p.name}: "${clip(p.text, 40)}" (d${p.d})`).join('; ');
      const rel = Object.entries(g.story.relN || {}).filter(([, v]) => Math.abs(v) >= 3).slice(0, 3).map(([k, v]) => `${k.replace('|', '/')} ${v > 0 ? 'close' : 'feud'}`).join(', ');
      const clues = Object.keys(s.clues).length, ends = s.end ? ' Ending reached: ' + s.end.id + '.' : '';
      let out = `Day ${d}. ${ev ? 'Key: ' + ev + '.' : ''}${dead.length ? ' Dead: ' + dead.join(', ') + '.' : ''}${friends.length ? ' Trust you: ' + friends.join(', ') + '.' : ''}${foes.length ? ' Against you: ' + foes.join(', ') + '.' : ''}${rel ? ' Ties: ' + rel + '.' : ''}${pr ? ' Open promises: ' + pr + '.' : ''} Clues found: ${clues}. Favour of creatures ${Math.round(g.favor * 10) / 10}.${ends}`;
      return clip(out, 900);
    },
    dawn() {
      const s = R.s; s.mem.day = R.day;
      for (const p of s.mem.promises) if (p.kept === null && R.day - p.d >= 3) { p.kept = false; const n = R.npc(p.who); if (n && n.alive) { n.trust = Math.max(-6, (n.trust || 0) - 0.7); } M.add('promise', `broken promise to ${p.name}`); }
      s.mem.summary = M.summarize(); if (s.mem.gm) s.mem.summary = clip(s.mem.gm, 480) + ' | ' + s.mem.summary.slice(0, 420);
    },
    digest() { const s = R.s; return { summary: s.mem.summary || M.summarize(), promises: M.openPromises().slice(-4).map(p => ({ to: p.who, text: clip(p.text, 60), day: p.d })), lines: s.mem.lines.slice(-5).map(l => l.t) }; },
    hookDirector(dir) {
      const snap0 = dir.snapshot.bind(dir); dir.snapshot = () => {
        const snap = snap0(); try {
          const s = R.s, near = (snap.nearNpcs || []).slice(0, 4), told = {}; for (const id of near) { const t = (s.told[id] || []).slice(-3).map(x => clip(x.text, 80)); if (t.length) told[id] = t; }
          const learned = Object.keys(s.topics).filter(k => s.topics[k].state === 'learned'), open = Object.keys(s.topics).filter(k => s.topics[k].state === 'open');
          snap.memory = M.digest(); snap.told_to = told; snap.topics = { learned: learned.slice(-14), open: open.slice(-10) }; snap.clues = Object.keys(s.clues).slice(-12); snap.world_event = s.wev.kind ? { kind: s.wev.kind, phase: s.wev.phase } : null; snap.season = R.wev.season().id; snap.ending = s.end ? s.end.id : null;
        } catch (e) { snap.memory = { summary: 'unavailable' }; } return snap;
      };
      const ask0 = dir.ask.bind(dir); dir.ask = async (mode, text, npcId, extra) => {
        let res = await ask0(mode, text, npcId, extra);
        try {
          if (mode === 'plan' && res && typeof res.memory === 'string') R.s.mem.gm = clip(res.memory.replace(/\s+/g, ' '), 480);
          if (mode === 'talk' && !res && npcId && npcId !== 'creature') { const n = R.npc(npcId); const r = n && M.topics.ask(n, String(text || '')); if (r && r.text) res = { narration: null, say: [{ id: npcId, text: r.text }], events: [] }; }
        } catch (e) { console.warn('r2 ask', e); }
        return res;
      };
    },
    // ------------------------------------------------------------ talking: told statements, promises, recall
    beforeTalk(n, text) {
      const s = R.s; if (!n || n.id === 'creature' || !n.alive) return; const day = R.day, abs = R.abs;
      if (text.length > 9 && !/\?\s*$/.test(text.trim())) { const l = s.told[n.id] = s.told[n.id] || []; l.push({ d: day, abs, text: clip(text, 120), secretive: SECRET_RE.test(text), leaked: null }); if (l.length > 8) l.shift(); }
      if (PROMISE_RE.test(text)) { s.mem.promises.push({ who: n.id, name: n.name.split(' ')[0], text: clip(text, 100), d: day, kept: null }); if (s.mem.promises.length > 12) s.mem.promises.shift(); M.add('promise', `promised ${n.name.split(' ')[0]}: ${clip(text, 60)}`); }
      else if (KEPT_RE.test(text)) { for (const p of s.mem.promises) if (p.who === n.id && p.kept === null) { p.kept = true; n.trust = Math.min(6, (n.trust || 0) + 0.7); M.add('promise', `kept a promise to ${p.name}`); } }
    },
    afterTalk(n, text) {
      const s = R.s; if (!n || n.id === 'creature' || !n.alive) return; M.topics.noteAsked(n, text);
      const h = (s.heard[n.id] || []).filter(x => !x.said);
      if (h.length && R.rngFor('recall', R.abs | 0)() < 0.6) { const x = h[0]; x.said = true; const from = R.npc(x.from); R.later(1.2, () => R.say('npc', `${from ? from.name.split(' ')[0] : 'Somebody'} told me you said: "${clip(x.text, 90)}". I am not sure I was supposed to hear that.`, n.id)); M.add('leak', `${n.name.split(' ')[0]} repeated what I told ${from ? from.name.split(' ')[0] : 'someone'}`); }
      else { const old = (s.told[n.id] || []).filter(x => x.d < R.day && !x.recalled); if (old.length && (n.trust || 0) < 4 && R.rngFor('recall2', R.abs | 0)() < 0.3) { const x = old[old.length - 1]; x.recalled = true; R.later(1.2, () => R.say('npc', `You told me, on day ${x.d}: "${clip(x.text, 90)}". I have not forgotten it.`, n.id)); } }
    },
    // ------------------------------------------------------------ leaks, overheard talk
    onMinute(m) {
      if (m % 45 !== 20 || g.away) return; const s = R.s, abs = R.abs, rr = R.rngFor('leak', abs | 0);
      for (const id in s.told) {
        const A = R.npc(id); if (!A || !A.alive) continue;
        for (const t of s.told[id]) {
          if (t.leaked || abs - t.abs < 40) continue; const talky = /talks too much|panicky|naive|secretive/i.test((A.cast && A.cast.traits) || ''), p = (t.secretive ? 0.45 : 0.12) * ((A.trust || 0) < 0 ? 1.3 : 0.8) * (talky ? 1.4 : 1) * ((A.trust || 0) >= 4 ? 0.3 : 1);
          if (rr() > p) { if (abs - t.abs > 2880) t.leaked = 'none'; continue; }
          const others = R.alive().filter(o => o.id !== id && o.id !== 'creature' && !o.hostile); if (!others.length) continue;
          const B = others.sort((a, b) => (g.story.relOf(id, b.id) + rr() * 2) - (g.story.relOf(id, a.id) + rr() * 2)).pop(); t.leaked = B.id;
          (s.heard[B.id] = s.heard[B.id] || []).push({ from: id, text: t.text, d: R.day }); if (s.heard[B.id].length > 6) s.heard[B.id].shift(); g.story.sentiment(B, t.text);
          M.add('leak', `${A.name.split(' ')[0]} passed on to ${B.name.split(' ')[0]} what I said`); R.event('leak', { from: id, to: B.id });
          const P = g.player, near = Math.hypot(A.x - P.x, A.z - P.z) < 30 || Math.hypot(B.x - P.x, B.z - P.z) < 30;
          if (near) { R.say('npc', `Did you hear? The newcomer told me: "${clip(t.text, 70)}"`, id); R.say('narrator', `You catch ${A.name.split(' ')[0]} repeating something you said to ${B.name.split(' ')[0]}.`); }
          break;
        }
      }
    },
    tick(d) {
      M.ovT = (M.ovT || 0) + d; if (M.ovT < 14 || g.talking || R.cur || R.abs - R.s.over.at < 150) return; M.ovT = 0;
      const P = g.player, near = g.npcs.filter(n => n.alive && n.cast && !n.hostile && (n.level || 0) === 0 && Math.hypot(n.x - P.x, n.z - P.z) < 14);
      for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) { const A = near[i], B = near[j]; if (Math.hypot(A.x - B.x, A.z - B.z) > 6) continue; M.overhear(A, B); return; }
    },
    overhear(A, B) {
      const s = R.s, rr = R.rngFor('oh', R.abs | 0), rel = g.story.relOf(A.id, B.id), a = A.name.split(' ')[0], b = B.name.split(' ')[0]; s.over.at = R.abs; let lines = null, clue = null;
      const told = Object.values(s.told).flat().filter(t => t.secretive), sec = B.cast && B.cast.secret && B.cast.stranger;
      if (told.length && rr() < 0.4) { const t = told[Math.floor(rr() * told.length)]; lines = [[A, `Somebody said: "${clip(t.text, 70)}". About whom, do you think?`], [B, 'About us all, probably. Keep your voice down, the newcomer is right there.']]; }
      else if (sec && rr() < 0.5) { lines = [[A, `I swear ${b} ${B.cast.secret}.`], [B, `I heard that, ${a}. I heard that.`]]; clue = ['secret_' + B.id, `${B.name} ${B.cast.secret}. Overheard from ${a}.`]; }
      else if (rel >= 1) lines = rr() < 0.5 ? [[A, 'Did you sleep?'], [B, `Some. You were talking in your sleep again, ${a}. Counting.`]] : [[A, `If it gets bad tonight, come to mine, ${b}.`], [B, 'Same goes for you. Bring the good candles.']];
      else if (rel <= -1) lines = rr() < 0.5 ? [[A, 'You left the latch undone again.'], [B, 'You say that every morning. Maybe the latch is the problem.']] : [[A, `Do not follow me, ${b}.`], [B, 'I am walking the same road. It is the only road.']];
      else lines = [[A, 'Third night this week the lamp is wrong.'], [B, 'It is not the lamp. It is us.']];
      R.later(0.2, () => R.say('npc', lines[0][1], lines[0][0].id)); R.later(2.6, () => R.say('npc', lines[1][1], lines[1][0].id)); R.event('overheard', { a: A.id, b: B.id });
      if (clue) R.later(3, () => R.clues.add(clue[0], { text: clue[1], kind: 'overheard' }));
    },
  };

  // ------------------------------------------------------------ topics
  const ST = () => R.s.topics;
  const T = {
    list: TOPICS,
    state(key) { const t = ST()[key]; return t ? t.state : null; },
    unlock(key) { if (!TOPICS[key] && !key) return; const st = ST(); if (!st[key]) st[key] = { state: 'open', day: R.day }; return st[key]; },
    match(text) { const out = []; for (const k in TOPICS) if (TOPICS[k].re.test(text)) out.push(k); return out; },
    knows(n, t) {
      const id = n.id, tr = n.trust || 0; if (t.trust !== undefined && tr < t.trust) return 'trust';
      if (t.know === 'all') return 'yes'; if (t.know === 'vet') return n.cast && (n.cast.veteran || n.cast.canon === 'high') ? 'yes' : 'no'; return t.know.includes(id) || (n.cast && n.cast.veteran && n.cast.skill && /medicine|guard|teaching|faith/.test(n.cast.skill) && t.know.includes('any')) ? 'yes' : 'no';
    },
    // returns { key, text, learned } or null when the text matches no topic. A reply is always in the NPC's voice; learning needs the parent topic to be open.
    ask(n, text) {
      const keys = T.match(text); if (!keys.length) return null; const st = ST();
      for (const k of keys) {
        const t = TOPICS[k], parentOk = !t.parent || st[t.parent] || st[k], kn = T.knows(n, t);
        if (!parentOk && !(n.trust >= 4)) continue; if (kn === 'trust') return { key: k, text: 'I do not know you well enough to say. Ask me again when I do.', learned: false };
        if (kn === 'no') { if (keys.length > 1) continue; return { key: k, text: ['That is not something I know about.', 'You would have to ask someone else about that.', 'I only know what everyone knows. Less, probably.'][Math.abs((n.name.length + R.day) % 3)], learned: false }; }
        return { key: k, text: T.flavor(n, t), learned: true, topic: t };
      }
      const k = keys[0], t = TOPICS[k]; if (t && t.parent && !(st[t.parent] && st[t.parent].state)) return { key: k, text: 'Why do you ask about that? Start with what you can see.', learned: false };
      return null;
    },
    flavor(n, t) { const pre = n.trust >= 3 ? 'Between us: ' : n.trust <= -2 ? 'Fine, since you ask: ' : ''; return pre + t.en; },
    // mark learned and unlock follow-ups (called for every question, online or offline, once the NPC could answer)
    noteAsked(n, text) {
      const r = T.ask(n, text); if (!r || !r.learned) return null; const st = ST(), k = r.key, t = TOPICS[k], key = n.id + '|' + k; R.s.asked[key] = (R.s.asked[key] || 0) + 1;
      if (!st[k] || st[k].state !== 'learned') { st[k] = { state: 'learned', day: R.day, from: n.id }; R.say('system', `Topic learned: ${k.replace(/_/g, ' ')}`); M.add('topic', `learned "${k.replace(/_/g, ' ')}" from ${n.name.split(' ')[0]}`); if (t.clue) R.clues.add(t.clue, { from: n.id }); for (const f of t.follow || []) T.unlock(f); R.event('topic', { key: k }); }
      return r;
    },
    learned() { return Object.keys(ST()).filter(k => ST()[k].state === 'learned'); },
  };
  M.topics = T;
  return M;
}
