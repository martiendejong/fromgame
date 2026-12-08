// vis2_light.js (Visual II): artificial light.
//  * item 3  interior lighting: windows switch on one by one at dusk, brighter and warmer where someone is home (occupancy); every room lamp and fireplace
//            gets a light pool on the floor (cheap emissive decals) and the four nearest lit lamps drive the game's four real point lights
//  * item 4  torch: flicker (wind + battery), a leafy light cookie on the shadow casting tiers (soft shadow cone), a touch more spill
// The game rewrites window colours every 0.4 s and the torch intensity every frame; we write after it, in the render stage, from the base values.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hs = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const n1 = t => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), h = k => { const s = Math.sin(k * 127.1) * 43758.5453; return s - Math.floor(s); }; return h(i) + (h(i + 1) - h(i)) * u; };

function poolTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 63);
  g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// light cookie for the torch: bright disc, soft edge, broken up by leaves and branches (a spot light's map is projected like a slide)
function cookieTex() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  const g = x.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2); g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#f2f2f2'); g.addColorStop(0.85, '#9a9a9a'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 40 + r() * 80, px = S / 2 + Math.cos(a) * d, py = S / 2 + Math.sin(a) * d, w = 8 + r() * 22, gg = x.createRadialGradient(px, py, 0, px, py, w); gg.addColorStop(0, 'rgba(60,60,60,0.55)'); gg.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = gg; x.fillRect(px - w, py - w, w * 2, w * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Lights {
  constructor(v) { this.v = v; this.g = v.g; this.fx = v.fx; this.pools = []; this.built = false; this.occT = 0; this.occ = {}; this.base = new Map(); this.cookie = null; this.lamps = []; this.tex = null; this.winMats = null; }
  apply(tier, cfg) {
    this.cfg = cfg; const t = this.g.torch;
    if (t) {
      if (cfg.cookie && t.castShadow) { if (!this.cookie) this.cookie = cookieTex(); if (t.map !== this.cookie) { t.map = this.cookie; this.rebuildMats(); } }
      else if (t.map) { t.map = null; this.rebuildMats(); }
      if (t.castShadow) { t.shadow.radius = 4; t.shadow.blurSamples = 8; }
    }
  }
  rebuildMats() { this.fx.scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); }

  // ---- build lamp pools once the world exists
  build() {
    const g = this.g, W = g.world; if (!W || this.built) return; this.built = true; this.tex = poolTex();
    this.places = []; const seen = new Set();
    for (const w of W.windows) { if (seen.has(w.place)) continue; seen.add(w.place); this.places.push(w.place); }
    for (const p of this.places) {
      if (!p.group || !p.plan) continue; p.group.updateMatrixWorld(true);
      p.plan.levels.forEach((lvl, k) => {
        const parent = k === 0 ? p.group : (p.levelGroups && p.levelGroups[k]); if (!parent) return; const y = k === 0 ? 0.1 : (p.levelY ? p.levelY(k) + 0.12 : 3);
        for (const it of lvl.items) {
          const lamp = it.t === 'lamp', fire = it.t === 'fireplace'; if (!lamp && !fire) continue;
          const x = it.x, z = fire ? it.z + 1.0 : it.z, mat = new THREE.MeshBasicMaterial({ map: this.tex, color: fire ? 0xff8030 : 0xffc880, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: true });
          const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat); const R = fire ? 3.4 : 3.8; pool.scale.set(R * 2, 1, R * 2); pool.position.set(x, y + 0.03, z); pool.renderOrder = 3; pool.userData.noShadow = true; pool.userData.noAO = true; pool.visible = false; parent.add(pool);
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: fire ? 0xff7a28 : 0xffd596, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: true })); halo.scale.set(1.1, 1.1, 1); halo.position.set(x, y + (fire ? 0.7 : 1.62), z); halo.visible = false; halo.userData.noAO = true; parent.add(halo);
          const wp = new THREE.Vector3(x, y + (fire ? 0.9 : 1.55), z); parent.localToWorld(wp);
          this.pools.push({ p, pool, halo, mat, fire, wp, k, seed: hs(x, z), cur: 0 });
        }
      });
    }
  }

  update(c) {
    const g = this.g, W = g.world; if (!W) return; if (!this.built) this.build(); const cfg = this.cfg, t = c.t, dt = c.dt, rm = c.reduced;
    // ---- occupancy (throttled): npcs and the player inside each lit building
    if ((this.occT -= dt) <= 0 || dt === 0) {
      this.occT = 0.6; const occ = this.occ = {};
      for (const p of this.places || []) { if (!p.inside) continue; let n = 0; for (const q of g.npcs || []) if (q.alive && p.inside(q.x, q.z, 0)) n++; if (g.player && !g.inCar && p.inside(g.player.x, g.player.z, 0)) n++; occ[p.id] = n; }
    }
    const dark = 1 - c.f, off = g.blackoutT > 0, under = c.under;
    const amountOf = p => {   // 0..1 how much the building glows
      const h = p.hash === undefined ? 0.5 : (p.hash ? 1 : 0), seed = hs(p.at[0], p.at[1]), onset = ss(0.22 + seed * 0.22, 0.5 + seed * 0.22, dark), n = this.occ[p.id] || 0;
      if (off || under) return 0; const home = n > 0 ? 1 : (h ? 0.55 : 0); return onset * home;
    };
    // ---- windows
    const flick = rm || !cfg.flicker ? 0 : 1;
    for (const w of W.windows) {
      const p = w.place, a = amountOf(p), n = this.occ[p.id] || 0, seed = hs(p.at[0] * 3.1, p.at[1] * 1.7);
      if (a < 0.01) { w.mat.color.setHex(0x1a2128); continue; }
      const tvB = n > 0 && seed > 0.86, warm = seed < 0.4 ? [1.0, 0.7, 0.34] : seed < 0.75 ? [1.0, 0.84, 0.52] : [1.0, 0.92, 0.7], cool = [0.55, 0.72, 1.0];
      const col = tvB ? cool : warm, boost = (n > 0 ? 1.7 : 0.9) * a * (1 + flick * (tvB ? 0.25 * (n1(t * 6 + seed * 9) - 0.5) : 0.04 * (n1(t * 3 + seed * 20) - 0.5)));
      w.mat.color.setRGB(col[0] * boost + 0.04 * (1 - a), col[1] * boost + 0.05 * (1 - a), col[2] * boost + 0.06 * (1 - a));
    }
    // ---- lamp pools + the four real lights
    const cand = [];
    for (const L of this.pools) {
      const a = amountOf(L.p), d = Math.hypot(L.wp.x - c.px, L.wp.z - c.pz), fl = L.fire ? 1 + flick * 0.35 * (n1(t * 9 + L.seed * 50) - 0.5) : 1;
      L.cur += (a - L.cur) * Math.min(1, dt * 3 + (dt === 0 ? 1 : 0)); const v = L.cur * (d < 110 ? 1 : 0) * cfg.pools;
      const vis = v > 0.02 && !(L.k > 0 && !L.pool.parent.visible);
      L.pool.visible = vis; L.halo.visible = vis && d < 70; if (vis) { const lvl = L.fire ? 0.5 : 0.42; L.mat.opacity = clamp(v * lvl * fl * (c.inside ? 1.1 : 0.9), 0, 0.8); L.halo.material.opacity = clamp(v * 0.5 * fl, 0, 0.7); }
      if (v > 0.2 && d < 48 && !L.fire) cand.push({ L, d, v });
    }
    if (cfg.lights && cand.length && g.pl) {
      cand.sort((a, b) => a.d - b.d);
      g.pl.forEach((l, i) => { const e = cand[i]; if (!e) return; l.position.copy(e.L.wp); l.color.setHex(0xffb870); l.distance = 15; l.intensity = 17 * e.v * (1 + flick * 0.05 * (n1(t * 5 + i * 3) - 0.5)); });
    }
    // ---- torch flicker
    const T = g.torch; if (T) {
      if (this._tw !== undefined && T.intensity === this._tw) T.intensity = this._tb;
      this._tb = T.intensity;
      if (T.intensity > 1 && !rm && cfg.flicker) {
        const wob = n1(t * 11) - 0.5, slow = n1(t * 2.3 + 40) - 0.5, dip = n1(t * 0.9 + 7) > 0.93 ? 0.82 : 1, bat = clamp(1 - (g.torchBoost > g.time ? 0 : 0), 0, 1);
        T.intensity *= (1 + wob * 0.1 + slow * 0.12) * dip * bat; T.color.setRGB(1, 0.93 + wob * 0.04, 0.84 + wob * 0.07 - slow * 0.05);
      } else T.color.setRGB(1, 0.949, 0.847);
      this._tw = T.intensity;
    }
  }
}
