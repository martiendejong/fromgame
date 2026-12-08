// fx_visual.js: orchestrator for the visual polish effects (V1..V8). Owned by RenderFX (`fx.vis`); reads the game, never writes game state.
//  Tier table below decides what each quality tier pays for. User toggles (settings panel) are stored in localStorage `from.fxo`.
//  Test / debug overrides: `fx.vis.force = { low: 1, hurt: 1, dof: 1, aberr: 0.01, ray: 1, flash: 1, tension: 1 }` (any key optional).
import * as THREE from 'three';
import { makePostPass } from './fx_post.js';
import { Splashes, Lightning } from './fx_weather.js';
import { Beams, configureLights } from './fx_beams.js';
import { Water } from './fx_water.js';
import { FX } from './shaderfx.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

// rays / dof = tap counts (0 = off), lens = dirt + stronger aberration, splash = pool size, beams, fogBank, waterHQ, foam, depth = needs the depth texture
export const VTIERS = {
  low:    { rays: 0,  dof: 0,  lens: 0, splash: 0,   beams: 0, fogBank: 0,   waterHQ: 0, foam: 0 },
  medium: { rays: 14, dof: 0,  lens: 1, splash: 160, beams: 1, fogBank: 0.7, waterHQ: 1, foam: 1 },
  high:   { rays: 22, dof: 8,  lens: 1, splash: 320, beams: 1, fogBank: 1,   waterHQ: 1, foam: 1 },
  ultra:  { rays: 32, dof: 12, lens: 1, splash: 560, beams: 1, fogBank: 1,   waterHQ: 1, foam: 1 },
};
export const EFFECTS = { rays: 'God rays', dof: 'Depth of field', lens: 'Lens dirt and fringing', hurt: 'Low health effects', beams: 'Light beams', weather: 'Splashes and lightning', water: 'Living water', fog: 'Ground fog banks' };

export class VisualFX {
  constructor(fx) {
    this.fx = fx; this.g = fx.g; this.scene = fx.scene; this.force = {}; this.pass = null; this.depthTex = null; this.cfg = VTIERS.low;
    try { this.opts = Object.assign(Object.fromEntries(Object.keys(EFFECTS).map(k => [k, true])), JSON.parse(lsGet('from.fxo') || '{}')); } catch (e) { this.opts = Object.fromEntries(Object.keys(EFFECTS).map(k => [k, true])); }
    this.lightning = new Lightning(this.scene); this.beams = new Beams(this.scene); this.water = new Water(this.g); this.splash = null;
    this.heartPh = 0; this.hurtS = 0; this.lowS = 0; this.dofS = 0; this.aberrS = 0; this.heartEnv = 0; this.focusS = 6; this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3();
    this.buildOverlay();
  }
  setOpt(k, on) { this.opts[k] = !!on; lsSet('from.fxo', JSON.stringify(this.opts)); if (k === 'water') this.water.setEnabled(on); }

  // called by RenderFX.apply(tier), after the post chain is rebuilt
  apply(tier) {
    this.tier = tier; this.cfg = VTIERS[tier] || VTIERS.low;
    if (this.splash) { this.splash.dispose(); this.splash = null; }
    if (this.cfg.splash > 0) this.splash = new Splashes(this.scene, this.cfg.splash);
    this.water.setQuality(!!this.cfg.waterHQ, !!this.cfg.foam); this.water.setEnabled(this.opts.water);
    configureLights(this.g, tier);
  }
  // called by RenderFX.rebuildPost: the combined pass for this tier (null on low: no post chain)
  makePass() {
    this.pass = makePostPass(this.cfg); this.pass.enabled = true; return this.pass;
  }
  // wraps the composer's RenderPass so we can read the depth texture it filled (the texture lives on the buffer the scene is drawn into)
  hookRenderPass(rp) { const o = rp.render.bind(rp); rp.render = (r, wb, rb, ...a) => { if (this.pass && rb && rb.depthTexture) this.pass.uniforms.tDepth.value = rb.depthTexture; return o(r, wb, rb, ...a); }; }
  resize(w, h, pr) { if (this.pass) { const u = this.pass.uniforms; u.uPx.value.set(1 / (w * pr), 1 / (h * pr)); u.uAspect.value = w / h; } }

