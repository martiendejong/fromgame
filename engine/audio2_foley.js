// FROM audio II · world foley (item 8): doors (wood, metal, creaking), drawers, keys, inventory sounds, eating, drinking, bandages, torch click,
// talisman placing and cracking, barricade hammering, fire crackle, lantern squeak. Everything is a procedural one-shot: A.foley(kind, {at, name, mat, open}).
// Hooks: the game methods are wrapped from here (no edits in game.js): useItem, useBandage, takeTalisman, placeTalisman, placeCarried, crackTalisman,
// barricade, removeBarricade, useThing; the inventory list and the torch flag are polled. Doors reuse A.creak / A.doorShut (material aware here).
// Dispatches 'from:sound' {name:'foley:<kind>', x, z} for the visible ones.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const RE = { food: /bread|apple|soup|food|sandwich|meal|stew|meat|bean|candy|chocolate|ration|cookie|egg|fish|berries/i, drink: /water|coffee|thermos|juice|milk|soda|beer|tea|drink|bottle of/i, bandage: /bandage/i, key: /key/i,
  metal: /knife|can\b|battery|batteries|rifle|pistol|ammo|fuel|torch|compass|wire|nail|tool|wrench|lantern|match/i, paper: /note|page|photo|map|letter|book|journal/i, glass: /bottle|jar|lens|glass/i, cloth: /cloth|rope|blanket|coat|shirt/i, wood: /plank|wood|stick|log/i };
export const classify = (name) => { name = String(name || ''); if (RE.key.test(name)) return 'key'; if (RE.bandage.test(name)) return 'cloth'; for (const k of ['paper', 'glass', 'metal', 'cloth', 'wood', 'food']) if (RE[k].test(name)) return k; return 'misc'; };
const METAL_PLACES = /station|clinic|tower|lighthouse|bunker|jail|cell/;

