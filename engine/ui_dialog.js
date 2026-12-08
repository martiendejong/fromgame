// Dialogue UI: portrait + typewriter text + choice buttons on top of the existing #dlg element (ids kept for tests), subtitles bar, history log (J).
import { avatarSVG } from './ui_hud.js';
const $ = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function initDialog(g, X) {
  const ui = g.ui, d = ui.dlg, root = X.root;
  d.classList.add('zoomable');
  const portrait = $(`<div class="portrait" aria-hidden="true"></div>`), tw = $(`<div id="dlgtw" aria-live="polite"></div>`), hist = $(`<div class="hist"><button class="btn" type="button" style="padding:2px 10px;font-size:11px">History (J)</button></div>`);
  d.insertBefore(portrait, d.firstChild); d.querySelector('#dlgtxt').after(tw); d.querySelector('#dlgform').after(hist);
  hist.querySelector('button').onclick = () => toggleHistory();
  // ---- typewriter: mirrors #dlgtxt (the game writes there; tests read it) into #dlgtw
  let full = '', pos = 0, timer = 0, raf = 0, last = 0;
  const render = () => { tw.textContent = full.slice(0, pos); if (pos < full.length) { const c = document.createElement('span'); c.className = 'cur'; tw.appendChild(c); } };
  const step = now => { raf = 0; const dt = (now - last) / 1000; last = now; pos = Math.min(full.length, pos + Math.max(1, Math.round(dt * 46))); render(); if (pos < full.length) raf = requestAnimationFrame(step); };
  const sync = () => { const t = d.querySelector('#dlgtxt').textContent || ''; if (t === full) return; full = t; cancelAnimationFrame(raf); raf = 0; if (!full || window.__settings.reducedMotion || t === '...') { pos = full.length; render(); if (t === '...') tw.innerHTML = '<span class="cur"></span>'; return; } pos = 0; last = performance.now(); raf = requestAnimationFrame(step); };
  new MutationObserver(sync).observe(d.querySelector('#dlgtxt'), { childList: true, characterData: true, subtree: true });
  tw.onclick = () => { pos = full.length; cancelAnimationFrame(raf); raf = 0; render(); };

  const origOpen = g.openDialog.bind(g);
  g.openDialog = npc => {
    full = ''; tw.textContent = ''; origOpen(npc);
    portrait.innerHTML = avatarSVG(npc); const nm = d.querySelector('#dlgname'), role = (npc.cast && npc.cast.role) || (npc.id === 'creature' ? 'creature' : '');
    if (role && nm && !nm.querySelector('small')) { const s = document.createElement('small'); s.textContent = role; nm.insertBefore(s, nm.lastChild); }
    sync();
  };

  // ---- history + subtitles
  const H = X.history = [];
  const names = () => ({ narrator: '', system: '', you: g.lang === 'nl' ? 'Jij' : 'You', radio: 'Radio', voice: '???' });
  const speaker = (kind, who) => kind === 'npc' ? ((g.npcs.find(n => n.id === who) || g.extra.find(n => n.id === who) || { name: who === 'creature' ? 'Creature' : null }).name || who || '') : (names()[kind] ?? '');
  const subs = $(`<div id="subs" class="zoomable" aria-live="polite"></div>`); root.appendChild(subs);
  const origSay = g.say.bind(g);
  g.say = (kind, text, who) => {
    origSay(kind, text, who); if (!text || g.capture) return;
    const sp = speaker(kind, who); if (['npc', 'you', 'voice', 'radio', 'narrator'].includes(kind)) { H.push({ t: g.clock ? Math.floor(g.clock.min) : 0, day: g.clock && g.clock.day, kind, who: sp, text: String(text) }); if (H.length > 300) H.shift(); }
    if ((kind === 'npc' || kind === 'voice' || kind === 'radio') && window.__settings.subtitles && !(g.talking && g.talking.id === who)) {
      const s = document.createElement('div'); s.className = 's ' + kind; s.innerHTML = (sp ? `<b>${esc(sp)}</b>` : '') + esc(text); subs.appendChild(s); while (subs.children.length > 2) subs.removeChild(subs.firstChild);
      setTimeout(() => s.remove(), Math.min(9000, 2600 + String(text).length * 55));
    }
  };
  X.resetHistory = () => { H.length = 0; subs.innerHTML = ''; };

  let hv = null;
  function toggleHistory(force) {
    if (hv) { hv.remove(); hv = null; return; }
    if (force === false) return; if (g.state !== 'play') return; document.exitPointerLock?.();
    const fm = t => { const h = Math.floor(t / 60) % 24, m = Math.floor(t % 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
    hv = $(`<div class="modal upx" id="histx"><div class="panel zoomable"><h2>${g.lang === 'nl' ? 'Gespreksgeschiedenis' : 'Conversation history'}</h2><div class="body"></div><div class="btnrow"><button class="btn pri">${g.t('close')}</button></div></div></div>`);
    const body = hv.querySelector('.body'); body.innerHTML = H.length ? H.slice(-80).map(h => `<div class="hl ${h.kind}"><span class="t">${esc(h.day ? 'D' + h.day + ' ' : '')}${fm(h.t)}</span>${h.who ? `<b>${esc(h.who)}</b> ` : ''}${esc(h.text)}</div>`).join('') : `<div class="dim">${g.lang === 'nl' ? 'Nog niets gezegd.' : 'Nothing said yet.'}</div>`;
    hv.querySelector('button').onclick = () => toggleHistory(false); hv.onclick = e => { if (e.target === hv) toggleHistory(false); }; root.appendChild(hv); body.parentNode.scrollTop = 1e6; hv.querySelector('button').focus();
  }
  X.toggleHistory = toggleHistory; X.historyOpen = () => !!hv;
  addEventListener('keydown', e => { if (e.code !== 'KeyJ' || g.state !== 'play' || g.paused) return; const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea') return; e.preventDefault(); toggleHistory(); });
}
