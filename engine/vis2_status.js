// vis2_status.js (Visual II, item 11): screen effects for status.
//  * bleeding: dark red creeping vignette with a slow pulse; poison / sick: green-yellow vignette, wobbling picture (post pass), slower breathing pulse
//  * cold breath: soft white puffs in front of the face on cold nights (and in the caves), not in the car or indoors
//  * heat shimmer: the air above the car's engine ripples after driving (post pass; needs a post tier), strongest when the engine is hot
// Inputs, in this order: fx.vis2.status.<kind> (set by setStatus / the 'from:status' window event), game.status.<kind>, player.<kind>, flags.<kind>.
// kinds: bleeding, poison, sick (0..1 or true). Everything fades smoothly; reducedMotion keeps the tint but drops pulses and wobble.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;

function puffTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.5, 'rgba(240,246,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

export class Status {
  constructor(v) {
    this.v = v; this.fx = v.fx; this.s = { bleeding: 0, poison: 0, sick: 0 }; this.cur = { bleeding: 0, poison: 0, sick: 0 }; this.force = {};
    const d = this.el = document.createElement('div'); d.id = 'fxstatus'; d.style.cssText = 'position:fixed;inset:0;z-index:4;pointer-events:none;opacity:0'; document.body.appendChild(d);
    this.puffs = []; this.puffT = 1.5; this.heat = 0; this.tex = null; this.ph = 0;
    window.addEventListener('from:status', e => { const dd = e && e.detail; if (dd && dd.kind in this.s) this.force[dd.kind] = +dd.amount || 0; });
  }
  apply(tier, cfg) {
    this.cfg = cfg; for (const p of this.puffs) { this.fx.scene.remove(p.s); p.s.material.dispose(); } this.puffs = [];
    if (cfg.breath) { this.tex = this.tex || puffTex(); for (let i = 0; i < cfg.breath; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: 0xe6eeff, transparent: true, depthWrite: false, opacity: 0, fog: true })); s.visible = false; s.userData.noAO = true; s.renderOrder = 40; this.fx.scene.add(s); this.puffs.push({ s, t: -1, vx: 0, vz: 0 }); } }
  }
  read(k) {
    const g = this.v.g, F = this.force[k]; if (F !== undefined && F !== null) return +F;
    const a = g.status && g.status[k], b = g.player && g.player[k], c = g.flags && g.flags[k]; const x = a ?? b ?? c; return x === true ? 1 : (typeof x === 'number' ? x : 0);
  }
  update(c) {
    const g = this.v.g, dt = c.dt, rm = c.reduced; this.ph += dt;
    for (const k in this.s) { this.s[k] = clamp(this.read(k), 0, 1); this.cur[k] += (this.s[k] - this.cur[k]) * Math.min(1, dt * 2.5 + (dt === 0 ? 1 : 0)); }
    const B = this.cur.bleeding, P = Math.max(this.cur.poison, this.cur.sick * 0.7), pulseB = rm ? 0.7 : 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(this.ph * 5.2), 3), pulseP = rm ? 0.7 : 0.6 + 0.4 * Math.sin(this.ph * 1.3);
    this.warp = rm ? 0 : this.cur.poison * (0.65 + 0.35 * Math.sin(this.ph * 0.7)) + this.cur.sick * 0.4;
    if (B > 0.01 || P > 0.01) {
      const a = Math.max(B * pulseB, P * pulseP * 0.9);
      this.el.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,0) ${48 - 14 * Math.max(B, P)}%, rgba(${B > P ? '120,6,8' : '70,110,12'},${(0.38 * Math.max(B, P)).toFixed(3)}) 80%, rgba(${B > P ? '70,0,2' : '35,60,6'},${(0.78 * Math.max(B, P)).toFixed(3)}) 100%)`;
      this.el.style.opacity = clamp(a, 0, 1).toFixed(3);
    } else this.el.style.opacity = '0';
    // ---- cold breath
    const cold = !c.inside && !g.inCar && g.state === 'play' && !g.dead && ((c.isNight && c.rain < 0.9) || c.under || c.dawn > 0.6) && !rm; const cfg = this.cfg;
    if (cfg && this.puffs.length) {
      this.puffT -= dt; const P0 = g.player, cam = c.cam;
      if (cold && this.puffT <= 0 && P0) { const idle = !(g.keys && (g.keys.ShiftLeft)); this.puffT = (idle ? 3.1 : 1.5) + Math.random() * 0.5; const p = this.puffs.find(x => x.t < 0); if (p) { p.t = 0; p.a = P0.a; p.x = P0.x - Math.sin(P0.a) * 0.32; p.z = P0.z - Math.cos(P0.a) * 0.32; p.y = (P0.y || 0) + 1.58; p.vx = -Math.sin(P0.a) * 0.45 + (Math.random() - 0.5) * 0.12; p.vz = -Math.cos(P0.a) * 0.45 + (Math.random() - 0.5) * 0.12; } }
      for (const p of this.puffs) {
        if (p.t < 0) continue; p.t += dt; const k = p.t / 1.7; if (k >= 1) { p.t = -1; p.s.visible = false; continue; }
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += 0.2 * dt; p.s.visible = true; p.s.position.set(p.x, p.y, p.z); p.s.scale.setScalar(0.14 + 0.8 * Math.sqrt(k)); p.s.material.opacity = 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.05)) * (c.under ? 0.8 : 1);
      }
    }
    // ---- engine heat: builds while the car runs, bleeds off slowly
    const car = g.car; if (car) { const run = g.inCar ? 1 : 0, mv = Math.abs(car.v || 0) > 1.5 ? 1 : 0; this.heat = clamp(this.heat + ((run || mv) ? 0.05 : -0.02) * dt, 0, 1); }
    this.hot = this.force.heat !== undefined ? +this.force.heat : this.heat;
  }
  // screen position of the hood (for the post pass): returns {x, y, amt, r} or null
  hood(cam) {
    const car = this.v.g.car, hot = this.hot; if (!car || !(hot > 0.05)) return null;
    const v = new THREE.Vector3(car.x - Math.sin(car.a) * 1.55, (car.g && car.g.position.y || 0) + 1.12, car.z - Math.cos(car.a) * 1.55), d = v.distanceTo(cam.position); if (d > 28) return null;
    const p = v.clone().project(cam); if (p.z > 1 || Math.abs(p.x) > 1.15 || Math.abs(p.y) > 1.15) return null;
    return { x: p.x * 0.5 + 0.5, y: p.y * 0.5 + 0.5, amt: hot * clamp(1.4 - d / 22, 0, 1) * (1 - clamp(this.v.g.rain || 0, 0, 1) * 0.6), r: clamp(0.9 / d, 0.025, 0.2) };
  }
}
