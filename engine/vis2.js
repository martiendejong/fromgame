// vis2.js: Visual II orchestrator (round 2). Owned by RenderFX (`fx.vis2`); reads the game, never writes game state (the one exception is photo mode, which pauses it).
// Hooks in render.js: construct after `this.vis`, `pre(dt)` at the start of update, `update(dt)` at its end, `apply(tier)` from apply(), `makePass()` from rebuildPost(),
// `resize()` from setPostSize(). Everything else lives in the vis2_*.js / cine.js modules:
//   vis2_env.js    sky patch (clouds, colour bands), grade targets, biome fog, valley mist, haze rings, shadow edge fade, contact blobs
//   vis2_light.js  window occupancy glow, lamp pools, real lamp lights, torch flicker + cookie
//   vis2_sky.js    shooting stars, aircraft lights, birds at dusk
//   vis2_status.js bleeding / poison screen, cold breath, engine heat shimmer
//   vis2_post.js   the pass: grade, sun lens flare + streaks, motion blur, wobble, heat
//   vis2_photo.js  F9 photo mode, F8 hide HUD;   cine.js camera director + letterbox
// Debug / test overrides: fx.vis2.force = { mb: 0..1, flare: 0..1, heat: 0..1 }, fx.vis2.status.force.bleeding = 1, fx.vis2.dyn.lock = true
import * as THREE from 'three';
import { makeVis2Pass } from './vis2_post.js';
import { Env, patchShadowChunk } from './vis2_env.js';
import { Lights } from './vis2_light.js';
import { SkyThings } from './vis2_sky.js';
import { Status } from './vis2_status.js';
import { Photo } from './vis2_photo.js';
import { Cine } from './cine.js';
import { FX } from './shaderfx.js';

patchShadowChunk();   // before the first material compiles

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const S = () => (typeof window !== 'undefined' && window.__settings) || {};

// what each tier pays for (all numbers are counts or 0..1 strengths; 0 = off)
export const V2TIERS = {
  low:    { post: 0, mb: 0, flare: 0, clouds: 0, haze: 0, mist: 0,   contact: 4,  pools: 1, lights: 1, flicker: 1, cookie: 0, meteors: 0, aircraft: 1, birds: 5,  breath: 4, refl: 0 },
  medium: { post: 1, mb: 5, flare: 1, clouds: 1, haze: 1, mist: 0.7, contact: 6,  pools: 1, lights: 1, flicker: 1, cookie: 0, meteors: 1, aircraft: 1, birds: 7,  breath: 6, refl: 0.6 },
  high:   { post: 1, mb: 8, flare: 1, clouds: 1, haze: 2, mist: 1,   contact: 8,  pools: 1, lights: 1, flicker: 1, cookie: 1, meteors: 1, aircraft: 1, birds: 9,  breath: 8, refl: 1 },
  ultra:  { post: 1, mb: 12, flare: 1, clouds: 1, haze: 3, mist: 1,  contact: 12, pools: 1, lights: 1, flicker: 1, cookie: 1, meteors: 1, aircraft: 1, birds: 11, breath: 8, refl: 1.25 },
};

export class Vis2 {
  constructor(fx) {
    this.fx = fx; this.g = fx.g; this.cfg = V2TIERS.low; this.pass = null; this.force = {}; this.env = new Env(this); this.light = new Lights(this); this.sky = new SkyThings(this); this.status = new Status(this); this.photo = new Photo(this); this.cine = new Cine(this);
    this.g.cine = this.cine; this.g.photo = this.photo;
    this.dyn = { scale: 1, ft: 16, cool: 0, warm: 0, good: 0, lock: false, base: 1 }; this.prevYaw = null; this.mbAmt = 0; this.mbSide = 0; this.sunScr = new THREE.Vector3(); this._f = new THREE.Vector3(); this._c = new THREE.Color(1, 0.5, 0.25); this.ctx = {};
  }
  apply(tier) {
    this.tier = tier; const c = this.cfg = V2TIERS[tier] || V2TIERS.low; FX.refl.value = c.refl;
    this.env.apply(tier, c); this.light.apply(tier, c); this.sky.apply(tier, c); this.status.apply(tier, c);
    this.dyn.base = this.fx.pr; this.dyn.scale = 1; this.dyn.warm = 0; this.dyn.good = 0;
  }
  makePass() { this.pass = this.cfg.post ? makeVis2Pass(this.cfg) : null; if (this.pass) this.resize(); return this.pass; }
  resize() { const fx = this.fx; if (this.pass && fx.W) { const u = this.pass.uniforms; u.uPx.value.set(1 / (fx.W * fx.pr), 1 / (fx.H * fx.pr)); u.uAspect.value = fx.W / fx.H; } }

