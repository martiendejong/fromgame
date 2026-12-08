// FROM audio II · space and weather (items 4, 5, 10): reverb zones with procedural impulse responses, wind/rain/thunder/snow soundscapes
// and the ambient events (dog, far bell, wind chime, power lines, generator, clock, creaking house, footsteps upstairs).
// Events consumed: 'from:season' {season} (winter/snow = hush), 'from:power' {on} (via the core), 'from:thunder' (audio.js routes it to A.thunder, overridden here).
// Dispatched: 'from:sound' {name,x,z} for the visible ambient events (dog_bark, far_bell, wind_chime, upstairs_steps, ...).
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ZONES = {
  out: { dur: 1.6, decay: 3.2, dark: 0.55, scale: 0.8 }, wood: { dur: 0.75, decay: 2.4, dark: 0.35, scale: 1, early: [0.008, 0.013, 0.021] },
  church: { dur: 4.8, decay: 1.6, dark: 0.3, pre: 0.025, scale: 1.15, early: [0.03, 0.045, 0.07] }, cave: { dur: 4.2, decay: 2, dark: 0.28, scale: 1.1, flutter: 0.11 },
  tunnel: { dur: 3, decay: 1.9, dark: 0.38, scale: 1, flutter: 0.075 }, car: { dur: 0.22, decay: 2.2, dark: 0.2, scale: 0.5, early: [0.002, 0.004] },
};

