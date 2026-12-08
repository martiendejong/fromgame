// Title screen, pause menu, save slots, difficulty presets, controls/credits panels, loading overlay, first-run onboarding.
import { settingsPanel, applySettings, saveSettings } from './ui_settings.js';
import { pickTip } from './ui_tips.js';
const $ = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const VERSION = '1.0.0';
const SLOTS = 'from.slots', ONB = 'from.onboarded';
const DIFFS = {
  relaxed: { en: ['Relaxed', 'Less damage taken (50%), you heal faster. For the story and the mystery.'], nl: ['Ontspannen', 'Minder schade (50%), sneller herstel. Voor het verhaal en het mysterie.'] },
  normal: { en: ['Normal', 'The intended experience.'], nl: ['Normaal', 'De bedoelde ervaring.'] },
  hard: { en: ['Hard', 'You take 40% more damage. Mistakes are punished.'], nl: ['Zwaar', 'Je krijgt 40% meer schade. Fouten worden afgestraft.'] },
  permadeath: { en: ['Permadeath', 'Harder, and the save is erased when you die. One life.'], nl: ['Eén leven', 'Zwaarder, en je save wordt gewist als je sterft. Eén leven.'] },
};
const KEYS = [['W A S D', 'Move / drive', 'Lopen / rijden'], ['Mouse', 'Look (click the game first)', 'Kijken (klik eerst op het spel)'], ['F', 'Use · take · talk', 'Gebruiken · pakken · praten'], ['Hold R', 'Strengthen a talisman', 'Talisman versterken'], ['X', 'Put a talisman down', 'Talisman neerzetten'],
  ['Z', 'Sleep (indoors, at night)', 'Slapen (binnen, in het donker)'], ['L', 'Torch', 'Zaklamp'], ['Click / V', 'Attack · K kick', 'Aanvallen · K schoppen'], ['1 2 3 · G', 'Weapons · shoot', 'Wapens · schieten'], ['B', 'Bandages', 'Verband'], ['Y / H', 'Shout', 'Roepen'], ['Enter', 'Type what you do', 'Typ wat je doet'], ['Tab · M · I · J', 'Journal · map · bag · history', 'Dagboek · kaart · rugzak · gesprekken'], ['Esc', 'Back / pause', 'Terug / pauze']];

