// Statistics screen (F10): play time, distance, nights survived, kills, items, deaths, favourites. Session numbers live in memory,
// lifetime numbers are kept in localStorage 'from.stats2'.
import { esc, store, togglePanel } from './ux2_util.js';

const fresh = () => ({ playSec: 0, dist: 0, nights: 0, killsP: 0, killsC: 0, items: 0, deaths: 0, weapon: {}, place: {}, talk: {}, days: 0 });
const merge = (a, b) => { for (const k of ['playSec', 'dist', 'nights', 'killsP', 'killsC', 'items', 'deaths', 'days']) a[k] = (a[k] || 0) + (b[k] || 0); for (const k of ['weapon', 'place', 'talk']) { a[k] = a[k] || {}; for (const [n, v] of Object.entries(b[k] || {})) a[k][n] = (a[k][n] || 0) + v; } return a; };
const top = o => { let b = null, bv = 0; for (const [k, v] of Object.entries(o || {})) if (v > bv) { b = k; bv = v; } return b ? [b, bv] : null; };
export const fmtTime = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min ${String(s % 60).padStart(2, '0')} s`; };

export function initStats(g, X) {
  const life = merge(fresh(), store.get('from.stats2', {})), ses = fresh(), L = (en, nl) => g.lang === 'nl' ? nl : en;
  let lastPos = null, lastItems = null, lastNights = 0, saveT = 0, tab = 'session';
  const both = fn => { fn(ses); fn(life); };
  const persist = () => store.set('from.stats2', life);
  const reset = () => { lastPos = null; lastItems = null; lastNights = 0; };
  for (const m of ['newGame', 'continueGame']) { const o = g[m].bind(g); g[m] = (...a) => { reset(); return o(...a); }; }
  const wrap = (name, fn) => { if (typeof g[name] !== 'function') return; const o = g[name].bind(g); g[name] = (...a) => { try { fn(...a); } catch { /* stats must never break the game */ } return o(...a); }; };
  wrap('killNpc', (n, byPlayer) => { if (byPlayer && n && n.alive) both(s => s.killsP++); });
  wrap('die', () => { if (!g.dead) both(s => s.deaths++); });
  wrap('attack', () => both(s => { const w = g.weapon || 'fists'; s.weapon[w] = (s.weapon[w] || 0) + 1; }));
  wrap('shootGun', () => both(s => { s.weapon.gun = (s.weapon.gun || 0) + 1; }));
  wrap('kick', () => both(s => { s.weapon.kick = (s.weapon.kick || 0) + 1; }));
  wrap('openDialog', n => { if (n && n.name) both(s => { s.talk[n.name] = (s.talk[n.name] || 0) + 1; }); });

  X.tickStats = dt => {
    if (g.state !== 'play' || g.paused || g.dead) return;
    both(s => { s.playSec += dt; });
    const x = g.inCar ? g.car.x : g.player.x, z = g.inCar ? g.car.z : g.player.z;
    if (lastPos) { const d = Math.hypot(x - lastPos[0], z - lastPos[1]); if (d < 40) both(s => { s.dist += d; }); } lastPos = [x, z];
    if (Array.isArray(g.items)) { if (lastItems !== null && g.items.length > lastItems) { const n = g.items.length - lastItems; both(s => { s.items += n; }); } lastItems = g.items.length; }
    const nn = g.play && g.play.stats ? g.play.stats.nights : 0; if (nn > lastNights) { const d = nn - lastNights; if (lastNights >= 0) both(s => { s.nights += d; }); } lastNights = nn;
    for (const c of g.creatures || []) if (c.down > 0 && !c._ux2d) { c._ux2d = true; both(s => s.killsC++); } else if (!(c.down > 0)) c._ux2d = false;
    const pl = g.world.placeAt(g.player.x, g.player.z), nm = pl && pl.name ? (pl.name.en || '') : 'Outdoors'; if (nm) both(s => { s.place[nm] = (s.place[nm] || 0) + dt; });
    saveT -= dt; if (saveT <= 0) { saveT = 10; persist(); }
  };
  addEventListener('pagehide', persist); addEventListener('beforeunload', persist);

  const render = () => {
    const s = tab === 'session' ? ses : life, day = g.clock ? g.clock.day : 0, row = (k, v) => `<div class="srow"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    const w = top(s.weapon), p = top(s.place), t = top(s.talk), wn = { fists: L('fists', 'vuisten'), pistol: L('pistol', 'pistool'), rifle: L('rifle', 'geweer'), gun: L('firearm', 'vuurwapen'), kick: L('kick', 'schop') };
    return `<div class="tabs"><button class="btn ${tab === 'session' ? 'pri' : ''}" data-t="session">${L('This session', 'Deze sessie')}</button><button class="btn ${tab === 'life' ? 'pri' : ''}" data-t="life">${L('All time', 'Totaal')}</button></div>
      <div class="sgrid2">${row(L('Play time', 'Speeltijd'), fmtTime(s.playSec))}${row(L('Distance travelled', 'Afgelegde afstand'), (s.dist / 1000).toFixed(2) + ' km')}${row(L('Nights survived', 'Nachten overleefd'), s.nights)}${row(L('Day now', 'Huidige dag'), day)}
      ${row(L('People killed', 'Mensen gedood'), s.killsP)}${row(L('Creatures downed', 'Wezens neergehaald'), s.killsC)}${row(L('Items collected', 'Spullen verzameld'), s.items)}${row(L('Deaths', 'Keren gestorven'), s.deaths)}</div>
      <h3>${L('Favourites', 'Favorieten')}</h3><div class="sgrid2">${row(L('Weapon', 'Wapen'), w ? `${wn[w[0]] || w[0]} (${w[1]}x)` : '-')}${row(L('Place', 'Plek'), p ? `${p[0]} (${fmtTime(p[1])})` : '-')}${row(L('Talked to most', 'Meest gesproken'), t ? `${t[0]} (${t[1]}x)` : '-')}</div>`;
  };
  const after = (body, m) => body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; m.ux2.render(); });
  X.statsPanel = () => togglePanel(g, X, 'stats', { title: () => L('Statistics', 'Statistieken'), render, after });
  return { ses, life, persist };
}
