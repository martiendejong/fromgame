// FROM audio: a fully procedural WebAudio engine (no sample files, no licences).
// makeAudio(game, opts) keeps the old API (start/update/thump/noiseBurst/knock/radio/voice/bell/crash/creak/gun) and adds
//   spatial one-shots (PannerNode + distance low-pass + occlusion), surface footsteps, ambience beds, adaptive music,
//   car audio, combat/creature sounds, heartbeat, thunder, stingers, optional TTS and a master mixer.
// Everything is safe without an AudioContext (headless tests): every public method is a no-op then, and nothing throws.
// opts.ctx lets tests inject an OfflineAudioContext.
import { makeAudio2 } from './audio2.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
function hash(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
const NINE = { semis: [0, 3, 7, 5, 3, -2, 0, 7, 12], beats: [0.5, 0.5, 0.7, 0.5, 0.5, 0.7, 0.6, 0.7, 1.8] };   // the nine-note melody of the bottle tree (A minor)
const HORN_KEY = 'KeyU';   // J = headlights (play.js); play.js also reacts to U for noise/alerts but stays silent when window.__audioHorn is set
if (typeof window !== 'undefined') window.__audioHorn = true;

export function makeAudio(game, opts = {}) {
  let ctx = null, master, comp, sfx, music, amb, verbA, verbC, noise = {}, L = { x: 0, y: 1.6, z: 0 }, env = 'out', envMix = { out: 1, in: 0, cave: 0 }, muted = false, started = false, gestureHooked = false, X2 = null, recOsc = null;
  const stats = { nodes: 0, voices: 0, errors: 0, played: {}, lastError: '' };
  const S = { master: 0.8, music: 0.6, sfx: 1, voice: 0, tts: false, volVoice: 1 };
  const st = { heart: 0, breath: 3, drip: 2, bird: 3, owl: 25, far: 40, cricketLvl: 0, nightF: 0, step: 0, stepSide: 1, growlBudget: 0, setT: 0, motifT: 20, dawnDay: -1, wasInCar: false, sumShown: false, dead: false, hp: 100, thunderAt: 0, thunderFb: 0, lastThunder: 0, pendCreak: -9, doorMoved: false, musicLvl: 0, rpm: 0.2, gear: 1, tts: null };
  const ents = new WeakMap(), doors = {}, beds = {}, cars = {};
  const mark = n => { stats.played[n] = (stats.played[n] || 0) + 1; };
  const safe = (name, fn) => { try { return fn(); } catch (e) { stats.errors++; stats.lastError = name + ': ' + (e && e.message); } };

  // ---- node helpers (counted so tests can assert the graph was built) ----
  const T0 = () => ctx.currentTime;
  const wake = () => safe('resume', () => { if (ctx && !ctx.startRendering && ctx.state === 'suspended' && ctx.resume) { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } });
  const G = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; stats.nodes++; return n; };
  const F = (type, f, q = 1) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; stats.nodes++; return n; };
  const O = (type, f) => { const n = ctx.createOscillator(); n.type = type; n.frequency.value = f; stats.nodes++; if (recOsc) recOsc.push(n); return n; };
  const B = (buf, loop = true) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = loop; stats.nodes++; return n; };
  const setT = (p, v, tc = 0.4) => { try { p.setTargetAtTime(v, ctx.currentTime, tc); } catch { p.value = v; } };
  const adsr = (gn, t, a, peak, dur) => { gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); };

  function makeBuffers() {
    const sr = ctx.sampleRate, n = sr * 3; noise.white = ctx.createBuffer(1, n, sr); noise.pink = ctx.createBuffer(1, n, sr); noise.brown = ctx.createBuffer(1, n, sr);
    const w = noise.white.getChannelData(0), p = noise.pink.getChannelData(0), b = noise.brown.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < n; i++) { const x = Math.random() * 2 - 1; w[i] = x; b0 = 0.99765 * b0 + x * 0.099046; b1 = 0.963 * b1 + x * 0.2965164; b2 = 0.57 * b2 + x * 1.0526913; p[i] = (b0 + b1 + b2 + x * 0.1848) * 0.2; last = (last + 0.02 * x) / 1.02; b[i] = last * 3.5; }
  }
  function makeIR(dur, decay, dark) {   // procedural reverb impulse response
    const sr = ctx.sampleRate, n = Math.floor(sr * dur), buf = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, x = (Math.random() * 2 - 1) * Math.pow(1 - t, decay); lp += (x - lp) * dark; d[i] = lp * (1 + dark * 2); } }
    return buf;
  }

  // ---- a tone and a noise burst, both with an envelope, into a destination node ----
  function tone(o) {
    const t = o.t ?? T0(), os = O(o.type || 'sine', o.f0); os.frequency.setValueAtTime(o.f0, t); if (o.f1) os.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + o.dur); if (o.detune) os.detune.value = o.detune;
    const gn = G(0); adsr(gn, t, o.a ?? 0.005, o.gain ?? 0.2, o.dur); let tail = os; if (o.filter) { const f = F(o.filter, o.ff || 1000, o.q || 1); os.connect(f); tail = f; } tail.connect(gn); gn.connect(o.dest || sfx); os.start(t); os.stop(t + o.dur + 0.05); stats.voices++; if (X2) X2.track(os, gn, t, o.dur, o.gain ?? 0.2); return gn;
  }
  function nz(o) {
    const t = o.t ?? T0(), s = B(noise[o.buf || 'white']), f = F(o.filter || 'bandpass', o.f0 ?? 1000, o.q ?? 0.8); f.frequency.setValueAtTime(o.f0 ?? 1000, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    const gn = G(0); adsr(gn, t, o.a ?? 0.004, o.gain ?? 0.2, o.dur); s.connect(f); f.connect(gn); gn.connect(o.dest || sfx); s.start(t, Math.random() * 1.5); s.stop(t + o.dur + 0.05); stats.voices++; if (X2) X2.track(s, gn, t, o.dur, o.gain ?? 0.2); return gn;
  }

  // ---- spatialisation: listener follows the camera; panner + distance low-pass + occlusion ----
  function setPos(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else if (p.setPosition) p.setPosition(x, y, z); }
  function updateListener() {
    const g = game, cam = g && g.camera; const li = ctx.listener; let fx = 0, fy = 0, fz = -1, ux = 0, uy = 1, uz = 0;
    if (cam && cam.matrixWorld && cam.matrixWorld.elements) { const e = cam.matrixWorld.elements; L.x = e[12]; L.y = e[13]; L.z = e[14]; fx = -e[8]; fy = -e[9]; fz = -e[10]; ux = e[4]; uy = e[5]; uz = e[6]; }
    else if (g && g.player) { L.x = g.player.x; L.y = (g.player.y || 0) + 1.6; L.z = g.player.z; }
    if (li.positionX) { li.positionX.value = L.x; li.positionY.value = L.y; li.positionZ.value = L.z; li.forwardX.value = fx; li.forwardY.value = fy; li.forwardZ.value = fz; li.upX.value = ux; li.upY.value = uy; li.upZ.value = uz; }
    else if (li.setPosition) { li.setPosition(L.x, L.y, L.z); li.setOrientation(fx, fy, fz, ux, uy, uz); }
  }
  // 0 = clear, 0.5 = through an open door or into another room, 1 = wall in between
  function occlusion(x, z, d) {
    const g = game; if (!g || !g.world || env === 'cave' || d > 90) return d > 90 ? 0.3 : 0; let o = 0;
    try { const P = g.player; if (g.clearShot && P && !g.clearShot(P.x, P.z, x, z)) o = 1; const pa = g.world.placeAt(P.x, P.z), pb = g.world.placeAt(x, z); if (pa !== pb) o = Math.max(o, (pa && pa.door && pa.door.open > 0.3) || (pb && pb.door && pb.door.open > 0.3) ? 0.45 : 0.9); } catch { /* fine */ }
    return o;
  }
  function wetSend(inp, amt, bus) { if (amt <= 0.001) return; const s = G(amt); inp.connect(s); s.connect(X2 && X2.rvIn ? X2.rvInFor(bus || sfx) : env === 'cave' ? verbC : verbA); }
  // o: {at:[x,z,y], wet, pan, bus, occl, ref, roll, gain}; returns a gain node to connect sources into
  function dest(o = {}) {
    const out = G(o.gain ?? 1), bus = o.bus || sfx; let wet = o.wet ?? 0;
    if (o.at) {
      const x = o.at[0], z = o.at[1], y = o.at[2] ?? 1.2, d = Math.hypot(x - L.x, z - L.z), occ = o.occl !== undefined ? o.occl : occlusion(x, z, d), ref = o.ref || 3, roll = o.roll || 1.15;
      const lp = F('lowpass', clamp(16000 / (1 + d / 28), 450, 16000) * (1 - 0.88 * occ)), vg = G(1 - 0.5 * occ), p = ctx.createPanner(); stats.nodes++; p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 800; setPos(p, x, y, z);
      out.connect(lp); lp.connect(vg); vg.connect(p); p.connect(bus); wet *= ref / (ref + roll * Math.max(0, d - ref)) * (1 - 0.6 * occ) * 3;
    } else if (o.pan && ctx.createStereoPanner) { const sp = ctx.createStereoPanner(); sp.pan.value = o.pan; stats.nodes++; out.connect(sp); sp.connect(bus); } else out.connect(bus);
    if (wet) wetSend(out, wet * (env === 'cave' ? 1.5 : env === 'in' ? 0.5 : 1), bus); return out;
  }
  const playerAt = () => { const P = game && game.player; return P ? [P.x, P.z, (P.y || 0) + 1.2] : null; };

  // ---- surfaces ----
  function surfaceAt(x, z) {
    const g = game; try {
      if (g.underground) return 'stone'; const W = g.world, pl = W.placeAt(x, z); if (pl) return /church|lighthouse|jail|cell|bunker/.test(pl.kind || pl.id || '') ? 'stone' : 'wood';
      if (W.heightAt(x, z) < -0.35) return 'wet'; if ((g.rain || 0) > 0.55 && Math.random() < g.rain * 0.8) return 'wet';
      const rd = W.roadDist ? W.roadDist(x, z) : 99; if (rd < 3.8) return 'asphalt'; if (rd < 6.5) return 'gravel'; return Math.sin(x * 0.045 + 1.3) * Math.sin(z * 0.038) > 0.5 ? 'gravel' : 'grass';
    } catch { return 'grass'; }
  }

  // ---- mixer ----
  function build() {
    makeBuffers(); master = G(0.7); comp = ctx.createDynamicsCompressor(); stats.nodes++; comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 14; comp.attack.value = 0.004; comp.release.value = 0.22;
    master.connect(comp); comp.connect(ctx.destination); sfx = G(1); music = G(0.5); amb = G(1); sfx.connect(master); music.connect(master); amb.connect(master);
    verbA = ctx.createConvolver(); verbA.buffer = makeIR(1.9, 2.6, 0.5); const ra = G(0.9); verbA.connect(ra); ra.connect(master); stats.nodes += 1;
    verbC = ctx.createConvolver(); verbC.buffer = makeIR(4.2, 2.0, 0.28); const rc = G(1); verbC.connect(rc); rc.connect(master); stats.nodes += 1;
    buildBeds(); buildMusic(); buildCar();
    X2 = makeAudio2(host); safe('a2build', () => X2.build());
  }
  function loopSrc(buf, filt, f, q, bus, g0 = 0) { const s = B(noise[buf]), fl = F(filt, f, q), gn = G(g0); s.connect(fl); fl.connect(gn); gn.connect(bus || amb); s.start(0, Math.random() * 2); return { s, fl, gn }; }
  function lfo(type, f, depth, target, offset) { const o = O(type, f), d = G(depth); o.connect(d); d.connect(target); o.start(); return { o, d }; }
  function buildBeds() {
    beds.wind = loopSrc('pink', 'lowpass', 500, 0.7); lfo('sine', 0.07, 150, beds.wind.fl.frequency);
    beds.leaves = loopSrc('white', 'bandpass', 3200, 0.6);
    { const s = B(noise.white), hp = F('highpass', 900, 0.5), lp = F('lowpass', 8000), gn = G(0); s.connect(hp); hp.connect(lp); lp.connect(gn); gn.connect(amb); s.start(0, 0.5); beds.rainOut = { gn }; }
    beds.rainRoof = loopSrc('white', 'bandpass', 1300, 0.9);
    beds.room = loopSrc('brown', 'lowpass', 220, 0.5); { const o = O('sine', 55), og = G(0.4); o.connect(og); og.connect(beds.room.gn); o.start(); const o2 = O('sine', 110.5), og2 = G(0.15); o2.connect(og2); og2.connect(beds.room.gn); o2.start(); }
    beds.cave = loopSrc('brown', 'lowpass', 140, 0.5); { const o = O('sine', 38), og = G(0.7); o.connect(og); og.connect(beds.cave.gn); o.start(); lfo('sine', 0.05, 0.4, o.frequency); }
    beds.crick = G(0); beds.crick.connect(amb); for (const f of [4300, 4650, 5100]) { const o = O('sine', f), gg = G(0); o.connect(gg); gg.connect(beds.crick); lfo('square', rnd(22, 33), 0.012, gg.gain); gg.gain.value = 0.012; lfo('sine', rnd(0.2, 0.5), 0.011, gg.gain); o.start(); }
    for (const k in beds) if (beds[k].gn) beds[k].gn.gain.value = 0;
  }
  function buildMusic() {
    recOsc = []; const m = beds.mus = { oscs: recOsc, out: G(0), lp: F('lowpass', 500, 0.7), drone: G(0.5), pad: G(0), dis: G(0), hi: G(0) };
    m.lp.connect(m.out); m.out.connect(music); m.drone.connect(m.lp); m.pad.connect(m.lp); m.dis.connect(m.lp); m.hi.connect(m.out);
    for (const [f, d] of [[55, -6], [55, 7], [110.2, 0]]) { const o = O('sawtooth', f); o.detune.value = d; const g = G(0.18); o.connect(g); g.connect(m.drone); o.start(); } { const o = O('sine', 27.5), g = G(0.5); o.connect(g); g.connect(m.drone); o.start(); }
    for (const f of [220, 261.6, 329.6]) { const o = O('triangle', f), g = G(0.12); o.connect(g); g.connect(m.pad); o.start(); lfo('sine', rnd(0.03, 0.09), 0.05, g.gain); }
    for (const f of [233.1, 155.6]) { const o = O('sawtooth', f), g = G(0.08); o.connect(g); g.connect(m.dis); o.start(); }   // minor second and tritone against the root
    { const o = O('sine', 880), g = G(0.02); o.connect(g); g.connect(m.hi); o.start(); lfo('sine', 0.17, 0.02, g.gain); lfo('sine', 0.05, 7, o.frequency); }
    lfo('sine', 0.06, 380, m.lp.frequency); recOsc = null;
  }
  function buildCar() {
    const e = cars.eng = { gain: G(0), lp: F('lowpass', 260, 1.2), o1: O('sawtooth', 40), o2: O('square', 20), n: null }; e.o1.connect(e.lp); const g2 = G(0.5); e.o2.connect(g2); g2.connect(e.lp); e.o1.start(); e.o2.start();
    const rum = B(noise.brown), rg = G(0.8); rum.connect(rg); rg.connect(e.lp); rum.start(0, 0.3); e.lp.connect(e.gain);
    const sp = ctx.createPanner(); stats.nodes++; sp.panningModel = 'HRTF'; sp.distanceModel = 'inverse'; sp.refDistance = 6; sp.rolloffFactor = 1.1; sp.maxDistance = 600; e.pan = sp; e.dl = F('lowpass', 9000); e.gain.connect(e.dl); e.dl.connect(sp); sp.connect(sfx);
    const t = cars.tyre = loopSrc('white', 'bandpass', 800, 0.7, null, 0); t.gn.disconnect(); t.gn.connect(sp);
    const sq = cars.squeal = { o: O('sawtooth', 1500), f: F('bandpass', 1650, 6), gn: G(0) }; sq.o.connect(sq.f); sq.f.connect(sq.gn); sq.gn.connect(sp); sq.o.start();
    const hn = cars.horn = { a: O('sawtooth', 420), b: O('sawtooth', 520), f: F('lowpass', 1800), gn: G(0) }; hn.a.connect(hn.f); hn.b.connect(hn.f); hn.f.connect(hn.gn); hn.gn.connect(sfx); hn.a.start(); hn.b.start();
  }

  // host API for engine/audio2.js (round 2 audio): the node helpers and buses of this engine
  const host = {
    get ctx() { return ctx; }, get game() { return game; }, get env() { return env; }, get opts() { return opts; }, get buses() { return { master, comp, sfx, music, amb }; }, get A() { return A; }, get beds() { return beds; }, get cars() { return cars; },
    S, st, L, envMix, noise, stats, mark, safe, G, F, O, B, tone, nz, dest, setT, adsr, T0, setPos, makeIR, loopSrc, lfo, surfaceAt, clamp, rnd, pick, hash, playerAt, wetSend,
  };

  // ---- one-shot sounds (all take an optional world position [x, z, y]; none means "at the player") ----
  const A = {
    get ctx() { return ctx; }, stats, HORN_KEY, NINE,
    get state() { return { env, started, muted, music: st.musicLvl, night: st.nightF, ctxState: ctx && ctx.state }; },
    start() {
      if (ctx) { wake(); return true; }
      try { ctx = opts.ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; return false; }
      if (!ctx) return false; safe('build', build);
      started = true; hookPage(); wake(); return true;
    },
    update(dt, o) { st.o = o; },
    thump(g = 0.4, f = 70, at) {
      if (!ctx) return; if (g >= 0.85 && f <= 40) return;   // legacy thunder thud; the real thunder comes from 'from:thunder' (or the lightning fallback in frame())
      safe('thump', () => { mark('thump'); const d = dest({ at, wet: 0.15 }), t = T0(); tone({ type: 'sine', f0: f, f1: f * 0.4, dur: 0.22, gain: g, dest: d }); nz({ filter: 'lowpass', f0: f * 6, dur: 0.12, gain: g * 0.35, dest: d, t }); });
    },
    noiseBurst(dur = 0.4, f = 1800, g = 0.2, at) { if (!ctx) return; safe('noiseBurst', () => { mark('noiseBurst'); nz({ f0: f, q: 0.9, dur, gain: g, dest: dest({ at }), a: 0.01 }); }); },
    knock(x, z, mimic) { if (!ctx) return; safe('knock', () => { mark('knock'); const at = x !== undefined && x !== null ? [x, z, 1.4] : undefined; for (let i = 0; i < 3; i++) { const t = T0() + i * 0.33, d = dest({ at, wet: 0.2 }); tone({ type: 'sine', f0: 150, f1: 70, dur: 0.16, gain: 0.8, dest: d, t }); nz({ f0: 900, q: 1.2, dur: 0.07, gain: 0.35, dest: d, t }); } if (mimic) A.mimic(at ? at[0] : undefined, at ? at[1] : undefined, 1.2); }); },
    radio() { if (!ctx) return; safe('radio', () => { mark('radio'); const d = dest({ gain: 0.7 }), t = T0(); nz({ f0: 2400, q: 1.5, dur: 0.9, gain: 0.16, dest: d, a: 0.02 }); tone({ type: 'square', f0: 1100, dur: 0.12, gain: 0.04, dest: d, t }); tone({ type: 'square', f0: 700, dur: 0.1, gain: 0.04, dest: d, t: t + 0.7 }); }); },
    voice() { if (!ctx) return; safe('voice', () => { mark('voice'); A.formant({ f0: 170, dur: 0.9, gain: 0.1, wet: 0.5, ghost: true }); }); },
    bell() { if (!ctx) return; safe('bell', () => { mark('bell'); const d = dest({ wet: 0.5, gain: 0.8 }); for (const f of [220, 330, 440, 662]) tone({ f0: f, dur: 3.2, gain: 0.1, dest: d, a: 0.004 }); }); },
    dawnBell() { if (!ctx) return; safe('dawnBell', () => { mark('dawnBell'); const d = dest({ wet: 0.6, gain: 0.7 }); for (const f of [392, 587, 784]) tone({ f0: f, dur: 4, gain: 0.07, dest: d, a: 0.01 }); }); },
    chime() { if (!ctx) return; safe('chime', () => { mark('chime'); const d = dest({ wet: 0.4, gain: 0.8 }), t = T0(); [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone({ f0: f, dur: 1.6, gain: 0.09, dest: d, t: t + i * 0.16, a: 0.006 })); }); },
    stinger(kind = 'danger') { if (!ctx) return; if (kind === 'dawn') return A.dawnBell(); if (kind === 'dusk') return A.bell(); if (kind === 'chime') return A.chime(); safe('stinger', () => { mark('stinger'); const d = dest({ wet: 0.5, gain: 0.8 }); tone({ type: 'sawtooth', f0: 55, f1: 49, dur: 2.2, gain: 0.12, dest: d, filter: 'lowpass', ff: 300 }); tone({ type: 'sawtooth', f0: 58.3, f1: 52, dur: 2.2, gain: 0.08, dest: d, filter: 'lowpass', ff: 300 }); }); },
    crash(at) { if (!ctx) return; safe('crash', () => { mark('crash'); const c = game && game.car; at = at || (c ? [c.x, c.z, 1] : undefined); const d = dest({ at, wet: 0.2, ref: 8 }); nz({ f0: 400, f1: 120, q: 0.6, dur: 0.45, gain: 0.55, dest: d }); tone({ f0: 90, f1: 35, dur: 0.35, gain: 0.7, dest: d }); nz({ filter: 'highpass', f0: 3000, dur: 0.12, gain: 0.2, dest: d }); }); },
    creak(x, z) {
      if (!ctx) return; if (x === undefined) { st.pendCreak = game ? game.time : 0; return; }   // frame() plays the positional creak of the door that actually moved; this is the fallback
      safe('creak', () => { mark('creak'); const d = dest({ at: [x, z, 1.3], wet: 0.2 }), f0 = rnd(240, 420); nz({ f0, f1: f0 * rnd(1.4, 2), q: 9, dur: rnd(0.5, 0.9), gain: 0.2, dest: d, a: 0.08 }); tone({ type: 'sawtooth', f0: f0 * 0.5, f1: f0 * 0.8, dur: 0.6, gain: 0.025, dest: d, filter: 'bandpass', ff: f0 * 1.3, q: 5, a: 0.1 }); });
    },
    doorShut(x, z) { if (!ctx) return; safe('doorShut', () => { mark('doorShut'); const d = dest({ at: x === undefined ? undefined : [x, z, 1.2], wet: 0.25 }); tone({ f0: 110, f1: 50, dur: 0.25, gain: 0.7, dest: d }); nz({ f0: 700, q: 0.8, dur: 0.12, gain: 0.35, dest: d }); }); },
    gun(x, z) {
      if (!ctx) return; safe('gun', () => {
        mark('gun'); const at = x !== undefined ? [x, z, 1.4] : playerAt(), t = T0(), d = dest({ at, wet: 0.7, ref: 18 });
        nz({ f0: 6000, f1: 500, q: 0.4, dur: 0.22, gain: 0.55, dest: d, a: 0.001 }); nz({ filter: 'highpass', f0: 2500, dur: 0.03, gain: 0.5, dest: d, a: 0.0005 }); tone({ f0: 160, f1: 40, dur: 0.2, gain: 0.8, dest: d });
        if (env === 'out') for (const [dl, gg, ff] of [[0.22, 0.2, 1400], [0.5, 0.1, 700], [0.85, 0.05, 420]]) nz({ filter: 'lowpass', f0: ff, dur: 0.5, gain: gg, dest: d, t: t + dl, a: 0.05 });   // outdoor echo tail
      });
    },
    punch(at) { if (!ctx) return; safe('punch', () => { mark('punch'); const d = dest({ at }); nz({ f0: 700, q: 0.7, dur: 0.1, gain: 0.12, dest: d }); tone({ f0: 120, f1: 60, dur: 0.12, gain: 0.25, dest: d }); }); },
    kick(at) { if (!ctx) return; safe('kick', () => { mark('kick'); const d = dest({ at }); nz({ f0: 500, f1: 250, q: 0.7, dur: 0.16, gain: 0.16, dest: d }); tone({ f0: 100, f1: 45, dur: 0.18, gain: 0.35, dest: d }); }); },
    // a vowel-ish voice: sawtooth through two formant filters; pitch and "ghost" detune; also used for NPC babble and the mimic
    formant(o = {}) {
      if (!ctx) return; safe('formant', () => {
        const t = o.t ?? T0(), n = o.syl ?? 1, sd = o.dur / n, d = dest({ at: o.at, wet: o.wet ?? 0.15, gain: o.gain ?? 0.1, ref: 4 });
        for (let i = 0; i < n; i++) {
          const ts = t + i * sd, f0 = o.f0 * (1 + rnd(-0.12, 0.12) + (o.sing ? o.sing[i % o.sing.length] : 0)), V = pick([[700, 1100], [500, 1500], [350, 2200], [450, 800], [300, 900]]);
          const os = O('sawtooth', f0); os.frequency.setValueAtTime(f0, ts); os.frequency.linearRampToValueAtTime(f0 * (o.ghost ? 0.78 : rnd(0.9, 1.1)), ts + sd); if (o.ghost) os.detune.value = rnd(-30, 30);
          const g = G(0); adsr(g, ts, sd * 0.2, 1, sd * 0.95); for (const [ff, q, gg] of [[V[0], 7, 1], [V[1], 9, 0.6]]) { const f = F('bandpass', ff * (o.formant || 1), q), gg2 = G(gg); os.connect(f); f.connect(gg2); gg2.connect(g); } g.connect(d); os.start(ts); os.stop(ts + sd + 0.05); stats.voices++;
        }
      });
    },
    npcVoice(id, x, z, dur = 1.4) { if (!ctx) return; safe('npcVoice', () => { mark('npcVoice'); const h = hash(id), creature = id === 'creature'; A.formant({ f0: creature ? 78 : 95 + h * 150, syl: Math.max(2, Math.round(dur * 4)), dur, gain: creature ? 0.12 : 0.09, at: x === undefined ? undefined : [x, z, 1.6], formant: creature ? 0.7 : 0.85 + h * 0.4, wet: 0.15 }); }); },
    mimic(x, z, gain = 1) { if (!ctx) return; safe('mimic', () => { mark('mimic'); A.formant({ f0: 140, syl: 6, dur: 1.9, gain: 0.1 * gain, at: x === undefined ? undefined : [x, z, 1.5], wet: 0.2, sing: [0, 0.1, -0.05, 0.25, 0.05, -0.2] }); }); },   // almost a human voice, slightly off
    growl(at, power = 1) { if (!ctx) return; safe('growl', () => { mark('growl'); const d = dest({ at, wet: 0.4, ref: 6 }), t = T0(), f = rnd(55, 85), dur = rnd(0.9, 1.5) * power;
      const os = O('sawtooth', f), bp = F('bandpass', rnd(350, 650), 3), g = G(0), tr = O('sine', rnd(14, 24)), td = G(0.15); os.frequency.setValueAtTime(f, t); os.frequency.linearRampToValueAtTime(f * 0.7, t + dur); os.connect(bp); bp.connect(g); adsr(g, t, 0.1, 0.5 * power, dur); tr.connect(td); td.connect(g.gain); g.connect(d); os.start(t); tr.start(t); os.stop(t + dur + 0.05); tr.stop(t + dur + 0.05); stats.voices++;
      nz({ f0: 900, q: 1, dur, gain: 0.07 * power, dest: d, a: 0.2 }); }); },
    whisper(at) { if (!ctx) return; safe('whisper', () => { mark('whisper'); const d = dest({ at, wet: 0.5, ref: 3 }), t = T0(); for (let i = 0; i < 6; i++) nz({ f0: rnd(2500, 5500), q: 5, dur: rnd(0.12, 0.3), gain: 0.07, dest: d, t: t + i * rnd(0.12, 0.25) }); }); },
    screech(at) { if (!ctx) return; safe('screech', () => { mark('screech'); const d = dest({ at, wet: 0.3, ref: 6 }); tone({ type: 'sawtooth', f0: 1600, f1: 500, dur: 0.4, gain: 0.18, dest: d, filter: 'bandpass', ff: 1100, q: 2 }); nz({ f0: 2200, q: 1, dur: 0.3, gain: 0.1, dest: d }); }); },
    grunt(id = 'player', at) { if (!ctx) return; safe('grunt', () => { mark('grunt'); const h = hash(id); A.formant({ f0: 90 + h * 110, syl: 1, dur: 0.28, gain: 0.2, at, formant: 0.9, wet: 0.1 }); nz({ f0: 500, q: 0.8, dur: 0.12, gain: 0.08, dest: dest({ at }) }); }); },
    death(at, id) { if (!ctx) return; safe('death', () => { mark('death'); if (!at) { const d = dest({ wet: 0.6 }); tone({ type: 'sawtooth', f0: 110, f1: 28, dur: 2.2, gain: 0.25, dest: d, filter: 'lowpass', ff: 400 }); nz({ f0: 300, f1: 80, dur: 1.4, gain: 0.2, dest: d }); return; } A.formant({ f0: id === 'creature' ? 70 : 100 + hash(id || 'x') * 90, syl: 1, dur: 0.9, gain: 0.2, at, ghost: true, wet: 0.4 }); A.thump(0.5, 70, at); }); },
    footstep(surface = 'grass', weight = 0.6, at, pan = 0) {
      if (!ctx) return; safe('footstep', () => {
        mark('step_' + surface); const w = weight, v = rnd(0.85, 1.15), wet = surface === 'stone' ? 0.45 : surface === 'wood' ? 0.12 : 0.03, d = dest({ at, pan, wet, ref: 2, gain: 1, occl: at ? undefined : 0 }), t = T0();
        switch (surface) {
          case 'grass': nz({ f0: 1700 * v, q: 0.7, dur: 0.1, gain: 0.07 * w, dest: d, a: 0.02 }); tone({ f0: 90 * v, f1: 55, dur: 0.07, gain: 0.07 * w, dest: d }); break;
          case 'gravel': for (let i = 0; i < 4; i++) nz({ filter: 'highpass', f0: 2200 * v, q: 0.7, dur: 0.03, gain: 0.09 * w, dest: d, t: t + i * rnd(0.01, 0.025), a: 0.001 }); tone({ f0: 100, f1: 60, dur: 0.07, gain: 0.07 * w, dest: d }); break;
          case 'asphalt': nz({ f0: 2800 * v, q: 1.2, dur: 0.05, gain: 0.11 * w, dest: d, a: 0.001 }); tone({ f0: 130 * v, f1: 70, dur: 0.06, gain: 0.1 * w, dest: d }); break;
          case 'wood': tone({ f0: 190 * v, f1: 110, dur: 0.12, gain: 0.2 * w, dest: d }); nz({ f0: 900 * v, q: 2, dur: 0.06, gain: 0.08 * w, dest: d }); if (Math.random() < 0.12) A.creak(at ? at[0] : L.x, at ? at[1] : L.z); break;
          case 'stone': nz({ filter: 'highpass', f0: 1500, dur: 0.05, gain: 0.1 * w, dest: d, a: 0.001 }); tone({ f0: 280 * v, f1: 200, dur: 0.1, gain: 0.07 * w, dest: d }); break;
          case 'wet': nz({ f0: 1200 * v, f1: 500, q: 0.5, dur: 0.16, gain: 0.12 * w, dest: d, a: 0.02 }); for (let i = 0; i < 3; i++) nz({ filter: 'highpass', f0: 3500, dur: 0.02, gain: 0.05 * w, dest: d, t: t + 0.05 + i * 0.04 }); break;
          case 'tyre': break;
        }
      });
    },
    heartbeat(rate = 1) { if (!ctx) return; safe('heartbeat', () => { mark('heartbeat'); const d = dest({ gain: 0.9 }), t = T0(); tone({ f0: 62, f1: 40, dur: 0.14, gain: 0.5, dest: d, t }); tone({ f0: 52, f1: 36, dur: 0.14, gain: 0.35, dest: d, t: t + 0.17 / rate }); }); },
    breath(fear = 0.5) { if (!ctx) return; safe('breath', () => { mark('breath'); const d = dest({ gain: 0.8 }); nz({ f0: 500, f1: 1100, q: 0.9, dur: 0.9 - fear * 0.3, gain: 0.05 + fear * 0.05, dest: d, a: 0.3 }); }); },
    drip(at) { if (!ctx) return; safe('drip', () => { mark('drip'); const d = dest({ at, wet: 0.9, ref: 2 }), f = rnd(900, 1900); tone({ f0: f, f1: f * 1.6, dur: 0.09, gain: 0.07, dest: d, a: 0.001 }); }); },
    horn(on) { if (!ctx || !cars.horn) return; safe('horn', () => { if (on) mark('horn'); setT(cars.horn.gn.gain, on ? 0.13 : 0, 0.02); }); },
    squeal(amount = 1) { if (!ctx || !cars.squeal) return; safe('squeal', () => { mark('squeal'); setT(cars.squeal.gn.gain, 0.05 * amount, 0.03); setTimeout(() => ctx && safe('sq', () => setT(cars.squeal.gn.gain, 0, 0.08)), 400); }); },
    carDoor(open = true) { if (!ctx) return; safe('carDoor', () => { mark(open ? 'carDoorOpen' : 'carDoorShut'); const d = dest({ at: game && game.car ? [game.car.x, game.car.z, 1] : undefined, wet: 0.1 }); tone({ f0: open ? 160 : 120, f1: 70, dur: 0.18, gain: 0.5, dest: d }); nz({ f0: open ? 1400 : 900, q: 2, dur: 0.1, gain: 0.25, dest: d }); }); },
    thunder(o = {}) {   // rolling thunder; o.dist 0..1 (1 = far), o.delay seconds
      if (!ctx) return; safe('thunder', () => {
        mark('thunder'); const nowS = typeof performance !== 'undefined' ? performance.now() / 1000 : 0; if (nowS - st.lastThunder < 1.5 && nowS) return; st.lastThunder = nowS; const dist = o.dist ?? rnd(0.3, 0.9), t = T0() + (o.delay || 0), d = dest({ wet: 0.9, gain: 1.1 - dist * 0.5 }), dur = 3 + dist * 3;
        if (dist < 0.4) nz({ filter: 'highpass', f0: 2000, dur: 0.15, gain: 0.35, dest: d, t, a: 0.001 });
        for (let i = 0; i < 6; i++) { const ti = t + i * rnd(0.3, 0.7) * (0.6 + dist), pk = (0.5 - i * 0.06) * (1 - dist * 0.5); nz({ filter: 'lowpass', buf: 'brown', f0: 420 - i * 40 - dist * 150, q: 0.5, dur: rnd(1.4, 2.6), gain: Math.max(0.05, pk), dest: d, t: ti, a: rnd(0.05, 0.3) }); }
        tone({ f0: 46, f1: 30, dur, gain: 0.3 * (1 - dist * 0.4), dest: d, t, a: 0.25 });
      });
    },
    motif9(o = {}) {   // the nine-note melody of the bottle tree; o.at positional, o.root Hz, o.tempo, o.soft
      if (!ctx) return; safe('motif9', () => { mark('motif9'); const d = dest({ at: o.at, wet: 0.8, gain: o.soft ?? 0.5, ref: 5, bus: music }), root = o.root || 220, tempo = o.tempo || 1; let t = (o.t ?? T0()) + 0.02;
        NINE.semis.forEach((s, i) => { const f = root * Math.pow(2, s / 12); for (const [m, gg] of [[1, 0.2], [2.01, 0.06], [3.98, 0.02]]) tone({ f0: f * m, dur: 1.6, gain: gg, dest: d, t, a: 0.004 }); t += NINE.beats[i] * tempo; }); });
    },
    pluck(f, t, gain = 0.1, at) { if (!ctx) return; safe('pluck', () => { const d = dest({ wet: 0.7, bus: music, at }); tone({ f0: f, dur: 1.4, gain, dest: d, t, a: 0.004 }); tone({ f0: f * 2.01, dur: 0.6, gain: gain * 0.3, dest: d, t }); }); },
    dawnMotif() { if (!ctx) return; safe('dawnMotif', () => { mark('dawnMotif'); const t = T0() + 0.1; [0, 4, 7, 12, 9, 7].forEach((s, i) => A.pluck(261.6 * Math.pow(2, s / 12), t + i * 0.55, 0.09)); }); },
    // optional text-to-speech for dialogue; off unless window.__settings.voice is true (or a volume above zero)
    speak(id, text, lang) {
      if (!S.tts || muted || typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined' || !text) return false;
      return !!safe('speak', () => { const h = hash(id), h2 = hash(id + 'r'), u = new SpeechSynthesisUtterance(String(text).slice(0, 220)); u.lang = lang === 'nl' ? 'nl-NL' : 'en-US'; const vo = window.__voices && window.__voices[id]; u.pitch = id === 'creature' ? 0.1 : vo ? clamp(vo.pitch, 0.1, 2) : clamp(0.55 + h * 1.2, 0.1, 2); u.rate = id === 'creature' ? 0.65 : vo ? clamp(vo.rate * 0.9, 0.6, 1.3) : 0.85 + h2 * 0.4;   // round 2: per-person voice (engine/life2_face.js persona) u.volume = clamp(S.volVoice * S.master, 0, 1);
        const vs = (speechSynthesis.getVoices() || []).filter(v => v.lang && v.lang.toLowerCase().startsWith(lang === 'nl' ? 'nl' : 'en')); if (vs.length) u.voice = vs[Math.floor(h * 997) % vs.length]; if (speechSynthesis.speaking && speechSynthesis.pending) speechSynthesis.cancel(); speechSynthesis.speak(u); mark('tts'); return true; });
    },
    npcSpeak(n, text, lang) { if (!n) return; const id = n.id || 'npc'; if (ctx) A.npcVoice(id, n.x, n.z, clamp((text || '').length * 0.045, 0.7, 2.4)); const P = game && game.player; if (!P || Math.hypot(n.x - P.x, n.z - P.z) < 35) A.speak(id, text, lang); },
    setMuted(m) { muted = !!m; if (!ctx) return; safe('mute', () => { setT(master.gain, muted ? 0 : S.master * 0.72, 0.05); if (muted && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }); },
    settings() { return { ...S }; },
    applyVolume() { setAcc = 0; },
    get a2() { return X2; },
    // ---- per frame: settings, listener, environment, footsteps, entities, doors, car, ambience, music, fear, events ----
    frame(dt) {
      if (!ctx || !game) return; dt = clamp(dt || 0.016, 0, 0.1);
      safe('settings', () => readSettings(dt)); safe('listener', updateListener); safe('env', () => updateEnv(dt)); safe('steps', () => footsteps(dt)); safe('ents', () => entities(dt)); safe('doors', () => doorsFrame(dt)); safe('car', () => carFrame(dt));
      safe('beds', () => ambience(dt)); safe('music', () => musicFrame(dt)); safe('fear', () => fearFrame(dt)); safe('events', () => eventsFrame(dt)); if (X2) safe('a2', () => X2.frame(dt));
    },
  };

  // ---- frame parts ----
  let setAcc = 0;
  function readSettings(dt) {
    setAcc -= dt; if (setAcc > 0) return; setAcc = 0.25; const s = (typeof window !== 'undefined' && window.__settings) || {}, v = (k, d) => { let x = s[k]; if (typeof x !== 'number' || !isFinite(x)) return d; if (x > 1) x /= 100; return clamp(x, 0, 1); };
    const vol = s.volume && typeof s.volume === 'object' ? s.volume : s, v2 = (k, d) => { let x = vol[k]; if (typeof x !== 'number' || !isFinite(x)) return d; if (x > 1) x /= 100; return clamp(x, 0, 1); };
    S.master = v2('master', 0.8); S.music = v2('music', 0.6); S.sfx = v2('sfx', 1); S.volVoice = typeof vol.voice === 'number' ? v2('voice', 1) : 1; S.tts = s.voice === true || s.voiceOn === true || s.tts === true || (vol === s && typeof s.voice === 'number' && s.voice > 0 && s.voiceOn !== false && s.tts !== false && s.voiceEnabled !== false);
    if (!muted) setT(master.gain, S.master * 0.72, 0.1); if (X2) X2.applyBuses(); else { setT(sfx.gain, S.sfx, 0.1); setT(amb.gain, S.sfx, 0.1); setT(music.gain, S.music * 0.8, 0.2); }
  }
  function updateEnv(dt) {
    const g = game, P = g.player; let e = 'out'; if (g.underground) e = 'cave'; else if (P && g.world && g.world.placeAt(P.x, P.z)) e = 'in'; env = e;
    for (const k in envMix) envMix[k] += ((k === e ? 1 : 0) - envMix[k]) * Math.min(1, dt * 1.5);
    const night = g.isNight ? g.isNight() : false; st.nightF += ((night ? 1 : 0) - st.nightF) * Math.min(1, dt * 0.25);
  }
  function footsteps(dt) {
    const g = game, P = g.player; if (!P || g.inCar || g.dead || g.sleeping || g.state !== 'play') return; const sp = P.speed || 0;
    if (sp < 0.6 || P.grounded === false) { st.step = Math.min(st.step, 0.1); return; } const k = g.keys || {}, sneak = k.KeyC, sprint = k.ControlLeft; st.step -= dt;
    if (st.step <= 0) { st.step = clamp(2.1 / sp, 0.28, 0.95); st.stepSide *= -1; A.footstep(surfaceAt(P.x, P.z), sneak ? 0.35 : sprint ? 1 : 0.65, undefined, st.stepSide * 0.15); }
  }
  function entityState(o) { let s = ents.get(o); if (!s) { s = { hp: o.hp, alive: o.alive !== false && !o.dead, x: o.x, z: o.z, step: rnd(0, 0.5), voc: rnd(2, 6), wh: rnd(4, 12) }; ents.set(o, s); } return s; }
  function entities(dt) {
    const g = game, P = g.player; if (!P) return; let budget = 6;
    for (const c of g.creatures || []) {
      const s = entityState(c), d = Math.hypot(c.x - P.x, c.z - P.z), vis = !!c.ug === !!g.underground, at = [c.x, c.z, 1.1], alive = !c.dead && c.hp > 0;
      if (d < 90 && vis && budget > 0) {
        if (c.hp < s.hp - 0.5 && alive) { A.screech(at); budget--; } if (s.alive && !alive) { A.death(at, 'creature'); budget--; }
        if (alive && !c.sleeping && !(c.down > 0)) {
          const mv = Math.hypot(c.x - s.x, c.z - s.z) / Math.max(dt, 1e-3); s.step -= dt; if (mv > 0.8 && d < 40 && s.step <= 0) { s.step = clamp(1.6 / mv, 0.3, 0.8); A.footstep(surfaceAt(c.x, c.z), 0.9, at); budget--; }
          s.voc -= dt; s.wh -= dt; if (d < 55 && c.state === 'hunt' && s.voc <= 0) { s.voc = rnd(2.5, 5.5); A.growl(at, d < 15 ? 1.2 : 0.9); budget--; } else if (d < 45 && s.wh <= 0 && c.state !== 'hunt') { s.wh = rnd(7, 16); A.whisper(at); budget--; }
        }
      }
      s.hp = c.hp; s.alive = alive; s.x = c.x; s.z = c.z;
    }
    for (const n of g.npcs || []) {
      const s = entityState(n), d = Math.hypot(n.x - P.x, n.z - P.z), at = [n.x, n.z, 1.3], alive = n.alive !== false;
      if (d < 45 && budget > 0) { if (n.hp < s.hp - 0.5 && alive) { A.grunt(n.id, at); budget--; } if (s.alive && !alive) { A.death(at, n.id); budget--; }
        const mv = Math.hypot(n.x - s.x, n.z - s.z) / Math.max(dt, 1e-3); s.step -= dt; if (alive && mv > 0.8 && mv < 12 && d < 22 && s.step <= 0) { s.step = clamp(2 / mv, 0.3, 0.9); A.footstep(surfaceAt(n.x, n.z), 0.5, at); budget--; } }
      s.hp = n.hp; s.alive = alive; s.x = n.x; s.z = n.z;
    }
    if (P.hp < st.hp - 0.5 && !g.dead) A.grunt('player'); if (g.dead && !st.dead) A.death(); st.dead = !!g.dead; st.hp = P.hp;
  }
  function doorsFrame() {
    const W = game.world; if (!W || !W.places) return; let moved = false;
    for (const id in W.places) {
      const p = W.places[id], d = p.door; if (!d || d.wx === undefined) continue; let s = doors[id]; if (!s) { s = doors[id] = { t: d.target, o: d.open }; continue; }
      const dd = Math.hypot(d.wx - L.x, d.wz - L.z);
      if (d.target !== s.t) { s.t = d.target; if (dd < 90) { moved = true; if (d.target) A.creak(d.wx, d.wz); } } if (s.o > 0.05 && d.open <= 0.05 && !d.target && dd < 90) { moved = true; A.doorShut(d.wx, d.wz); } s.o = d.open;
    }
    if (st.pendCreak > -1 && !moved) { if (game.time - st.pendCreak < 0.2) { const P = game.player; if (P) A.creak(P.x, P.z + 1); } } st.pendCreak = -9;
  }
  function carFrame(dt) {
    const g = game, c = g.car, e = cars.eng; if (!c || !e) return; const v = Math.abs(c.v || 0), k = g.keys || {}, on = g.inCar; let drive = on && (g.state === 'play');
    if (on && !st.wasInCar) A.carDoor(true); if (!on && st.wasInCar) A.carDoor(false); st.wasInCar = on;
    if (e.pan) setPos(e.pan, c.x, 1, c.z); setT(e.dl.frequency, on ? 2200 : clamp(12000 / (1 + Math.hypot(c.x - L.x, c.z - L.z) / 30), 500, 9000), 0.1);
    const th = k.KeyW || k.ArrowUp ? 1 : 0, lim = [0, 5, 10, 15, 21, 28, 40], gear = Math.max(1, Math.min(5, (lim.findIndex(x => v < x) + 7) % 7 || 6)); if (gear !== st.gear) { st.rpm -= 0.18; st.gear = gear; }
    const frac = clamp((v - lim[gear - 1]) / (lim[gear] - lim[gear - 1]), 0, 1), rpm = 0.18 + frac * 0.72 + th * 0.08; st.rpm += (rpm - st.rpm) * Math.min(1, dt * 6);
    const f = 26 + st.rpm * 72; e.o1.frequency.setTargetAtTime(f, T0(), 0.05); e.o2.frequency.setTargetAtTime(f * 0.5, T0(), 0.05); setT(e.lp.frequency, 180 + st.rpm * 600 + th * 200, 0.1);
    setT(e.gain.gain, drive ? 0.1 + st.rpm * 0.11 + th * 0.04 : 0, 0.15);
    const t = cars.tyre, surf = surfaceAt(c.x, c.z), road = surf === 'asphalt'; setT(t.fl.frequency, road ? 1100 : 380, 0.2); setT(t.gn.gain, drive || v > 3 ? clamp(v / 25, 0, 1) * (road ? 0.12 : 0.08) : 0, 0.15);
    const steer = (k.KeyA || k.KeyD || k.ArrowLeft || k.ArrowRight) && v > 11, brake = (k.KeyS || k.Space) && v > 12; setT(cars.squeal.gn.gain, drive && (steer || brake) ? clamp((v - 8) / 20, 0.1, 1) * 0.035 : 0, 0.05); setT(cars.squeal.f.frequency, 1500 + v * 12, 0.1);
  }
  function ambience(dt) {
    const g = game, rain = clamp(g.rain || 0, 0, 1), out = envMix.out, inn = envMix.in, cave = envMix.cave, day = 1 - st.nightF, car = g.inCar ? 0.45 : 1, fog = g.weather && g.weather.type === 'fog' ? 1 : 0;
    const gust = 0.5 + 0.5 * Math.sin(g.time * 0.31 || 0), tens = clamp(g.tension || 0, 0, 1);
    setT(beds.wind.gn.gain, (0.05 + st.nightF * 0.05 + rain * 0.06 + gust * 0.03) * (out * car + inn * 0.25 + cave * 0.1), 0.6); setT(beds.leaves.gn.gain, 0.035 * (1 - rain * 0.3) * (day * 0.8 + 0.2) * out * car * (0.6 + gust * 0.5), 0.8);
    setT(beds.rainOut.gn.gain, rain * 0.16 * (out * car + inn * 0.12), 0.5); setT(beds.rainRoof.gn.gain, rain * 0.2 * inn, 0.5);
    setT(beds.room.gn.gain, 0.11 * inn + 0.012 * (g.inCar ? 1 : 0), 0.7); setT(beds.cave.gn.gain, 0.2 * cave, 0.8); setT(beds.crick.gain, st.nightF * (1 - rain) * 0.9 * out * car * (1 - tens * 0.7) * (1 - fog * 0.3), 1.5);
    // scheduled one-shots
    if (g.state !== 'play') return; const P = g.player; if (!P) return; const ring = (r) => { const a = Math.random() * 6.283; return [P.x + Math.cos(a) * r, P.z + Math.sin(a) * r]; };
    st.bird -= dt; if (st.bird <= 0) { st.bird = rnd(2, 6); if (day > 0.6 && out > 0.7 && rain < 0.4 && !g.inCar) { const [bx, bz] = ring(rnd(12, 55)), at = [bx, bz, rnd(5, 12)], n = 2 + Math.floor(Math.random() * 4), f = rnd(2200, 4200), t = T0(); mark('bird'); const d = dest({ at, wet: 0.2, ref: 3, gain: 0.5 }); for (let i = 0; i < n; i++) tone({ f0: f * rnd(0.9, 1.15), f1: f * rnd(1.1, 1.5), dur: 0.09, gain: 0.07, dest: d, t: t + i * rnd(0.1, 0.17), a: 0.01 }); } }
    st.owl -= dt; if (st.owl <= 0) { st.owl = rnd(20, 45); if (st.nightF > 0.7 && out > 0.7 && rain < 0.5) { const [bx, bz] = ring(rnd(60, 130)), at = [bx, bz, 8], t = T0(); mark('owl'); const d = dest({ at, wet: 0.7, ref: 4, gain: 0.8 }); tone({ f0: 360, f1: 330, dur: 0.5, gain: 0.1, dest: d, t, a: 0.06 }); tone({ f0: 320, f1: 270, dur: 0.9, gain: 0.1, dest: d, t: t + 0.6, a: 0.08 }); } }
    st.far -= dt; if (st.far <= 0) { st.far = rnd(30, 70); if (st.nightF > 0.7 && out > 0.7 && !g.inCar) { const [bx, bz] = ring(rnd(130, 220)); mark('farcall'); A.growl([bx, bz, 1.5], 1.4); } }
    st.drip -= dt; if (st.drip <= 0) { st.drip = rnd(0.8, 3.5); if (cave > 0.6) { const [bx, bz] = ring(rnd(2, 14)); A.drip([bx, bz, 2]); } }
  }
  function musicFrame(dt) {
    const g = game, P = g.player, m = beds.mus; if (!m || !P) return; const night = st.nightF; let nearD = 999, hunt = false;
    for (const c of g.creatures || []) { if (c.dead || c.sleeping || !!c.ug !== !!g.underground) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < nearD) nearD = d; if (c.state === 'hunt' && d < 50) hunt = true; }
    const near = nearD < 70 ? 0.45 + 0.55 * (1 - nearD / 70) : 0, low = P.hp < 50 ? (50 - P.hp) / 50 : 0, T = clamp(Math.max(g.tension || 0, night * 0.35, near, low * 0.9, hunt ? 0.85 : 0, g.underground ? 0.4 : 0), 0, 1);
    const calm = night < 0.2 && nearD > 90 && (g.tension || 0) < 0.25 && P.hp > 60 && !g.underground, tgt = g.state !== 'play' || g.dead ? 0 : calm ? 0 : clamp((T - 0.12) / 0.88, 0, 1) * 0.85 + 0.08;
    st.musicLvl += (tgt - st.musicLvl) * Math.min(1, dt * 0.4); setT(m.out.gain, st.musicLvl * 0.55 * (X2 ? X2.droneMul : 1), 0.4); setT(m.pad.gain, 0.3 + (1 - T) * 0.7, 1); setT(m.dis.gain, T > 0.5 ? (T - 0.5) * 2.2 : 0, 0.8); setT(m.hi.gain, T > 0.65 ? (T - 0.65) * 1.6 : 0, 0.8); setT(m.lp.Q, 0.7 + T * 3, 1);
    // dawn motif once per day, and the nine notes under the bottle tree
    const c = g.pack && g.pack.clock, min = g.clock ? g.clock.min : 0, day = g.clock ? g.clock.day : 0;
    if (c && min >= c.sunrise && min < c.sunrise + 30 && st.dawnDay !== day) { st.dawnDay = day; A.dawnBell(); A.dawnMotif(); }
    const bt = g.world && g.world.places && g.world.places.bottletree; st.motifT -= dt; if (bt && bt.at && st.motifT <= 0) { const d = Math.hypot(bt.at[0] - P.x, bt.at[1] - P.z); st.motifT = night > 0.5 ? rnd(26, 40) : rnd(50, 80); if (d < 70) A.motif9({ at: [bt.at[0], bt.at[1], 5], root: 220, tempo: 1.1, soft: 0.7 }); }
  }
  function fearFrame(dt) {
    const g = game, P = g.player; if (!P || g.state !== 'play' || g.dead) return; let hunt = 999;
    for (const c of g.creatures || []) if (!c.dead && !c.sleeping && c.state === 'hunt' && !!c.ug === !!g.underground) hunt = Math.min(hunt, Math.hypot(c.x - P.x, c.z - P.z));
    const fear = clamp(Math.max(((g.tension || 0) - 0.6) * 2.2, P.hp < 40 ? (40 - P.hp) / 40 : 0, hunt < 30 ? 1 - hunt / 30 : 0), 0, 1);
    if (fear > 0.12 && !(X2 && X2.t - X2.ext.heart < 2)) { st.heart -= dt; if (st.heart <= 0) { st.heart = 1.05 - fear * 0.65; A.heartbeat(0.8 + fear); } } else st.heart = Math.min(st.heart, 0.4);
    if (fear > 0.45 || P.hp < 30) { st.breath -= dt; if (st.breath <= 0) { st.breath = 1.9 - fear * 0.9; A.breath(fear); } } else st.breath = 1;
  }
  function eventsFrame(dt) {
    const g = game; if (g.ui && g.ui.sum) { const shown = !g.ui.sum.hidden; if (shown && !st.sumShown) A.chime(); st.sumShown = shown; }
    const th = g.thunder || 0; if (th > 0 && !st.thunderOn) { st.thunderOn = true; st.thunderFb = 6; } if (!(th > 0)) st.thunderOn = false;   // lightning fallback: if no 'from:thunder' arrives within 1.2 s, roll our own
    if (st.thunderFb > 0) { st.thunderFb -= dt; if (st.thunderFb <= 0) { A.thunder({ dist: rnd(0.25, 0.7) }); } }
  }

  // ---- page hooks: first gesture resumes the context, blur mutes, horn key, thunder event ----
  function hookPage() {
    if (gestureHooked || typeof window === 'undefined' || typeof document === 'undefined') return; gestureHooked = true;
    const resume = wake;
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, resume, { passive: true });
    window.addEventListener('blur', () => A.setMuted(true)); window.addEventListener('focus', () => { A.setMuted(false); resume(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { A.setMuted(true); safe('suspend', () => { if (!ctx.startRendering && ctx.suspend) { const r = ctx.suspend(); if (r && r.catch) r.catch(() => {}); } }); } else { A.setMuted(false); resume(); } });
    window.addEventListener('from:thunder', e => { st.thunderFb = 0; const d = (e && e.detail) || {}; A.thunder({ dist: typeof d.dist === 'number' ? clamp(d.dist, 0, 1) : typeof d.distance === 'number' ? clamp(d.distance / 3000, 0, 1) : undefined }); });
    window.addEventListener('keydown', e => { if (e.code === HORN_KEY && game && game.inCar && game.state === 'play' && !e.repeat) { A.horn(true); try { game.makeNoise && game.makeNoise(game.car.x, game.car.z, 30); } catch { /* ignore */ } } });
    window.addEventListener('keyup', e => { if (e.code === HORN_KEY) A.horn(false); });
  }
  // the first user gesture anywhere (a menu click) creates the audio context, so menu sounds work before 'New game'; never earlier, never in tests that inject a context
  if (!opts.ctx && typeof window !== 'undefined' && typeof window.addEventListener === 'function') { const first = () => { window.removeEventListener('pointerdown', first, true); window.removeEventListener('keydown', first, true); safe('early', () => A.start()); }; window.addEventListener('pointerdown', first, true); window.addEventListener('keydown', first, true); }
  return A;
}
