// vis2_env.js (Visual II): atmosphere.
//  * item 2  sky dome patch: cloud self shadows, sunrise / sunset colour bands, burning cloud undersides, a high cirrus layer, god-ray colouring
//  * item 5  colour grading per time of day and per place (cave cold, church warm, forest green-teal, tension desaturated), smoothly blended
//  * item 6  per-biome fog colour and density, valley mist at dawn, haze layers on distant ridges (aerial perspective)
//  * item 12 shadow edge fade (shader chunk patch) + soft contact blobs under people and cars (also on the low tier, which has no shadow map)
// Nothing here is random per chunk: biome noise reads the same folded coordinates as the world, so the road loop seam stays invisible.
import * as THREE from 'three';
import { fbm } from './util.js';
import { FX } from './shaderfx.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ shadow edge fade (global chunk patch, runs once at import, before any material compiles)
let patched = false;
export function patchShadowChunk() {
  if (patched) return; patched = true;
  try {
    let s = THREE.ShaderChunk.shadowmap_pars_fragment, from = 0, n = 0;
    for (;;) {
      const i = s.indexOf('float getShadow(', from); if (i < 0) break;
      const r = s.indexOf('return mix( 1.0, shadow, shadowIntensity );', i); if (r < 0) break;
      const rep = 'float fxEdge = 1.0 - smoothstep( 0.72, 1.0, max( abs( shadowCoord.x - 0.5 ), abs( shadowCoord.y - 0.5 ) ) * 2.0 );\n\t\t\treturn mix( 1.0, shadow, shadowIntensity * fxEdge );';   // shadows fade out over the last quarter of the map instead of being cut
      s = s.slice(0, r) + rep + s.slice(r + 'return mix( 1.0, shadow, shadowIntensity );'.length); from = r + rep.length; n++;
    }
    if (n) THREE.ShaderChunk.shadowmap_pars_fragment = s;
  } catch (e) { console.warn('shadow edge fade not installed', e && e.message); }
}

// ------------------------------------------------------------------ sky patch
function patchSky(sky) {
  const m = sky.mesh.material; let f = m.fragmentShader;
  const a1 = 'uniform float uSunAmt, uMoonAmt, uCover, uTime, uStars, uFlash;', a2 = '  col = mix( col, cc, dens * 0.92 );';
  if (f.indexOf(a1) < 0 || f.indexOf(a2) < 0) return false;
  f = f.replace(a1, a1 + '\nuniform float uDusk, uCloudQ;');
  f = f.replace(a2, `  if ( uCloudQ > 0.5 ) {
    float nS = fbm( cuv * 0.55 + vec2( uTime * 0.012, uTime * 0.004 ) + uSunDir.xz * 0.45 / max( uSunDir.y + 0.35, 0.3 ) );
    float shd = clamp( ( nS - n ) * 2.6 + 0.35, 0.0, 1.0 );                                      // cloud mass toward the sun shades this patch
    cc *= mix( 1.0, 0.56, shd * smoothstep( 0.1, 0.5, dens ) );
    vec3 bandC = mix( vec3( 1.0, 0.45, 0.18 ), vec3( 0.86, 0.36, 0.52 ), smoothstep( 0.0, 0.4, d.y ) );
    cc = mix( cc, cc * bandC * 1.7 + bandC * 0.05, uDusk * clamp( 0.25 + 0.75 * pow( sd, 1.5 ), 0.0, 1.0 ) * 0.8 );   // cloud undersides burn orange and pink
    float hz = exp( - d.y * d.y * 38.0 ), sdw = 0.15 + 0.85 * pow( sd, 2.0 );
    col += bandC * uDusk * hz * sdw * 0.5 * ( 1.0 - dens * 0.6 );                                // sunrise / sunset colour band along the horizon
    col += vec3( 0.35, 0.28, 0.5 ) * uDusk * smoothstep( 0.0, 0.5, d.y ) * ( 1.0 - smoothstep( 0.5, 0.9, d.y ) ) * 0.06;   // violet belt above it
    vec2 c2 = d.xz / ( d.y * 0.45 + 0.12 );
    float ci = smoothstep( 0.52, 0.85, fbm( c2 * vec2( 0.18, 0.9 ) + vec2( uTime * 0.004, 0.0 ) ) ) * smoothstep( 0.08, 0.3, d.y ) * ( 0.45 - uCover * 0.3 );   // high cirrus streaks
    col = mix( col, cc * 1.08 + uSunCol * 0.1 * uDusk, ci * ( 1.0 - dens ) * ( 0.35 + 0.65 * uSunAmt + 0.3 ) );
  }
` + a2);
  m.fragmentShader = f; m.uniforms.uDusk = { value: 0 }; m.uniforms.uCloudQ = { value: 0 }; m.needsUpdate = true; return true;
}

