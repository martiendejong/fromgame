// vis2_sky.js (Visual II, item 13a): small things in the sky. Shooting stars on clear nights, the blinking lights of a far aircraft, a flock of birds
// crossing the dusk sky. All procedural, all follow the camera (they live "at infinity"), deterministic from the effect clock, hidden indoors / underground /
// in rain, tier gated and off with reducedMotion (the aircraft light and the birds are slow, but they still move).
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hs = k => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); }
function birdTex(up) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 3.4; x.lineCap = 'round'; x.beginPath();
  const y = up ? 6 : 22; x.moveTo(3, y); x.quadraticCurveTo(18, up ? 20 : 8, 32, 17); x.quadraticCurveTo(46, up ? 20 : 8, 61, y); x.stroke(); return new THREE.CanvasTexture(c);
}

export class SkyThings {
  constructor(v) {
    this.v = v; this.fx = v.fx; this.group = new THREE.Group(); this.group.name = 'vis2sky'; this.group.userData.noShadow = true; this.fx.scene.add(this.group); this.cfg = null;
    this.glow = glowTex(); this.meteors = []; this.nextMeteor = 8 + Math.random() * 20; this.birds = []; this.plane = null;
    this.up = birdTex(true); this.down = birdTex(false);
  }
  apply(tier, cfg) {
    this.cfg = cfg; for (const o of [...this.group.children]) { this.group.remove(o); o.geometry && o.geometry.dispose(); } this.meteors = []; this.birds = []; this.plane = null;
    if (cfg.meteors) for (let i = 0; i < 2; i++) {
      const N = 10, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false })); l.frustumCulled = false; l.renderOrder = -900; l.visible = false; l.userData.noShadow = true; l.userData.noAO = true;
      this.group.add(l); this.meteors.push({ l, t: -1, d0: new THREE.Vector3(), v: new THREE.Vector3(), dur: 1 });
    }
    if (cfg.aircraft) {
      const mk = col => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })); s.renderOrder = -890; s.userData.noAO = true; s.visible = false; this.group.add(s); return s; };
      this.plane = { red: mk(0xff2a1a), white: mk(0xffffff) };
    }
    if (cfg.birds) for (let i = 0; i < cfg.birds; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.down, color: 0x14171b, transparent: true, depthWrite: false, fog: false, opacity: 0.85 })); s.userData.noAO = true; s.visible = false; s.renderOrder = -880; this.group.add(s); this.birds.push({ s, ox: hs(i * 3 + 1) * 2 - 1, oy: hs(i * 5 + 2) * 2 - 1, ph: hs(i * 7 + 3) * 6.28, sz: 0.8 + hs(i + 9) * 0.5 }); }
  }
  update(c) {
    const g = this.v.g, cam = c.cam, t = c.t, dt = c.dt, cfg = this.cfg; if (!cfg) return;
    this.group.position.copy(cam.position); const sky = this.fx.sky.u, stars = sky.uStars.value, ok = !c.under && !c.inside && g.state !== 'dead' && c.rain < 0.35 && !c.reduced;
    // ---- shooting stars
    for (const M of this.meteors) {
      if (M.t >= 0) {
        M.t += dt; const k = M.t / M.dur; if (k >= 1 || !ok) { M.t = -1; M.l.visible = false; continue; }
        const pos = M.l.geometry.attributes.position, col = M.l.geometry.attributes.color, N = pos.count;
        for (let i = 0; i < N; i++) { const kk = clamp(k - (i / (N - 1)) * 0.28, 0, 1), d = new THREE.Vector3().copy(M.d0).addScaledVector(M.v, kk).normalize().multiplyScalar(780); pos.setXYZ(i, d.x, d.y, d.z); const fade = Math.pow(1 - i / (N - 1), 1.4) * Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.9; col.setXYZ(i, fade, fade * 0.95, fade * 0.85); }
        pos.needsUpdate = true; col.needsUpdate = true;
      }
    }
    if (ok && stars > 0.5 && this.meteors.length) {
      this.nextMeteor -= dt; if (this.nextMeteor <= 0) {
        this.nextMeteor = 22 + Math.random() * 55; const M = this.meteors.find(m => m.t < 0);
        if (M) { const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); fwd.y = 0; fwd.normalize(); const az = Math.atan2(fwd.x, fwd.z) + (Math.random() - 0.5) * 1.8, el = 0.45 + Math.random() * 0.7;
          M.d0.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); const side = new THREE.Vector3().crossVectors(M.d0, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(Math.random() < 0.5 ? 1 : -1);
          M.v.copy(side).multiplyScalar(0.35 + Math.random() * 0.25).addScaledVector(new THREE.Vector3(0, -1, 0), 0.12 + Math.random() * 0.12); M.t = 0; M.dur = 0.55 + Math.random() * 0.5; M.l.visible = true; }
      }
    }
    // ---- aircraft: a slow pair of lights, present for a minute or two at a time on some nights
    const P = this.plane; if (P) {
      const cyc = 210, ci = Math.floor(t / cyc), ph = (t % cyc) / cyc, present = hs(ci * 1.37 + 5) > 0.45 && stars > 0.35 && ok;
      const show = present && ph > 0.05 && ph < 0.95; P.red.visible = P.white.visible = show;
      if (show) {
        const az0 = hs(ci * 2.1) * 6.283, el = 0.42 + hs(ci * 3.3) * 0.35, az = az0 + (ph - 0.5) * 1.5, d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(850);
        P.red.position.copy(d); P.white.position.copy(d).add(new THREE.Vector3(0.0, 2.2, 0.0)); const fade = ss(0.05, 0.12, ph) * ss(0.95, 0.88, ph) * stars;
        const redOn = (t % 1.6) < 0.18 ? 1 : 0.12, strobe = ((t % 2.1) < 0.07 || ((t % 2.1) > 0.22 && (t % 2.1) < 0.29)) ? 1 : 0;
        P.red.material.opacity = redOn * fade; P.white.material.opacity = strobe * fade; P.red.scale.setScalar(16); P.white.scale.setScalar(13);
      }
    }
    // ---- birds at dusk: one flock every ~80 s while the light is low and warm
    if (this.birds.length) {
      const dusk = c.dusk * c.f, cyc = 80, ci = Math.floor(t / cyc), ph = (t % cyc) / cyc, active = ok && dusk > 0.12 && ph < 0.34;
      for (const B of this.birds) {
        B.s.visible = active; if (!active) continue;
        const k = ph / 0.34, az0 = hs(ci * 4.7) * 6.283, dir = hs(ci * 9.1) > 0.5 ? 1 : -1, az = az0 + dir * (k - 0.5) * 1.3 + B.ox * 0.05, el = 0.34 + 0.08 * Math.sin(k * 3 + B.ph) + B.oy * 0.035 + k * 0.05;
        B.s.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(320 + B.ox * 12);
        B.s.scale.set(7.5 * B.sz, 3.75 * B.sz, 1); B.s.material.map = Math.sin(t * 9 + B.ph) > 0.2 ? this.up : this.down; B.s.material.opacity = 0.85 * ss(0, 0.08, k) * ss(1, 0.9, k) * clamp(dusk * 2.5, 0, 1);
      }
    }
  }
}
