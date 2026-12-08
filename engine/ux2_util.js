// Round 2 UX layer: shared helpers (DOM, escaping, language, panels that pause the game, per-frame tick list).
export const $ = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const isNl = g => g.lang === 'nl';
export const Lf = g => (en, nl) => g.lang === 'nl' ? nl : en;
export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};
export const typing = e => { const t = e && e.target; const n = t && t.tagName; return n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || !!(t && t.isContentEditable); };

// readable name of a KeyboardEvent.code
export function keyName(code) {
  if (!code) return '?';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  const m = { Space: 'Space', Tab: 'Tab', Enter: 'Enter', Escape: 'Esc', Backquote: '`', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backspace: 'Bksp', CapsLock: 'Caps' };
  return m[code] || code.replace(/^Numpad/, 'Num ');
}

// A modal panel that pauses the game while it is open (and restores the previous pause state on close). One instance per id; the same hotkey toggles it.
const open = new Map();
export function togglePanel(g, X, id, { title, render, after, pause = true, cls = '' }) {
  if (open.has(id)) { open.get(id).close(); return null; }
  if (g.dead) return null;
  const m = X.modal(`<h2></h2><div class="ux2body"></div><div class="btnrow"><button class="btn pri" data-x="close"></button></div>`, 'ux2p ' + cls);
  m.id = 'ux2-' + id; const panel = m.querySelector('.panel'), body = m.querySelector('.ux2body');
  const pausedBefore = g.paused, willPause = pause && g.state === 'play' && !pausedBefore;
  if (willPause) { g.paused = true; for (const k in g.keys) g.keys[k] = false; }
  document.exitPointerLock?.();
  m.ux2 = { id, render: () => { panel.querySelector('h2').textContent = typeof title === 'function' ? title() : title; body.innerHTML = render(); panel.querySelector('[data-x=close]').textContent = g.lang === 'nl' ? 'Sluiten' : 'Close'; after && after(body, m); } };
  m.close = () => { if (!m.isConnected && !open.has(id)) return; m.remove(); open.delete(id); if (willPause && !(X.isPaused && X.isPaused()) && !X.onbOpen) g.paused = false; try { g.canvas.focus(); } catch { /* */ } };
  m.ux2.realClose = m.close; panel.querySelector('[data-x=close]').onclick = () => m.close();
  open.set(id, m); m.ux2.render(); setTimeout(() => (body.querySelector('input,button') || panel.querySelector('button'))?.focus({ preventScroll: true }), 30);
  return m;
}
export const openPanels = () => open;
export const isPanelOpen = id => open.has(id);
// re-render the open panels when the language (or any setting) changes
window.addEventListener('from:settings', () => { for (const m of open.values()) { try { m.ux2.render(); } catch (e) { console.warn('ux2 render', e); } } });
