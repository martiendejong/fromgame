// FROM audio II · vehicles (item 9): engine character per vehicle (car, pickup, taxi, tractor), tyre surfaces (asphalt, wet road, gravel, mud),
// suspension creak and bump, brake hiss, backfire, horn pitch per vehicle, and a car radio with tuning (static, faint music, numbers station).
// The base engine (audio.js carFrame) keeps driving the rpm/pitch; this module adds timbre, chug, surfaces and one-shots on top, through the same panner.
// Radio API (no key is claimed): window.__carRadio {toggle(), on(), off(), tune(+-1 | freq), set(freq), state()} and the window event 'from:radio'
// {on:true|false|'toggle', tune:+1|-1, freq:98.2}. The radio is silent while you are out of the car. Dispatches 'from:sound' {name:'radio:<station>'}.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const VARIANTS = {
  sedan: { type: 'sawtooth', cents: 0, chug: 0, clatter: 0, lp: 0, horn: [420, 520] }, pickup: { type: 'sawtooth', cents: -500, chug: 0.35, clatter: 0, lp: 60, horn: [340, 430] },
  taxi: { type: 'square', cents: 100, chug: 0.1, clatter: 0.6, lp: 120, horn: [450, 560] }, tractor: { type: 'sawtooth', cents: -1200, chug: 0.9, clatter: 0.25, lp: -40, horn: [280, 350] },
};
export const variantOf = (v) => { const s = String((v && (v.id || v.label || v.kind)) || '').toLowerCase(); return /tractor|farm/.test(s) ? 'tractor' : /taxi|cab/.test(s) ? 'taxi' : /truck|pickup/.test(s) ? 'pickup' : 'sedan'; };
export function installVehicle(H, X) {
  const A = H.A, g = () => H.game, ctx = H.ctx, rnd = H.rnd, B = H.buses, cars = H.cars, e = cars && cars.eng; if (!e) return;
  const V = X.vehicle = { variant: 'sedan', VARIANTS }, set = H.setT;
  // ---------------------------------------------------------------- extra engine layers (all routed through the engine panner, so they sit at the car)
  const chug = V.chug = { o: H.O('square', 8), d: H.G(0) }; chug.o.connect(chug.d); chug.d.connect(e.gain.gain); chug.o.start();
  const clat = V.clat = H.loopSrc('white', 'bandpass', 2100, 1.4, e.pan, 0); const clatLfo = H.O('square', 20), cld = H.G(0); clatLfo.connect(cld); cld.connect(clat.gn.gain); clatLfo.start(); V.clatLfo = clatLfo; V.cld = cld;
  const surf = V.surf = { gravel: H.loopSrc('white', 'bandpass', 3200, 0.8, e.pan, 0), mud: H.loopSrc('brown', 'lowpass', 520, 0.6, e.pan, 0), asph: H.loopSrc('pink', 'bandpass', 620, 2, e.pan, 0), wet: H.loopSrc('white', 'highpass', 4800, 0.5, e.pan, 0) };
  const slosh = H.O('sine', 3.1), sd = H.G(0.5); slosh.connect(sd); sd.connect(surf.mud.gn.gain); slosh.start();
  // ---------------------------------------------------------------- one-shots
  A.suspension = function (k = 1, at) { if (!ctx) return; H.safe('susp', () => { H.mark('suspension'); const d = H.dest({ at: at || [g().car.x, g().car.z, 0.5], wet: 0.1, ref: 4 }), f = rnd(180, 320); H.tone({ f0: 95, f1: 55, dur: 0.14, gain: 0.18 * k, dest: d }); H.nz({ f0: f, f1: f * 1.6, q: 9, dur: rnd(0.25, 0.5), gain: 0.07 * k, dest: d, a: 0.04 }); }); };
  A.brakeHiss = function (at) { if (!ctx) return; H.safe('brakeHiss', () => { H.mark('brakeHiss'); const d = H.dest({ at: at || [g().car.x, g().car.z, 0.5], wet: 0.05, ref: 5 }); H.nz({ filter: 'highpass', f0: 3200, dur: 0.5, gain: 0.05, dest: d, a: 0.03 }); H.tone({ f0: 950, f1: 420, dur: 0.45, gain: 0.012, dest: d, a: 0.05 }); }); };
  A.backfire = function (at) { if (!ctx) return; H.safe('backfire', () => { H.mark('backfire'); const d = H.dest({ at: at || [g().car.x, g().car.z, 0.5], wet: 0.4, ref: 8 }), t = H.T0(); H.nz({ f0: 500, f1: 150, q: 0.5, dur: 0.14, gain: 0.3, dest: d, t, a: 0.001 }); H.tone({ f0: 130, f1: 55, dur: 0.12, gain: 0.3, dest: d, t }); for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) H.nz({ f0: 900, q: 1, dur: 0.04, gain: 0.12, dest: d, t: t + 0.15 + i * rnd(0.05, 0.12), a: 0.001 }); X.sound('backfire', at && at[0], at && at[1]); }); };
  A.stonePing = function (at) { if (!ctx) return; H.safe('ping', () => { H.mark('stonePing'); const d = H.dest({ at, wet: 0.05, ref: 3 }); H.tone({ f0: rnd(2800, 5200), dur: 0.05, gain: 0.04, dest: d, a: 0.0006 }); }); };
  for (const [n, c] of [['suspension', 'vehicle'], ['brakeHiss', 'vehicle'], ['backfire', 'vehicle'], ['stonePing', 'vehicle']]) X.regCat(n, c);
  // ---------------------------------------------------------------- per frame
  const S = { thr: 0, hv: 0, ph: null, bump: 0, brk: false, stone: 0, vyPrev: 0, steerT: 0, air: 0 };
  function carFrame(dt) {
    const gm = g(); if (!gm || !gm.car) return; const c = gm.car, k = gm.keys || {}, v = Math.abs(c.v || 0), on = gm.inCar, play = gm.state === 'play', W = gm.world, near = on || Math.hypot(c.x - H.L.x, c.z - H.L.z) < 60;
    const vn = variantOf(c); if (vn !== V.variant) { V.variant = vn; const VA = VARIANTS[vn]; e.o1.type = VA.type; set(cars.horn.a.frequency, VA.horn[0], 0.01); set(cars.horn.b.frequency, VA.horn[1], 0.01); X.sound('vehicle:' + vn); }
    const VA = VARIANTS[V.variant], rpm = H.st.rpm, th = (k.KeyW || k.ArrowUp) ? 1 : 0, drive = on && play;
    e.o1.detune.value += (VA.cents - e.o1.detune.value) * 0.1; e.o2.detune.value += (VA.cents - e.o2.detune.value) * 0.1;
    set(chug.o.frequency, (V.variant === 'tractor' ? 5 : 7) + rpm * (V.variant === 'tractor' ? 16 : 24), 0.1); set(chug.d.gain, VA.chug * (drive || v > 2 ? 0.05 + rpm * 0.07 : 0), 0.15);
    set(clat.gn.gain, 0, 0); set(clatLfo.frequency, 14 + rpm * 38, 0.1); set(cld.gain, VA.clatter * (drive ? 0.01 + rpm * 0.025 : 0), 0.2);
    // surfaces
    const sf = H.surfaceAt(c.x, c.z), mv = clamp(v / 22, 0, 1) * (play && near ? 1 : 0), rain = gm.rain || 0;
    set(surf.gravel.gn.gain, sf === 'gravel' ? mv * 0.14 : sf === 'grass' ? mv * 0.05 : 0, 0.2); set(surf.mud.gn.gain, sf === 'wet' ? mv * 0.22 : sf === 'grass' && rain > 0.5 ? mv * 0.1 : 0, 0.2);
    set(surf.asph.gn.gain, sf === 'asphalt' ? mv * 0.1 : 0, 0.2); set(surf.asph.fl.frequency, 380 + v * 20, 0.2); set(surf.wet.gn.gain, sf === 'asphalt' && rain > 0.3 ? mv * rain * 0.07 : 0, 0.3);
    if (!play || !near || X.lowEnd && !on) return;
    if (sf === 'gravel' && v > 6) { S.stone -= dt; if (S.stone <= 0) { S.stone = rnd(0.12, 0.5) / clamp(v / 14, 0.5, 2); A.stonePing([c.x + rnd(-1.5, 1.5), c.z + rnd(-1.5, 1.5), 0.3]); } }
    // bumps: the ground height under the car jumps; creak when pulling away or turning slowly
    try { const h = W.heightAt(c.x, c.z); if (S.ph !== null && dt > 0) { const vy = (h - S.ph) / dt, acc = Math.abs(vy - S.vyPrev); S.bump -= dt; if (acc > 5 && v > 4 && S.bump <= 0) { S.bump = 0.6; A.suspension(clamp(acc / 14, 0.3, 1.2)); } S.vyPrev = vy; } S.ph = h; } catch { /* */ }
    S.steerT -= dt; const steer = k.KeyA || k.KeyD || k.ArrowLeft || k.ArrowRight; if (steer && v > 1 && v < 13 && S.steerT <= 0) { S.steerT = rnd(1.8, 4); if (Math.random() < 0.45) A.suspension(0.35); }
    // brakes and backfire
    const brake = (k.KeyS || k.ArrowDown || k.Space) && v > 8; if (brake && !S.brk) A.brakeHiss(); S.brk = !!brake;
    if (S.thr && !th && rpm > 0.55 && v > 8 && V.variant !== 'tractor' && Math.random() < 0.3) A.backfire(); S.thr = th;
  }
  // ---------------------------------------------------------------- the radio
  const R = V.radio = { on: false, freq: 98.4, built: false, stations: [], numT: 3, musT: 0, vol: 0.7, wasIn: false };
  function stationsFor() { const r = X.rng(X.seedKey() ^ 0x5eed); return [{ id: 'music', f: 90.1 + r() * 2.5, kind: 'music' }, { id: 'numbers', f: 97.2 + r() * 2.5, kind: 'numbers' }, { id: 'voice', f: 103.4 + r() * 2.5, kind: 'voice' }]; }
  function buildRadio() {
    if (R.built) return; R.built = true; R.stations = stationsFor(); const out = R.out = H.G(0), bp = H.F('bandpass', 1500, 0.45), hp = H.F('highpass', 280, 0.7); bp.connect(hp); hp.connect(out); out.connect(B.music); R.bus = bp;
    R.stat = H.loopSrc('white', 'bandpass', 2200, 0.5, bp, 0); R.hiss = H.loopSrc('pink', 'highpass', 4500, 0.4, bp, 0); R.sig = {}; for (const s of R.stations) R.sig[s.id] = H.G(0), R.sig[s.id].connect(bp);
    X.send(out, 0.15, B.music);
  }
  const signal = (f) => { let best = 0, who = null; for (const s of R.stations) { const q = Math.exp(-Math.pow((f - s.f) / 0.32, 2)); if (q > best) { best = q; who = s; } } return { q: best, s: who }; };
  R.state = () => ({ on: R.on, freq: +R.freq.toFixed(1), station: signal(R.freq).q > 0.35 ? signal(R.freq).s.id : null, stations: R.stations.map(s => ({ id: s.id, freq: +s.f.toFixed(1) })) });
  R.set = (f) => { R.freq = clamp(+f || 88, 87.5, 108); X.sound('radio:tune'); return R.freq; }; R.tune = (d) => { if (Math.abs(d) < 5) return R.set(R.freq + d * 0.2); return R.set(d); };
  R.power = (on) => { R.on = on === 'toggle' ? !R.on : !!on; if (R.on) buildRadio(); if (ctx && R.on) H.safe('click', () => H.tone({ f0: 1200, dur: 0.02, gain: 0.04, dest: B.music, a: 0.001 })); X.sound('radio:' + (R.on ? 'on' : 'off')); return R.on; };
  function numbers(t, q) { const digits = Array.from({ length: 5 }, () => Math.floor(Math.random() * 10)), VW = ['o', 'u', 'i', 'e', 'a', 'x', 'y', 'o', 'e', 'i']; H.tone({ f0: 880, dur: 0.25, gain: 0.04 * q, dest: R.sig.numbers, t, a: 0.01 }); digits.forEach((d, i) => X.vowel({ f0: 118, f1: 112, t: t + 0.6 + i * 0.5, dur: 0.34, vowel: VW[d], fs: 0.95, gain: 0.07 * q, dest: R.sig.numbers, a: 0.03, r: 0.1 })); }
  function music(t, q) { const sc = [0, 2, 3, 5, 7, 8, 10], root = 220 * Math.pow(2, (X.music ? X.music.shift : 0) / 12); for (const d of [0, 2, 4]) { const m = sc[(d + (Math.floor(t * 0.37) % 4)) % 7]; X.note({ type: 'triangle', f0: root * Math.pow(2, m / 12), t, a: 0.3, dur: 2.2, r: 0.5, gain: 0.05 * q, dest: R.sig.music, detune: rnd(-14, 14), vib: [0.7, 20] }); } }
  function radioFrame(dt) {
    const gm = g(); const on = R.on && gm && gm.inCar && gm.state === 'play'; if (gm && R.wasIn && !gm.inCar) { /* leaving the car keeps the state, silent */ } R.wasIn = !!(gm && gm.inCar); if (!R.built) return;
    const { q, s } = signal(R.freq), lvl = on ? R.vol : 0; set(R.out.gain, lvl * 0.9, 0.1); set(R.stat.gn.gain, 0.05 * (1 - q * 0.85) * 1.2, 0.1); set(R.hiss.gn.gain, 0.02 * (1 - q * 0.6), 0.1);
    for (const st of R.stations) set(R.sig[st.id].gain, s && st.id === s.id ? q : 0, 0.15);
    if (!on || !s || q < 0.15) return; R.musT -= dt; R.numT -= dt; const t = H.T0() + 0.05;
    if (s.kind === 'music' && R.musT <= 0) { R.musT = 2.4; music(t, q); } if (s.kind === 'numbers' && R.numT <= 0) { R.numT = rnd(8, 12); numbers(t, q); }
    if (s.kind === 'voice' && R.numT <= 0) { R.numT = rnd(6, 11); for (let i = 0; i < 8; i++) X.vowel({ f0: 150 * rnd(0.9, 1.15), f1: 140, t: t + i * 0.22, dur: 0.2, vowel: ['a', 'e', 'o', 'i'][i % 4], fs: 1, gain: 0.06 * q, dest: R.sig.voice, a: 0.02 }); }
  }
  R.api = { toggle: () => R.power('toggle'), on: () => R.power(true), off: () => R.power(false), tune: R.tune, set: R.set, state: R.state };
  if (typeof window !== 'undefined' && X.hook) { window.__carRadio = R.api; if (!R.hooked) { R.hooked = true; window.addEventListener('from:radio', ev => { try { const d = (ev && ev.detail) || {}; if (d.on !== undefined) R.power(d.on); if (typeof d.freq === 'number') R.set(d.freq); if (typeof d.tune === 'number') R.tune(d.tune); } catch { /* */ } }); } }
  X.parts.push({ name: 'vehicle', frame(dt) { carFrame(dt); radioFrame(dt); } });
}
