// Gamepad (standard mapping) and touch controls (virtual stick, look pad, buttons). Everything feeds the game through the same
// keydown/keyup events the keyboard uses (so game logic is untouched), plus direct camYaw/camPitch for looking.
const $ = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const press = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
const tap = code => { press(code, true); setTimeout(() => press(code, false), 60); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function initInput(g, X) {
  const S = () => window.__settings, ui = g.ui;
  const look = (dx, dy) => { const s = S().sens; g.camYaw -= dx * s; g.camPitch = clamp(g.camPitch + dy * s * (S().invertY ? -1 : 1), -0.25, 1.1); g.camAuto = 2; };
  const held = new Set(); const hold = (code, on) => { if (on === held.has(code)) return; on ? held.add(code) : held.delete(code); if (on) { g.keys[code] = true; } else g.keys[code] = false; };
  const releaseAll = () => { for (const c of [...held]) hold(c, false); };

  // ---------------------------------------------------------------- touch
  const isTouch = () => S().touch === 'on' || (S().touch === 'auto' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)));
  const tl = $(`<div id="touch" class="upx" hidden><div class="look"></div><div class="stick"><i></i></div></div>`); X.root.appendChild(tl);
  const BTN = [['F', 'KeyF', 'big', 'right:22px;bottom:30px'], ['Hit', 'KeyV', '', 'right:100px;bottom:22px'], ['Jump', 'Space', '', 'right:22px;bottom:110px'], ['Shoot', 'KeyG', '', 'right:100px;bottom:92px'], ['Lamp', 'KeyL', '', 'right:178px;bottom:30px'], ['Sneak', 'KeyC', 'hold', 'right:178px;bottom:100px'], ['Heal', 'KeyB', '', 'right:22px;bottom:186px'], ['Talk', 'ENTER', '', 'right:100px;bottom:162px']];
  for (const [t, code, kind, css] of BTN) { const b = $(`<div class="tb ${kind === 'big' ? 'big' : ''}" style="${css}">${t}</div>`); tl.appendChild(b);
    if (kind === 'hold') { let on = false; b.addEventListener('pointerdown', e => { e.preventDefault(); on = !on; b.classList.toggle('on', on); on ? press(code, true) : press(code, false); }); }
    else b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); if (code === 'ENTER') tap('Enter'); else tap(code); setTimeout(() => b.classList.remove('on'), 140); }); }
  const tm = $(`<div class="tm"></div>`); tl.appendChild(tm);
  for (const [t, fn] of [['Map', () => tap('KeyM')], ['Log', () => tap('Tab')], ['Bag', () => tap('KeyI')], ['Menu', () => X.togglePause()]]) { const b = $(`<div class="tb">${t}</div>`); b.addEventListener('pointerdown', e => { e.preventDefault(); fn(); }); tm.appendChild(b); }
  // stick -> WASD
  const stick = tl.querySelector('.stick'), knob = stick.querySelector('i'); let sid = null, sc = null;
  const setStick = (dx, dy) => { const R = 52, d = Math.hypot(dx, dy), k = d > R ? R / d : 1; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; const nx = dx / R, ny = dy / R; hold('KeyA', nx < -0.35); hold('KeyD', nx > 0.35); hold('KeyW', ny < -0.35); hold('KeyS', ny > 0.35); };
  stick.addEventListener('pointerdown', e => { e.preventDefault(); sid = e.pointerId; stick.setPointerCapture(sid); const r = stick.getBoundingClientRect(); sc = [r.left + r.width / 2, r.top + r.height / 2]; setStick(e.clientX - sc[0], e.clientY - sc[1]); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) setStick(e.clientX - sc[0], e.clientY - sc[1]); });
  const endStick = e => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) hold(c, false); };
  stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
  // look pad
  const lp = tl.querySelector('.look'); let lid = null, lx = 0, ly = 0;
  lp.addEventListener('pointerdown', e => { e.preventDefault(); lid = e.pointerId; lp.setPointerCapture(lid); lx = e.clientX; ly = e.clientY; });
  lp.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; look((e.clientX - lx) * 0.0052, (e.clientY - ly) * 0.0048); lx = e.clientX; ly = e.clientY; });
  const endLook = e => { if (e.pointerId === lid) lid = null; }; lp.addEventListener('pointerup', endLook); lp.addEventListener('pointercancel', endLook);

  // ---------------------------------------------------------------- gamepad
  const prev = {}; let usingPad = false;
  const MAP = { 0: 'KeyF', 1: 'KeyK', 2: 'KeyV', 3: 'Space', 4: 'KeyL', 5: 'KeyG', 7: 'KeyG', 8: 'KeyM', 10: 'Tab', 11: 'KeyI', 12: 'KeyN', 13: 'KeyZ', 14: 'KeyB', 15: 'KeyX' };
  const dz = (v, d = 0.18) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
  function menuNav(pad, edge) {
    // inside a modal / title / pause menu: d-pad or left stick moves the focus, A clicks, B closes
    const top = [...document.querySelectorAll('.modal:not([hidden]), #title:not([hidden])')].pop() || (!ui.jr.hidden && ui.jr) || null; if (!top) return false;
    const btns = [...top.querySelectorAll('button:not([hidden]):not([disabled]), select, input[type=range], input[type=checkbox]')].filter(b => b.offsetParent !== null); if (!btns.length) return true;
    let i = btns.indexOf(document.activeElement); const dy = (edge(12) ? -1 : 0) + (edge(13) ? 1 : 0) + (edge('sUp') ? -1 : 0) + (edge('sDown') ? 1 : 0);
    if (dy) { i = i < 0 ? 0 : (i + dy + btns.length) % btns.length; btns[i].focus(); }
    const a = document.activeElement; if (edge(0) && a && a !== document.body) { if (a.type === 'checkbox') a.click(); else if (a.tagName === 'BUTTON') a.click(); }
    if (a && a.type === 'range') { const dx = (edge(15) || edge('sRight') ? 1 : 0) - (edge(14) || edge('sLeft') ? 1 : 0); if (dx) { a.stepUp(dx * Math.max(1, Math.round((a.max - a.min) / a.step / 20))); a.dispatchEvent(new Event('input', { bubbles: true })); } }
    if (edge(1)) X.closeTop();
    return true;
  }
  X.tickInput = dt => {
    // touch visibility
    const showTouch = isTouch() && (g.state === 'play') && !g.dead && !g.paused && !g.talking; if (tl.hidden === showTouch) tl.hidden = !showTouch; document.body.classList.toggle('touch', isTouch());
    if (!S().gamepad || !navigator.getGamepads) return; const pad = [...navigator.getGamepads()].find(p => p && p.connected); if (!pad) { if (usingPad) { usingPad = false; releaseAll(); } return; }
    const b = i => !!(pad.buttons[i] && pad.buttons[i].pressed), ax = pad.axes, sx = ax[0] || 0, sy = ax[1] || 0;
    const cur = { sUp: sy < -0.6, sDown: sy > 0.6, sLeft: sx < -0.6, sRight: sx > 0.6 }; for (let i = 0; i < 17; i++) cur[i] = b(i);
    const edge = k => cur[k] && !prev[k];
    const anyInput = Object.values(cur).some(Boolean) || Math.abs(sx) > 0.2 || Math.abs(sy) > 0.2; if (anyInput) usingPad = true;
    const menu = g.state !== 'play' || g.paused || X.modalOpen(), overlay = !ui.jr.hidden || !ui.map.hidden || !ui.inv.hidden || !ui.sum.hidden;
    if (menu) { releaseAll(); menuNav(pad, edge); if (g.paused && edge(9)) X.togglePause(); }
    else if (edge(9)) X.togglePause();
    else if (overlay || g.talking) { releaseAll(); if (edge(1)) tap('Escape'); }
    else {
      hold('KeyA', sx < -0.35); hold('KeyD', sx > 0.35); hold('KeyW', sy < -0.35); hold('KeyS', sy > 0.35); hold('KeyC', b(6));
      const rx = dz(ax[2] || 0), ry = dz(ax[3] || 0); if (rx || ry) look(rx * 2.4 * dt, ry * 1.8 * dt);
      for (const k in MAP) if (edge(+k)) tap(MAP[k]);
    }
    for (const k in cur) prev[k] = cur[k];
  };
  addEventListener('blur', releaseAll);
}