// ------------------------------------------------------------------ haze rings (aerial perspective on far ridges)
function hazeRing(r, h, op) {
  const geo = new THREE.CylinderGeometry(r, r, h, 40, 1, true);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: { uCol: { value: new THREE.Color(0x9aa8aa) }, uOp: { value: op } },
    vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'varying float vY; uniform vec3 uCol; uniform float uOp; void main() { float a = smoothstep( 0.0, 0.34, vY ) * ( 1.0 - smoothstep( 0.34, 1.0, vY ) ); gl_FragColor = vec4( uCol, a * uOp );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = -500; m.userData.noShadow = true; m.userData.noAO = true; m.name = 'vis2haze'; return m;
}

// ------------------------------------------------------------------ contact blob texture
function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.45, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Env {
  constructor(v) {
    this.v = v; this.fx = v.fx; this.g = v.g; this.skyOk = patchSky(this.fx.sky);
    this.tint = new THREE.Vector3(1, 1, 1); this.lift = new THREE.Vector3(); this.sat = 1;
    this.haze = []; this.blobs = []; this.fogSet = null; this.biome = { dens: 0.5, meadow: 0, bog: 0 }; this._col = new THREE.Color(); this._old = new THREE.Color(); this._tgt = new THREE.Color(); this.blobT = null;
  }
  apply(tier, cfg) {
    this.cfg = cfg; this.fx.sky.u.uCloudQ.value = cfg.clouds ? 1 : 0;
    for (const h of this.haze) { this.fx.scene.remove(h); h.geometry.dispose(); h.material.dispose(); } this.haze = [];
    for (let i = 0; i < cfg.haze; i++) { const h = hazeRing(300 + i * 150, 90, 0.22 - i * 0.04); this.haze.push(h); this.fx.scene.add(h); }
  }
  // biome mix at a world position (same noise as the forest placement, z folded the way the loop seam folds it)
  biomeAt(x, z) {
    const LP = this.g.world && this.g.world.loop; if (LP && z >= LP.zc) z -= LP.P;
    return { dens: fbm(x / 210, z / 210, 77), meadow: ss(0.62, 0.72, fbm(x / 260, z / 260, 41)), bog: ss(0.6, 0.7, fbm(x / 330, z / 330, 12)) };
  }
  update(c) {
    const g = this.g, fx = this.fx, sc = fx.scene, U = fx.sky.u, dt = c.dt, under = c.under, m = c.m, ck = g.pack.clock, cfg = this.cfg;
    U.uDusk.value = this.skyOk ? c.dusk : 0;
    // ---- place awareness for the grade and the fog
    const px = c.px, pz = c.pz, place = g.world && g.world.placeAt ? g.world.placeAt(px, pz) : null, inChurch = !!(place && /church/.test(place.id)) && c.inside, inTown = Math.hypot(px, pz) < 150 || !!place;
    if (!this._bt || (this._bt -= dt) <= 0) { this._bt = 0.5; this.biome = this.biomeAt(px, pz); } const B = this.biome;
    const forest = !inTown && !under ? ss(0.45, 0.65, B.dens) * (1 - B.meadow) : 0, tn = clamp(g.tension || 0, 0, 1) * (c.isNight ? 1 : 0.5);
    // ---- grade targets
    const f = c.f, golden = c.dusk * (1 - c.night * 0.5), dawn = Math.max(0, 1 - Math.abs(m - ck.sunrise - 5) / 60), eve = Math.max(0, 1 - Math.abs(m - ck.sunset + 10) / 60);
    const t = [1, 1, 1], l = [0, 0, 0]; let sat = 1;
    const add = (r, gg, b, w) => { t[0] *= lerp(1, r, w); t[1] *= lerp(1, gg, w); t[2] *= lerp(1, b, w); };
    add(1.07, 1.0, 0.9, eve * f); add(1.02, 0.99, 1.07, dawn * f); sat *= 1 + 0.07 * golden;      // golden hour warm, dawn cool and pink
    add(0.9, 0.98, 1.12, c.night * (under ? 0 : 1)); sat *= 1 - 0.1 * c.night; l[2] += 0.004 * c.night;
    add(0.92, 1.05, 1.02, forest * 0.8); sat *= 1 + 0.03 * forest;                                  // forest: green-teal
    add(1.04, 1.03, 0.94, B.meadow * (inTown ? 0 : 0.7) * f);
    if (under) { add(0.8, 0.93, 1.14, 1); sat *= 0.78; l[2] += 0.006; }                             // caves: cold, drained
    if (inChurch) { add(1.12, 1.02, 0.84, 1); sat *= 1.05; l[0] += 0.004; }                          // church: warm candle light
    add(0.96, 0.99, 1.04, tn * 0.8); sat *= 1 - 0.2 * tn;                                            // tension: cooler and drained
    sat *= 1 - 0.1 * clamp(g.rain || 0, 0, 1);
    const k = 1 - Math.exp(-dt * 1.4), cur = this.tint; if (dt <= 0) { cur.set(t[0], t[1], t[2]); this.lift.set(l[0], l[1], l[2]); this.sat = sat; } else { cur.x += (t[0] - cur.x) * k; cur.y += (t[1] - cur.y) * k; cur.z += (t[2] - cur.z) * k; this.lift.x += (l[0] - this.lift.x) * k; this.lift.y += (l[1] - this.lift.y) * k; this.lift.z += (l[2] - this.lift.z) * k; this.sat += (sat - this.sat) * k; }
    // ---- fog: biome tint + density, valley mist at dawn (rewrites what the game set this frame; remembers its own write so a paused game does not compound it)
    if (!under && sc.fog) {
      const fog = sc.fog; this.restoreFog();
      const d0 = fog.density, c0 = fog.color.clone(), o = this._old.copy(fog.color);
      const bog = B.bog * (inTown ? 0 : 1), mead = B.meadow * (inTown ? 0 : 1), height = ss(6, 26, g.world ? g.world.heightAt(px, pz) : 0);
      const dens = 1 + 0.16 * forest + 0.55 * bog - 0.14 * mead - 0.18 * height + 0.5 * this.valley(c, dawn);
      this._tgt.setRGB(0.52, 0.66, 0.6).multiplyScalar(0.55 + 0.45 * f);   // green-grey in the dark forest
      fog.color.lerp(this._tgt, 0.22 * forest * (1 - c.night * 0.6)); this._tgt.setRGB(0.75, 0.72, 0.52).multiplyScalar(0.5 + 0.5 * f); fog.color.lerp(this._tgt, 0.2 * bog); this._tgt.setRGB(0.8, 0.82, 0.74).multiplyScalar(0.55 + 0.45 * f); fog.color.lerp(this._tgt, 0.12 * mead);
      this._tgt.setRGB(0.96, 0.78, 0.72); fog.color.lerp(this._tgt, 0.18 * this.valley(c, dawn) * f);   // dawn mist catches pink light
      fog.density = d0 * dens; this.fogSet = { d: fog.density, d0, c: fog.color.clone(), c0 };
      U.uHorizon.value.add(this._col.copy(fog.color).sub(o));   // the sky horizon follows the tint
      const dv = this.valley(c, dawn); FX.fogX.value.y += dv * 2.6; if (cfg.mist) FX.fogBank.value.x = Math.max(FX.fogBank.value.x, dv * 0.85 * cfg.mist);
    } else this.fogSet = null;
    // ---- haze rings: lighter and bluer than the fog, they tint whatever lies beyond them
    for (let i = 0; i < this.haze.length; i++) {
      const h = this.haze[i]; h.visible = !under && !c.inside; if (!h.visible) continue; h.position.set(fx.camera.position.x, (g.world ? g.world.heightAt(px, pz) : 0) + 14 + i * 4, fx.camera.position.z);
      const u = h.material.uniforms; u.uCol.value.copy(sc.fog.color).lerp(this._tgt.setRGB(0.62, 0.74, 0.9), 0.3 + i * 0.12).multiplyScalar(1.12); u.uOp.value = (0.2 - i * 0.045) * (0.55 + 0.45 * f) * (1 + 0.5 * dawn) * (1 - clamp(g.rain || 0, 0, 1) * 0.5);
    }
  }
  // called at the start of RenderFX.update: if the game did not rewrite the fog this frame (paused) take our own write back out first
  restoreFog() { const fog = this.fx.scene.fog, fs = this.fogSet; if (!fog || !fs) return; if (fog.density === fs.d) fog.density = fs.d0; if (fog.color.equals(fs.c)) fog.color.copy(fs.c0); this.fogSet = null; }
  valley(c, dawn) { const g = this.g; if (c.under || c.inside) return 0; const hgt = g.world ? g.world.heightAt(c.px, c.pz) : 0; return dawn * (1 - ss(2, 14, hgt)) * (1 - clamp(g.rain || 0, 0, 1) * 0.5); }

  // ---- contact blobs: dark soft discs under every person and car (cheap; they also cover the low tier, which has no shadow map)
  contact(c) {
    const g = this.g, sc = this.fx.scene, cfg = this.cfg; if (!this.blobT) this.blobT = blobTex();
    const list = []; if (cfg.contact) {
      const add = (x, z, y, r, s, a) => { if (Math.hypot(x - c.px, z - c.pz) < 45) list.push([x, z, y, r, s, a || 0]); };
      if (g.player && !g.inCar && g.state !== 'title') add(g.player.x, g.player.z, g.player.y || 0, 0.55, 1);
      for (const n of g.npcs || []) if (n.alive && n.h && n.h.group.visible) add(n.x, n.z, n.h.group.position.y, 0.5, 0.9);
      for (const cr of g.creatures || []) if (cr.h && cr.h.group.visible && !(cr.down > 0)) add(cr.x, cr.z, cr.h.group.position.y, 0.55, 0.95);
      if (g.car && g.car.g && g.car.g.visible) add(g.car.x, g.car.z, g.car.g.position.y, 2.1, 1.25, g.car.a);
      for (const v of g.vehicles || []) if (v.g && v.g.visible !== false && v.x !== undefined) add(v.x, v.z, v.g.position.y, 2.0, 1.2, v.a);
    }
    while (this.blobs.length < Math.min(list.length, cfg.contact || 0)) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.blobT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, opacity: 0.6, fog: false })); b.renderOrder = 2; b.userData.noShadow = true; b.userData.noAO = true; b.frustumCulled = false; sc.add(b); this.blobs.push(b); }
    const light = c.f * (1 - clamp(g.rain || 0, 0, 1) * 0.5) * (c.inside ? 0.5 : 1);
    for (let i = 0; i < this.blobs.length; i++) {
      const b = this.blobs[i], e = list[i]; if (!e) { b.visible = false; continue; }
      const gy = g.world ? g.world.heightAt(e[0], e[1]) : 0, y = Math.max(gy, e[2] - 0.02) + 0.04; b.visible = true; b.position.set(e[0], y, e[1]); b.scale.set(e[3] * 2.4, 1, e[3] * 2.4 * (e[4] > 1.1 ? 2.0 : 1));
      b.rotation.y = e[5]; b.material.opacity = Math.min(0.75, (0.2 + 0.4 * light) * e[4] * 0.7);
    }
  }
}