  // CSS fallback for the low-health vignette when there is no post chain (low tier)
  buildOverlay() {
    const d = this.ov = document.createElement('div'); d.id = 'fxhurt'; d.style.cssText = 'position:fixed;inset:0;z-index:4;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center, rgba(120,0,0,0) 50%, rgba(150,10,10,0.35) 85%, rgba(90,0,0,0.65) 100%)'; document.body.appendChild(d);
  }

  update(dt) {
    const fx = this.fx, g = this.g, F = this.force, o = this.opts, cfg = this.cfg, cam = g.camera, sky = fx.sky.u, t = fx.t;
    const rain = clamp(g.rain || 0, 0, 1), f = clamp(g.f == null ? 1 : g.f, 0, 1), under = !!g.underground, night = 1 - ss(0.0, 0.55, f);
    const sunDir = this._sun || (this._sun = new THREE.Vector3()); sunDir.copy(sky.uSunDir.value);
    // ---- V6 sky: stars + Milky Way fade in with the dark; the old Points stars are retired
    if (!under && night > 0.01) { sky.uHorizon.value.lerp(this._nh || (this._nh = new THREE.Color(0x1a2c52)), night * 0.55); sky.uZenith.value.lerp(this._nz || (this._nz = new THREE.Color(0x0b1a3c)), night * 0.7); }   // dark blue night sky instead of black
    sky.uStars.value = clamp(1 - f * 1.5, 0, 1) * (1 - rain * 0.85) * (under ? 0 : 1) * (g.state === 'dead' ? 0.7 : 1); if (g.stars) g.stars.visible = false;
    // ---- V7 lightning + splashes + fog banks
    const lightOn = o.weather && !under, inside = !!g.inside;
    this.lightning.update(dt, cam.position, lightOn ? rain : 0, lightOn, sunDir);
    if (F.flash != null) this.lightning.flash = F.flash;
    const flash = clamp(this.lightning.flash * (inside ? 0.45 : 1), 0, 1.2);
    sky.uFlash.value = flash; fx.scene.environmentIntensity += flash * 1.8;
    if (this.splash) this.splash.update(dt, t, o.weather && !under && !inside ? rain : 0, lerp(0.15, 1, f) + flash, g.player ? { x: g.player.x, z: g.player.z } : cam.position, g.world, o.weather);
    FX.fogBank.value.set(o.fog && !under ? cfg.fogBank * clamp(0.28 + (g.weather && g.weather.type === 'fog' ? 0.7 : 0) + rain * 0.3 + ss(0.2, 0.0, f) * 0.25 + Math.max(0, 1 - Math.abs((g.clock ? g.clock.min : 720) - g.pack.clock.sunrise) / 70) * 0.4 + Math.max(0, 1 - Math.abs((g.clock ? g.clock.min : 720) - g.pack.clock.sunset) / 60) * 0.3, 0, 1) : 0, fx.t * 0.04);
    // ---- V8 water
    this.water.update(dt, t, { light: lerp(0.12, 1, ss(0.0, 0.8, f)) * (1 - rain * 0.3) + flash * 0.5, rain, sunAmt: sky.uSunAmt.value, moonAmt: sky.uMoonAmt.value, flash, horizon: sky.uHorizon.value, zenith: sky.uZenith.value, sunDir, sunCol: sky.uSunCol.value, moonDir: sky.uMoonDir.value });
    // ---- V5 beams: visible in the dark, much more in fog / rain / underground
    const dens = g.scene.fog ? g.scene.fog.density : 0.01, dark = clamp(1 - f * 1.3, 0, 1) + (g.inside ? 0.2 : 0) + (under ? 1 : 0);
    this.beams.update(g, t, !!o.beams && !!cfg.beams, clamp(dark, 0, 1) * clamp(0.3 + (dens - 0.007) * 30 + rain * 0.25 + (under ? 0.25 : 0), 0.1, 0.9));
    for (const L of [g.torch, g.headL]) if (L.castShadow) L.shadow.autoUpdate = L.intensity > 1;
    // ---- player state -> post uniforms
    const pl = g.player || { hp: 100 }, dead = g.state === 'dead' || g.dead, playing = g.state === 'play' || dead;
    const lowT = F.low != null ? F.low : (playing ? (dead ? 1 : clamp((55 - pl.hp) / 42, 0, 1)) : 0);
    this.lowS += (lowT - this.lowS) * Math.min(1, dt * 4);
    const hurtT = F.hurt != null ? F.hurt : clamp((g.hurtT || 0) / 0.45, 0, 1);
    this.hurtS += (hurtT - this.hurtS) * Math.min(1, dt * (hurtT > this.hurtS ? 30 : 6));
    const bpm = 64 + 62 * this.lowS + 14 * clamp(g.tension || 0, 0, 1); const ph0 = this.heartPh; this.heartPh += dt * bpm / 60;
    const p = this.heartPh % 1; this.heartEnv = this.lowS > 0.02 ? Math.max(Math.exp(-p * 9) * (p < 0.4 ? 1 : 0), 0.65 * Math.exp(-Math.pow((p - 0.33) * 11, 2))) : 0;
    if (!dead && this.lowS > 0.2 && Math.floor(this.heartPh) !== Math.floor(ph0)) { try { window.dispatchEvent(new CustomEvent('from:heartbeat', { detail: { bpm, low: this.lowS } })); } catch (e) { /* no window */ } }
    const tension = F.tension != null ? F.tension : clamp(g.tension || 0, 0, 1);
    const fearK = tension * (g.isNight && g.isNight() ? 1 : 0.5);
    // focus + dof amount: dialogs pull the focus onto the speaker, high tension gives a faint softness at the edges of depth
    const tk = g.talking; let dofT = 0, focus = this.focusS;
    if (tk) { dofT = 1; focus = this._v.set(tk.x, (tk.y || 0) + 1.4, tk.z).distanceTo(cam.position); } else { if (tension > 0.6) dofT = (tension - 0.6) * 1.25; if (g.player) focus = this._v.set(g.player.x, (g.player.y || 0) + 1.2, g.player.z).distanceTo(cam.position); }
    if (F.dof != null) dofT = F.dof;
    this.dofS += (dofT - this.dofS) * Math.min(1, dt * 2.5); this.focusS += (focus - this.focusS) * Math.min(1, dt * 6);
    const aberrT = 0.0016 + fearK * 0.004 + this.hurtS * 0.012 + this.lowS * 0.004; const aberr = F.aberr != null ? F.aberr : (o.lens && cfg.lens ? aberrT : 0.0006);
    // ---- sun on screen
    const toSun = this._v2.copy(sunDir); const fwd = this._v.set(0, 0, -1).applyQuaternion(cam.quaternion); const facing = toSun.dot(fwd);
    const sp = this._v2.copy(cam.position).addScaledVector(sunDir, 500).project(cam);
    const elev = clamp(sunDir.y, 0, 1), lowSun = 0.35 + 0.65 * (1 - ss(0.12, 0.75, elev));
    const rayK = F.ray != null ? F.ray : (o.rays && cfg.rays && !under && !g.inside ? sky.uSunAmt.value * ss(-0.1, 0.35, facing) * lowSun * (sunDir.y > -0.02 ? 1 : 0) * (1 - rain * 0.7) * ss(-0.05, 0.12, sunDir.y) : 0);
    this.rayK = rayK;
    const pass = this.pass;
    if (pass) {
      const u = pass.uniforms; u.uTime.value = t % 100; u.uNear.value = cam.near; u.uFar.value = cam.far; u.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); u.uSunAmt.value = sky.uSunAmt.value * ss(-0.1, 0.4, facing) * (under ? 0 : 1); u.uSunCol.value.copy(sky.uSunCol.value);
      u.uRay.value = rayK; u.uDof.value = o.dof && cfg.dof ? this.dofS : 0; u.uFocus.value = this.focusS; u.uAberr.value = aberr; u.uDirt.value = o.lens && cfg.lens ? 0.55 : 0;
      const hurtOn = o.hurt || F.low != null || F.hurt != null; u.uLow.value = hurtOn ? this.lowS : 0; u.uHeart.value = this.heartEnv; u.uHurt.value = hurtOn ? this.hurtS : 0;
      u.uNight.value = (under ? 0.4 : night) * (g.inside ? 0.5 : 1); u.uFlash.value = flash;
    }
    // low tier: DOM vignette instead of the post pass
    if (this.ov) { const a = !pass && (o.hurt || F.low != null) ? clamp(this.lowS * (0.3 + 0.7 * this.heartEnv) * 0.9 + this.hurtS * 0.8, 0, 1) * 0.85 : 0; this.ov.style.opacity = a > 0.01 ? a.toFixed(3) : '0'; }
    // ---- V6 night readability: slightly brighter moonlit environment so shapes read blue instead of black
    if (!under && night > 0.3) fx.scene.environmentIntensity *= 1 + 0.55 * night * (1 - rain * 0.5);
  }
}
