// Systems II: the small UI pieces: need/stamina bars (in the polished HUD when present), the 6-slot hotbar, the timed-action progress bar
// (searching, cooking, working, climbing), the photo flash and a status line. Pure DOM, nothing here changes game state except cancelling a progress bar.
import { ITEMS, RARITY, rarityOf, isPhone } from './sys2_data.js';
const el = (tag, css, parent) => { const d = document.createElement(tag); if (css) d.style.cssText = css; if (parent) parent.appendChild(d); return d; };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export class UI {
  constructor(S) {
    this.S = S; this.job = null; this.acc = 0; const root = document.getElementById('ui'); this.root = root; if (!root) return;
    this.hotEl = el('div', 'position:absolute;left:50%;bottom:58px;transform:translateX(-50%);display:flex;gap:4px;z-index:20;pointer-events:none;font:11px Georgia,serif;color:#eee', root); this.hotEl.id = 's2hotbar';
    this.barEl = el('div', 'position:absolute;left:50%;top:62%;transform:translateX(-50%);width:260px;z-index:30;display:none;font:13px Georgia,serif;color:#eee;text-align:center;text-shadow:0 1px 2px #000;pointer-events:none', root); this.barEl.id = 's2bar';
    this.barEl.innerHTML = '<div class="l"></div><div style="height:8px;background:#222;border:1px solid #888;margin-top:3px"><i style="display:block;height:8px;width:0;background:#e6b650"></i></div>';
    this.flashEl = el('div', 'position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:60', root); this.flashEl.id = 's2flash';
    this.statEl = el('div', 'position:absolute;left:12px;bottom:128px;font:12px Georgia,serif;color:#f0a090;text-shadow:0 1px 2px #000;pointer-events:none;z-index:20', root); this.statEl.id = 's2status';
    this.radioEl = el('div', 'position:absolute;right:12px;bottom:120px;font:12px Georgia,serif;color:#9fd0ff;text-shadow:0 1px 2px #000;pointer-events:none;z-index:20', root);
    this.rows = {}; this.mountBars();
  }
  mountBars() {
    const host = document.querySelector('#hudx .tl .objx') || null, mk = (id, name, color) => {
      const row = document.createElement('div'); row.className = 'brow s2row'; row.dataset.s2 = id; row.innerHTML = `<span class="n">${name}</span><div class="bar"><i style="background:${color};width:100%"></i></div><span class="x"></span>`;
      if (host) host.parentNode.insertBefore(row, host); else { row.style.cssText = 'position:absolute;left:12px;top:' + (170 + Object.keys(this.rows).length * 18) + 'px;display:flex;gap:6px;align-items:center;font:11px Georgia,serif;color:#ddd;width:170px'; row.querySelector('.bar').style.cssText = 'flex:1;height:6px;background:#222'; this.root.appendChild(row); }
      this.rows[id] = { i: row.querySelector('i'), x: row.querySelector('.x'), row };
    };
    mk('food', 'Food', '#c9a45a'); mk('water', 'Water', '#5aa8d8'); mk('stam', 'Stamina', '#8fd6a0');
  }
  setRow(id, v, txt) { const r = this.rows[id]; if (!r) return; r.i.style.width = Math.max(0, Math.min(100, v)) + '%'; if (r.x) r.x.textContent = txt ?? Math.round(v); }
  // timed action: S.bar(label, seconds, onDone, { at: entity })
  startJob(label, dur, fn, opts = {}) {
    const S = this.S, g = S.g; if (this.job) { S.say('You are busy.'); return false; } const P = g.player; this.job = { label, dur: Math.max(0.3, dur), t: 0, fn, x0: P.x, z0: P.z, hurt0: g.hurtAt || 0 };
    if (this.barEl) { this.barEl.style.display = 'block'; this.barEl.firstChild.textContent = label + '...'; } return true;
  }
  cancelJob(why) { if (!this.job) return; this.job = null; if (this.barEl) this.barEl.style.display = 'none'; if (why) this.S.say(why); }
  update(dt) {
    const S = this.S, g = S.g, j = this.job;
    if (j) { const P = g.player; j.t += dt; if (Math.hypot(P.x - j.x0, P.z - j.z0) > 1.4 || g.hurtT > 0.3 || g.dead || g.talking || g.inCar) this.cancelJob('You stop what you were doing.'); else if (j.t >= j.dur) { this.job = null; this.barEl.style.display = 'none'; try { j.fn(); } catch (e) { S.fail('job', e); } } else this.barEl.querySelector('i').style.width = (j.t / j.dur * 100) + '%'; }
    this.acc += dt; if (this.acc < 0.2) return; this.acc = 0; const b = S.body, on = b.needsOn();
    for (const id of ['food', 'water']) if (this.rows[id]) this.rows[id].row.style.display = on ? '' : 'none';
    this.setRow('food', b.hunger, Math.round(b.hunger)); this.setRow('water', b.thirst, Math.round(b.thirst)); this.setRow('stam', b.stamina, b.exhausted ? 'winded' : Math.round(b.stamina));
    const st = b.summary(); this.statEl.textContent = st.length ? st.join(' · ') : ''; const h = S.fire.held; this.radioEl.textContent = (S.media.on ? `Radio ${S.media.ch + 1}` : '') + (h && h.on ? `${S.media.on ? ' · ' : ''}${h.kind} ${Math.round(h.fuel)}m` : '');
    this.hotbar();
  }
  hotbar() {
    const S = this.S, it = S.items; if (!this.hotEl) return; const hot = it.hot; this.hotEl.innerHTML = ''; this.hotEl.style.display = hot.length && S.g.state === 'play' ? 'flex' : 'none';
    hot.forEach((n, i) => { const d = el('div', `min-width:54px;max-width:84px;padding:3px 5px;text-align:center;background:rgba(10,10,12,.8);border:1px solid ${i === it.sel ? '#ffd98a' : '#555'};border-radius:5px;${i === it.sel ? 'box-shadow:0 0 8px #ffb74a;' : ''}`, this.hotEl); const c = S.count(n), dur = ITEMS[n] && ITEMS[n].dur !== undefined ? ` ${Math.round(it.durOf(n))}%` : ''; d.innerHTML = `<div style="color:${RARITY[rarityOf(n)].color};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(isPhone(n) ? 'Phone' : n)}</div><div style="color:#aaa">${c > 1 ? 'x' + c : ''}${dur}</div>`; });
  }
  modal(html, onClose) {
    const m = el('div', 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:80;display:flex;align-items:center;justify-content:center;pointer-events:auto', this.root); const box = el('div', 'background:#14141a;border:1px solid #777;border-radius:8px;padding:14px;width:min(560px,94vw);max-height:86vh;overflow:auto;color:#eee;font:14px Georgia,serif', m); box.innerHTML = html;
    m.close = () => { m.remove(); if (onClose) onClose(); }; m.addEventListener('mousedown', e => { if (e.target === m) m.close(); }); document.exitPointerLock?.(); this.modalEl = m; return m;
  }
}
