// FROM audio II · music (items 2 and 3): procedural cues with crossfades, key and mode per run seed, and character leitmotifs.
// Cues: dayExplore, duskDread, nightChase, safeHouse, cave, churchHymn, funeral, victoryDawn, gameOver. Each cue is a small generative score
// (pad, bass, arpeggio, lead, percussion, choir, bell) scheduled bar by bar a second ahead of the audio clock; two cues overlap during a crossfade.
// Events consumed: 'from:hymn' {dur}, 'from:funeral' {dur}, 'from:victory'. Dispatched: 'from:sound' {name:'cue:<name>'} on every cue change (debug/subtitles).
// Offline use (tools/render_audio_demo.py): X.music.renderCue(name, seconds) schedules the whole cue at once.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const SCALES = { ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], locrian: [0, 1, 3, 5, 6, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], wholetone: [0, 2, 4, 6, 8, 10, 12] };
const FAM = { day: ['lydian', 'ionian', 'mixolydian', 'dorian'], dusk: ['dorian', 'aeolian', 'phrygian'], night: ['phrygian', 'aeolian', 'harmonic', 'locrian'], home: ['ionian', 'mixolydian', 'lydian'], cave: ['phrygian', 'wholetone', 'locrian'], hymn: ['ionian', 'mixolydian'], funeral: ['aeolian', 'dorian'], dawn: ['lydian', 'ionian'], over: ['phrygian', 'locrian', 'harmonic'] };
export const CUES = {
  dayExplore: { fam: 'day', bpm: 60, prog: [[0, 5, 3, 4], [0, 3, 4, 5], [0, 4, 5, 3]], pad: { w: 'triangle', v: 0.05, lp: 1500 }, bass: { v: 0.05, every: 2 }, arp: { p: 0.3, v: 0.045, oct: 1, w: 'sine' }, lead: { p: 0.22, v: 0.04, w: 'triangle', oct: 1 }, rest: 0.35, wet: 0.7, level: 0.45, lp: 5000, fade: 6 },
  duskDread: { fam: 'dusk', bpm: 48, prog: [[0, 1, 0, 5], [0, 3, 0, 6], [0, 5, 4, 1]], pad: { w: 'sawtooth', v: 0.035, lp: 600 }, bass: { v: 0.07, every: 4 }, arp: { p: 0.18, v: 0.04, oct: 0, w: 'triangle' }, lead: { p: 0.15, v: 0.03, w: 'sine', oct: 0 }, perc: { type: 'heart', v: 0.12, every: 2 }, rest: 0.15, wet: 0.9, level: 0.55, lp: 2600, fade: 5 },
  nightChase: { fam: 'night', bpm: 104, prog: [[0, 0, 1, 0], [0, 5, 4, 0]], pad: { w: 'sawtooth', v: 0.03, lp: 900 }, bass: { v: 0.09, every: 1 }, arp: { p: 0.75, v: 0.05, oct: 0, w: 'triangle', steps: 16 }, perc: { type: 'drum', v: 0.2 }, rest: 0, wet: 0.4, level: 0.6, lp: 2800, fade: 2.5 },
  safeHouse: { fam: 'home', bpm: 52, prog: [[0, 5, 3, 4], [0, 3, 5, 4]], pad: { w: 'sine', v: 0.05, lp: 900 }, arp: { p: 0.25, v: 0.04, oct: 1, w: 'sine' }, lead: { p: 0.3, v: 0.035, w: 'sine', oct: 1 }, rest: 0.2, wet: 0.8, level: 0.4, lp: 3200, fade: 6 },
  cave: { fam: 'cave', bpm: 40, prog: [[0, 1], [0, 5]], pad: { w: 'sawtooth', v: 0.03, lp: 350 }, bass: { v: 0.08, every: 4 }, arp: { p: 0.12, v: 0.05, oct: 2, w: 'sine' }, rest: 0.3, wet: 1, level: 0.5, lp: 1800, fade: 4 },
  churchHymn: { fam: 'hymn', bpm: 54, prog: [[0, 3, 4, 0], [0, 4, 5, 3], [3, 0, 4, 0]], choir: { v: 0.05 }, pad: { w: 'triangle', v: 0.03, lp: 1800 }, bass: { v: 0.05, every: 4 }, rest: 0, wet: 1.2, level: 0.6, lp: 4000, fade: 3, dur: 55 },
  funeral: { fam: 'funeral', bpm: 44, prog: [[0, 3, 0, 4]], pad: { w: 'sawtooth', v: 0.03, lp: 500 }, bass: { v: 0.08, every: 2 }, bell: { v: 0.07 }, lead: { p: 0.5, v: 0.05, w: 'sawtooth', oct: 0, lp: 700 }, rest: 0, wet: 1, level: 0.55, lp: 2400, fade: 4, dur: 60 },
  victoryDawn: { fam: 'dawn', bpm: 72, prog: [[0, 4, 5, 3], [0, 3, 4, 0]], pad: { w: 'triangle', v: 0.05, lp: 2200 }, bass: { v: 0.05, every: 2 }, arp: { p: 0.6, v: 0.05, oct: 1, w: 'sine', up: true }, lead: { p: 0.5, v: 0.05, w: 'triangle', oct: 1 }, rest: 0, wet: 0.8, level: 0.55, lp: 6000, fade: 4, dur: 45 },
  gameOver: { fam: 'over', bpm: 36, prog: [[0, 1], [0, 6]], pad: { w: 'sawtooth', v: 0.04, lp: 300 }, bass: { v: 0.1, every: 4 }, lead: { p: 0.6, v: 0.05, w: 'sine', oct: 0, down: true }, rest: 0, wet: 1.1, level: 0.6, lp: 1200, fade: 3, dur: 0 },
};
// leitmotifs: semitone steps from the run key, beat lengths, timbre. Played at the character's position, quietly, now and then.
const MOTIFS = {
  boyd: { semis: [0, 7, 5, 0], beats: [0.7, 0.7, 0.7, 1.6], w: 'sawtooth', lp: 650, oct: 0, v: 0.045, a: 0.12, range: 30, every: 110 },
  donna: { semis: [0, 4, 7, 4, 9], beats: [0.6, 0.5, 0.5, 0.5, 1.4], w: 'triangle', lp: 2200, oct: 1, v: 0.05, a: 0.04, range: 28, every: 100 },
  yellow: { semis: [0, 6, 1, 7, 6, 1], beats: [0.8, 0.5, 0.8, 0.5, 0.9, 1.8], w: 'sine', box: true, oct: 1, v: 0.05, a: 0.004, range: 70, every: 70 },
  girl: { semis: [12, 14, 16, 19, 16, 14], beats: [0.6, 0.5, 0.5, 0.9, 0.5, 1.6], w: 'sine', glass: true, oct: 1, v: 0.04, a: 0.03, range: 55, every: 85 },
};
const OF = { boyd: 'boyd', donna: 'donna', yellowman: 'yellow', girl: 'girl' };
const deg = (sc, d) => { const n = sc.length, o = Math.floor(d / n); return sc[((d % n) + n) % n] + 12 * o; };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