export function installSpace(H, X) {
  const A = H.A, g = () => H.game, ctx = H.ctx, rnd = H.rnd, st = H.st, B = H.buses;
  const Sp = X.space = { ZONES, mix: {}, target: 'out', wind: null, snow: 0, rainBands: 'none' };
  // ---------------------------------------------------------------- reverb zones
  function makeIR(z) {
    const c = ZONES[z], sr = ctx.sampleRate, dur = X.lowEnd ? c.dur * 0.7 : c.dur, n = Math.floor(sr * dur), pre = Math.floor((c.pre || 0) * sr), buf = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / n, x = i < pre ? 0 : (Math.random() * 2 - 1) * Math.pow(1 - t, c.decay); lp += (x - lp) * c.dark; d[i] = lp * (1 + c.dark * 2); }
      for (const r of c.early || []) { const k = Math.floor(r * sr) + ch * 9; if (k < n) d[k] += (ch ? 0.7 : 0.9) * (0.6 + Math.random() * 0.4); }
      if (c.flutter) for (let k = 1; k < 14; k++) { const i = Math.floor(k * c.flutter * sr) + ch * 13; if (i < n) d[i] += 0.55 * Math.pow(0.78, k) * (ch ? -1 : 1); }
    }
    return buf;
  }
  function buildZones() {
    Sp.rvIn = X.rvIn = H.G(1); Sp.z = {};
    for (const z in ZONES) { const cv = ctx.createConvolver(), gate = H.G(0), ret = H.G(1); H.stats.nodes++; cv.buffer = makeIR(z); gate.connect(cv); cv.connect(ret); ret.connect(B.master); X.rvIn.connect(gate); Sp.z[z] = { cv, gate, mix: z === 'out' ? 1 : 0, on: true }; Sp.mix[z] = Sp.z[z].mix; }
  }
  function zoneNow() {
    const gm = g(); if (!gm || !gm.player) return 'out'; if (gm.inCar) return 'car';
    if (gm.underground) { try { const T = gm.world.tunnels, P = gm.player, cx = Math.floor((P.x - 40000) / 2.5), cz = Math.floor((P.z - 40000) / 2.5); for (const r of T.rooms) if (cx >= r.r[0] && cx <= r.r[2] && cz >= r.r[1] && cz <= r.r[3]) return 'cave'; return 'tunnel'; } catch { return 'cave'; } }
    try { const pl = gm.world.placeAt(gm.player.x, gm.player.z); if (pl) return /church|lighthouse|bunker|tower/.test(pl.kind || pl.id || '') ? 'church' : 'wood'; } catch { /* */ } return 'out';
  }
  Sp.zone = () => ({ target: Sp.target, mix: { ...Sp.mix } }); Sp.forceZone = (z) => { Sp.forced = z; };
  function zoneFrame(dt) {
    const tgt = Sp.forced || zoneNow(); Sp.target = tgt;
    for (const z in Sp.z) { const o = Sp.z[z], want = z === tgt ? 1 : 0, k = Math.min(1, dt * (z === 'car' ? 2.5 : 1.1)); o.mix += (want - o.mix) * k; Sp.mix[z] = +o.mix.toFixed(3);
      H.setT(o.gate.gain, o.mix * ZONES[z].scale * (X.lowEnd && z === 'out' ? 0.7 : 1), 0.1);
      if (o.mix < 0.004 && o.on) { try { o.gate.disconnect(); } catch { /* */ } o.on = false; } else if (o.mix >= 0.01 && !o.on) { try { o.gate.connect(o.cv); } catch { /* */ } o.on = true; } }
  }

  // ---------------------------------------------------------------- weather beds
  const W = Sp.w = {};
  function buildWeather() {
    W.gust = H.loopSrc('pink', 'bandpass', 420, 0.8, B.amb, 0); W.whistle = H.loopSrc('white', 'bandpass', 1500, 14, B.amb, 0);
    W.rainHi = H.loopSrc('white', 'highpass', 5500, 0.5, B.amb, 0); W.rainMid = H.loopSrc('pink', 'bandpass', 1100, 0.7, B.amb, 0); W.rainLow = H.loopSrc('brown', 'lowpass', 260, 0.6, B.amb, 0);
    W.rainCar = H.loopSrc('white', 'bandpass', 2400, 1.2, B.amb, 0); W.rainRoof = H.loopSrc('pink', 'bandpass', 700, 1.5, B.amb, 0);
    // power lines hum (100 Hz + harmonics + a buzz), generator (slow low chug)
    const hum = W.hum = { gn: H.G(0) }; hum.gn.connect(B.amb); for (const [f, v] of [[100, 1], [150, 0.5], [250, 0.22], [350, 0.1]]) { const o = H.O('sine', f), gg = H.G(v); o.connect(gg); gg.connect(hum.gn); o.start(); }
    hum.buzz = H.loopSrc('white', 'bandpass', 3800, 12, B.amb, 0);
    const gen = W.gen = { gn: H.G(0), pan: ctx.createPanner() }; H.stats.nodes++; gen.pan.panningModel = 'HRTF'; gen.pan.distanceModel = 'inverse'; gen.pan.refDistance = 8; gen.pan.rolloffFactor = 1.2; gen.pan.maxDistance = 600;
    const o = H.O('sawtooth', 46), lp = H.F('lowpass', 170, 0.8), am = H.G(0.6), l2 = H.O('square', 9), ld = H.G(0.4); o.connect(lp); lp.connect(am); am.connect(gen.gn); l2.connect(ld); ld.connect(am.gain); gen.gn.connect(gen.pan); gen.pan.connect(B.amb); o.start(); l2.start();
    import('./scenery.js').then(m => { Sp.WIND = m.WIND; }).catch(() => {});
  }
  const gustNow = (gm) => { try { if (Sp.WIND) return clamp(Sp.WIND.g.value.z, 0, 1); } catch { /* */ } return 0.4 + 0.3 * Math.sin((gm && gm.time || 0) * 0.31); };
  let patA = 0, dropA = 0, hum_t = 0;
  function weatherFrame(dt) {
    const gm = g(); if (!gm) return; const e = H.envMix, out = e.out, inn = e.in, cave = e.cave, car = gm.inCar ? 1 : 0, rain = clamp(gm.rain || 0, 0, 1), gust = gustNow(gm), hush = Sp.snow;
    const open = (out * (1 - car * 0.62)) + inn * 0.2 + cave * 0.03, set = H.setT;
    Sp.gust = gust; set(W.gust.gn.gain, (0.02 + 0.09 * gust * gust) * open * (1 - hush * 0.4), 0.25); set(W.gust.fl.frequency, 280 + 800 * gust, 0.3); set(W.whistle.gn.gain, gust > 0.62 ? (gust - 0.62) * 0.07 * open * (1 - hush * 0.7) : 0, 0.3); set(W.whistle.fl.frequency, 1000 + gust * 1000, 0.3);
    const drizzle = sm(0.02, 0.3, rain) * (1 - sm(0.3, 0.7, rain) * 0.5), downpour = sm(0.6, 1, rain); Sp.rainBands = rain < 0.03 ? 'none' : rain < 0.3 ? 'drizzle' : rain < 0.65 ? 'rain' : 'downpour';
    set(W.rainHi.gn.gain, (0.03 * drizzle + 0.03 * rain) * (out * (1 - car * 0.7) + inn * 0.15), 0.4); set(W.rainMid.gn.gain, 0.1 * sm(0.15, 0.9, rain) * (out * (1 - car * 0.5) + inn * 0.12), 0.4); set(W.rainLow.gn.gain, 0.16 * downpour * (out * (1 - car * 0.4) + inn * 0.3 + car * 0.2), 0.5);
    set(W.rainCar.gn.gain, car * rain * 0.12, 0.4); set(W.rainRoof.gn.gain, inn * rain * 0.1 * (1 + downpour), 0.5);
    // drops on the car roof / on the ground around you
    const rate = (car ? 4 + rain * 22 : inn > 0.6 ? 2 + rain * 8 : out > 0.6 ? 1 + rain * 7 : 0) * (X.lowEnd ? 0.3 : 1) * (rain > 0.03 ? 1 : 0); patA += dt * rate;
    while (patA >= 1 && gm.state === 'play') { patA -= 1; const f = car ? rnd(900, 2600) : rnd(1400, 4200); if (car) H.nz({ f0: f, q: 3, dur: 0.05, gain: 0.03 + rain * 0.03, dest: B.amb, a: 0.001 }); else H.tone({ f0: f, f1: f * 1.4, dur: 0.05, gain: 0.012 + rain * 0.012, dest: H.dest({ at: [gm.player.x + rnd(-8, 8), gm.player.z + rnd(-8, 8), rnd(0.2, 2.5)], wet: 0.1, ref: 2 }), a: 0.001 }); if (patA > 3) patA = 0; }
    // power lines and generator
    const P = gm.player; let rd = 99; try { rd = gm.world.roadDist ? gm.world.roadDist(P.x, P.z) : 99; } catch { /* */ } const on = X.powerOn ? 1 : 0, wire = clamp(1 - rd / 14, 0, 1);
    set(W.hum.gn.gain, on * (0.018 * wire * out * (1 - car * 0.8) + 0.004 * inn), 0.8); set(W.hum.buzz.gn.gain, on * wire * out * (1 - car * 0.9) * 0.012 * (0.5 + 0.5 * gust), 0.6);
    hum_t -= dt; if (hum_t <= 0) { hum_t = rnd(3, 9); if (on && wire > 0.4 && out > 0.7 && !X.lowEnd && gm.state === 'play') { H.mark('wire_crackle'); H.nz({ filter: 'highpass', f0: 3000, dur: 0.04, gain: 0.04 * wire, dest: B.amb, a: 0.001 }); } }
    try { const col = gm.world.places && gm.world.places.colony, at = col && (col.doorOut || col.at); if (at) { const pp = W.gen.pan; H.setPos(pp, at[0], 1.2, at[1]); const d = Math.hypot(at[0] - P.x, at[1] - P.z); set(W.gen.gn.gain, X.powerOn ? 0 : 0.5 * clamp(1 - d / 160, 0, 1) * (1 - inn * 0.4) * (1 - car * 0.6), 0.6); } else set(W.gen.gn.gain, 0, 0.5); } catch { set(W.gen.gn.gain, 0, 0.5); }
    // snow hush: ambience closes, wind softens
    const want = /snow|winter/.test(X.season) ? 1 : 0; Sp.snow += (want - Sp.snow) * Math.min(1, dt * 0.4); X.snowAmb = 1 - 0.18 * Sp.snow; set(X.ambLP.frequency, 19000 - 15500 * Sp.snow, 0.5);
  }
  // thunder variants: crack (close), close rumble, rolling, distant
  A.thunder = function (o = {}) {
    if (!ctx) return; H.safe('thunder', () => {
      H.mark('thunder'); const nowS = typeof performance !== 'undefined' ? performance.now() / 1000 : 0; if (nowS - st.lastThunder < 1.5 && nowS) return; st.lastThunder = nowS;
      const dist = o.dist ?? rnd(0.3, 0.9), t = H.T0() + (o.delay || 0), v = dist < 0.18 ? 'crack' : dist < 0.4 ? 'close' : dist < 0.7 ? 'rolling' : 'distant', d = H.dest({ wet: 0.9, gain: 1.1 - dist * 0.5 }); Sp.lastThunder = v; H.mark('thunder_' + v);
      if (v === 'crack') { H.nz({ filter: 'highpass', f0: 1800, dur: 0.22, gain: 0.5, dest: d, t, a: 0.001 }); H.nz({ f0: 900, f1: 150, q: 0.5, dur: 0.5, gain: 0.35, dest: d, t, a: 0.001 }); H.tone({ f0: 70, f1: 30, dur: 1.4, gain: 0.5, dest: d, t, a: 0.01 }); }
      if (v === 'crack' || v === 'close') for (let i = 0; i < 5; i++) H.nz({ filter: 'lowpass', buf: 'brown', f0: 380 - i * 40, q: 0.5, dur: rnd(1.2, 2.2), gain: Math.max(0.05, 0.4 - i * 0.07), dest: d, t: t + 0.15 + i * rnd(0.25, 0.5), a: rnd(0.04, 0.2) });
      if (v === 'rolling') { for (let i = 0; i < 6; i++) H.nz({ filter: 'lowpass', buf: 'brown', f0: 420 - i * 40 - dist * 150, q: 0.5, dur: rnd(1.4, 2.6), gain: Math.max(0.05, (0.5 - i * 0.06) * (1 - dist * 0.5)), dest: d, t: t + i * rnd(0.3, 0.7) * (0.6 + dist), a: rnd(0.05, 0.3) }); H.tone({ f0: 46, f1: 30, dur: 3 + dist * 3, gain: 0.25, dest: d, t, a: 0.25 }); }
      if (v === 'distant') { H.nz({ filter: 'lowpass', buf: 'brown', f0: 150, f1: 70, q: 0.4, dur: 6.5, gain: 0.3, dest: d, t, a: 0.9 }); for (let i = 0; i < 3; i++) H.nz({ filter: 'lowpass', buf: 'brown', f0: 200, q: 0.5, dur: rnd(2, 3.5), gain: 0.12, dest: d, t: t + 1 + i * rnd(0.8, 1.6), a: rnd(0.4, 0.8) }); H.tone({ f0: 38, f1: 28, dur: 5, gain: 0.12, dest: d, t, a: 1 }); }
      X.sound('thunder:' + v);
    });
  };
  // snow footsteps
  const f0 = A.footstep; A.footstep = function (surface = 'grass', weight = 0.6, at, pan = 0) {
    if (Sp.snow > 0.5 && ['grass', 'gravel', 'wet', 'asphalt'].includes(surface)) { if (!ctx) return; return H.safe('snowstep', () => { H.mark('step_snow'); const d = H.dest({ at, pan, ref: 2, occl: at ? undefined : 0 }), t = H.T0(), w = weight; for (let i = 0; i < 3; i++) H.nz({ f0: 2600 + i * 500, q: 1.5, dur: 0.05, gain: 0.05 * w, dest: d, t: t + i * 0.012, a: 0.004 }); H.nz({ filter: 'lowpass', f0: 500, dur: 0.12, gain: 0.04 * w, dest: d, a: 0.02 }); }); }
    return f0.call(this, surface, weight, at, pan);
  };

  // ---------------------------------------------------------------- ambient events
  const T = { dog: rnd(15, 40), chime: rnd(10, 30), creak: rnd(10, 25), up: rnd(30, 70), tick: 1, hour: -1 }, tickSide = { v: 0 };
  const ring = (P, r0, r1) => { const a = Math.random() * 6.283, r = rnd(r0, r1); return [P.x + Math.cos(a) * r, P.z + Math.sin(a) * r]; };
  A.dogBark = (at, n = 3) => { if (!ctx) return; H.safe('dogBark', () => { H.mark('dogBark'); const d = H.dest({ at, wet: 0.5, ref: 10, gain: 0.9 }), t = H.T0(), f = rnd(260, 420); let tt = t; for (let i = 0; i < n; i++) { H.nz({ f0: 1000, f1: 520, q: 1.5, dur: 0.13, gain: 0.12, dest: d, t: tt, a: 0.005 }); H.tone({ type: 'sawtooth', f0: f * 1.2, f1: f * 0.7, dur: 0.15, gain: 0.1, dest: d, t: tt, filter: 'lowpass', ff: 1300, a: 0.006 }); tt += rnd(0.3, 0.5); } if (at) X.sound('dog_bark', at[0], at[1]); }); };
  A.farBell = (at, tolls = 3) => { if (!ctx) return; H.safe('farBell', () => { H.mark('farBell'); const d = H.dest({ at, wet: 0.7, ref: 25, gain: 0.9, roll: 1 }), t = H.T0(); for (let i = 0; i < tolls; i++) for (const [m, gg] of [[1, 1], [2.4, 0.4], [3.1, 0.25]]) H.tone({ f0: 196 * m, t: t + i * 2.6, dur: 3.5, gain: 0.18 * gg, dest: d, a: 0.005 }); if (at) X.sound('far_bell', at[0], at[1]); }); };
  A.windChime = (at) => { if (!ctx) return; H.safe('windChime', () => { H.mark('windChime'); const d = H.dest({ at, wet: 0.5, ref: 3, gain: 0.8 }), t = H.T0(), pent = [1, 1.125, 1.333, 1.5, 1.782, 2], n = 3 + Math.floor(Math.random() * 4); let tt = t; for (let i = 0; i < n; i++) { const f = 1318 * pent[Math.floor(Math.random() * 6)]; for (const [m, gg] of [[1, 1], [2.76, 0.2]]) H.tone({ f0: f * m, t: tt, dur: 1.8, gain: 0.04 * gg, dest: d, a: 0.002 }); tt += rnd(0.12, 0.4); } if (at) X.sound('wind_chime', at[0], at[1]); }); };
  A.clockTick = (at, hi) => { if (!ctx) return; H.safe('clockTick', () => { H.mark('clockTick'); const d = H.dest({ at, ref: 1.5, wet: 0.1, occl: 0 }); H.nz({ filter: 'highpass', f0: hi ? 3600 : 2600, dur: 0.012, gain: 0.05, dest: d, a: 0.0008 }); H.tone({ f0: hi ? 1900 : 1500, dur: 0.02, gain: 0.025, dest: d, a: 0.0008 }); }); };
  A.houseCreak = (at, soft = 1) => { if (!ctx) return; H.safe('houseCreak', () => { H.mark('houseCreak'); const d = H.dest({ at, wet: 0.3, ref: 2, occl: 0.2 }), f = rnd(160, 300); H.nz({ f0: f, f1: f * rnd(1.3, 1.9), q: 11, dur: rnd(0.5, 1.1), gain: 0.14 * soft, dest: d, a: 0.1 }); H.tone({ f0: 70, f1: 55, dur: 0.2, gain: 0.07 * soft, dest: d }); }); };
  A.upstairsSteps = (at, n = 5) => { if (!ctx) return; H.safe('upstairs', () => { H.mark('upstairsSteps'); const t = H.T0(); for (let i = 0; i < n; i++) { const a2 = [at[0] + i * 0.6 * (Math.random() < 0.5 ? 1 : -1), at[1] + i * 0.3, at[2]], d = H.dest({ at: a2, wet: 0.3, ref: 2, occl: 0.75 }); H.tone({ f0: 95, f1: 55, t: t + i * rnd(0.5, 0.65), dur: 0.12, gain: 0.12, dest: d, a: 0.004 }); H.nz({ f0: 400, q: 1, t: t + i * 0.55, dur: 0.07, gain: 0.05, dest: d }); } X.sound('upstairs_steps', at[0], at[1]); }); };
  function nearHouse(P, r) { let best = null, bd = r; try { const W = g().world; for (const id in W.places) { const p = W.places[id]; if (!/house|diner|station|clinic|mansion/.test(p.kind || '') || !p.at) continue; const d = Math.hypot(p.at[0] - P.x, p.at[1] - P.z); if (d < bd) { bd = d; best = p; } } } catch { /* */ } return best; }
  function eventsFrame(dt) {
    const gm = g(); if (!gm || gm.state !== 'play' || gm.dead || !gm.player) return; const P = gm.player, e = H.envMix, out = e.out, inn = e.in, night = st.nightF, rain = gm.rain || 0, low = X.lowEnd;
    T.dog -= dt; if (T.dog <= 0) { T.dog = rnd(24, 70) * (night > 0.5 ? 0.7 : 1.3); if (!low && out > 0.7 && !gm.underground && rain < 0.6) { const [x, z] = ring(P, 120, 260); A.dogBark([x, z, 1], 2 + Math.floor(Math.random() * 3)); } }
    T.chime -= dt; if (T.chime <= 0) { T.chime = rnd(14, 38); const gust = Sp.gust || 0; if (!low && out > 0.7 && gust > 0.3 && !gm.inCar) { const h = nearHouse(P, 55); if (h) A.windChime([h.at[0] + rnd(-4, 4), h.at[1] + rnd(-4, 4), 2.3]); } }
    if (inn > 0.7 && !gm.underground) {
      tickSide.t = (tickSide.t || 0) - dt; if (tickSide.t <= 0 && !low) { tickSide.t = 1; tickSide.v ^= 1; const a = ((H.hash(String(P.x | 0) + 'k') * 6.28)), hp = Math.hypot; void hp; A.clockTick([P.x + Math.cos(a) * 3, P.z + Math.sin(a) * 3, 1.6], !!tickSide.v); }
      T.creak -= dt; if (T.creak <= 0) { T.creak = rnd(11, 32) / (0.6 + night * 0.9); if (!low) A.houseCreak([P.x + rnd(-5, 5), P.z + rnd(-5, 5), 1.5], night > 0.5 ? 1 : 0.5); }
      T.up -= dt; if (T.up <= 0) { T.up = rnd(40, 110); let multi = false; try { const pl = gm.world.placeAt(P.x, P.z); multi = !!(pl && ((pl.levels && pl.levels.length > 1) || (pl.def && pl.def.levels && pl.def.levels.length > 1) || /house|mansion|diner/.test(pl.kind || ''))); } catch { /* */ } if (multi && night > 0.5 && !low && !(gm.creatures || []).some(c => !c.dead && Math.hypot(c.x - P.x, c.z - P.z) < 30)) A.upstairsSteps([P.x + rnd(-3, 3), P.z + rnd(-3, 3), 4.2], 4 + Math.floor(Math.random() * 4)); }
    }
    // distant church bell on the hour (daylight), only when you are within earshot of the chapel
    const min = gm.clock ? gm.clock.min : 0, hour = Math.floor(min / 60); if (hour !== T.hour) { T.hour = hour; try { const ch = gm.world.places.church; if (ch && min >= 480 && min <= 1200 && out > 0.5 && !gm.underground) { const d = Math.hypot(ch.at[0] - P.x, ch.at[1] - P.z); if (d > 40 && d < 700) A.farBell([ch.at[0], ch.at[1], 12], Math.min(low ? 2 : 4, (hour % 12) || 12)); } } catch { /* */ } }
  }
  X.parts.push({ name: 'space', frame(dt) { zoneFrame(dt); weatherFrame(dt); eventsFrame(dt); }, lowEnd() { /* zone gates scale in zoneFrame, events skip */ } });
  buildZones(); buildWeather();
}