export function initMenus(g, X) {
  const ui = g.ui, root = X.root, S = () => window.__settings, nl = () => g.lang === 'nl', L = (en, n) => nl() ? n : en;
  const AUTO = new URLSearchParams(location.search).has('auto');

  // ---------------------------------------------------------------- modal helpers
  X.modal = (html, cls = '') => { const el = $(`<div class="modal upx"><div class="panel zoomable ${cls}">${html}</div></div>`); root.appendChild(el); return el; };
  X.modalOpen = () => !!root.querySelector('.modal:not([hidden])') || !!X.onbOpen;
  X.closeTop = () => { const m = [...root.querySelectorAll('.modal')].pop(); if (!m) return false; if (m.close) m.close(); else if (m.id === 'histx') X.toggleHistory(false); else m.remove(); return true; };
  addEventListener('keydown', e => { if (e.code === 'Escape' && (g.state !== 'play' || g.paused) && X.closeTop()) { e.preventDefault(); e.stopPropagation(); } }, true);

  // ---------------------------------------------------------------- title screen
  const T = ui.title;
  T.innerHTML = `<div class="mist"></div><div class="grain"></div><div class="tw"><h1>FROM</h1><div class="tag"></div><p id="sub"></p><p id="ctl"></p>
    <div class="tmenu"><button class="m" id="bcont" hidden></button><button class="m" id="bstart"></button><button class="m" id="bload"></button><button class="m" id="bset"></button><button class="m" id="bctl"></button><button class="m" id="blang">NL / EN</button></div></div>
    <div class="foot"><span id="ver"></span><span><button id="bcred"></button></span></div>`;
  const refresh = () => {
    T.querySelector('.tag').textContent = L('Stay inside before dark', 'Blijf binnen voor het donker'); T.querySelector('#bload').textContent = L('Load game', 'Laden'); T.querySelector('#bset').textContent = L('Settings', 'Instellingen'); T.querySelector('#bctl').textContent = L('Controls', 'Besturing');
    T.querySelector('#blang').textContent = nl() ? 'Taal: Nederlands' : 'Language: English'; T.querySelector('#bcred').textContent = L('Credits', 'Credits'); T.querySelector('#ver').textContent = `v${VERSION} · ${L('unofficial fan project, not affiliated with the series', 'onofficieel fanproject, niet verbonden aan de serie')}`;
    T.querySelector('#bload').hidden = !anySave(); S().lang = g.lang; saveSettings();
  };
  const origRT = ui.refreshText; ui.refreshText = () => { origRT(); refresh(); };
  const origSetup = g.setupTitle.bind(g);
  g.setupTitle = () => { origSetup(); T.querySelector('#bstart').onclick = () => difficultyPicker(); T.querySelector('#bload').onclick = () => slotsPanel('load'); T.querySelector('#bset').onclick = () => openSettings(); T.querySelector('#bctl').onclick = () => controlsPanel(); T.querySelector('#bcred').onclick = () => creditsPanel(); refresh(); setTimeout(() => (T.querySelector('#bcont').hidden ? T.querySelector('#bstart') : T.querySelector('#bcont')).focus(), 50); };
  T.addEventListener('keydown', e => { if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return; const b = [...T.querySelectorAll('.m:not([hidden])')], i = b.indexOf(document.activeElement); b[(i + (e.code === 'ArrowDown' ? 1 : b.length - 1)) % b.length].focus(); e.preventDefault(); });
  // slow orbit over the town at dusk (the game renders the 3D scene behind the title)
  const origTC = g.titleCam.bind(g);
  g.titleCam = dt => { origTC(dt); const rm = S().reducedMotion, a = rm ? 0.6 : g.time * 0.045 + 0.6, r = 78 + (rm ? 0 : Math.sin(g.time * 0.03) * 12); g.camera.position.set(Math.cos(a) * r, 21 + (rm ? 0 : Math.sin(g.time * 0.07) * 3), Math.sin(a) * r - 10); g.camera.lookAt(0, 7, -20); };

  // ---------------------------------------------------------------- loading overlay (also used while a game starts)
  function withLoading(fn) {
    const o = $(`<div id="boot" style="z-index:60"><h1>FROM</h1><div class="st">${L('Entering the town', 'Het dorp in')}</div><div class="bar"><i style="width:30%"></i></div><div class="tip">${esc(pickTip(g.lang))}</div></div>`); document.body.appendChild(o);
    requestAnimationFrame(() => requestAnimationFrame(() => { o.querySelector('i').style.width = '70%'; setTimeout(() => { try { fn(); } finally { o.querySelector('i').style.width = '100%'; setTimeout(() => { o.classList.add('gone'); setTimeout(() => o.remove(), 900); }, S().reducedMotion ? 50 : 900); } }, 40); }));
  }
  const origBegin = g.begin.bind(g);
  g.begin = () => { origBegin(); applySettings(g); if (!AUTO && !localStorage.getItem(ONB)) setTimeout(onboarding, 400); };

  // ---------------------------------------------------------------- difficulty picker (new game)
  function difficultyPicker() {
    const m = X.modal(`<h2>${L('New game', 'Nieuw spel')}</h2><div class="diffs"></div><p class="dim" style="font-size:13px">${L('An existing autosave stays until you save over it.', 'Een bestaande autosave blijft staan tot je eroverheen opslaat.')}</p><div class="btnrow"><button class="btn" data-x="c">${L('Cancel', 'Annuleren')}</button><button class="btn pri" data-x="go">${L('Start', 'Start')}</button></div>`), box = m.querySelector('.diffs'); let pick = S().difficulty;
    const draw = () => { box.innerHTML = Object.entries(DIFFS).map(([k, v]) => `<button class="diff ${k === pick ? 'on' : ''}" data-k="${k}"><b>${v[nl() ? 'nl' : 'en'][0]}</b><span>${v[nl() ? 'nl' : 'en'][1]}</span></button>`).join(''); box.querySelectorAll('.diff').forEach(b => b.onclick = () => { pick = b.dataset.k; draw(); box.querySelector('.on').focus(); }); };
    draw(); m.close = () => m.remove(); m.querySelector('[data-x=c]').onclick = () => m.remove();
    m.querySelector('[data-x=go]').onclick = () => { S().difficulty = pick; saveSettings(); m.remove(); withLoading(() => { g.flags.difficulty = pick; g.newGame(); g.flags.difficulty = pick; }); };
    setTimeout(() => m.querySelector('.diff.on').focus(), 30);
  }
  // keep the difficulty in the save, restore it on continue
  const origSave = g.save.bind(g); g.save = () => { g.flags.difficulty = S().difficulty; origSave(); };
  const origCont = g.continueGame.bind(g); g.continueGame = () => { origCont(); if (g.flags && DIFFS[g.flags.difficulty]) { S().difficulty = g.flags.difficulty; saveSettings(); } };
  const origDie = g.die.bind(g);
  g.die = (why, killer) => { const was = g.dead; origDie(why, killer); if (!was && S().difficulty === 'permadeath') { try { localStorage.removeItem('from.save'); const sl = readSlots(); for (const k in sl) if (sl[k].meta.diff === 'permadeath') delete sl[k]; localStorage.setItem(SLOTS, JSON.stringify(sl)); } catch { /* */ } g.saved = null; setTimeout(() => { const b = ui.death.querySelector('button'); if (b) b.textContent = L('New game', 'Nieuw spel'); }, 0); } };
  const origRetryText = ui.refreshText; void origRetryText;

  // ---------------------------------------------------------------- save slots
  function readSlots() { try { return JSON.parse(localStorage.getItem(SLOTS) || '{}') || {}; } catch { return {}; } }
  function anySave() { return !!(g.saved || Object.keys(readSlots()).length || (() => { try { return localStorage.getItem('from.save'); } catch { return null; } })()); }
  const metaOf = (s, diff) => ({ day: s.day, ts: Date.now(), diff, people: (s.npcs || []).filter(n => n.alive).length });
  function slotsPanel(mode) {
    const playing = g.state === 'play', m = X.modal(`<h2>${mode === 'save' ? L('Save game', 'Opslaan') : L('Load game', 'Laden')}</h2><div class="slots"></div><p class="dim" style="font-size:12px">${L('A saved game resumes on the morning of the saved day, with your people, items and story intact.', 'Een opgeslagen spel gaat verder op de ochtend van die dag, met je mensen, spullen en verhaal.')}</p><div class="btnrow"><button class="btn pri" data-x="c">${L('Back', 'Terug')}</button></div>`), box = m.querySelector('.slots');
    const draw = () => { const sl = readSlots(); let auto = null; try { auto = JSON.parse(localStorage.getItem('from.save') || 'null'); } catch { /* */ }
      const rows = [{ id: 0, name: L('Autosave (dawn)', 'Autosave (dageraad)'), s: auto ? { meta: { ...metaOf(auto, (auto.flags || {}).difficulty || 'normal'), ts: 0 }, data: auto } : null }, ...[1, 2, 3].map(i => ({ id: i, name: L('Slot ', 'Slot ') + i, s: sl[i] }))];
      box.innerHTML = ''; for (const r of rows) { const e = $(`<div class="slot"><div class="nfo"><b>${esc(r.name)}</b><small>${r.s ? `${L('Day', 'Dag')} ${r.s.meta.day} · ${DIFFS[r.s.meta.diff] ? DIFFS[r.s.meta.diff][nl() ? 'nl' : 'en'][0] : ''} · ${r.s.meta.people} ${L('alive', 'levend')}${r.s.meta.ts ? ' · ' + new Date(r.s.meta.ts).toLocaleString() : ''}` : L('Empty', 'Leeg')}</small></div></div>`);
        const mk = (label, fn, dis) => { const b = $(`<button class="btn" ${dis ? 'disabled' : ''}>${label}</button>`); b.onclick = fn; e.appendChild(b); };
        if (mode === 'save' && r.id > 0) mk(L('Save here', 'Hier opslaan'), () => { g.save(); const sl2 = readSlots(); sl2[r.id] = { meta: metaOf(g.saved, S().difficulty), data: g.saved }; try { localStorage.setItem(SLOTS, JSON.stringify(sl2)); } catch { /* */ } g.say('system', L('Game saved.', 'Spel opgeslagen.')); draw(); }, !playing);
        if (mode === 'load') mk(L('Load', 'Laden'), () => { m.remove(); X.closeAll(); g.saved = JSON.parse(JSON.stringify(r.s.data)); withLoading(() => { g.paused = false; g.continueGame(); }); }, !r.s);
        if (r.id > 0 && r.s) mk(L('Delete', 'Wissen'), () => { const sl2 = readSlots(); delete sl2[r.id]; localStorage.setItem(SLOTS, JSON.stringify(sl2)); draw(); });
        box.appendChild(e); } };
    draw(); m.close = () => { m.remove(); refresh(); }; m.querySelector('[data-x=c]').onclick = () => m.close(); setTimeout(() => m.querySelector('button')?.focus(), 30);
  }
  X.closeAll = () => root.querySelectorAll('.modal').forEach(m => m.remove());

  // ---------------------------------------------------------------- settings / controls / credits
  function openSettings() { const p = settingsPanel(g, () => { refresh(); }); root.appendChild(p); return p; }
  function controlsPanel() {
    const m = X.modal(`<h2>${L('Controls', 'Besturing')}</h2><div class="ctrlgrid">${KEYS.map(k => `<span>${k[0].split(' ').map(x => x === '·' || x === '/' ? x : `<kbd class="k">${esc(x)}</kbd>`).join(' ')}</span><span>${nl() ? k[2] : k[1]}</span>`).join('')}</div>
      <h3>${L('Gamepad', 'Gamepad')}</h3><div class="dim" style="font-size:13px;line-height:1.6">${L('Left stick move · right stick look · A use · B kick · X attack · Y jump · RT/RB shoot · LT sneak · LB torch · D-pad: N navigate, Z sleep, B bandages, X talisman · Select map · L3 journal · R3 bag · Start pause. In menus: D-pad / left stick to move, A to choose, B to go back.', 'Linkerstick lopen · rechterstick kijken · A gebruiken · B schoppen · X aanvallen · Y springen · RT/RB schieten · LT sluipen · LB zaklamp · D-pad: N navigeren, Z slapen, B verband, X talisman · Select kaart · L3 dagboek · R3 rugzak · Start pauze. In menu\'s: D-pad / linkerstick bewegen, A kiezen, B terug.')}</div>
      <h3>${L('Touch', 'Touch')}</h3><div class="dim" style="font-size:13px">${L('Left pad moves, drag the right side of the screen to look, buttons on the right act.', 'Linker pad loopt, sleep rechts op het scherm om te kijken, knoppen rechts doen iets.')}</div><div class="btnrow"><button class="btn pri" data-x="c">${L('Back', 'Terug')}</button></div>`);
    m.querySelector('[data-x=c]').onclick = () => m.remove(); m.querySelector('button').focus();
  }
  function creditsPanel() {
    const m = X.modal(`<h2>Credits</h2><div style="font-size:14px;line-height:1.6"><p>FROM (3D) · ${L('an unofficial, non-commercial fan project. Not affiliated with, endorsed by or connected to the makers or distributors of the series. No assets from the series.', 'een onofficieel, niet-commercieel fanproject. Niet verbonden aan de makers of distributeurs van de serie. Geen materiaal uit de serie.')}</p>
      <p>Three.js (MIT) · Kenney (Car Kit, Blocky Characters, Nature Kit, CC0) · Quaternius (Universal Base Characters, Universal Animation Library, CC0) · Poly Haven (textures and HDRIs, CC0).</p><p class="dim">v${VERSION}</p></div><div class="btnrow"><button class="btn pri">${L('Back', 'Terug')}</button></div>`);
    m.querySelector('button').onclick = () => m.remove(); m.querySelector('button').focus();
  }

  // ---------------------------------------------------------------- pause menu
  let pauseEl = null;
  X.isPaused = () => !!pauseEl;
  X.togglePause = () => { if (pauseEl) { pauseEl.close(); return; } if (g.state !== 'play' || g.dead) return; openPause(); };
  function openPause() {
    document.exitPointerLock?.(); g.paused = true; for (const k in g.keys) g.keys[k] = false;
    const m = pauseEl = X.modal(`<h2>${L('Paused', 'Gepauzeerd')}</h2><div class="pmenu"><button class="btn pri" data-a="resume">${L('Resume', 'Verder')}</button><button class="btn" data-a="save">${L('Save game', 'Opslaan')}</button><button class="btn" data-a="load">${L('Load game', 'Laden')}</button><button class="btn" data-a="set">${L('Settings', 'Instellingen')}</button><button class="btn" data-a="ctl">${L('Controls', 'Besturing')}</button><button class="btn" data-a="quit">${L('Quit to title', 'Naar titel')}</button></div><p class="dim" style="font-size:12px;margin:12px 0 0">${L('Difficulty', 'Moeilijkheid')}: ${DIFFS[S().difficulty][nl() ? 'nl' : 'en'][0]} · ${L('Day', 'Dag')} ${g.clock.day}</p>`, 'pmenu-panel');
    m.id = 'pausex'; m.querySelector('.panel').style.width = 'min(360px,94vw)';
    m.close = () => { m.remove(); pauseEl = null; g.paused = false; for (const k in g.keys) g.keys[k] = false; g.canvas.focus(); };
    m.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'resume') m.close(); else if (a === 'save') slotsPanel('save'); else if (a === 'load') slotsPanel('load'); else if (a === 'set') openSettings(); else if (a === 'ctl') controlsPanel(); else if (a === 'quit') confirmQuit(); });
    setTimeout(() => m.querySelector('button').focus(), 30);
  }
  function confirmQuit() {
    const m = X.modal(`<h2>${L('Quit to title?', 'Naar de titel?')}</h2><p>${L('Progress since the last dawn autosave or slot save is lost.', 'Voortgang sinds de laatste autosave of slot gaat verloren.')}</p><div class="btnrow"><button class="btn" data-x="c">${L('Cancel', 'Annuleren')}</button><button class="btn pri" data-x="q">${L('Quit', 'Stoppen')}</button></div>`);
    m.querySelector('[data-x=c]').onclick = () => m.remove(); m.querySelector('[data-x=q]').onclick = () => { location.href = location.pathname; }; m.querySelector('[data-x=c]').focus();
  }
  const origEsc = g.escape.bind(g);
  g.escape = () => {
    if (X.closeTop()) return;
    const a = document.activeElement, busy = g.talking || !ui.jr.hidden || !ui.map.hidden || !ui.inv.hidden || !ui.sum.hidden || g.shoutMode || (a && (a.tagName === 'INPUT' || a.tagName === 'BUTTON'));
    origEsc(); if (!busy && g.state === 'play' && !g.dead && !g.paused) openPause();
  };
  // losing the pointer lock with nothing else open is how a browser shows "Esc": treat it as pause
  let hadLock = false; document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === g.canvas) { hadLock = true; return; } if (!hadLock) return; hadLock = false; setTimeout(() => { const a = document.activeElement; if (g.state === 'play' && !g.dead && !g.paused && !g.talking && ui.jr.hidden && ui.map.hidden && ui.inv.hidden && ui.sum.hidden && !X.modalOpen() && !(a && a.tagName === 'INPUT')) openPause(); }, 80); });
  const origUpdate = g.update.bind(g); g.update = dt => { if (g.paused && g.state === 'play') return; origUpdate(Math.max(0, dt)); };   // first rAF timestamp can precede performance.now(): a negative dt froze the HUD refresh (updateHud._h)

  // ---------------------------------------------------------------- first-run onboarding
  function onboarding() {
    if (g.state !== 'play' || X.onbOpen) return; const m = X.modal(`<h2>${L('Welcome to the town', 'Welkom in het dorp')}</h2><div class="rule">${L('One rule: <b>stay inside before dark.</b> Sunset is the clock. Find a house with a talisman and close the door.', 'Eén regel: <b>blijf binnen voor het donker.</b> Zonsondergang is de klok. Zoek een huis met een talisman en sluit de deur.')}</div>
      <div class="ctrlgrid">${[['W A S D', 'Move', 'Lopen'], ['Mouse', 'Look (click the game)', 'Kijken (klik op het spel)'], ['F', 'Use · take · talk', 'Gebruiken · pakken · praten'], ['M · Tab', 'Map · journal', 'Kaart · dagboek'], ['Esc', 'Pause', 'Pauze']].map(k => `<span>${k[0].split(' ').map(x => x === '·' ? x : `<kbd class="k">${esc(x)}</kbd>`).join(' ')}</span><span>${nl() ? k[2] : k[1]}</span>`).join('')}</div>
      <div class="btnrow"><button class="btn pri">${L('Got it', 'Begrepen')}</button></div>`);
    m.id = 'onb'; X.onbOpen = true; g.paused = true; document.exitPointerLock?.();
    m.close = () => { m.remove(); X.onbOpen = false; g.paused = false; try { localStorage.setItem(ONB, '1'); } catch { /* */ } g.canvas.focus(); };
    m.querySelector('button').onclick = m.close; m.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Escape') { e.stopPropagation(); m.close(); } }); m.querySelector('button').focus();
  }
  X.showOnboarding = onboarding; X.readSlots = readSlots; X.slotsPanel = slotsPanel; X.openSettings = openSettings; X.controlsPanel = controlsPanel; X.creditsPanel = creditsPanel; X.difficultyPicker = difficultyPicker; X.openPause = openPause; X.refreshTitle = refresh;
}
