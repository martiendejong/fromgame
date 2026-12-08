// cine.js (Visual II, item 10): cinematic letterbox + a small camera director for scripted moments.
// Reach it as `window.__game.cine` (also `__game.fx.vis2.cine`). The camera is driven in the render stage, after the game placed it, and handed back
// afterwards (the game rebuilds the camera from the player every frame, so there is nothing to restore). The game keeps running during a shot:
// keep shots short (a few seconds) or pause with `opts.freeze` (sets game.paused for the length of the shot).
//
//   cine.play({ shots: [shot, ...], letterbox: true, skippable: true, freeze: false, id: 'name', onEnd(skipped) })  -> Promise<boolean skipped>
//   shot = { dur: seconds, ease: 'inout' | 'out' | 'linear', fov: [from, to] | number,
//            // absolute path:
//            pos: [from[x,y,z], to[x,y,z]], look: [from, to],
//            // or around a target ('player' | 'car' | {x,y,z} | any entity with x,z):
//            orbit: { target, r: [r0, r1], yaw: [y0, y1] (radians, 0 = target looks away along +z), h: [h0, h1] (camera height above the target), lookY: metres above the target } }
//   cine.dawnArrival()            slow low-angle rise toward the sunrise, letterboxed (also plays by itself at the first dawn when the player is outdoors)
//   cine.creatureSighting(c)      a slow push toward a creature (plays by itself the first time one is seen at night, far enough away to be safe)
//   cine.pushIn(target, dur)      generic slow push-in on a target
//   cine.letterbox(on)            just the bars;  cine.stop()  ends the shot;  cine.active  true while a shot plays
// Window events: 'from:cine' { phase: 'start' | 'end', id, skipped }. Auto moments are off in automation (navigator.webdriver) and when
// window.__settings.cinematics === false; camera moves are dropped (bars only) when window.__settings.reducedMotion is on.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const EASE = { linear: t => t, inout: t => t * t * (3 - 2 * t), out: t => 1 - (1 - t) * (1 - t), in: t => t * t };
const S = () => (typeof window !== 'undefined' && window.__settings) || {};
const pair = (v, d) => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' ? v : [v === undefined ? d : v, v === undefined ? d : v];

