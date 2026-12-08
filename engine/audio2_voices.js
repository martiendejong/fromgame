// FROM audio II · voices (items 6 and 7): creature audio (positional breathing, claws on wood, door scratching, pack calls, a better mimic
// voice, a proximity dread riser) and procedural NPC voices (babble per NPC id with pitch/formants, emotion, barks, children).
// Everything is synthesised: syllables = a consonant noise burst + a sawtooth through three formant filters (X.vowel in audio2.js).
// API on the audio object: npcVoice(id,x,z,dur,mood,text), npcSpeak(n,text,lang), bark(id,kind,at,mood), formant(o), mimic(x,z,gain,word),
//   creatureBreath(at,k), doorScratch(at), clawsWood(at), packCall(a,b), riser(level).
// Events dispatched: 'from:sound' {name:'bark:<kind>' | 'pack_call' | 'door_scratch' | 'mimic:<word>', x, z, who}.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const EMO = {
  calm: { rate: 0.85, pitch: 0.97, gain: 1, vib: null, rough: false, breath: 0, fall: 0.012 }, afraid: { rate: 1.3, pitch: 1.18, gain: 0.9, vib: [7, 35], rough: false, breath: 0.02, fall: -0.01 },
  angry: { rate: 1.12, pitch: 0.92, gain: 1.35, vib: null, rough: true, breath: 0.006, fall: 0.025 }, neutral: { rate: 1, pitch: 1, gain: 1, vib: null, rough: false, breath: 0, fall: 0.01 },
};
const BARKS = {
  hey: [['h', 'e', 0.14, 1, 1.15], ['', 'i', 0.2, 1.15, 1.05]], stop: [['s', 'o', 0.2, 1.1, 1], ['p', '', 0.03, 1, 1]], run: [['', 'u', 0.16, 1, 1.1], ['', 'x', 0.3, 1.1, 0.95]], help: [['h', 'e', 0.2, 1, 1.2], ['l', 'x', 0.25, 1.2, 1]],
  no: [['n', 'o', 0.3, 1.05, 0.9]], ouch: [['', 'a', 0.12, 1.2, 1.3], ['', 'u', 0.25, 1.3, 0.9]], look: [['l', 'u', 0.2, 1, 1.1], ['k', '', 0.03, 1, 1]], wait: [['w', 'e', 0.18, 1, 1.2], ['t', '', 0.03, 1, 1]],
};
const WORDS = {   // mimic words: [consonant, vowel, duration]
  help: [['h', 'e', 0.25], ['l', 'x', 0.2], ['p', '', 0.05]], mama: [['m', 'a', 0.28], ['m', 'a', 0.4]], please: [['p', 'i', 0.3], ['z', 'i', 0.35]], come: [['k', 'o', 0.3], ['m', 'x', 0.3]], here: [['h', 'i', 0.28], ['', 'x', 0.35]], hello: [['h', 'e', 0.2], ['l', 'o', 0.4]],
};
export function installVoices(H, X) {
  const A = H.A, g = () => H.game, ctx = H.ctx, rnd = H.rnd, pick = H.pick, B = H.buses, VB = X.voiceBus;
  const Vz = X.voices = { EMO, BARKS, WORDS, cache: {} };
  // ---------------------------------------------------------------- voice identity
  const CHILD = /boy|girl|child|kid/, TEEN = /teen/, ELD = /widow|elder|old|grand/;
  function voiceOf(id, n) {
    id = String(id || 'npc'); let v = Vz.cache[id]; if (v) return v; const h1 = H.hash(id), h2 = H.hash(id + 'b'), h3 = H.hash(id + 'c'), cast = (n && n.cast) || {}, role = String(cast.role || ''), look = cast.look || {};
    if (id === 'creature') return (Vz.cache[id] = { f0: 78, fs: 0.7, rough: true, rate: 3, gain: 0.12, vib: null, vowels: ['o', 'u', 'x'], kind: 'creature', h: h1 });
    const child = CHILD.test(role) || /^(girl|boy|victor|ethan)$/.test(id), teen = TEEN.test(role), elder = ELD.test(role) || h3 > 0.92, female = look.female !== undefined ? !!look.female : (id === 'girl' || id === 'julie' ? true : h1 < 0.45);
    let f0 = female ? 175 + h2 * 60 : 88 + h2 * 42, fs = female ? 1.14 + h3 * 0.06 : 0.94 + h3 * 0.12; if (teen) { f0 *= female ? 1.05 : 1.25; fs *= 1.04; } if (child) { f0 = 260 + h2 * 80; fs = 1.3 + h3 * 0.08; } if (elder) f0 *= 0.92;
    const all = ['a', 'e', 'i', 'o', 'u', 'x', 'y'], vowels = [all[Math.floor(h1 * 7)], all[Math.floor(h2 * 7)], all[Math.floor(h3 * 7)], 'a'];
    return (Vz.cache[id] = { f0, fs, rough: false, rate: 3.6 + h3 * 2.6 + (child ? 1.2 : 0), gain: 0.085, vib: elder ? [5.2, 22] : child && id === 'girl' ? [5, 14] : null, vowels, kind: child ? 'child' : female ? 'female' : 'male', h: h1, ethereal: id === 'girl' || id === 'boy' });
  }
  Vz.voiceOf = voiceOf;
  // ---------------------------------------------------------------- syllable synthesis
  function consonant(c, t, dest, v, gain) {   // returns the lead time in seconds before the vowel
    if (!c) return 0; const gg = gain * 1.4;
    switch (c) {
      case 's': case 'z': H.nz({ f0: 6500, q: 2, dur: 0.09, gain: 0.035 * gg, dest, t, a: 0.01 }); return 0.07; case 'h': H.nz({ f0: 1800, q: 0.6, dur: 0.07, gain: 0.03 * gg, dest, t, a: 0.01 }); return 0.05;
      case 'f': H.nz({ f0: 4500, q: 0.8, dur: 0.07, gain: 0.025 * gg, dest, t, a: 0.01 }); return 0.05; case 'p': H.nz({ f0: 900, q: 1.2, dur: 0.03, gain: 0.08 * gg, dest, t, a: 0.001 }); return 0.035;
      case 't': H.nz({ f0: 3500, q: 1.4, dur: 0.025, gain: 0.07 * gg, dest, t, a: 0.001 }); return 0.03; case 'k': H.nz({ f0: 2000, q: 1.4, dur: 0.03, gain: 0.07 * gg, dest, t, a: 0.001 }); return 0.035;
      case 'm': case 'n': H.tone({ f0: v.f0, dur: 0.09, gain: 0.04 * gg, dest, t, filter: 'lowpass', ff: 420, a: 0.01 }); return 0.07; default: return 0;
    }
  }
  function syllable(v, o) {   // o: {c, v, t, dur, p0, p1, gain, dest, emo}
    const e = o.emo || EMO.neutral, t = o.t, lead = consonant(o.c, t, o.dest, v, o.gain / (v.gain || 0.085) * 0.5);
    if (!o.v) return lead; const f0 = v.f0 * e.pitch;
    X.vowel({ f0: f0 * o.p0, f1: f0 * o.p1, t: t + lead, dur: Math.max(0.05, o.dur - lead), vowel: o.v, fs: v.fs * (o.fs || 1), gain: o.gain, dest: o.dest, vib: e.vib || v.vib, rough: v.rough || e.rough, breath: e.breath ? e.breath * (o.gain / 0.085) : 0, detune: o.detune });
    return lead;
  }
  const dst = (at, wet, ref = 4, gain = 1) => H.dest({ at, wet, ref, gain, bus: VB });
  // ---------------------------------------------------------------- NPC babble, formant(), barks
  const lastSpeak = {};
  A.npcVoice = function (id, x, z, dur = 1.4, mood = 'neutral', text = '') {
    if (!ctx) return; H.safe('npcVoice', () => {
      H.mark('npcVoice'); const v = voiceOf(id, (g() && (g().npcs || []).find(n => n.id === id)) || null), e = EMO[mood] || EMO.neutral, at = x === undefined || x === null ? undefined : [x, z, v.kind === 'child' ? 1.1 : 1.6], creature = v.kind === 'creature';
      const n = Math.max(2, Math.round(dur * v.rate * e.rate)), sd = dur / n, t0 = H.T0() + 0.02, d = dst(at, creature ? 0.3 : 0.15, 4, 1), question = /\?\s*$/.test(text), cons = creature ? ['', 'h', 'k'] : ['', 'm', 'n', 's', 't', 'k', 'p', 'h', '', 'l'];
      let p = 1; lastSpeak[id] = X.t;
      for (let i = 0; i < n; i++) {
        const last = i === n - 1, p0 = p, drift = rnd(-0.05, 0.06) + (last ? (question ? 0.14 : -0.1) : e.fall * -1) * (i > n * 0.6 ? 1 : 0.2); p = clamp(p * (1 + drift), 0.7, 1.4);
        syllable(v, { c: pick(cons), v: pick(v.vowels), t: t0 + i * sd, dur: sd * 0.95, p0, p1: p, gain: v.gain * e.gain * (i % 3 === 0 ? 1 : 0.8) * (v.ethereal ? 0.8 : 1), dest: d, emo: e, detune: v.ethereal ? rnd(-18, 18) : 0 });
      }
    });
  };
  const moodOf = (n) => (n && (n.mood === 'afraid' || n.afraid)) ? 'afraid' : (n && (n.mood === 'hostile' || n.hostile)) ? 'angry' : 'calm';
  const npcSpeak0 = A.npcSpeak;
  A.npcSpeak = function (n, text, lang) {
    if (!n) return; const id = n.id || 'npc', t = String(text || ''); let mood = moodOf(n); if (mood === 'calm' && /!/.test(t) && /[A-Z]{3,}/.test(t)) mood = 'angry';
    if (ctx) A.npcVoice(id, n.x, n.z, clamp(t.length * 0.045, 0.7, 2.4), mood, t); const P = g() && g().player; if (!P || Math.hypot(n.x - P.x, n.z - P.z) < 35) A.speak(id, t, lang); void npcSpeak0;
  };
  A.formant = function (o = {}) {   // the old API (voice(), death(), grunt()), now with real vowels, routed through the voice bus
    if (!ctx) return; H.safe('formant', () => {
      const t = o.t ?? H.T0(), n = o.syl ?? 1, sd = o.dur / n, d = dst(o.at, o.wet ?? 0.15, 4, 1), VOW = ['a', 'e', 'i', 'o', 'u', 'x', 'y'];
      for (let i = 0; i < n; i++) { const f0 = o.f0 * (1 + rnd(-0.12, 0.12) + (o.sing ? o.sing[i % o.sing.length] : 0)); X.vowel({ f0, f1: f0 * (o.ghost ? 0.78 : rnd(0.9, 1.1)), t: t + i * sd, dur: sd * 0.95, vowel: pick(VOW), fs: o.formant || 1, gain: (o.gain ?? 0.1) * 1.1, dest: d, detune: o.ghost ? rnd(-30, 30) : 0, rough: !!o.ghost }); }
    });
  };
  A.bark = function (id, kind = 'hey', at, mood) {
    if (!ctx) return false; const def = BARKS[kind]; if (!def) return false; return !!H.safe('bark', () => {
      H.mark('bark_' + kind); const v = voiceOf(id), e = EMO[mood || (kind === 'run' || kind === 'help' || kind === 'no' ? 'afraid' : kind === 'stop' ? 'angry' : 'neutral')], d = dst(at, 0.2, 5, 1.1); let t = H.T0() + 0.02;
      for (const [c, vw, du, p0, p1] of def) { syllable(v, { c, v: vw, t, dur: du, p0, p1, gain: v.gain * e.gain * 1.5, dest: d, emo: e }); t += du; }
      X.sound('bark:' + kind, at && at[0], at && at[1], { who: id }); return true;
    });
  };
  // ---------------------------------------------------------------- creatures
  A.mimic = function (x, z, gain = 1, word) {
    if (!ctx) return; H.safe('mimic', () => {
      H.mark('mimic'); const w = word && WORDS[word] ? word : pick(Object.keys(WORDS)), def = WORDS[w], female = Math.random() < 0.5, f0 = female ? rnd(190, 230) : rnd(110, 150), at = x === undefined ? undefined : [x, z, 1.5], d = dst(at, 0.3, 4, 1);
      let t = H.T0() + 0.03; const base = { f0, fs: (female ? 1.14 : 0.97) * 0.94, gain: 0.1 * gain, rough: true, vib: null, vowels: [] }; const v = { ...base, f0 };
      def.forEach(([c, vw, du], i) => { const wob = 1 + (i ? 0.06 : -0.04), lead = consonant(c, t, d, v, 0.8 * gain); if (vw) { X.vowel({ f0: f0 * wob, f1: f0 * (i ? 0.82 : 1.1), t: t + lead, dur: du, vowel: vw, fs: v.fs * (i ? 1.07 : 0.93), gain: 0.1 * gain, dest: d, vib: [4.3 + i, 16], rough: true, detune: i ? 28 : -22, breath: 0.01 }); X.vowel({ f0: f0 * 0.5 * wob, t: t + lead, dur: du, vowel: 'u', fs: 0.8, gain: 0.04 * gain, dest: d }); } t += du + lead; });
      H.nz({ filter: 'lowpass', f0: 380, dur: 0.5, gain: 0.05 * gain, dest: d, t: t - 0.15, a: 0.1 });   // the rattle behind the word
      X.sound('mimic:' + w, x, z);
    });
  };
  A.creatureBreath = function (at, k = 0.5) {
    if (!ctx) return; H.safe('breathC', () => { H.mark('creatureBreath'); const d = H.dest({ at, wet: 0.25, ref: 3, bus: B.sfx }), t = H.T0(); H.nz({ f0: 500, f1: 1400, q: 2.2, dur: 0.5, gain: 0.05 + 0.07 * k, dest: d, t, a: 0.2 }); H.nz({ f0: 1100, f1: 420, q: 2, dur: 0.75, gain: 0.04 + 0.06 * k, dest: d, t: t + 0.55, a: 0.12 }); H.tone({ type: 'sawtooth', f0: 52, f1: 44, dur: 0.7, gain: 0.015 + 0.02 * k, dest: d, t: t + 0.55, filter: 'lowpass', ff: 220 }); });
  };
  A.doorScratch = function (at) {
    if (!ctx) return; H.safe('doorScratch', () => { H.mark('doorScratch'); const d = H.dest({ at, wet: 0.2, ref: 3, bus: B.sfx }), t = H.T0(), n = 4 + Math.floor(Math.random() * 3); let tt = t; for (let i = 0; i < n; i++) { H.nz({ f0: 2900, f1: 1300, q: 3, dur: 0.14, gain: 0.07, dest: d, t: tt, a: 0.01 }); H.nz({ f0: 620, f1: 380, q: 1, dur: 0.12, gain: 0.06, dest: d, t: tt, a: 0.01 }); tt += rnd(0.11, 0.2); } if (at) X.sound('door_scratch', at[0], at[1]); });
  };
  A.clawsWood = function (at) {
    if (!ctx) return; H.safe('clawsWood', () => { H.mark('clawsWood'); const d = H.dest({ at, wet: 0.15, ref: 2, bus: B.sfx }), t = H.T0(); for (let i = 0; i < 3; i++) { H.tone({ f0: 1700 + rnd(-200, 200), f1: 900, dur: 0.02, gain: 0.05, dest: d, t: t + i * 0.035, a: 0.001 }); } H.tone({ f0: 160, f1: 90, dur: 0.1, gain: 0.07, dest: d, t }); });
  };
  A.packCall = function (a, b) {
    if (!ctx || !a) return; H.safe('packCall', () => {
      H.mark('packCall'); const call = (c, f0, f1, delay, dur, gain) => { const d = dst([c.x, c.z, 1.4], 0.6, 8, 1), t = H.T0() + delay; X.vowel({ f0, f1, t, dur, vowel: 'o', fs: 0.62, gain, dest: d, rough: true, vib: [6, 40], a: 0.2, r: 0.3 }); X.vowel({ f0: f0 * 2.01, f1: f1 * 2.01, t, dur, vowel: 'u', fs: 0.7, gain: gain * 0.4, dest: d, a: 0.2, r: 0.3 }); };
      call(a, rnd(80, 95), 62, 0, 1.1, 0.15); if (b) call(b, rnd(100, 118), rnd(130, 150), rnd(0.9, 1.7), 0.8, 0.13); X.sound('pack_call', a.x, a.z);
    });
  };
  // the dread riser: two saws + hiss that rise as a hunting creature closes in
  const R = Vz.riser = { lvl: 0, near: 999 };
  (function buildRiser() { const gn = R.gn = H.G(0), lp = R.lp = H.F('lowpass', 200, 1.5), o1 = H.O('sawtooth', 55), o2 = H.O('sawtooth', 55.9), hs = H.loopSrc('white', 'highpass', 3500, 0.6, gn, 0); R.o1 = o1; R.o2 = o2; R.hs = hs; o1.connect(lp); o2.connect(lp); lp.connect(gn); gn.connect(B.sfx); o1.start(); o2.start(); })();
  A.riser = (l) => { R.force = l; };
  // ---------------------------------------------------------------- per frame
  const cs = new WeakMap(), ns = new WeakMap(); let packT = rnd(10, 20), barkGlobal = 0, shotT = -1, shotAt = null;
  const csOf = (c) => { let s = cs.get(c); if (!s) { s = { br: rnd(0, 1.5), sc: rnd(0, 2), cl: 0, x: c.x, z: c.z }; cs.set(c, s); } return s; };
  const wasGun = A.gun; A.gun = function (x, z) { if (x !== undefined) { shotAt = [x, z]; shotT = X.t + 0.5; } else { const P = g() && g().player; if (P) { shotAt = [P.x, P.z]; shotT = X.t + 0.5; } } return wasGun.apply(this, arguments); };
  function creaturesFrame(dt, gm, P) {
    let near = 999, hunt = false, awake = [];
    for (const c of gm.creatures || []) {
      if (c.dead || c.hp <= 0 || !!c.ug !== !!gm.underground) continue; const d = Math.hypot(c.x - P.x, c.z - P.z), s = csOf(c); if (d < near) near = d; const hunting = c.state === 'hunt'; if (hunting && d < 70) hunt = true; if (!c.sleeping && d < 90) awake.push(c);
      const mv = Math.hypot(c.x - s.x, c.z - s.z) / Math.max(dt, 1e-3);
      if (d < 26 && !X.lowEnd) { s.br -= dt; if (s.br <= 0) { s.br = (c.sleeping ? 3.2 : hunting ? 1.15 : 1.9) * rnd(0.85, 1.2); A.creatureBreath([c.x, c.z, 1.4], clamp(1 - d / 26, 0.1, 1) * (c.sleeping ? 0.4 : 1)); } }
      if (d < 40 && (c.doorT > 0.3)) { s.sc -= dt; if (s.sc <= 0) { s.sc = rnd(0.9, 1.7); A.doorScratch([c.x, c.z, 1.1]); } }
      if (d < 32 && mv > 0.9 && !c.sleeping) { s.cl -= dt; if (s.cl <= 0) { s.cl = clamp(1.5 / mv, 0.25, 0.7); let wood = false; try { wood = !!gm.world.placeAt(c.x, c.z); } catch { /* */ } if (wood) A.clawsWood([c.x, c.z, 0.2]); } }
      s.x = c.x; s.z = c.z;
    }
    packT -= dt; if (packT <= 0) { packT = rnd(14, 28) * (X.lowEnd ? 2 : 1); if (awake.length >= 2 && gm.state === 'play') { const a = pick(awake); let b = null, bd = 1e9; for (const c of awake) if (c !== a) { const d = Math.hypot(c.x - a.x, c.z - a.z); if (d < bd) { bd = d; b = c; } } A.packCall(a, b); } }
    const closing = near < R.near - 0.02; R.near = near; const want = (X.lowEnd ? 0.7 : 1) * sm(62, 7, near) * (hunt ? 1 : 0.35) * (closing || near < 12 ? 1 : 0.6), tgt = R.force !== undefined ? R.force : want; R.force = undefined;
    R.lvl += (tgt - R.lvl) * Math.min(1, dt * (tgt > R.lvl ? 1.5 : 0.6)); const l = R.lvl, set = H.setT; set(R.gn.gain, l * 0.1 * (gm.state === 'play' && !gm.dead ? 1 : 0), 0.2); set(R.lp.frequency, 180 + 2400 * l * l, 0.2); set(R.o1.frequency, 55 * (1 + 0.55 * l), 0.2); set(R.o2.frequency, 55.9 * (1 + 0.55 * l), 0.2); set(R.hs.gn.gain, l * l * 0.35, 0.2);
  }
  function npcFrame(dt, gm, P) {
    barkGlobal -= dt; if (shotT > 0 && X.t >= shotT) { shotT = -1; let best = null, bd = 40; for (const n of gm.npcs || []) if (n.alive !== false) { const d = Math.hypot(n.x - shotAt[0], n.z - shotAt[1]); if (d < bd) { bd = d; best = n; } } if (best && barkGlobal <= 0) { barkGlobal = 1.5; A.bark(best.id, best.cast && best.cast.timid ? 'help' : 'hey', [best.x, best.z, 1.5]); } }
    if (barkGlobal > 0) return;
    for (const n of gm.npcs || []) {
      if (n.alive === false || n.ride) continue; const d = Math.hypot(n.x - P.x, n.z - P.z); if (d > 38) continue; let s = ns.get(n); if (!s) { s = { cd: rnd(2, 6) }; ns.set(n, s); } s.cd -= dt; if (s.cd > 0) continue;
      let kind = null; for (const c of gm.creatures || []) { if (c.dead || c.state !== 'hunt') continue; if (Math.hypot(c.x - n.x, c.z - n.z) < 16) { kind = n.cast && n.cast.timid ? 'help' : 'run'; break; } }
      if (!kind && n.hostile && d < 14) kind = n.cast && n.cast.armed ? 'stop' : 'hey'; if (!kind && n.mood === 'afraid' && d < 9 && Math.random() < 0.02) kind = 'no';
      if (kind) { s.cd = rnd(5, 11); barkGlobal = 1.2; A.bark(n.id, kind, [n.x, n.z, 1.5]); break; }
    }
  }
  for (const [n, c] of [['creatureBreath', 'creature'], ['doorScratch', 'creature'], ['clawsWood', 'creature'], ['packCall', 'creature'], ['bark', 'voice'], ['npcSpeak', 'voice']]) X.regCat(n, c);
  X.parts.push({ name: 'voices', frame(dt) { const gm = g(); if (!gm || !gm.player) return; if (gm.state !== 'play' || gm.dead) { H.setT(R.gn.gain, 0, 0.3); return; } creaturesFrame(dt, gm, gm.player); npcFrame(dt, gm, gm.player); } });
}