export function installMusic(H, X) {
  const A = H.A, g = () => H.game, ctx = H.ctx, rng = X.rng, rnd = H.rnd;
  const M = X.music = { CUES, SCALES, MOTIFS, current: null, key: 45, modes: {}, live: {}, forced: null, state: {}, shift: 0 };
  X.droneMul = 1;
  // ---- the run: key and one mode per family from the story seed (same seed = same music, other seed = other key)
  M.setSeed = (seed) => {
    if (M.seed === seed) return; M.seed = seed; const r = rng(seed * 2654435761 >>> 0); M.rseq = r;
    M.shift = [-4, -3, -1, 0, 0, 2, 3, 5][Math.floor(r() * 8)]; M.key = 45 + M.shift; M.modes = {}; for (const f in FAM) M.modes[f] = FAM[f][Math.floor(r() * FAM[f].length)];
    const oscs = H.beds && H.beds.mus && H.beds.mus.oscs; if (oscs) for (const o of oscs) { try { if (o.frequency.value < 20) continue; o._b = o._b ?? o.detune.value; o.detune.value = o._b + M.shift * 100; } catch { /* */ } }   // the old drone follows the key
  };
  M.setSeed(X.seedKey());

  // ---- one cue instance: output chain + scheduler state
  function makeCue(name) {
    const cfg = CUES[name], out = H.G(0), lp = H.F('lowpass', cfg.lp, 0.7); out.connect(lp); lp.connect(H.buses.music); X.send(lp, 0.5 * cfg.wet, H.buses.music);
    return { name, cfg, out, lp, t: null, bar: 0, target: 0, level: cfg.level, mode: M.modes[cfg.fam] || 'aeolian', rng: rng((M.seed * 31 + name.length * 977 + name.charCodeAt(1)) >>> 0), prog: null, born: 0 };
  }
  function cueOf(name) { let c = M.live[name]; if (!c) { c = M.live[name] = makeCue(name); } if (!c.prog) { const ps = c.cfg.prog; c.prog = ps[Math.floor(c.rng() * ps.length)]; } return c; }
  function scheduleBar(st, t) {
    const cfg = st.cfg, rg = st.rng, sc = SCALES[st.mode] || SCALES.aeolian, spb = 60 / cfg.bpm, L = spb * 4, c = st.prog[st.bar % st.prog.length]; st.bar++;
    if (st.bar % st.prog.length === 0 && rg() < 0.3) st.prog = cfg.prog[Math.floor(rg() * cfg.prog.length)];   // new progression now and then
    const key = M.key, midi = d => key + deg(sc, d), out = st.out, chord = [c, c + 2, c + 4];
    if (cfg.bell) { for (let b = 0; b < 4; b += 2) for (const [m, gg] of [[1, 1], [2.4, 0.5], [3, 0.35], [4.2, 0.2]]) H.tone({ f0: hz(midi(0) + 12) * m, t: t + b * spb, dur: 5, gain: cfg.bell.v * gg, dest: out, a: 0.004 }); }
    if (cfg.rest && rg() < cfg.rest) { if (cfg.perc) percBar(st, t, spb); return; }
    if (cfg.pad) for (const d of chord) X.note({ type: cfg.pad.w, f0: hz(midi(d) + 12), t, a: L * 0.35, dur: L * 0.85, r: L * 0.35, gain: cfg.pad.v, dest: out, filter: 'lowpass', ff: cfg.pad.lp, detune: (rg() - 0.5) * 12 });
    if (cfg.choir) chord.concat([c + 7]).forEach((d, i) => X.vowel({ f0: hz(midi(d) + (i === 3 ? 0 : 12)), t: t + i * 0.05, dur: L * 0.92, a: L * 0.3, r: L * 0.3, vowel: ['o', 'a', 'u', 'o'][(st.bar + i) % 4], fs: i === 0 ? 0.85 : i === 3 ? 0.9 : 1.1, gain: cfg.choir.v, dest: out, vib: [5 + i * 0.2, 14] }));
    if (cfg.bass) for (let b = 0; b < 4; b += cfg.bass.every) X.note({ type: 'sine', f0: hz(midi(c) - 12), t: t + b * spb, a: 0.05, dur: Math.min(cfg.bass.every, 2) * spb * 0.95, r: 0.4, gain: cfg.bass.v, dest: out });
    if (cfg.arp) { const n = cfg.arp.steps || 8, step = L / n; for (let i = 0; i < n; i++) if (rg() < cfg.arp.p) { const idx = cfg.arp.up ? i % 4 : Math.floor(rg() * 4), dd = chord.concat([c + 7])[idx], o = (cfg.arp.oct || 0) * 12; H.tone({ type: cfg.arp.w, f0: hz(midi(dd) + 12 + o), t: t + i * step, dur: cfg.arp.w === 'sine' ? 1.1 : 0.4, gain: cfg.arp.v, dest: out, a: 0.005 }); } }
    if (cfg.lead && rg() < cfg.lead.p) {
      const len = 3 + Math.floor(rg() * 3); let d = chord[Math.floor(rg() * 3)] + (cfg.lead.oct ? 7 : 0), tt = t + spb * Math.floor(rg() * 2);
      for (let i = 0; i < len && tt < t + L - 0.2; i++) { const du = spb * (rg() < 0.5 ? 1 : 2); X.note({ type: cfg.lead.w, f0: hz(midi(d) + 12), t: tt, a: 0.06, dur: du * 0.85, r: 0.3, gain: cfg.lead.v, dest: out, filter: cfg.lead.lp ? 'lowpass' : undefined, ff: cfg.lead.lp, vib: [5, 9] }); tt += du; d += cfg.lead.down ? -Math.floor(rg() * 2) - 1 : Math.floor(rg() * 5) - 2; }
    }
    if (cfg.perc) percBar(st, t, spb);
  }
  function percBar(st, t, spb) {
    const p = st.cfg.perc; if (p.type === 'heart') { for (let b = 0; b < 4; b += p.every) { H.tone({ f0: 62, f1: 38, t: t + b * spb, dur: 0.16, gain: p.v, dest: st.out, a: 0.004 }); H.tone({ f0: 52, f1: 34, t: t + b * spb + 0.2, dur: 0.14, gain: p.v * 0.65, dest: st.out, a: 0.004 }); } }
    else for (let b = 0; b < 8; b++) { const tt = t + b * spb / 2; if (b % 2 === 0) H.tone({ f0: 90, f1: 40, t: tt, dur: 0.14, gain: p.v, dest: st.out, a: 0.002 }); else H.nz({ filter: 'highpass', f0: 5000, t: tt, dur: 0.05, gain: p.v * 0.22, dest: st.out, a: 0.001 }); if (b === 3 || b === 7) H.nz({ f0: 1400, q: 1.2, t: tt + spb / 4, dur: 0.07, gain: p.v * 0.3, dest: st.out, a: 0.001 }); }
  }
  // ---- offline: render a whole cue at once (demo tool and tests)
  M.renderCue = (name, seconds, opts = {}) => {
    if (!CUES[name] || !H.ctx) return false; const st = cueOf(name), spb = 60 / st.cfg.bpm, L = spb * 4; let t = H.T0() + 0.05; st.bar = 0; st.out.gain.value = st.cfg.level * (opts.level ?? 1); X.applyBuses(true);
    while (t < seconds) { H.safe('renderCue', () => scheduleBar(st, t)); t += L; } return true;
  };

  // ---- the director: pick a cue from the game state, crossfade
  function setCue(name, why) {
    if (M.current === name) return; const old = M.current && M.live[M.current]; if (old) { old.target = 0; old.fadeTc = old.cfg.fade / 3; }
    M.current = name; M.since = X.t; if (!name) { X.droneMul = 1; return; } const st = cueOf(name); st.target = st.cfg.level; st.fadeTc = st.cfg.fade / 3; st.t = H.T0() + 0.15; st.bar = 0; st.born = X.t;
    X.droneMul = ['safeHouse', 'churchHymn', 'funeral', 'victoryDawn', 'gameOver', 'dayExplore'].includes(name) ? 0.35 : name === 'nightChase' ? 0.8 : 1; X.sound('cue:' + name, undefined, undefined, { why });
  }
  M.force = (name, secs) => { if (!CUES[name]) return; M.forced = { name, until: secs ? X.t + secs : Infinity }; setCue(name, 'forced'); };
  M.clearForce = () => { M.forced = null; };
  let selAcc = 0, cand = null, candT = 0, dawnDay = -1, churchDay = -1, deadWas = false;
  function choose() {
    const gm = g(); if (!gm || !gm.player || !gm.clock) return null; if (gm.state === 'title') return null;
    if (gm.dead) return 'gameOver'; if (gm.state !== 'play' && gm.state !== 'dead') return null;
    const P = gm.player, W = gm.world, pk = gm.pack && gm.pack.clock, min = gm.clock.min, night = gm.isNight ? gm.isNight() : false; let near = 999, hunt = false;
    for (const c of gm.creatures || []) { if (c.dead || c.sleeping || !!c.ug !== !!gm.underground) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < near) near = d; if (c.state === 'hunt' && d < 55) hunt = true; }
    const pl = W && W.placeAt && W.placeAt(P.x, P.z), fear = Math.max(X.fear, gm.tension > 0.7 ? gm.tension : 0);
    if (gm.underground) return 'cave';
    if (pk && min >= pk.sunrise - 5 && min < pk.sunrise + 25 && gm.clock.day > 1 && dawnDay !== gm.clock.day) { dawnDay = gm.clock.day; M.force('victoryDawn', 45); return 'victoryDawn'; }
    if (pl && /church/.test(pl.kind || pl.id || '') && !night && churchDay !== gm.clock.day) { churchDay = gm.clock.day; M.force('churchHymn', 50); return 'churchHymn'; }
    if (hunt || (night && near < 25) || fear > 0.75) return 'nightChase';
    if (night) return pl && near > 40 ? 'safeHouse' : 'duskDread';
    if (pk && min > pk.sunset - 90) return pl && near > 60 ? 'safeHouse' : 'duskDread';
    if (pl) return 'safeHouse'; return 'dayExplore';
  }
  function directorFrame(dt) {
    const gm = g(); if (gm) { const dead = !!gm.dead; if (dead && !deadWas) { M.forced = null; setCue('gameOver', 'death'); } if (!dead && deadWas && M.current === 'gameOver') { M.forced = null; setCue(null); } deadWas = dead; }
    if (M.forced && X.t > M.forced.until) { M.forced = null; M.since = -99; }
    selAcc -= dt; if (selAcc <= 0) {
      selAcc = 0.5; if (M.forced) { /* hold */ } else {
        const want = choose(); if (want !== cand) { cand = want; candT = X.t; }
        if (want !== M.current && X.t - candT >= 2 && (X.t - (M.since || -99) > 10 || want === 'nightChase' || want === 'gameOver' || want === 'cave' || !M.current || !want)) setCue(want, 'auto');
      }
    }
    const now = H.T0(); for (const k in M.live) {
      const st = M.live[k]; H.setT(st.out.gain, st.target, st.fadeTc || 1); if (st.target > 0 && st.t !== null) { const spb = 60 / st.cfg.bpm, L = spb * 4, horizon = now + 1.6; if (st.t < now) st.t = now + 0.05; let n = 0; while (st.t < horizon && n++ < 4) { H.safe('cue:' + k, () => scheduleBar(st, st.t)); st.t += L; } }
      if (st.target <= 0 && st.level >= 0 && X.t - (st.offAt = st.offAt ?? X.t) > st.cfg.fade * 1.5) { st.t = null; }   // faded out: stop scheduling
      if (st.target > 0) st.offAt = undefined;
      if (st.cfg.dur && M.current === k && !M.forced && st.cfg.dur > 0 && X.t - st.born > st.cfg.dur + 5) { /* natural end: the director re-chooses */ M.since = -99; }
    }
    M.state = { current: M.current, forced: M.forced && M.forced.name, key: M.key, shift: M.shift, modes: M.modes };
  }

  // ---- leitmotifs
  const lastMotif = {};
  function playMotif(id, at, gain = 1) {
    const m = MOTIFS[id]; if (!m) return false; const t0 = H.T0() + 0.05; let t = t0, dest = H.dest({ at, wet: 0.8, gain, ref: 6, bus: H.buses.music }); lastMotif[id] = X.t; H.mark('motif_' + id);
    m.semis.forEach((s, i) => { const f = hz(M.key + 12 + 12 * m.oct + s), b = m.beats[i] * 0.9 * (id === 'yellow' ? 1.1 : 1);
      if (m.box) { for (const [mm, gg, dt] of [[1, 1, 0], [2.756, 0.25, 0], [1.005, 0.6, 0]]) H.tone({ f0: f * mm, t, dur: 1.6, gain: m.v * gg, dest, a: m.a, detune: dt }); H.tone({ f0: f * 1.5, t, dur: 0.5, gain: m.v * 0.12, dest, a: 0.003, type: 'square', filter: 'lowpass', ff: 2500 }); }
      else if (m.glass) { for (const [mm, gg] of [[1, 1], [2, 0.3], [3.01, 0.12]]) X.note({ f0: f * mm, t, a: m.a, dur: b, r: 0.9, gain: m.v * gg, dest, vib: [4.5, 8] }); }
      else X.note({ type: m.w, f0: f, t, a: m.a, dur: b, r: 0.35, gain: m.v, dest, filter: 'lowpass', ff: m.lp, vib: id === 'boyd' ? undefined : [5, 6] });
      t += m.beats[i] * 0.6; });
    X.sound('motif:' + id, at && at[0], at && at[1]); return true;
  }
  M.motif = (id, at) => playMotif(id, at || H.playerAt());
  let motAcc = 0;
  function onScreen(cam, x, z) { if (!cam || !cam.matrixWorld) return true; const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], dx = x - e[12], dz = z - e[14], d = Math.hypot(dx, dz) || 1, fl = Math.hypot(fx, fz) || 1; return (dx * fx + dz * fz) / (d * fl) > 0.45; }
  function motifFrame(dt) {
    motAcc -= dt; if (motAcc > 0) return; motAcc = 0.6; const gm = g(); if (!gm || gm.state !== 'play' || gm.dead || !gm.player) return; const P = gm.player, all = (gm.npcs || []).concat(gm.extra || []);
    for (const n of all) {
      const id = OF[n.id]; if (!id || n.alive === false) continue; const m = MOTIFS[id], d = Math.hypot(n.x - P.x, n.z - P.z); if (d > m.range || (gm.underground && !n.ug)) continue;
      const talking = gm.talking && (gm.talking === n || gm.talking.id === n.id), seen = d < m.range * 0.6 && onScreen(gm.camera, n.x, n.z); if (!(talking || seen || d < 10)) continue;
      if (X.t - (lastMotif[id] ?? -999) < m.every * (talking ? 0.5 : 1) * (0.8 + 0.4 * Math.random())) continue; if (Math.random() < 0.5) { lastMotif[id] = X.t - m.every * 0.6; continue; }   // subtle: not every time
      playMotif(id, [n.x, n.z, 1.6], clamp(1.1 - d / m.range, 0.35, 1)); break;
    }
  }

  // ---- events and game hooks
  if (typeof window !== 'undefined' && X.hook && !M.hooked) { M.hooked = true; const on = (n, f) => window.addEventListener(n, e => { try { f((e && e.detail) || {}); } catch { /* */ } });
    on('from:hymn', d => M.force('churchHymn', typeof d.dur === 'number' ? d.dur : 50)); on('from:funeral', d => M.force('funeral', typeof d.dur === 'number' ? d.dur : 60)); on('from:victory', d => M.force('victoryDawn', typeof d.dur === 'number' ? d.dur : 45)); }
  X.hookGame = X.hookGame || [];
  X.hookGame.push((gm) => { if (typeof gm.bury === 'function' && !gm.bury.__a2) { const f = gm.bury; gm.bury = function (...a) { M.force('funeral', 60); return f.apply(this, a); }; gm.bury.__a2 = true; } });
  X.parts.push({ name: 'music', frame(dt) { const gm = g(); if (gm && gm.story) M.setSeed(gm.story.seed >>> 0 || 1); directorFrame(dt); motifFrame(dt); }, lowEnd(on) { /* nothing heavy: arps are thinned below */ M.lowEnd = on; } });
  const sb = scheduleBar; void sb;
}