export class Cine {
  constructor(v) {
    this.v = v; this.g = v.g; this.q = []; this.shot = null; this.t = 0; this.active = false; this.opts = {}; this._res = null; this.bars = 0; this.barsWant = 0;
    const mk = pos => { const d = document.createElement('div'); d.className = 'fxcine'; d.style.cssText = `position:fixed;left:0;right:0;${pos}:0;height:0;background:#000;z-index:8;pointer-events:none;transition:height .7s cubic-bezier(.3,.1,.2,1)`; document.body.appendChild(d); return d; };
    this.top = mk('top'); this.bot = mk('bottom'); this.v3 = new THREE.Vector3(); this.v4 = new THREE.Vector3(); this.look = new THREE.Vector3(); this.prevMin = null; this.dayDone = -1;
    addEventListener('keydown', e => { if (this.active && this.opts.skippable !== false && (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter')) this.stop(true); }, true);
    addEventListener('mousedown', () => { if (this.active && this.opts.skippable !== false) this.stop(true); }, true);
  }
  letterbox(on, pct = 11) { this.barsWant = on ? pct : 0; this.top.style.height = this.bot.style.height = on ? pct + 'vh' : '0'; }
  play(o) {
    if (this.active) this.stop(true);
    this.q = (o.shots || []).slice(); this.opts = Object.assign({ letterbox: true, skippable: true }, o); this.t = 0; this.active = true; this.shot = this.q.shift() || null;
    if (this.opts.letterbox) this.letterbox(true); if (this.opts.freeze && this.g) { this._froze = !this.g.paused; this.g.paused = true; }
    this.emit('start'); return new Promise(r => { this._res = r; });
  }
  stop(skipped = false) {
    if (!this.active) return; this.active = false; this.shot = null; this.q = []; if (this.opts.letterbox) this.letterbox(false);
    if (this.opts.freeze && this._froze && this.g) this.g.paused = false; this.emit('end', skipped); try { this.opts.onEnd && this.opts.onEnd(skipped); } catch (e) { console.error(e); }
    const r = this._res; this._res = null; if (r) r(!!skipped);
  }
  emit(phase, skipped) { try { window.dispatchEvent(new CustomEvent('from:cine', { detail: { phase, id: this.opts.id || '', skipped: !!skipped } })); } catch (e) { /* no window */ } }
  tgt(t, out) { const g = this.g; if (t === 'player' || !t) { const p = g.player; return out.set(p.x, (p.y || 0), p.z); } if (t === 'car') return out.set(g.car.x, g.car.g ? g.car.g.position.y : 0, g.car.z); if (Array.isArray(t)) return out.set(t[0], t[1], t[2]); return out.set(t.x, t.y !== undefined ? t.y : (t.h && t.h.group ? t.h.group.position.y : 0), t.z); }

  // ---- called by Vis2 after the game has placed the camera
  apply(dt) {
    if (!this.active || !this.shot) return false; const cam = this.g.camera, s = this.shot, rm = !!S().reducedMotion;
    if (dt > 0) this.t += dt; const k = clamp(this.t / Math.max(0.05, s.dur), 0, 1), e = (EASE[s.ease] || EASE.inout)(rm ? 1 : k);
    if (!rm) {
      if (s.orbit) {
        const o = s.orbit, tg = this.tgt(o.target, this.v3), r = lerp(...pair(o.r, 6), e), ya = lerp(...pair(o.yaw, 0), e), h = lerp(...pair(o.h, 1.6), e), ly = o.lookY === undefined ? 1.4 : o.lookY;
        cam.position.set(tg.x + Math.sin(ya) * r, tg.y + h, tg.z + Math.cos(ya) * r); this.look.set(tg.x, tg.y + ly, tg.z);
        const gh = this.g.world.heightAt(cam.position.x, cam.position.z) + 0.5; if (cam.position.y < gh) cam.position.y = gh; cam.lookAt(this.look);
      } else if (s.pos) {
        const a = s.pos[0], b = s.pos[1] || s.pos[0]; cam.position.set(lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e));
        const la = (s.look && s.look[0]) || [0, 0, 0], lb = (s.look && (s.look[1] || s.look[0])) || la; cam.lookAt(lerp(la[0], lb[0], e), lerp(la[1], lb[1], e), lerp(la[2], lb[2], e));
      }
      if (s.fov !== undefined) { const f = lerp(...pair(s.fov, cam.fov), e); if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); } }
    }
    if (k >= 1 || (rm && this.t > Math.min(1.8, s.dur))) { this.shot = this.q.shift() || null; this.t = 0; if (!this.shot) this.stop(false); }
    return true;
  }

  // ---- ready-made moments
  dawnArrival(o = {}) {
    const g = this.g, p = g.player, sd = this.v.fx.sky.u.uSunDir.value, dur = o.dur || 5.5, ax = Math.atan2(sd.x, sd.z);   // camera sits on the side away from the sun, so the sun is in the frame
    return this.play({ id: 'dawn', letterbox: true, ...o, shots: [{ dur, ease: 'inout', fov: [58, 52], orbit: { target: 'player', r: [5.2, 6.8], yaw: [ax + Math.PI + 0.5, ax + Math.PI - 0.15], h: [0.7, 2.3], lookY: 3.2 } }] });
  }
  creatureSighting(c, o = {}) {
    const g = this.g, p = g.player; if (!c) return Promise.resolve(false); const dx = c.x - p.x, dz = c.z - p.z, yaw = Math.atan2(-dx, -dz);
    return this.play({ id: 'creature', shots: [{ dur: o.dur || 3.4, ease: 'inout', fov: [52, 44], orbit: { target: c, r: [11, 8.5], yaw: [yaw + 0.9, yaw + 0.45], h: [1.5, 1.9], lookY: 1.5 } }], letterbox: true, ...o });
  }
  pushIn(target, dur = 4, o = {}) { const g = this.g, p = g.player, tg = this.tgt(target, new THREE.Vector3()); const ya = Math.atan2(p.x - tg.x, p.z - tg.z); return this.play({ id: 'push', shots: [{ dur, ease: 'inout', fov: [60, 46], orbit: { target, r: [9, 5], yaw: [ya, ya + 0.25], h: [1.8, 1.5], lookY: 1.4 } }], letterbox: true, ...o }); }

  // ---- automatic scripted moments (real players only)
  auto(c) {
    const g = this.g, st = S(); if (this.active || navigator.webdriver || st.cinematics === false || st.reducedMotion || g.state !== 'play' || g.paused || g.dead || g.talking || g.sleeping || g.inCar || g.underground) return;
    const m = g.clock.min, sr = g.pack.clock.sunrise, day = g.clock.day;
    if (this.prevMin !== null && this.prevMin < sr + 4 && m >= sr + 4 && m < sr + 12 && this.dayDone !== day && !g.inside) { this.dayDone = day; this.prevMin = m; this.dawnArrival(); return; }
    this.prevMin = m;
    if (c.isNight && !(g.flags && g.flags.cineCreature) && !g.inside) {
      for (const cr of g.creatures || []) { if (cr.down > 0 || !cr.h) continue; const d = Math.hypot(cr.x - g.player.x, cr.z - g.player.z); if (d > 14 && d < 40) { g.flags.cineCreature = true; this.creatureSighting(cr); return; } }
    }
  }
}
