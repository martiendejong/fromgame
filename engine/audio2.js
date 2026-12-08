// FROM audio, round 2: core of the extension layer (items 1, 12, 13 of the sound brief).
//   - real buses (sfx, music, ambience, voice) with live volumes from window.__settings.volume {master,music,sfx,voice}
//   - ducking (music and ambience duck under dialogue, stingers and loud events)
//   - master chain: bus mix -> compressor -> loudness trim -> brickwall limiter -> soft clip (peak never above 1.0)
//   - voice tracking: priority per category, a maximum of simultaneous voices, the quietest voice is stolen first
//   - CPU / voice counters, a low-end mode (fewer voices, fewer convolvers, fewer ambient events)
//   - window.__audioDebug (active sources, bus meters, counters) and the shared synth helpers (sustained notes, formant notes)
// The other round-2 modules (audio2_music/space/voices/foley/vehicle/ui.js) install themselves through X.parts.
// Nothing here runs before audio.js has an AudioContext (which only exists after a user gesture); every entry is safe without one.
import { installMusic } from './audio2_music.js';
import { installSpace } from './audio2_space.js';
import { installVoices } from './audio2_voices.js';
import { installFoley } from './audio2_foley.js';
import { installVehicle } from './audio2_vehicle.js';
import { installUI } from './audio2_ui.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// category -> [priority 0..4, label]; priority is the weight used when the voice limit forces us to steal the quietest voice
export const PRI = { music: 4, ui: 4, player: 3, creature: 3, combat: 3, voice: 2.5, vehicle: 2, foley: 2, sfx: 2, weather: 1.2, amb: 1, foot: 1 };
// methods of the base engine (and of the modules) that belong to a category: wrapped so every voice they create is tagged
const CATS = {
  combat: ['gun', 'punch', 'kick', 'crash', 'thump'], foot: ['footstep'], creature: ['growl', 'whisper', 'screech', 'knock', 'mimic'], player: ['heartbeat', 'breath', 'grunt', 'death'],
  voice: ['npcVoice', 'voice', 'formant', 'bark'], music: ['bell', 'dawnBell', 'chime', 'stinger', 'motif9', 'dawnMotif', 'pluck'], weather: ['thunder'], vehicle: ['squeal', 'carDoor', 'horn'], amb: ['drip', 'noiseBurst', 'radio'],
  foley: ['creak', 'doorShut', 'foley'],
};
// events that duck the music/ambience: [music multiplier, ambience multiplier, hold seconds]
const DUCKS = { stinger: [0.4, 0.8, 3.2], bell: [0.45, 0.85, 3], dawnBell: [0.5, 0.9, 3.5], chime: [0.5, 0.9, 2], death: [0.3, 0.5, 4], crash: [0.6, 0.85, 1.2], gun: [0.55, 0.8, 1.4], thunder: [0.65, 1, 2.5], npcVoice: [0.55, 0.78, 1.6], voice: [0.55, 0.8, 1.6], achievement: [0.5, 0.9, 2.5] };