  // start of RenderFX.update: put the camera where photo mode / a cinematic shot wants it, so every later effect sees the final camera
  pre(dt) {
    this.env.restoreFog(); const cam = this.g.camera;
    if (this.g.world && (this.photo.update(dt) || this.cine.apply(dt))) { cam.updateMatrixWorld(true); this.fx.sky.mesh.position.copy(cam.position); }
  }

  context(dt) {
    const fx = this.fx, g = this.g, ck = g.pack.clock, m = g.clock ? g.clock.min : 720, f = clamp(g.f == null ? 1 : g.f, 0, 1), c = this.ctx;
    c.dt = dt; c.t = fx.t; c.f = f; c.night = 1 - ss(0.0, 0.55, f); c.rain = clamp(g.rain || 0, 0, 1); c.under = !!g.underground; c.inside = !!g.inside; c.m = m; c.isNight = f < 0.35; c.cam = g.camera;
    c.dusk = clamp(Math.max(0, 1 - Math.abs(m - ck.sunset) / 55) + Math.max(0, 1 - Math.abs(m - ck.sunrise) / 55), 0, 1); c.dawn = Math.max(0, 1 - Math.abs(m - ck.sunrise - 5) / 60);
    c.reduced = !!S().reducedMotion; c.px = g.player ? g.player.x : 0; c.pz = g.player ? g.player.z : 0; c.tier = this.tier; return c;
  }