export function installFoley(H, X) {
  const A = H.A, g = () => H.game, ctx = H.ctx, rnd = H.rnd, pick = H.pick, B = H.buses;
  const Fo = X.foley = { classify, last: null };
  const D = (o) => H.dest({ wet: 0.15, ref: 2.5, ...o });
  const KINDS = {
    doorMetal(o) { const d = D({ at: o.at, wet: 0.35 }), t = H.T0(); H.tone({ f0: 180, f1: 70, dur: 0.3, gain: 0.5, dest: d, t }); for (const f of [1100, 1700, 2300]) H.tone({ f0: f, dur: 0.6, gain: 0.04, dest: d, t, a: 0.002 }); H.nz({ f0: 2800, q: 2, dur: 0.1, gain: 0.2, dest: d, t }); },
    metalCreak(o) { const d = D({ at: o.at, wet: 0.35 }), f0 = rnd(600, 1100); H.nz({ f0, f1: f0 * rnd(1.3, 1.8), q: 16, dur: rnd(0.5, 1.0), gain: 0.18, dest: d, a: 0.06 }); H.tone({ type: 'square', f0: f0 * 0.5, f1: f0 * 0.75, dur: 0.6, gain: 0.015, dest: d, filter: 'bandpass', ff: f0, q: 8, a: 0.1 }); },
    latch(o) { const d = D({ at: o.at }), t = H.T0() + 0.08; H.tone({ f0: 1900, f1: 1400, dur: 0.025, gain: 0.07, dest: d, t, a: 0.0008 }); H.nz({ f0: 3000, q: 2, dur: 0.02, gain: 0.05, dest: d, t }); },
    longCreak(o) { const d = D({ at: o.at, wet: 0.3 }), f0 = rnd(130, 240); for (let i = 0; i < 2; i++) H.nz({ f0: f0 * (1 + i * 0.3), f1: f0 * rnd(1.5, 2.2), q: 10, dur: rnd(0.8, 1.4), gain: 0.16, dest: d, t: H.T0() + i * 0.9, a: 0.15 }); },
    drawer(o) { const d = D({ at: o.at, wet: 0.1 }), t = H.T0(); H.nz({ f0: 220, f1: 140, q: 1.2, dur: 0.35, gain: 0.12, dest: d, t, a: 0.05 }); H.tone({ f0: 130, f1: 80, dur: 0.1, gain: 0.2, dest: d, t: t + 0.33 }); for (let i = 0; i < 4; i++) H.nz({ f0: rnd(2500, 6000), q: 1.5, dur: 0.05, gain: 0.04, dest: d, t: t + 0.4 + i * rnd(0.05, 0.12), a: 0.01 }); },
    rummage(o) { const d = D({ at: o.at }), t = H.T0(); for (let i = 0; i < 6; i++) { H.nz({ f0: rnd(1500, 5000), q: 1, dur: rnd(0.04, 0.09), gain: 0.05, dest: d, t: t + i * rnd(0.07, 0.15), a: 0.005 }); if (i % 2) H.tone({ f0: rnd(900, 1900), dur: 0.05, gain: 0.025, dest: d, t: t + i * 0.1, a: 0.001 }); } },
    keys(o) { const d = D({ at: o.at, wet: 0.25 }), t = H.T0(), n = 5 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) { const f = rnd(2600, 5200), tt = t + i * rnd(0.03, 0.08); H.tone({ f0: f, dur: 0.22, gain: 0.04, dest: d, t: tt, a: 0.001 }); H.tone({ f0: f * 1.51, dur: 0.12, gain: 0.02, dest: d, t: tt, a: 0.001 }); } },
    pickup(o) {
      const k = o.cls || classify(o.name), d = D({ at: o.at }), t = H.T0();
      if (k === 'key') return KINDS.keys(o); if (k === 'metal') { H.tone({ f0: 2400, dur: 0.12, gain: 0.05, dest: d, t, a: 0.001 }); H.tone({ f0: 3600, dur: 0.1, gain: 0.03, dest: d, t: t + 0.04, a: 0.001 }); H.tone({ f0: 160, f1: 90, dur: 0.06, gain: 0.08, dest: d, t }); }
      else if (k === 'paper') { for (let i = 0; i < 3; i++) H.nz({ filter: 'highpass', f0: 3500, dur: 0.06, gain: 0.05, dest: d, t: t + i * 0.05, a: 0.005 }); } else if (k === 'glass') { H.tone({ f0: 3400, dur: 0.3, gain: 0.04, dest: d, t, a: 0.001 }); H.tone({ f0: 5100, dur: 0.2, gain: 0.02, dest: d, t, a: 0.001 }); }
      else if (k === 'cloth') H.nz({ filter: 'lowpass', f0: 900, dur: 0.15, gain: 0.08, dest: d, t, a: 0.03 }); else if (k === 'wood') { H.tone({ f0: 210, f1: 120, dur: 0.1, gain: 0.14, dest: d, t }); H.nz({ f0: 900, q: 2, dur: 0.05, gain: 0.05, dest: d, t }); }
      else if (k === 'food') { H.tone({ f0: 120, f1: 70, dur: 0.08, gain: 0.12, dest: d, t }); H.nz({ f0: 700, dur: 0.06, gain: 0.04, dest: d, t }); } else H.tone({ f0: 1200, f1: 800, dur: 0.05, gain: 0.05, dest: d, t, a: 0.001 });
    },
    drop(o) { const d = D({ at: o.at }); H.tone({ f0: 140, f1: 70, dur: 0.1, gain: 0.14, dest: d }); H.nz({ f0: 600, dur: 0.05, gain: 0.05, dest: d }); },
    eat(o) { const d = D({ at: o.at, wet: 0.05 }), t = H.T0(); for (let i = 0; i < 4; i++) { H.nz({ f0: rnd(1200, 2600), q: 1.2, dur: 0.06, gain: 0.09, dest: d, t: t + i * rnd(0.17, 0.26), a: 0.004 }); H.tone({ f0: rnd(110, 170), dur: 0.05, gain: 0.05, dest: d, t: t + i * 0.2 }); } H.tone({ f0: 140, f1: 90, dur: 0.18, gain: 0.07, dest: d, t: t + 1.0, a: 0.03 }); },
    drink(o) { const d = D({ at: o.at, wet: 0.05 }), t = H.T0(); H.nz({ f0: 2200, f1: 1200, q: 1, dur: 0.12, gain: 0.04, dest: d, t }); for (let i = 0; i < 3; i++) { H.tone({ f0: 210 - i * 15, f1: 120, dur: 0.17, gain: 0.1, dest: d, t: t + 0.2 + i * 0.3, a: 0.02 }); H.nz({ f0: 900, q: 1, dur: 0.1, gain: 0.03, dest: d, t: t + 0.2 + i * 0.3, a: 0.02 }); } H.nz({ f0: 5000, q: 3, dur: 0.15, gain: 0.04, dest: d, t: t + 1.2, a: 0.02 }); },
    bandage(o) { const d = D({ at: o.at, wet: 0.05 }), t = H.T0(); H.nz({ filter: 'highpass', f0: 1500, f1: 6000, dur: 0.45, gain: 0.12, dest: d, t, a: 0.01 }); for (let i = 0; i < 4; i++) H.nz({ f0: 900, q: 0.8, dur: 0.14, gain: 0.05, dest: d, t: t + 0.5 + i * 0.2, a: 0.04 }); },
    torchOn(o) { const d = D({ at: o.at, wet: 0.02 }), t = H.T0(); H.tone({ type: 'square', f0: 1300, f1: 900, dur: 0.02, gain: 0.05, dest: d, t, a: 0.0006 }); H.nz({ f0: 3500, q: 2, dur: 0.02, gain: 0.04, dest: d, t }); H.tone({ f0: 160, f1: 110, dur: 0.06, gain: 0.06, dest: d, t }); },
    torchOff(o) { const d = D({ at: o.at, wet: 0.02 }), t = H.T0(); H.tone({ type: 'square', f0: 900, f1: 600, dur: 0.02, gain: 0.05, dest: d, t, a: 0.0006 }); H.nz({ f0: 2400, q: 2, dur: 0.02, gain: 0.035, dest: d, t }); H.tone({ f0: 120, f1: 80, dur: 0.07, gain: 0.06, dest: d, t }); },
    talismanPlace(o) { const d = D({ at: o.at, wet: 0.6, ref: 4 }), t = H.T0(); H.tone({ f0: 210, f1: 120, dur: 0.12, gain: 0.3, dest: d, t }); H.nz({ f0: 1000, q: 2, dur: 0.05, gain: 0.1, dest: d, t }); [660, 990, 1320].forEach((f, i) => H.tone({ f0: f, dur: 1.6, gain: 0.04, dest: d, t: t + 0.1 + i * 0.09, a: 0.01 })); X.note({ f0: 110, f1: 123, t: t + 0.1, a: 0.4, dur: 0.8, r: 0.5, gain: 0.05, dest: d, vib: [5, 10] }); },
    talismanCrack(o) { const d = D({ at: o.at, wet: 0.7, ref: 5 }), t = H.T0(); H.nz({ filter: 'highpass', f0: 2500, dur: 0.12, gain: 0.3, dest: d, t, a: 0.0005 }); H.tone({ f0: 900, f1: 120, dur: 0.3, gain: 0.2, dest: d, t }); for (let i = 0; i < 5; i++) H.tone({ f0: rnd(2500, 5200), dur: 0.2, gain: 0.04, dest: d, t: t + 0.08 + i * rnd(0.04, 0.12), a: 0.001 }); H.tone({ type: 'sawtooth', f0: 70, f1: 45, dur: 1.2, gain: 0.1, dest: d, t, filter: 'lowpass', ff: 260, a: 0.05 }); },
    hammer(o) { const d = D({ at: o.at, wet: 0.2, ref: 4 }), t = H.T0(), n = o.n || 6; let tt = t; for (let i = 0; i < n; i++) { H.tone({ f0: 320, f1: 190, dur: 0.06, gain: 0.3, dest: d, t: tt, a: 0.001 }); H.nz({ f0: 2600, q: 2, dur: 0.035, gain: 0.2, dest: d, t: tt, a: 0.0008 }); H.tone({ f0: 120, f1: 70, dur: 0.12, gain: 0.25, dest: d, t: tt }); tt += Math.max(0.2, rnd(0.34, 0.5) - i * 0.015); } },
    barricadeBreak(o) { const d = D({ at: o.at, wet: 0.3, ref: 5 }), t = H.T0(); H.nz({ f0: 900, f1: 200, q: 0.6, dur: 0.5, gain: 0.35, dest: d, t, a: 0.003 }); H.tone({ f0: 100, f1: 40, dur: 0.4, gain: 0.5, dest: d, t }); for (let i = 0; i < 6; i++) H.tone({ f0: rnd(160, 340), f1: 90, dur: 0.07, gain: 0.12, dest: d, t: t + 0.1 + i * rnd(0.04, 0.1) }); },
    lantern(o) { const d = D({ at: o.at, wet: 0.05, ref: 1.5 }), f = rnd(1900, 2500); H.tone({ f0: f, f1: f * rnd(1.08, 1.2), dur: 0.14, gain: 0.018, dest: d, filter: 'bandpass', ff: f, q: 6, a: 0.02 }); H.nz({ f0: f * 1.3, q: 8, dur: 0.1, gain: 0.012, dest: d, a: 0.02 }); },
    firePop(o) { const d = D({ at: o.at, wet: 0.15, ref: 4 }); H.tone({ f0: rnd(900, 2400), f1: rnd(300, 700), dur: 0.03, gain: rnd(0.02, 0.06), dest: d, a: 0.0006 }); H.nz({ filter: 'highpass', f0: 3500, dur: 0.02, gain: 0.03, dest: d, a: 0.0005 }); },
  };
  A.foley = function (kind, o = {}) {
    if (!ctx) return false; const f = KINDS[kind]; if (!f) return false; return !!H.safe('foley:' + kind, () => { H.mark('foley_' + kind); Fo.last = kind; const at = o.at || undefined; f({ ...o, at }); if (o.announce !== false && !/Pop|lantern|drop/.test(kind)) X.sound('foley:' + kind, at && at[0], at && at[1]); return true; });
  };
  Fo.kinds = Object.keys(KINDS);
  // ---------------------------------------------------------------- doors: material and variants (the engine calls these when a door moves)
  const doorKindAt = (x, z) => { try { const W = g().world; let best = null, bd = 6; for (const id in W.places) { const p = W.places[id], d = p.door; if (!d || d.wx === undefined) continue; const dd = Math.hypot(d.wx - x, d.wz - z); if (dd < bd) { bd = dd; best = p; } } return best ? (best.kind || '') + ' ' + (best.id || '') : ''; } catch { return ''; } };
  const creak0 = A.creak, shut0 = A.doorShut;
  A.creak = function (x, z) {
    if (x === undefined) return creak0.call(this); const k = doorKindAt(x, z), at = [x, z, 1.3];
    if (METAL_PLACES.test(k)) { return H.safe('creakM', () => { H.mark('creak'); H.mark('creak_metal'); KINDS.metalCreak({ at }); }); }
    creak0.call(this, x, z); if (st().nightF > 0.5 && Math.random() < 0.3) H.safe('creakL', () => { H.mark('creak_long'); KINDS.longCreak({ at }); });
  };
  A.doorShut = function (x, z) {
    const k = x === undefined ? '' : doorKindAt(x, z), at = x === undefined ? undefined : [x, z, 1.2];
    if (METAL_PLACES.test(k)) { if (!ctx) return; return H.safe('shutM', () => { H.mark('doorShut'); H.mark('doorShut_metal'); KINDS.doorMetal({ at }); }); }
    shut0.call(this, x, z); H.safe('latch', () => { if (ctx && Math.random() < 0.7) KINDS.latch({ at }); });
  };
  const st = () => H.st;
  // ---------------------------------------------------------------- game hooks
  const after = (gm, name, fn) => { const f = gm[name]; if (typeof f !== 'function' || f.__a2f) return; const w = function (...a) { let pre; try { pre = fn.pre && fn.pre.apply(this, a); } catch { /* */ } const r = f.apply(this, a); try { fn.post && fn.post.call(this, pre, r, ...a); } catch { /* */ } return r; }; w.__a2f = true; gm[name] = w; };
  const here = (gm) => { const P = gm.player; return P ? [P.x, P.z, 1.1] : undefined; };
  X.hookGame = X.hookGame || [];
  X.hookGame.push((gm) => {
    after(gm, 'useItem', { post(_, __, name, how) { X.busyUntil = X.t + 0.4; const c = classify(name); if (how === 'eat') A.foley(RE.drink.test(name) ? 'drink' : 'eat', { at: here(gm) }); else if (how === 'drop') A.foley('drop', { at: here(gm) }); else if (how === 'use' && /bandage/i.test(name)) { /* useBandage plays it */ } else if (how === 'use' && c === 'key') A.foley('keys', { at: here(gm) }); } });
    after(gm, 'useBandage', { post() { X.busyUntil = X.t + 0.5; A.foley('bandage', { at: here(gm) }); } });
    after(gm, 'takeTalisman', { post() { A.foley('pickup', { cls: 'wood', at: here(gm) }); } });
    after(gm, 'placeTalisman', { pre() { return !!gm.carried; }, post(was) { if (was) A.foley('talismanPlace', { at: here(gm) }); } });
    after(gm, 'placeCarried', { post() { A.foley('talismanPlace', { at: here(gm) }); } });
    after(gm, 'crackTalisman', { post(_, __, id) { try { const p = gm.world.places[id], at = p && p.doorOut ? [p.doorOut[0], p.doorOut[1], 1.5] : undefined; A.foley('talismanCrack', { at }); } catch { /* */ } } });
    after(gm, 'barricade', { post(_, __, pl) { try { const at = pl && pl.door ? [pl.door.wx, pl.door.wz, 1.2] : here(gm); A.foley('hammer', { at, n: 5 + Math.floor(Math.random() * 3) }); } catch { /* */ } } });
    after(gm, 'removeBarricade', { post(_, __, pl, broken) { try { const at = pl && pl.door ? [pl.door.wx, pl.door.wz, 1.2] : here(gm); A.foley(broken ? 'barricadeBreak' : 'pickup', { at, cls: 'wood' }); } catch { /* */ } } });
    after(gm, 'useThing', { post(_, __, it) { if (!it) return; if (it.kind === 'search' || it.kind === 'remains') A.foley(it.kind === 'search' ? 'drawer' : 'rummage', { at: [it.x ?? gm.player.x, it.z ?? gm.player.z, 1] }); else if (it.kind === 'food') A.foley('pickup', { cls: 'metal', at: here(gm) }); } });
  });
  // ---------------------------------------------------------------- polling: inventory diff, torch, lantern squeak, fire
  const F = { items: null, torch: null, sq: 1.2, fire: 0.5, fireT: 0 };
  function frame(dt) {
    const gm = g(); if (!gm || gm.state !== 'play' || !gm.player) { F.items = null; return; } const P = gm.player, at = [P.x, P.z, 1.1];
    if (Array.isArray(gm.items)) { const cur = gm.items.slice(); if (F.items && X.t > (X.busyUntil || 0)) { const prev = F.items.slice(); for (const it of cur) { const i = prev.indexOf(it); if (i >= 0) prev.splice(i, 1); else A.foley('pickup', { name: it, at }); } /* removed items are covered by the use/drop hooks */ } F.items = cur; }
    if (F.torch !== null && gm.torchOn !== F.torch && !gm.inCar) A.foley(gm.torchOn ? 'torchOn' : 'torchOff', { at }); F.torch = !!gm.torchOn;
    if (gm.torchOn && !gm.inCar && (P.speed || 0) > 1.5 && (gm.items || []).some(i => /lantern/i.test(i))) { F.sq -= dt; if (F.sq <= 0) { F.sq = rnd(1.0, 2.2); A.foley('lantern', { at, announce: false }); } }
    // fire in the colony house in the evening, at night and in rain: random pops from the hearth, and a soft hiss bed
    F.fireT -= dt; if (F.fireT <= 0) { F.fireT = rnd(0.12, 0.5) * (X.lowEnd ? 2 : 1); try { const pl = gm.world.placeAt(P.x, P.z), c = gm.world.places.colony; if (c && (H.st.nightF > 0.3 || (gm.rain || 0) > 0.4) && !gm.underground) { const inside = pl === c, d = Math.hypot(c.at[0] - P.x, c.at[1] - P.z); if (inside || d < 25) A.foley('firePop', { at: [c.at[0] + 2, c.at[1] - 1, 0.6], announce: false }); } } catch { /* */ } }
  }
  for (const k of ['foley']) X.regCat(k, 'foley'); X.regCat('dogBark', 'amb'); X.regCat('farBell', 'amb'); X.regCat('windChime', 'amb'); X.regCat('clockTick', 'amb'); X.regCat('houseCreak', 'amb'); X.regCat('upstairsSteps', 'amb');
  X.parts.push({ name: 'foley', frame });
  void clamp; void pick; void B;
}
