// First-time and returning flows: Continue shows a save summary (day, place, health, people alive), a 'What is new' card per version
// (data: engine/changelog.json, generated from docs/CHANGELOG_GAME.md by tools/build_changelog.py), the version number in the UI, PWA basics (see index.html + engine/manifest.webmanifest).
import { VERSION } from './ui_menus.js';
import { esc, store, togglePanel } from './ux2_util.js';

export function initFlow(g, X) {
  const L = (en, nl) => g.lang === 'nl' ? nl : en, T = g.ui.title;
  // ---- the save summary stored with every save (autosave at dawn, slot saves)
  const place = () => { try { const pl = g.world.placeAt(g.player.x, g.player.z); return pl && pl.name ? { en: pl.name.en, nl: pl.name.nl || pl.name.en } : { en: 'Outdoors', nl: 'Buiten' }; } catch { return { en: 'Outdoors', nl: 'Buiten' }; } };
  const origSave = g.save.bind(g);
  g.save = () => { origSave(); try { if (g.saved) { g.saved.ux2 = { hp: Math.round(g.player.hp), place: place(), ts: Date.now(), nights: g.play && g.play.stats ? g.play.stats.nights : 0, version: VERSION }; localStorage.setItem('from.save', JSON.stringify(g.saved)); } } catch { /* storage blocked */ } };
  const summary = s => { if (!s) return ''; const u = s.ux2, alive = (s.npcs || []).filter(n => n.alive).length, parts = [`${L('Day', 'Dag')} ${s.day}`];
    if (u) { parts.push(esc(u.place[g.lang === 'nl' ? 'nl' : 'en'])); parts.push(`${L('Health', 'Leven')} ${u.hp}%`); } else parts.push(L('morning', 'ochtend'));
    parts.push(`${alive} ${L('alive', 'levend')}`); if (u && u.ts) parts.push(new Date(u.ts).toLocaleDateString()); return parts.join(' · '); };
  const paint = () => { const b = T.querySelector('#bcont'); if (!b) return; const s = g.saved || g.loadSave(); b.querySelector('.csum')?.remove(); if (!s) return; const sp = document.createElement('span'); sp.className = 'csum'; sp.textContent = summary(s); b.appendChild(sp); };
  const origRT = g.ui.refreshText; g.ui.refreshText = () => { origRT(); paint(); };
  const origSetup = g.setupTitle.bind(g); g.setupTitle = () => { origSetup(); paint(); addWhatsNew(); };
  paint();

  // ---- what's new
  let data = null; const load = async () => { if (data) return data; try { const r = await fetch('./engine/changelog.json', { cache: 'no-cache' }); data = r.ok ? await r.json() : { entries: [] }; } catch { data = { entries: [] }; } return data; };
  const render = () => { const d = data || { entries: [] }; return d.entries.map(e => `<h3>v${esc(e.version)} · ${esc(e.date || '')}</h3><ul class="wn">${(e[g.lang === 'nl' ? 'nl' : 'en'] || e.en || []).map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('') || `<p class="dim">${L('No release notes found.', 'Geen release-notities gevonden.')}</p>`; };
  X.whatsNew = async () => { await load(); return togglePanel(g, X, 'whatsnew', { title: () => `${L('What is new', 'Wat is er nieuw')} · v${VERSION}`, render, pause: false, cls: 'wide' }); };
  function addWhatsNew() { if (T.querySelector('#bnew')) return; const foot = T.querySelector('.foot span:last-child'); if (!foot) return; const b = document.createElement('button'); b.id = 'bnew'; b.type = 'button'; b.textContent = L('What is new', 'Wat is er nieuw'); b.onclick = () => X.whatsNew(); foot.prepend(b, document.createTextNode(' · ')); }
  const relabel = () => { const b = T.querySelector('#bnew'); if (b) b.textContent = L('What is new', 'Wat is er nieuw'); };
  window.addEventListener('from:settings', relabel);
  // show it once per version for returning players (anyone who finished onboarding before), never during automated runs
  const seen = store.get('from.seenVersion', null), returning = (() => { try { return !!localStorage.getItem('from.onboarded'); } catch { return false; } })();
  if (seen !== VERSION) { store.set('from.seenVersion', VERSION); if (returning && !new URLSearchParams(location.search).has('auto') && !navigator.webdriver) setTimeout(() => { if (g.state === 'title' && !X.modalOpen()) X.whatsNew(); }, 900); }
  void load;
  return { summary, VERSION };
}