  update(dt) {
    const g = this.g; if (!g.world) return; const fx = this.fx, c = this.context(dt), cfg = this.cfg, F = this.force, cam = g.camera, sky = fx.sky.u;
    FX.skyH.value.copy(sky.uHorizon.value); FX.skyZ.value.copy(sky.uZenith.value); FX.sunAmt.value = sky.uSunAmt.value * (1 - c.rain);   // shared with the puddle / glass reflection
    this.env.update(c); this.env.contact(c); this.light.update(c); this.sky.update(c); this.status.update(c);
    if (g.state === 'play') this.cine.auto(c);
    this.tuneResolution(dt);
    const pass = this.pass; if (!pass) return; const u = pass.uniforms, vp = fx.vis.pass, photo = this.photo.active;
    u.uTime.value = fx.t % 100; u.uNear.value = cam.near; u.uFar.value = cam.far; u.tDepth.value = vp ? vp.uniforms.tDepth.value : null; u.uDepthOK.value = u.tDepth.value ? 1 : 0;
    // grade
    u.uTint.value.copy(this.env.tint); u.uLift.value.copy(this.env.lift); u.uSat.value = this.env.sat;
    // god-ray colour follows the light (orange at the horizon)
    if (vp) vp.uniforms.uSunCol.value.lerp(this._c, c.dusk * 0.5);
    // sun lens flare: only with the sun in front of the camera, above the horizon; the shader tests it against the depth buffer
    const sd = sky.uSunDir.value, fwd = this._f.set(0, 0, -1).applyQuaternion(cam.quaternion), facing = sd.dot(fwd), sp = this.sunScr.copy(cam.position).addScaledVector(sd, 500).project(cam);
    u.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
    const flare = F.flare != null ? F.flare : (cfg.flare && !c.under && S().lensFlare !== false ? sky.uSunAmt.value * ss(0.1, 0.5, facing) * ss(-0.03, 0.08, sd.y) * (1 - c.rain * 0.8) * (1.15 - 0.4 * ss(0.2, 0.8, sd.y)) : 0);
    u.uFlare.value = flare * (sp.z < 1 ? 1 : 0); u.uSunCol.value.copy(sky.uSunCol.value).lerp(this._c, c.dusk * 0.4);
    // motion blur: car speed (radial) + camera turn rate (sideways), centre stays sharp
    const mbOff = c.reduced || S().motionBlur === false || photo || this.cine.active || g.paused || dt <= 0;
    let rad = 0, side = 0;
    if (!mbOff && cfg.mb) {
      const v = g.inCar ? Math.abs(g.car.v || 0) : 0; rad = clamp((v - 9) / 24, 0, 1) * 0.11; const yaw = Math.atan2(fwd.x, fwd.z);
      if (this.prevYaw !== null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const hf = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect); side = clamp(Math.abs(d) * 0.5 / hf, 0, 0.05) * (Math.abs(d) / Math.max(dt, 1e-3) < 4 ? 1 : 0); }
      this.prevYaw = yaw;
    } else this.prevYaw = null;
    if (F.mb != null) rad = F.mb * 0.11;
    this.mbAmt += (rad - this.mbAmt) * Math.min(1, dt * 6 + (dt === 0 ? 1 : 0)); this.mbSide += (side - this.mbSide) * Math.min(1, dt * 12 + (dt === 0 ? 1 : 0));
    u.uMB.value.set(this.mbAmt, this.mbSide, 1);
    // status
    u.uWarp.value = photo ? 0 : this.status.warp || 0; const h = photo ? null : this.status.hood(cam);
    if (h) { u.uHeat.value = F.heat != null ? F.heat : h.amt; u.uHeatC.value.set(h.x, h.y); u.uHeatR.value = h.r; } else u.uHeat.value = 0;
    // photo mode: depth of field slider drives the existing DOF pass
    if (photo && vp) { vp.uniforms.uDof.value = this.photo.dof * (fx.vis.cfg.dof ? 1 : 0); vp.uniforms.uFocus.value = this.photo.focus; }
  }

  // ---- dynamic resolution (item 13b): in auto quality, scale the render resolution down in small steps when the frame time spikes, up again when there is headroom.
  // The tier watchdog in RenderFX keeps working on top of this (it only fires if even 0.55x cannot hold the frame rate).
  tuneResolution(dt) {
    const d = this.dyn, fx = this.fx; if (!fx.W || dt <= 0) return;
    const auto = fx.setting === 'auto' && !fx.urlForced && S().dynRes !== false && !d.lock;
    if (!auto) { if (d.scale !== 1 && !d.lock) this.setScale(1); return; }
    d.ft += (Math.min(dt * 1000, 100) - d.ft) * 0.1; d.warm += dt; d.cool -= dt; if (d.warm < 3 || this.g.state !== 'play' || this.g.paused) return;
    if (d.ft > 26 && d.cool <= 0 && d.scale > 0.56) { this.setScale(Math.max(0.55, d.scale - 0.15)); d.cool = 1.2; d.good = 0; }
    else if (d.ft < 14 && d.scale < 1) { d.good += dt; if (d.good > 5 && d.cool <= 0) { this.setScale(Math.min(1, d.scale + 0.15)); d.cool = 3; d.good = 0; } } else d.good = 0;
  }
  setScale(s) { const d = this.dyn, fx = this.fx; d.scale = s; fx.pr = Math.max(0.5, d.base * s); fx.resize(fx.W, fx.H); }
  // manual hook for tests / the settings UI: fx.vis2.setDynScale(0.7) pins the scale, setDynScale() releases it
  setDynScale(s) { if (s === undefined) { this.dyn.lock = false; return; } this.dyn.lock = true; this.setScale(clamp(s, 0.5, 1)); }
  setStatus(kind, amount) { this.status.force[kind] = amount; }
}
