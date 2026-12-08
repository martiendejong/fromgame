// Journal tabs (log / board with relationship graph / notes), map overlay (markers, legend, scale, north), dawn summary card.
import { initials, skinTone } from './ui_hud.js';
const $ = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const rgb = c => Array.isArray(c) ? `rgb(${c.map(v => Math.round(v * 255)).join(',')})` : '#556';
const MTYPES = { pin: ['#ffd27a', 'Pin', 'Markering'], danger: ['#ff6a5a', 'Danger', 'Gevaar'], safe: ['#8fd6a0', 'Safe', 'Veilig'], supply: ['#7fb2d6', 'Supplies', 'Voorraad'] };

export function initJournal(g, X) {
  const ui = g.ui, nl = () => g.lang === 'nl';
  let tab = localStorage.getItem('from.jtab') || 'log', sel = null;
  ui.jr.classList.add('zoomable'); ui.sum.classList.add('zoomable'); ui.map.classList.add('zoomable');

  // ---------------------------------------------------------------- journal
  const origJ = g.toggleJournal.bind(g);
  g.toggleJournal = () => { origJ(); if (!ui.jr.hidden) renderJournal(); };
  function renderJournal() {
    const j = ui.jr, T = nl() ? { log: 'Logboek', board: 'Bord', notes: 'Notities' } : { log: 'Log', board: 'Board', notes: 'Notes' };
    j.innerHTML = `<div class="tabs">${['log', 'board', 'notes'].map(k => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${T[k]}</button>`).join('')}</div><div class="tbody"></div>`;
    j.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; try { localStorage.setItem('from.jtab', tab); } catch { /* */ } renderJournal(); });
    const body = j.querySelector('.tbody');
    if (tab === 'log') {
      const L = g.dir.log.filter(l => l.kind !== 'system').slice(-40).map(l => `<div class="jl ${l.kind}"><b>${l.t}</b> ${esc(l.text)}</div>`).join('');
      body.innerHTML = `<div style="margin-bottom:8px;color:#d8c98a">${g.t('objective')}: ${esc(g.objective || '-')}</div>${L || '<div class="dim">-</div>'}`;
    } else if (tab === 'board') renderBoard(body); else renderNotes(body);
    if (tab !== 'board' && g.play && g.play.journalHtml) { body.insertAdjacentHTML('beforeend', g.play.journalHtml()); g.play.bindJournal(body); }   // achievements, chore, run link (gameplay layer)
    j.scrollTop = tab === 'log' ? 1e6 : 0;
  }
  function renderNotes(body) {
    const S = g.story, since = g.clock.abs - 1440, ev = (S.recent || []).filter(r => r.kind === 'event').slice(-10).map(r => r.text.split(' [')[0].replace(/_/g, ' '));
    const facts = Object.keys(g.flags).filter(k => g.flags[k] && !/^(met_|dawn|markers)/.test(k) && typeof g.flags[k] !== 'object').map(k => k.replace(/_/g, ' '));
    const items = g.items.map(i => i === 'Talisman' && g.carried ? 'Talisman ' + Math.round(g.carried.hp) + '%' : i);
    body.innerHTML = `<div class="sec">${g.t('items')}</div><div class="chips">${items.length ? items.map(i => `<span class="chip">${esc(i)}</span>`).join('') : '<span class="dim">-</span>'}</div>
      <div class="sec">${nl() ? 'Wat gebeurde er' : 'What happened'}</div>${ev.length ? ev.map(e => `<div class="jl">· ${esc(e)}</div>`).join('') : '<div class="dim">-</div>'}
      <div class="sec">${nl() ? 'Wat je weet' : 'What you know'}</div><div class="chips">${facts.length ? facts.slice(0, 40).map(f => `<span class="chip">${esc(f)}</span>`).join('') : '<span class="dim">-</span>'}</div>
      <div class="sec">${nl() ? 'Markeringen' : 'Map markers'}</div><div class="dim">${(g.flags.markers || []).length} · ${nl() ? 'plaats ze op de kaart (M)' : 'place them on the map (M)'}</div>`;
  }
  function renderBoard(body) {
    const S = g.story, all = [...g.npcs.filter(n => n.cast), ...g.extra.filter(e => e.cast && e.name)], seen = new Set(), P = all.filter(n => !seen.has(n.id) && seen.add(n.id)).slice(0, 18);
    body.innerHTML = `<canvas id="board" width="520" height="360"></canvas><div class="legendrow"><span><i style="background:#8fd6a0"></i>${nl() ? 'vertrouwt jou' : 'trusts you'}</span><span><i style="background:#ff8a5c"></i>${nl() ? 'wantrouwt jou' : 'distrusts you'}</span><span><i style="background:#7a8a9a;height:1px"></i>${nl() ? 'onderling' : 'between them'}</span></div><div class="persons" style="margin-top:10px"></div><div class="sel dim" style="margin-top:8px;font-size:13px;min-height:2.6em"></div>`;
    const cv = body.querySelector('#board'), c = cv.getContext('2d'), W = cv.width, H = cv.height, cx0 = W / 2, cy0 = H / 2, R = Math.min(W, H) / 2 - 42, cb = document.documentElement.classList.contains('cb');
    const pos = new Map(P.map((n, i) => { const a = -Math.PI / 2 + i / P.length * Math.PI * 2; return [n.id, { x: cx0 + Math.cos(a) * R * 1.25, y: cy0 + Math.sin(a) * R, n }]; }));
    c.font = '11px Georgia'; c.textAlign = 'center';
    for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) { const r = S.relOf(P[i].id, P[k].id); if (!r) continue; const a = pos.get(P[i].id), b = pos.get(P[k].id); c.strokeStyle = r > 0 ? 'rgba(122,170,200,.55)' : 'rgba(200,120,90,.55)'; c.lineWidth = Math.min(4, 0.8 + Math.abs(r) * 0.6); c.setLineDash(r < 0 ? [5, 4] : []); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    c.setLineDash([]);
    for (const { x, y, n } of pos.values()) { const t = n.trust || 0; c.strokeStyle = t >= 0 ? (cb ? '#56b4e9' : '#8fd6a0') : (cb ? '#e69f00' : '#ff8a5c'); c.setLineDash(t < 0 ? [6, 4] : []); c.lineWidth = 1 + Math.abs(t) * 0.7; c.globalAlpha = n.alive === false ? .3 : .9; c.beginPath(); c.moveTo(cx0, cy0); c.lineTo(x, y); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    const node = (x, y, r, fill, ring, text, label, dead) => { c.globalAlpha = dead ? .4 : 1; c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = ring; c.lineWidth = 2; c.stroke(); c.fillStyle = '#fff'; c.font = 'bold 12px Georgia'; c.textBaseline = 'middle'; c.fillText(text, x, y + 1); c.font = '11px Georgia'; c.fillStyle = '#d8d2c0'; c.textBaseline = 'alphabetic'; c.fillText(label, x, y + r + 13); c.globalAlpha = 1; };
    node(cx0, cy0, 20, '#3a2a22', '#ffb870', nl() ? 'JIJ' : 'YOU', '', false);
    for (const { x, y, n } of pos.values()) node(x, y, 16, rgb((n.cast.look || {}).shirt), n.hostile ? '#ff8a5c' : skinTone((n.cast.look || {}).skin), initials(n.name), n.name.split(' ')[0], n.alive === false);
    const box = body.querySelector('.persons'), info = body.querySelector('.sel');
    const show = n => { sel = n.id; info.textContent = `${n.name} · ${(n.cast.role || '')} · ${n.alive === false ? (nl() ? 'dood' : 'dead') : nl() ? 'vertrouwen' : 'trust'} ${n.trust || 0} · ${nl() ? 'angst' : 'fear'} ${Math.round(n.fear || 0)}${n.hostile ? ' · hostile' : ''}`; };
    for (const n of P) { const e = $(`<div class="person ${n.alive === false ? 'dead' : ''}" style="cursor:pointer"><div class="av" style="background:${rgb((n.cast.look || {}).shirt)};border:2px solid ${skinTone((n.cast.look || {}).skin)}">${esc(initials(n.name))}</div><div><b>${esc(n.name)}</b><br><span class="dim">${esc(n.cast.role || '')}</span></div></div>`); e.onclick = () => show(n); box.appendChild(e); }
    cv.onclick = ev => { const r = cv.getBoundingClientRect(), mx = (ev.clientX - r.left) * W / r.width, my = (ev.clientY - r.top) * H / r.height; for (const p of pos.values()) if (Math.hypot(p.x - mx, p.y - my) < 20) show(p.n); };
    const keep = P.find(n => n.id === sel); if (keep) show(keep);
    if (g.life2) body.insertAdjacentHTML('beforeend', g.life2.bondsHtml());   // round 2: friendships, rivalries, romances, funerals (story.l2)
  }

  // ---------------------------------------------------------------- map overlay
  const map = ui.map, cv = map.querySelector('canvas'); let mtype = 'pin';
  const tools = $(`<div class="mtools"></div>`), legx = $(`<div class="legx"></div>`); map.appendChild(tools); map.appendChild(legx);
  const getM = () => g.flags.markers || (g.flags.markers = []);
  function renderTools() {
    tools.innerHTML = Object.entries(MTYPES).map(([k, v]) => `<button class="btn ${mtype === k ? 'on' : ''}" data-k="${k}"><span style="color:${v[0]}">&#9679;</span> ${nl() ? v[2] : v[1]}</button>`).join('') + `<button class="btn" data-k="clear">${nl() ? 'Wis alles' : 'Clear all'}</button>`;
    tools.querySelectorAll('button').forEach(b => b.onclick = () => { if (b.dataset.k === 'clear') { getM().length = 0; g.drawMap(); } else { mtype = b.dataset.k; renderTools(); } });
    legx.innerHTML = [['#f0d9a0', nl() ? 'veilig huis' : 'safe house'], ['#d0d0c0', nl() ? 'plek' : 'place'], ['#d8a060', nl() ? 'bijzonder punt' : 'point of interest'], ['#ff5a3a', nl() ? 'jij' : 'you'], ['#ffd27a', nl() ? 'doel' : 'goal']].map(([c, t]) => `<span style="--c:${c}">${t}</span>`).join('') + `<span style="color:#8a8f98">${nl() ? 'klik = markering plaatsen, klik erop = weghalen' : 'click = place marker, click it = remove'}</span>`;
  }
  renderTools();
  cv.addEventListener('click', e => {
    if (g.underground) return; const r = cv.getBoundingClientRect(), S = cv.width, k = S / r.width, mx = (e.clientX - r.left) * k, my = (e.clientY - r.top) * k, P = g.player, span = g.mapSpan, M = getM();
    const toX = px => (px - S / 2) / S * span + P.x, toZ = pz => (pz - S / 2) / S * span + P.z; let hit = -1;
    M.forEach((m, i) => { const sx = (m.x - P.x) / span * S + S / 2, sz = (m.z - P.z) / span * S + S / 2; if (Math.hypot(sx - mx, sz - my) < 14) hit = i; });
    if (hit >= 0) M.splice(hit, 1); else { if (M.length >= 40) M.shift(); const n = M.filter(m => m.type === mtype).length + 1; M.push({ type: mtype, x: toX(mx), z: toZ(my), label: (nl() ? MTYPES[mtype][2] : MTYPES[mtype][1]) + ' ' + n }); }
    g.drawMap(); g.say('system', hit >= 0 ? (nl() ? 'Markering verwijderd.' : 'Marker removed.') : (nl() ? 'Markering geplaatst.' : 'Marker placed.'));
  });
  const origDraw = g.drawMap.bind(g);
  g.drawMap = () => {
    origDraw(); if (g.underground) return; const c = cv.getContext('2d'), S = cv.width, P = g.player, span = g.mapSpan, sx = x => (x - P.x) / span * S + S / 2, sz = z => (z - P.z) / span * S + S / 2;
    // vignette (fog at the edge of the sheet)
    const gr = c.createRadialGradient(S / 2, S / 2, S * 0.38, S / 2, S / 2, S * 0.72); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)'); c.fillStyle = gr; c.fillRect(0, 0, S, S);
    // goal ring
    const nt = g.world.places[g.navTarget]; if (nt) { const x = sx(nt.at[0]), z = sz(nt.at[1]); if (x > 0 && z > 0 && x < S && z < S) { c.strokeStyle = '#ffd27a'; c.lineWidth = 2; c.setLineDash([4, 3]); c.beginPath(); c.arc(x, z, 9, 0, 7); c.stroke(); c.setLineDash([]); } }
    // markers
    c.font = '12px Georgia'; c.textAlign = 'center'; for (const m of g.flags.markers || []) { const x = sx(m.x), z = sz(m.z); if (x < 4 || z < 4 || x > S - 4 || z > S - 4) continue; const col = (MTYPES[m.type] || MTYPES.pin)[0]; c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, z); c.bezierCurveTo(x - 9, z - 10, x - 7, z - 22, x, z - 22); c.bezierCurveTo(x + 7, z - 22, x + 9, z - 10, x, z); c.fill(); c.stroke(); c.fillStyle = '#111'; c.beginPath(); c.arc(x, z - 14, 2.6, 0, 7); c.fill(); c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 4; c.fillText(m.label || '', x, z - 27); c.shadowBlur = 0; }
    // north arrow and scale bar
    c.fillStyle = 'rgba(232,226,212,.9)'; c.font = 'bold 13px Georgia'; c.textAlign = 'center'; c.fillText('N', S - 26, 26); c.beginPath(); c.moveTo(S - 26, 31); c.lineTo(S - 32, 46); c.lineTo(S - 20, 46); c.closePath(); c.fill();
    const nice = [50, 100, 200, 500, 1000, 2000, 5000].find(v => v / span * S > 70) || 5000, bw = nice / span * S; c.fillRect(18, S - 24, bw, 3); c.fillRect(18, S - 28, 2, 11); c.fillRect(18 + bw - 2, S - 28, 2, 11); c.font = '12px Georgia'; c.textAlign = 'left'; c.fillText(nice >= 1000 ? nice / 1000 + ' km' : nice + ' m', 18, S - 32);
  };
  const origTM = g.toggleMap.bind(g); g.toggleMap = () => { origTM(); if (!map.hidden) renderTools(); };

  // ---------------------------------------------------------------- dawn summary card
  const origSum = g.showSummary.bind(g);
  g.showSummary = () => {
    origSum(); try { renderSummary(); } catch (e) { console.warn('summary card', e); }
  };
  function renderSummary() {
    const S = g.story, since = g.clock.abs - 780, died = g.npcs.filter(n => !n.alive && n.diedAt > since).map(n => n.name), arr = S.recent.filter(r => r.t > since && r.kind === 'arrival').map(r => r.text), ev = S.recent.filter(r => r.t > since && r.kind === 'event').map(r => r.text.split(' [')[0].replace(/_/g, ' '));
    const wear = S.houses().filter(h => h.talisman && !h.talisman.taken && h.talisman.hp < 70).map(h => ({ n: h.name.en, hp: Math.round(h.talisman.hp) })).sort((a, b) => a.hp - b.hp).slice(0, 4), friends = g.npcs.filter(n => n.alive && n.trust >= 3).map(n => n.name), foes = g.npcs.filter(n => n.alive && n.trust <= -3).map(n => n.name), alive = g.npcs.filter(n => n.alive).length;
    const T = nl() ? { dawn: 'Dageraad', surv: 'Overleefd', lost: 'Verloren', arr: 'Aangekomen', wear: 'Talismans slijten', ev: 'Wat er gebeurde', fr: 'Vertrouwen jou', fo: 'Wantrouwen jou', cont: 'Klik of druk op Esc om verder te gaan.', night: 'Je overleefde de nacht.', alive: 'Levend' } : { dawn: 'Dawn', surv: 'Survived', lost: 'Lost', arr: 'Arrived', wear: 'Weakening talismans', ev: 'What happened', fr: 'Trust you', fo: 'Distrust you', cont: 'Click or press Esc to continue.', night: 'You survived the night.', alive: 'Alive' };
    const hh = Math.floor(g.clock.min / 60), mm = Math.floor(g.clock.min % 60), chip = (a, c) => a.map(x => `<span class="chip ${c}">${esc(x)}</span>`).join('');
    ui.sum.innerHTML = `<div class="dawn"><small>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</small><h3>${T.dawn} · ${nl() ? 'dag' : 'day'} ${g.clock.day}</h3><svg viewBox="0 0 560 70" preserveAspectRatio="none"><circle cx="420" cy="34" r="22" fill="#ffe2a8" opacity=".9"/><path d="M0 70V42q60-26 130-8t150-6q80-10 150 6t130-10V70z" fill="#1a2430"/><path d="M0 70V54q90-16 190-4t180-4q100-6 190 8V70z" fill="#0e151c"/></svg></div>
      <div class="sbody"><div style="color:var(--dim);margin-bottom:10px;font-size:13px">Dawn of day ${g.clock.day}. ${T.night}</div><div class="sgrid"><div class="stat good"><b>${alive}</b><span>${T.alive}</span></div><div class="stat ${died.length ? 'bad' : ''}"><b>${died.length}</b><span>${T.lost}</span></div><div class="stat"><b>${arr.length}</b><span>${T.arr}</span></div></div>
      ${died.length ? `<div class="sec">${T.lost}</div><div class="chips">${chip(died, 'bad')}</div>` : ''}${arr.length ? `<div class="sec">${T.arr}</div><div class="chips">${chip(arr, '')}</div>` : ''}
      ${wear.length ? `<div class="sec">${T.wear}</div>${wear.map(w => `<div class="tbar"><span>${esc(w.n)}</span><div class="bar tal"><i style="width:${w.hp}%"></i></div><b>${w.hp}%</b></div>`).join('')}` : ''}
      ${ev.length ? `<div class="sec">${T.ev}</div><div class="dim" style="font-size:13px">${esc(ev.slice(0, 5).join(' / '))}</div>` : ''}
      ${friends.length ? `<div class="sec">${T.fr}</div><div class="chips">${chip(friends, 'good')}</div>` : ''}${foes.length ? `<div class="sec">${T.fo}</div><div class="chips">${chip(foes, 'bad')}</div>` : ''}
      <div class="dim" style="margin-top:12px;font-size:12px">${T.cont}</div></div>`;
  }
  X.renderJournal = renderJournal;
}
