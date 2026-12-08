// Live game-master bridge (client side). Posts a compact snapshot of the game every 2 s and executes whitelisted commands queued by the
// game master (see server/live.js, tools/gmlive.py). Bearings are compass degrees (0 = north = -z, 90 = east = +x) unless "rel": true (0 = straight ahead of the player).
// One entry point: installGmLive(game). Nothing here runs without a signed-in server; offline it silently does nothing.
import * as THREE from 'three';
import * as M from './models.js';

const KINDS = {   // buildings and finds a GM can drop into the wilderness
  cabin: { name: 'Lit cabin', desc: 'A cabin you have never seen on any map. Smoke curls from the chimney and a lamp burns in the window. The door is ajar.', make: () => { const g = M.makeShack(); g.scale.setScalar(1.9); return g; }, r: 5, light: 0xffb060 },
  shack: { name: "Hunter's shack", desc: 'A small shack. The bunk is made. Someone was here very recently.', make: M.makeShack, r: 2.4, light: 0xffb060 },
  camp: { name: 'Abandoned campsite', desc: 'A collapsed tent, a fire ring that is still warm. Someone left in a hurry.', make: M.makeTent, r: 2 },
  wreck: { name: 'Wrecked car', desc: 'A rusted car, doors open, grown through with ferns. The seat is still warm.', make: M.makeWreck, r: 2.4 },
  stones: { name: 'Standing stones', desc: 'Seven weathered stones around a flat slab. The symbols look like the ones on the talismans.', make: () => M.makeStones(7, 4.5), r: 1.8 },
  grave: { name: 'Lonely grave', desc: 'A wooden cross on a mound. The flowers on it are fresh.', make: M.makeGrave, r: 1 },
  bottles: { name: 'Hanging bottles', desc: 'Dozens of bottles on strings between the branches. They clink although there is no wind.', make: () => { const t = M.makeBottleTree(); t.scale.setScalar(0.8); return t; }, r: 0.7 },
};
const WEATHER = new Set(['clear', 'fog', 'rain']);
const num = (v, d, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const str = (v, n = 400) => String(v ?? '').slice(0, n);

export function installGmLive(g) {
  const W = g.world, S = { pois: [], lastSay: 0, lastCmd: 0, offline: false, log: [], seq: 0, quiet: 0, last: null };
  // landmarks the GM placed behave like generated points of interest: examine (F), map, story hooks
  const nearOrig = W.nearPois, allOrig = W.allPois;
  W.nearPois = (x, z, r) => nearOrig(x, z, r).concat(S.pois.filter(p => Math.hypot(p.x - x, p.z - z) < r));
  W.allPois = () => allOrig().concat(S.pois);
  const sayOrig = g.say.bind(g); g.say = function (kind, text, who) { if (kind === 'narrator' || kind === 'npc' || kind === 'voice') S.lastSay = g.time; S.log.push((who ? who + ': ' : '') + String(text || '').slice(0, 140)); if (S.log.length > 8) S.log.shift(); return sayOrig(kind, text, who); };

  const P = () => g.inCar ? g.car : g.player;
  const dirOf = (c, rel) => { const p = g.player, deg = num(c.bearing, Math.random() * 360, -720, 720); const a = ((rel ? deg + (-p.a * 180 / Math.PI) : deg) * Math.PI) / 180; return [Math.sin(a), -Math.cos(a)]; };   // compass: 0 = -z, 90 = +x
  const spot = (c, minD) => { const p = P(), [dx, dz] = dirOf(c, c.rel), d = num(c.dist, 120, minD, 900); return [p.x + dx * d, p.z + dz * d]; };
  const beacon = (x, z, y, color) => {
    const grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.6, 70, 10, 1, true), mat); beam.position.y = 35; grp.add(beam);
    const l = new THREE.PointLight(color, 5, 30, 1.6); l.position.y = 2.2; grp.add(l); grp.position.set(x, y, z); return grp;
  };

  const run = {
    say(c) { g.say(c.kind === 'npc' || c.kind === 'voice' || c.kind === 'radio' ? c.kind : 'narrator', str(c.text), c.who ? str(c.who, 40) : undefined); },
    objective(c) { g.setObjective(str(c.text, 160)); },
    weather(c) { const t = str(c.weather, 10); if (!WEATHER.has(t)) return; g.weather.type = t; g.weather.key = g.clock.day * 4 + Math.floor(g.clock.min / 360); },
    time(c) { const m = num(c.min, g.clock.min, 0, 1439); g.clock.min = m; g.clock.abs = (g.clock.day - 1) * 1440 + m; },
    creature(c) {
      const n = Math.round(num(c.count, 1, 1, 6)), [x, z] = spot(c, 25), out = [];
      for (let i = 0; i < n; i++) { const [cr] = g.spawnCreature(1, x + (Math.random() - 0.5) * 14, z + (Math.random() - 0.5) * 14); if (!cr) continue; cr.gm = true; if (c.hunt !== false) { const p = P(); cr.state = 'hunt'; cr.tgt = [p.x, p.z, 'player']; cr.last = [p.x, p.z, g.time]; } out.push(cr); }
      g.tension = Math.min(1, (g.tension || 0) + 0.3);
    },
    apparition(c) { const k = str(c.kind, 10); if (['boy', 'girl', 'yellow'].includes(k)) g.apparition(k); },
    item(c) { g.items.push(str(c.name, 40)); g.say('narrator', 'You find: ' + str(c.name, 40)); },
    blackout(c) { g.blackout(num(c.sec, 3, 1, 12)); },
    building(c) {
      const def = KINDS[str(c.kind, 12)] || KINDS.cabin; let x, z, y = -9; for (let k = 0; k < 14 && y < -0.3; k++) { const cc = k ? { ...c, bearing: num(c.bearing, 0, -720, 720) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 12, dist: num(c.dist, 120, 40, 900) * (0.8 + (k % 3) * 0.2) } : c; [x, z] = spot(cc, 40); y = W.heightAt(x, z); if (y >= -0.3 && W.roadDist && W.roadDist(x, z) < 12) y = -9; }   // not in a lake, not on the road: nudge the spot
      if (y < -0.3) { S.log.push('GM building failed: only water here'); return; }
      const o = def.make(); o.position.set(x, y, z); o.rotation.y = Math.random() * 6.28; g.scene.add(o); const col = W.addCircle(x, z, def.r);
      const bc = c.beacon === false ? null : beacon(x, z, y, def.light || 0x9ec0ff); if (bc) g.scene.add(bc);
      const poi = { x, z, kind: str(c.kind, 12), name: { en: str(c.name, 60) || def.name, nl: str(c.name, 60) || def.name }, desc: str(c.desc, 400) || def.desc, id: 'poi:gm' + (++S.seq), gm: true, objs: [o, bc, col] };
      S.pois.push(poi); g.knownPois.add(poi.id + ':' + Math.round(x)); g.gmTarget = poi; if (c.objective !== false) g.setObjective((c.hint ? str(c.hint, 100) + ' ' : '') + `(${poi.name.en}, ${Math.round(Math.hypot(x - P().x, z - P().z))} m)`);
    },
    clear() { for (const p of S.pois) { for (const o of p.objs) { if (o && o.isObject3D) g.scene.remove(o); else if (o) W.removeCollider(o); } } S.pois = []; g.gmTarget = null; },
  };

  const exec = cmds => { for (const c of cmds) { const f = run[c.type]; if (!f || !Object.prototype.hasOwnProperty.call(run, c.type)) continue; try { f(c); S.lastCmd = g.time; } catch (e) { console.warn('[gmlive]', c.type, e.message); } } };

  const snapshot = () => {
    const p = g.player, car = g.car, x = P().x, z = P().z, pl = W.placeAt(p.x, p.z), cs = g.creatures.filter(c => !c.ug && !c.dead).map(c => ({ d: Math.round(Math.hypot(c.x - x, c.z - z)), b: bearing(x, z, c.x, c.z), st: c.state })).sort((a, b) => a.d - b.d).slice(0, 8);
    const near = Object.values(W.places).filter(q => q.name && !q.hidden).map(q => ({ n: q.name.en || q.id, d: Math.round(Math.hypot(q.at[0] - x, q.at[1] - z)), b: bearing(x, z, q.at[0], q.at[1]) })).sort((a, b) => a.d - b.d).slice(0, 4);
    return { t: Math.round(g.time), mode: g.state, x: Math.round(x), z: Math.round(z), heading: Math.round(((-p.a * 180 / Math.PI) % 360 + 360) % 360), speed: +(+p.speed || 0).toFixed(1), inCar: !!g.inCar, underground: !!g.underground, inside: pl ? (pl.name && pl.name.en) || pl.id : null,
      hp: Math.round(p.hp), day: g.clock.day, clock: Math.floor(g.clock.min / 60) + ':' + String(Math.floor(g.clock.min % 60)).padStart(2, '0'), night: g.isNight(), weather: g.weather.type, tension: +(g.tension || 0).toFixed(2), heat: +(g.heat || 0).toFixed(1),
      villageDist: Math.round(Math.hypot(x, z - 30)), roadDist: Math.round(W.roadDist ? W.roadDist(x, z) : -1), quietSec: Math.round(g.time - Math.max(S.lastSay, S.lastCmd, g.lastAttackAt || 0)), objective: g.objective || '',
      creatures: cs, places: near, gmPois: S.pois.map(q => ({ n: q.name.en, d: Math.round(Math.hypot(q.x - x, q.z - z)), b: bearing(x, z, q.x, q.z) })), npcs: g.npcs.filter(n => n.alive).length, items: g.items.slice(-12), recent: S.log.slice(-6), looped: !!g.flags.looped };
  };
  const bearing = (x, z, tx, tz) => Math.round(((Math.atan2(tx - x, -(tz - z)) * 180 / Math.PI) % 360 + 360) % 360);

  async function tick() {
    if (g.state !== 'play') return;
    try {
      const r = await fetch('/api/live/state', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(snapshot()) }); if (!r.ok) throw new Error(r.status);
      const q = await fetch('/api/live/poll'); if (q.ok) { const { commands } = await q.json(); if (commands && commands.length) exec(commands); } S.offline = false;
    } catch (e) { S.offline = true; }
  }
  const iv = setInterval(tick, 2000); g.gmLive = { exec, snapshot, state: S, stop: () => clearInterval(iv) };
  // a small indicator so the player knows a game master is connected
  const dot = document.createElement('div'); dot.id = 'gmlive'; dot.style.cssText = 'position:fixed;right:10px;bottom:8px;font:11px/1 system-ui;color:#9fd;opacity:.0;pointer-events:none;z-index:5;transition:opacity 1s'; dot.textContent = 'GM live'; document.body.appendChild(dot);
  setInterval(() => { dot.style.opacity = g.state === 'play' && !S.offline && g.time - S.lastCmd < 600 ? 0.45 : 0; }, 1500);
}