export function makeAudio2(H) {
  const A = H.A, S = H.S, g = () => H.game;
  const X = { H, parts: [], cat: 'sfx', droneMul: 1, rvIn: null, lowEnd: false, lowEndForced: null, t: 0, maxVoices: 56, built: false, buses: {}, meters: {}, duckNow: { music: 1, amb: 1, sfx: 1 }, ducks: {}, fear: 0, powerOn: true, season: 'summer', ext: { heart: -99 }, hook: !H.opts.ctx || !!H.opts.hookEvents };
  const act = [];                                    // tracked voices {src, gn, t0, t1, peak, cat, pri}
  const cnt = { created: 0, stolen: 0, muted: 0, perSec: 0, _acc: 0, _n: 0, peakActive: 0, frameMs: 0, frameMax: 0, frames: 0, slow: 0, lowEndSwitches: 0, errors: 0 };
  X.cnt = cnt;
  const rnd = H.rnd, pick = H.pick;

  // ------------------------------------------------------------------ build
  X.build = () => {
    const ctx = H.ctx, b = H.buses, G = H.G, F = H.F; X.ctx = ctx;
    X.voiceBus = G(1); X.voiceBus.connect(b.master);
    // ambience low-pass (the snow hush closes it), between the ambience bus and the master
    X.ambLP = F('lowpass', 19000, 0.5); try { b.amb.disconnect(); } catch { /* not connected */ } b.amb.connect(X.ambLP); X.ambLP.connect(b.master);
    // master chain: compressor -> trim (loudness) -> limiter -> soft clip -> destination
    try { b.comp.disconnect(); } catch { /* fine */ }
    X.trim = G(1); X.lim = ctx.createDynamicsCompressor(); H.stats.nodes++; X.lim.threshold.value = -3; X.lim.knee.value = 0; X.lim.ratio.value = 20; X.lim.attack.value = 0.002; X.lim.release.value = 0.12;
    X.clip = ctx.createWaveShaper(); H.stats.nodes++; const N = 2048, cv = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x), y = a < 0.7 ? a : 0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29); cv[i] = Math.sign(x) * y; } X.clip.curve = cv;
    b.comp.connect(X.trim); X.trim.connect(X.lim); X.lim.connect(X.clip); X.clip.connect(ctx.destination);
    X.buses = { master: b.master, sfx: b.sfx, music: b.music, amb: b.amb, voice: X.voiceBus };
    for (const [k, node] of Object.entries({ master: X.clip, sfx: b.sfx, music: b.music, amb: b.amb, voice: X.voiceBus })) { const an = ctx.createAnalyser(); an.fftSize = 512; H.stats.nodes++; node.connect(an); X.meters[k] = { an, buf: new Float32Array(512), rms: 0, peak: 0 }; }
    X.tick = {}; X.built = true;
    // wrap the base methods with their category (and the auto-ducks), then let every module install itself
    for (const p of [installSpace, installMusic, installVoices, installFoley, installVehicle, installUI]) { try { p(H, X); } catch (e) { cnt.errors++; X.lastError = (p.name || 'part') + ': ' + (e && e.message); if (typeof console !== 'undefined') console.warn('audio2', X.lastError); } }
    applyCats(); wrapFrameTiming(); hookEvents(); publishDebug(); for (const f of X.hookGame || []) { try { f(H.game); } catch (e) { cnt.errors++; X.lastError = 'hookGame: ' + (e && e.message); } } X.applyBuses(true);
  };

  // ------------------------------------------------------------------ buses, ducking, loudness
  X.duck = (name, mus = 0.5, amb = 0.85, hold = 2) => { X.ducks[name] = { m: mus, a: amb, until: X.t + hold }; };
  const rvMap = new Map();   // bus node -> its reverb send input (so a muted bus leaves no reverb tail)
  X.rvInFor = (bus) => { let n = rvMap.get(bus); if (!n) { n = H.G(1); if (X.rvIn) n.connect(X.rvIn); rvMap.set(bus, n); } return n; };
  X.applyBuses = (fast) => {
    if (!X.built) return; const b = X.buses, set = H.setT, tc = fast ? 0.01 : 0.08, d = X.duckNow, low = X.lowEnd ? 0.9 : 1;
    const gs = S.sfx * d.sfx * low, ga = X.ambOff ? 0 : S.sfx * d.amb * (X.snowAmb || 1), gm = S.music * 0.8 * d.music, gv = S.volVoice; set(b.sfx.gain, gs, tc); set(b.amb.gain, ga, tc * 2); set(b.music.gain, gm, tc * 2); set(b.voice.gain, gv, tc);
    for (const [bus, node] of rvMap) set(node.gain, bus === b.sfx ? gs : bus === b.amb ? ga : bus === b.music ? gm : gv, tc);   // reverb sends follow the volume of the bus they came from
  };
  function duckFrame(dt) {
    let tm = 1, ta = 1; const gm = g();
    if (gm && gm.talking) X.duck('dialog', 0.5, 0.75, 0.4);
    for (const k in X.ducks) { const d = X.ducks[k]; if (X.t > d.until) { delete X.ducks[k]; continue; } tm = Math.min(tm, d.m); ta = Math.min(ta, d.a); }
    const n = X.duckNow, kd = 1 - Math.exp(-dt / (tm < n.music ? 0.07 : 0.8)), ka = 1 - Math.exp(-dt / (ta < n.amb ? 0.1 : 1.1));
    n.music += (tm - n.music) * kd; n.amb += (ta - n.amb) * ka; X.duckTarget = { music: tm, amb: ta };
  }
  let loudAcc = 0, norm = 1;
  function loudness(dt) {
    loudAcc -= dt; if (loudAcc > 0) return; loudAcc = 0.25; const m = X.meters.master; if (!m) return; let sum = 0, pk = 0; m.an.getFloatTimeDomainData(m.buf);
    for (let i = 0; i < m.buf.length; i++) { const v = m.buf[i]; sum += v * v; const a = Math.abs(v); if (a > pk) pk = a; } m.rms = Math.sqrt(sum / m.buf.length); m.peak = Math.max(pk, m.peak * 0.9);
    // loud passages are levelled down (target about -17 dBFS rms), quiet ambience is lifted at most 2 dB; slow so it never pumps
    const tgt = m.rms > 0.14 ? 0.14 / m.rms : m.rms > 0.004 && m.rms < 0.05 ? Math.min(1.26, 0.05 / m.rms) : 1; norm += (clamp(tgt, 0.5, 1.26) - norm) * 0.12; H.setT(X.trim.gain, norm, 0.3); X.norm = norm;
  }

  // ------------------------------------------------------------------ voice tracking, priority, stealing
  const maxV = () => (X.lowEnd ? 24 : 56);
  function kill(v, at) { try { v.gn.gain.cancelScheduledValues(at); v.gn.gain.setTargetAtTime(0, at, 0.01); v.src.stop(at + 0.06); } catch { /* already stopped */ } v.dead = true; }
  X.track = (src, gn, t, dur, peak) => {
    const ctx = H.ctx; if (!ctx) return; const now = ctx.currentTime; cnt.created++; cnt._n++; const pri = PRI[X.cat] ?? 2;
    const v = { src, gn, t0: t, t1: t + dur + 0.05, peak: Math.max(1e-4, peak), cat: X.cat, pri, w: Math.max(1e-4, peak) * pri };
    if (act.length > 24) { const keep = act.filter(a => a.t1 > now - 0.05 && !a.dead); act.length = 0; for (const a of keep) act.push(a); }
    const ts = Math.max(t, now); let n = 0, worst = null; for (const a of act) if (!a.dead && a.t0 <= ts && a.t1 > ts) { n++; if (!worst || a.w < worst.w) worst = a; }
    act.push(v); if (n + 1 > cnt.peakActive) cnt.peakActive = n + 1;
    if (n >= maxV()) { if (worst && worst.w < v.w) { kill(worst, ts); cnt.stolen++; } else { try { src.stop(t); } catch { /* */ } v.dead = true; cnt.muted++; } }
  };
  X.debugActLen = () => act.length;
  X.active = () => { const now = H.ctx ? H.ctx.currentTime : 0; return act.filter(a => !a.dead && a.t0 <= now + 0.01 && a.t1 > now); };
  X.setLowEnd = (on) => { X.lowEndForced = on === null || on === undefined ? null : !!on; };
  function lowEndCheck(dt) {
    let want = false; try { const s = (typeof window !== 'undefined' && window.__settings) || {}, gm = g(); want = s.quality === 'low' || (gm && gm.fx && gm.fx.tier === 'low' && s.quality === 'low') || (typeof window !== 'undefined' && window.__audioLowEnd === true); } catch { /* */ }
    if (cnt.avgMs > 8 && cnt.frames > 400) want = true; if (X.lowEndForced !== null) want = X.lowEndForced;
    if (want !== X.lowEnd) { X.lowEnd = want; cnt.lowEndSwitches++; X.maxVoices = maxV(); for (const p of X.parts) if (p.lowEnd) { try { p.lowEnd(want); } catch { /* */ } } X.applyBuses(); }
  }

  // ------------------------------------------------------------------ categories and auto ducks (wrap the methods of A)
  function wrapOne(name, cat) {
    const f = A[name]; if (typeof f !== 'function' || f.__a2) return; const dk = DUCKS[name];
    const w = function (...a) { const prev = X.cat; X.cat = cat; try { if (dk) X.duck(name, dk[0], dk[1], dk[2]); return f.apply(this, a); } finally { X.cat = prev; } }; w.__a2 = true; A[name] = w;
  }
  function applyCats() { for (const cat in CATS) for (const n of CATS[cat]) wrapOne(n, cat); for (const n in X.extraCats || {}) wrapOne(n, X.extraCats[n]); for (const n of Object.keys(DUCKS)) wrapOne(n, PRI[n] ? n : 'sfx'); }
  X.regCat = (name, cat) => { (X.extraCats = X.extraCats || {})[name] = cat; };

  function wrapFrameTiming() {
    const f0 = A.frame; if (f0.__a2) return; const w = function (dt) { const t0 = typeof performance !== 'undefined' ? performance.now() : 0; f0.call(this, dt); const ms = (typeof performance !== 'undefined' ? performance.now() : 0) - t0; cnt.frames++; cnt.frameMs = ms; cnt.avgMs = (cnt.avgMs || ms) * 0.97 + ms * 0.03; if (ms > cnt.frameMax) cnt.frameMax = ms; if (ms > 6) cnt.slow++; }; w.__a2 = true; A.frame = w;
  }

  // ------------------------------------------------------------------ per frame
  let rateAcc = 0;
  X.frame = (dt) => {
    if (!X.built) return; X.t += dt; for (const p of X.parts) { if (!p.frame) continue; try { p.frame(dt); } catch (e) { cnt.errors++; X.lastError = (p.name || '?') + ': ' + (e && e.message); H.stats.errors++; H.stats.lastError = X.lastError; } }
    duckFrame(dt); X.applyBuses(); loudness(dt); lowEndCheck(dt);
    rateAcc += dt; if (rateAcc >= 1) { cnt.perSec = cnt._n / rateAcc; cnt._n = 0; rateAcc = 0; }
  };

  // ------------------------------------------------------------------ shared synth helpers
  // a sustained note: attack a, hold, release r. o: {type,f0,f1,t,a,dur,r,gain,dest,filter,ff,q,vib:[hz,cents],detune}
  X.note = (o) => {
    const ctx = H.ctx, t = o.t ?? H.T0(), a = o.a ?? 0.02, r = o.r ?? 0.2, dur = o.dur, os = H.O(o.type || 'sine', o.f0); os.frequency.setValueAtTime(o.f0, t); if (o.f1) os.frequency.linearRampToValueAtTime(o.f1, t + dur);
    if (o.detune) os.detune.value = o.detune; const gn = H.G(0); gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(Math.max(0.0002, o.gain ?? 0.1), t + a); gn.gain.setValueAtTime(Math.max(0.0002, o.gain ?? 0.1), t + Math.max(a, dur - r)); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    let tail = os; if (o.filter) { const f = H.F(o.filter, o.ff || 1000, o.q || 1); os.connect(f); tail = f; } tail.connect(gn); gn.connect(o.dest || H.buses.sfx);
    let lf = null; if (o.vib) { lf = H.O('sine', o.vib[0]); const d = H.G(o.vib[1]); lf.connect(d); d.connect(os.detune); lf.start(t); lf.stop(t + dur + r + 0.05); }
    os.start(t); os.stop(t + dur + r + 0.05); H.stats.voices++; X.track(os, gn, t, dur + r, o.gain ?? 0.1); return gn;
  };
  const VOW = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [270, 2290, 3010], o: [570, 840, 2410], u: [300, 870, 2240], x: [660, 1720, 2410], y: [440, 1020, 2240] };
  X.VOW = VOW;
  // a sung/spoken vowel: sawtooth through three formant filters. o: {f0,f1,t,dur,vowel,fs (formant scale),gain,dest,vib,breath,a,r,rough}
  X.vowel = (o) => {
    const ctx = H.ctx, t = o.t ?? H.T0(), dur = o.dur, a = o.a ?? Math.min(0.05, dur * 0.25), r = o.r ?? Math.min(0.08, dur * 0.3), V = VOW[o.vowel] || VOW.a, fs = o.fs || 1, os = H.O('sawtooth', o.f0);
    os.frequency.setValueAtTime(o.f0, t); os.frequency.linearRampToValueAtTime(o.f1 || o.f0, t + dur); if (o.detune) os.detune.value = o.detune;
    const gn = H.G(0); gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(Math.max(0.0002, o.gain ?? 0.1), t + a); gn.gain.setValueAtTime(Math.max(0.0002, o.gain ?? 0.1), t + Math.max(a, dur - r)); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.01);
    [[V[0], 7, 1], [V[1], 9, 0.55], [V[2], 12, 0.25]].forEach(([f, q, gg]) => { const bp = H.F('bandpass', f * fs, q), gq = H.G(gg); os.connect(bp); bp.connect(gq); gq.connect(gn); });
    if (o.rough) { const o2 = H.O('sawtooth', o.f0 * 1.012); o2.frequency.setValueAtTime(o.f0 * 1.012, t); o2.frequency.linearRampToValueAtTime((o.f1 || o.f0) * 1.012, t + dur); const bp = H.F('bandpass', V[0] * fs, 5), gq = H.G(0.6); o2.connect(bp); bp.connect(gq); gq.connect(gn); o2.start(t); o2.stop(t + dur + 0.05); }
    gn.connect(o.dest || X.voiceBus); if (o.vib) { const lf = H.O('sine', o.vib[0]), d = H.G(o.vib[1]); lf.connect(d); d.connect(os.detune); lf.start(t); lf.stop(t + dur + 0.05); }
    os.start(t); os.stop(t + dur + 0.05); H.stats.voices++; X.track(os, gn, t, dur, o.gain ?? 0.1);
    if (o.breath) H.nz({ f0: 2600, q: 0.7, dur: dur * 0.9, gain: o.breath, dest: o.dest || X.voiceBus, t, a: 0.02 }); return gn;
  };
  X.send = (node, amt, bus) => { if (!X.rvIn || amt <= 0) return; const s = H.G(amt); node.connect(s); s.connect(X.rvInFor(bus || H.buses.sfx)); };
  X.sound = (name, x, z, extra) => { try { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('from:sound', { detail: { name, x, z, ...(extra || {}) } })); } catch { /* */ } };
  X.seedKey = () => { const gm = g(); return ((gm && gm.story && gm.story.seed) >>> 0) || 1; };
  X.rng = (seed) => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  X.cue = (name) => X.music ? X.music.current : null;

  // ------------------------------------------------------------------ events from other agents (defensive)
  function hookEvents() {
    if (typeof window === 'undefined' || X.evHooked || !X.hook) return; X.evHooked = true; const on = (n, f) => window.addEventListener(n, e => { try { f((e && e.detail) || {}); } catch { cnt.errors++; } });
    on('from:fear', d => { const l = typeof d === 'number' ? d : d.level ?? d.fear ?? d.value; if (typeof l === 'number' && isFinite(l)) X.fear = clamp(l, 0, 1); X.fearAt = X.t; });
    on('from:power', d => { X.powerOn = d.on !== false && d.power !== false; });
    on('from:season', d => { const s = String(d.season || d.name || d.type || '').toLowerCase(); X.season = s || 'summer'; });
    on('from:sound', d => { X.lastSound = d; });
  }

  // ------------------------------------------------------------------ debug tools
  function publishDebug() {
    if (typeof window === 'undefined' || !X.hook) return; const D = {
      sources: () => X.active().map(v => ({ cat: v.cat, peak: +v.peak.toFixed(3), pri: v.pri, startsIn: +(v.t0 - H.ctx.currentTime).toFixed(2), endsIn: +(v.t1 - H.ctx.currentTime).toFixed(2) })),
      meters: () => { const o = {}; for (const k in X.meters) { const m = X.meters[k]; m.an.getFloatTimeDomainData(m.buf); let s = 0, p = 0; for (let i = 0; i < m.buf.length; i++) { const v = m.buf[i]; s += v * v; p = Math.max(p, Math.abs(v)); } m.rms = Math.sqrt(s / m.buf.length); o[k] = { rmsDb: +(20 * Math.log10(m.rms + 1e-9)).toFixed(1), peakDb: +(20 * Math.log10(p + 1e-9)).toFixed(1) }; } return o; },
      stats: () => ({ ...cnt, active: X.active().length, maxVoices: maxV(), lowEnd: X.lowEnd, nodes: H.stats.nodes, voices: H.stats.voices, errors: H.stats.errors, a2errors: cnt.errors, lastError: X.lastError || H.stats.lastError, norm: X.norm, duck: { ...X.duckNow }, ctxState: H.ctx && H.ctx.state }),
      categories: () => { const o = {}; for (const v of X.active()) o[v.cat] = (o[v.cat] || 0) + 1; return o; },
      zone: () => X.space ? X.space.zone() : null, cue: () => X.music ? X.music.current : null, cues: () => X.music ? Object.keys(X.music.CUES) : [],
      play: (name, ...args) => { const f = A[name]; if (typeof f !== 'function') return false; f.apply(A, args); return true; }, lowEnd: (on) => X.setLowEnd(on), X,
    };
    window.__audioDebug = D;
  }
  return X;
}
