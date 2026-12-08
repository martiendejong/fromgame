// FROM audio II · UI and gameplay sounds (item 11): menu hover/click/back, notifications, achievement stinger, dawn chime, death sting,
// typewriter ticks for dialogue, map open/close, and the low-health heartbeat driven by the visual layer's 'from:heartbeat' {bpm, low}.
// API: A.ui(kind) with kind in hover, click, back, toggle, notify, objective, error, achievement, dawnChime, deathSting, mapOpen, mapClose, paper, tick; A.typeTicks(text).
// The DOM is listened to from here (pointerover / click on buttons, selects, sliders); the game's say() and toggleMap() are wrapped for the rest.
// While 'from:heartbeat' events arrive (one per beat), the engine's own low-health heartbeat is silent (X.ext.heart), so the two never double up.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function installUI(H, X) {
  const A = H.A, g = () => H.game, ctx = H.ctx, rnd = H.rnd, B = H.buses;
  const U = X.ui = { last: {}, count: 0 }; X.ext.heart = -99;
  const D = () => H.dest({ bus: B.sfx, gain: 1 });
  const KINDS = {
    hover(d, t) { H.tone({ f0: 1900, f1: 2300, dur: 0.035, gain: 0.018, dest: d, t, a: 0.002 }); },
    click(d, t) { H.tone({ f0: 760, f1: 520, dur: 0.06, gain: 0.05, dest: d, t, a: 0.001 }); H.nz({ f0: 3000, q: 2, dur: 0.02, gain: 0.025, dest: d, t }); },
    back(d, t) { H.tone({ f0: 520, f1: 340, dur: 0.08, gain: 0.05, dest: d, t, a: 0.001 }); },
    toggle(d, t) { H.tone({ f0: 1100, dur: 0.04, gain: 0.04, dest: d, t, a: 0.001 }); H.tone({ f0: 1650, dur: 0.05, gain: 0.03, dest: d, t: t + 0.04, a: 0.001 }); },
    notify(d, t) { H.tone({ f0: 880, dur: 0.22, gain: 0.04, dest: d, t, a: 0.004 }); H.tone({ f0: 1175, dur: 0.3, gain: 0.035, dest: d, t: t + 0.09, a: 0.004 }); },
    objective(d, t) { [660, 880, 990].forEach((f, i) => H.tone({ f0: f, dur: 0.35, gain: 0.035, dest: d, t: t + i * 0.08, a: 0.005 })); },
    error(d, t) { H.tone({ type: 'square', f0: 220, f1: 170, dur: 0.14, gain: 0.03, dest: d, t, filter: 'lowpass', ff: 900, a: 0.003 }); },
    achievement(d, t) { [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => { H.tone({ f0: f, dur: 1.4, gain: 0.05, dest: d, t: t + i * 0.09, a: 0.004 }); H.tone({ f0: f * 2.01, dur: 0.7, gain: 0.012, dest: d, t: t + i * 0.09, a: 0.003 }); }); H.nz({ filter: 'highpass', f0: 6500, dur: 0.5, gain: 0.015, dest: d, t: t + 0.3, a: 0.05 }); },
    dawnChime(d, t) { [392, 494, 587, 784].forEach((f, i) => H.tone({ f0: f, dur: 2.4, gain: 0.05, dest: d, t: t + i * 0.28, a: 0.01 })); },
    deathSting(d, t) { H.tone({ type: 'sawtooth', f0: 98, f1: 49, dur: 1.8, gain: 0.12, dest: d, t, filter: 'lowpass', ff: 500, a: 0.01 }); H.tone({ type: 'sawtooth', f0: 104, f1: 52, dur: 1.8, gain: 0.08, dest: d, t, filter: 'lowpass', ff: 420, a: 0.01 }); H.nz({ filter: 'lowpass', buf: 'brown', f0: 200, dur: 1.5, gain: 0.2, dest: d, t, a: 0.01 }); H.tone({ f0: 55, f1: 30, dur: 1.4, gain: 0.4, dest: d, t, a: 0.005 }); },
    mapOpen(d, t) { H.nz({ filter: 'highpass', f0: 2500, f1: 6000, dur: 0.28, gain: 0.07, dest: d, t, a: 0.02 }); for (let i = 0; i < 3; i++) H.nz({ f0: 3500, q: 1.5, dur: 0.05, gain: 0.04, dest: d, t: t + 0.12 + i * 0.06, a: 0.004 }); },
    mapClose(d, t) { H.nz({ filter: 'highpass', f0: 5500, f1: 2200, dur: 0.22, gain: 0.06, dest: d, t, a: 0.02 }); H.tone({ f0: 180, f1: 110, dur: 0.07, gain: 0.05, dest: d, t: t + 0.2 }); },
    paper(d, t) { for (let i = 0; i < 3; i++) H.nz({ filter: 'highpass', f0: 3200, dur: 0.07, gain: 0.04, dest: d, t: t + i * 0.06, a: 0.006 }); },
    tick(d, t) { H.tone({ f0: 1700 + rnd(-250, 250), dur: 0.012, gain: 0.012, dest: d, t, a: 0.0006 }); H.nz({ f0: 4000, q: 2, dur: 0.01, gain: 0.01, dest: d, t }); },
  };
  A.ui = function (kind = 'click') {
    if (!ctx) return false; const f = KINDS[kind]; if (!f) return false; const now = typeof performance !== 'undefined' ? performance.now() : 0, gap = kind === 'hover' ? 70 : 25; if (now - (U.last[kind] || -999) < gap && now) return false; U.last[kind] = now;
    return !!H.safe('ui:' + kind, () => { H.mark('ui_' + kind); U.count++; f(D(), H.T0()); return true; });
  };
  A.typeTicks = function (text) {
    if (!ctx) return 0; let n = 0; const s = String(text || '').slice(0, 90), t0 = H.T0() + 0.03, per = clamp(1.6 / Math.max(10, s.length), 0.016, 0.04), d = D();
    H.safe('typeTicks', () => { H.mark('typeTicks'); for (let i = 0; i < s.length; i++) { if (s[i] === ' ') continue; if (X.lowEnd && i % 2) continue; KINDS.tick(d, t0 + i * per); n++; } }); return n;
  };
  X.regCat('ui', 'ui'); X.regCat('typeTicks', 'ui');
  // ---------------------------------------------------------------- heartbeat from the visual layer
  let lastBeat = -9;
  if (typeof window !== 'undefined' && X.hook && !U.hooked) {
    U.hooked = true;
    window.addEventListener('from:heartbeat', ev => { try { const d = (ev && ev.detail) || {}; if (X.t - lastBeat < 0.25 && lastBeat > 0) return; lastBeat = X.t; X.ext.heart = X.t; const gm = g(); if (!gm || gm.state !== 'play') return; const bpm = typeof d.bpm === 'number' ? d.bpm : 90, low = typeof d.low === 'number' ? clamp(d.low, 0, 1) : 0.5; U.beats = (U.beats || 0) + 1; A.heartbeat(clamp(bpm / 75, 0.7, 2.2), low); } catch { /* */ } });
    // DOM sounds: hover and click on the menu controls (the first gesture already started the context)
    const ctl = (el) => el && el.closest && el.closest('button, .btn, [role=button], select, summary, .tab, input[type=checkbox], .sw');
    let lastEl = null; document.addEventListener('pointerover', ev => { const el = ctl(ev.target); if (el && el !== lastEl) { lastEl = el; if (!el.disabled) A.ui('hover'); } else if (!el) lastEl = null; }, true);
    document.addEventListener('click', ev => { const el = ctl(ev.target); if (!el || el.disabled) return; const back = /close|back|cancel|terug/i.test((el.dataset && el.dataset.x) || '') || /\b(back|close)\b/i.test(el.textContent || ''); A.ui(el.matches('.sw, input[type=checkbox]') ? 'toggle' : back ? 'back' : 'click'); }, true);
    document.addEventListener('input', ev => { if (ev.target && ev.target.type === 'range') A.ui('hover'); }, true);
  }
  // heartbeat: A.heartbeat(rate) from the base engine takes one argument; the second (low health 0..1) deepens and loudens it
  const hb0 = A.heartbeat; A.heartbeat = function (rate = 1, low = 0) { hb0.call(this, rate); if (low > 0.55 && ctx) H.safe('hbLow', () => { const d = H.dest({ gain: 0.9 }); H.tone({ f0: 44, f1: 30, dur: 0.22, gain: 0.25 * low, dest: d }); H.nz({ filter: 'lowpass', f0: 160, dur: 0.18, gain: 0.08 * low, dest: d }); }); };
  // ---------------------------------------------------------------- game hooks
  X.hookGame = X.hookGame || [];
  X.hookGame.push((gm) => {
    const wrap = (name, post) => { const f = gm[name]; if (typeof f !== 'function' || f.__a2u) return; const w = function (...a) { const r = f.apply(this, a); try { post.call(this, a, r); } catch { /* */ } return r; }; w.__a2u = true; gm[name] = w; };
    wrap('say', ([kind, text]) => { if (kind === 'system') { if (/^Achievement/i.test(String(text))) A.ui('achievement'); else A.ui('notify'); } else if (kind === 'npc' && gm.talking) A.typeTicks(text); });
    wrap('setObjective', ([t]) => { if (t) A.ui('objective'); });
    wrap('toggleMap', () => { try { A.ui(gm.ui.map.hidden ? 'mapClose' : 'mapOpen'); } catch { /* */ } });
    wrap('toggleJournal', () => A.ui('paper')); wrap('toggleInv', () => A.ui('paper'));
  });
  // ---------------------------------------------------------------- per frame: death sting and dawn chime edges
  let dead = false, cue = null;
  X.parts.push({ name: 'ui', frame() { const gm = g(); if (!gm) return; if (!!gm.dead && !dead) A.ui('deathSting'); dead = !!gm.dead; const c = X.music && X.music.current; if (c !== cue) { if (c === 'victoryDawn') A.ui('dawnChime'); cue = c; } } });
}
