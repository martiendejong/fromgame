// RenderFX: the render pipeline of the game (everything between "scene is up to date" and "pixels on screen").
//  * ACES tone mapping, HDR image-based lighting (CC0 Poly Haven HDRIs: overcast / golden hour / night, procedural fallback)
//  * sun shadows (tight-fit, follows the player, texel-snapped), contact shadows via GTAO
//  * bloom (lamps, windows, torch), colour grade (moody forest, vignette, film grain; tension pulls colour out of the picture), MSAA / FXAA / SMAA
//  * analytic sky dome (gradient, sun and moon discs, clouds), height mist + sun in-scatter in the fog chunk (shaderfx.js)
//  * wet streets and GPU rain when it rains (wetness is a shared uniform, see shaderfx.js)
//  * quality tiers low / medium / high / ultra with an auto mode (GPU sniffing + frame-time watchdog)
// Hooks in game.js: `this.fx = new RenderFX(this)`, `this.fx.render(dt)` instead of renderer.render, `this.fx.resize(w, h)`.
import * as THREE from 'three';
import { EffectComposer } from '../lib/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../lib/addons/postprocessing/RenderPass.js';
import { GTAOPass } from '../lib/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from '../lib/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../lib/addons/postprocessing/OutputPass.js';
import { ShaderPass } from '../lib/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from '../lib/addons/postprocessing/SMAAPass.js';
import { FXAAShader } from '../lib/addons/shaders/FXAAShader.js';
import { HDRLoader } from '../lib/addons/loaders/HDRLoader.js';
import { installShaderFx, FX } from './shaderfx.js';
import { Vis2 } from './vis2.js';   // Visual II (round 2): reflections, clouds, interior light, grade, fog, flare, motion blur, photo mode, cinematics, status effects, sky details
import { VisualFX, EFFECTS } from './fx_visual.js';   // V1..V8 visual polish: god rays, DOF, lens, low-health, beams, night sky, weather, water

installShaderFx();

export const TIERS = {
  low:    { pr: 1,    shadow: 0,    R: 0,  post: false, msaa: 0, bloom: 0, gtao: 0,   aa: 'none', grade: false, rain: 0,    env: true },
  medium: { pr: 1.25, shadow: 1024, R: 55, post: true,  msaa: 0, bloom: 1, gtao: 0,   aa: 'fxaa', grade: true,  rain: 1800, env: true },
  high:   { pr: 1.5,  shadow: 2048, R: 60, post: true,  msaa: 4, bloom: 1, gtao: 0.5, aa: 'msaa', grade: true,  rain: 4000, env: true },
  ultra:  { pr: 2,    shadow: 4096, R: 75, post: true,  msaa: 4, bloom: 2, gtao: 1,   aa: 'smaa', grade: true,  rain: 8000, env: true },
};
const ORDER = ['low', 'medium', 'high', 'ultra'];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

// ------------------------------------------------------------------ sky dome
const SKY_VERT = 'varying vec3 vDir; void main() { vDir = position; vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }';
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uHorizon, uZenith, uSunDir, uSunCol, uMoonDir, uCloudCol;
uniform float uSunAmt, uMoonAmt, uCover, uTime, uStars, uFlash;
float h21( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 5; i ++ ) { s += a * vn( p ); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize( vDir );
  float up = clamp( d.y, 0.0, 1.0 );
  vec3 col = mix( uHorizon, uZenith, pow( up, 0.42 ) );
  col = mix( col, uHorizon * 0.7, smoothstep( 0.0, -0.25, d.y ) );                       // below the horizon: dark haze
  float sd = max( dot( d, uSunDir ), 0.0 ), md = max( dot( d, uMoonDir ), 0.0 );
  col += uSunCol * uSunAmt * ( pow( sd, 5.0 ) * 0.22 + pow( sd, 40.0 ) * 0.5 );          // halo around the sun
  float disc = smoothstep( 0.99935, 0.9997, sd ) * uSunAmt;
  // clouds: one flat layer, projected, lit from the sun side
  vec2 cuv = d.xz / ( d.y * 0.85 + 0.16 );
  float n = fbm( cuv * 0.55 + vec2( uTime * 0.012, uTime * 0.004 ) );
  float dens = smoothstep( 1.0 - uCover, 1.0 - uCover + 0.32, n ) * smoothstep( 0.0, 0.18, d.y );
  vec3 cc = uCloudCol * ( 0.62 + 0.55 * pow( sd, 2.5 ) * uSunAmt + 0.2 * fbm( cuv * 1.7 ) ) + uSunCol * 0.18 * pow( sd, 8.0 ) * uSunAmt;
  col = mix( col, cc, dens * 0.92 );
  col += uSunCol * 6.0 * disc * ( 1.0 - dens * 0.9 );
  float mdisc = smoothstep( 0.99965, 0.9999, md ) * uMoonAmt;
  col += vec3( 0.85, 0.9, 1.0 ) * ( mdisc * 1.6 + pow( md, 60.0 ) * 0.25 * uMoonAmt ) * ( 1.0 - dens * 0.85 );
  col += vec3( 0.5, 0.62, 0.9 ) * uMoonAmt * ( pow( md, 14.0 ) * 0.07 + pow( md, 3.0 ) * 0.012 + pow( md, 500.0 ) * 0.5 ) * ( 1.0 - dens * 0.6 );   // moon glow
  if ( uStars > 0.01 && d.y > -0.03 ) {
    // stars: one jittered point per grid cell in (azimuth * cos(elevation), elevation) space, magnitudes skewed to a few bright ones
    vec2 sp = vec2( atan( d.z, d.x ), asin( clamp( d.y, -1.0, 1.0 ) ) ); sp.x *= cos( sp.y );
    vec3 gn = normalize( vec3( 0.35, 0.78, -0.52 ) ), gx = normalize( cross( gn, vec3( 0.0, 1.0, 0.0 ) ) ), gy = cross( gn, gx );
    float gl = dot( d, gn ); vec2 gp = vec2( atan( dot( d, gy ), dot( d, gx ) ), gl );
    float band = exp( - gl * gl / 0.022 ), cl = fbm( gp * vec2( 3.0, 10.0 ) + 4.0 ), lane = smoothstep( 0.4, 0.72, fbm( gp * vec2( 6.0, 16.0 ) + vec2( 9.0, 2.0 ) ) );
    float core = exp( - ( 1.0 - cos( gp.x - 0.6 ) ) * 3.0 );
    float mw = band * ( 0.3 + 0.9 * cl ) * ( 1.0 - 0.6 * lane * exp( - gl * gl / 0.007 ) ) * ( 0.7 + 0.8 * core );
    vec3 mwc = mix( vec3( 0.42, 0.52, 0.8 ), vec3( 0.95, 0.78, 0.55 ), core * 0.7 ) * mw * 0.16;
    vec2 gs = sp * 150.0, cid = floor( gs ), cf = fract( gs ) - 0.5; float hh = h21( cid ), hj = h21( cid + 17.3 ), hk = h21( cid + 41.9 );
    float have = step( 1.0 - ( 0.045 + band * 0.1 ), hh * 0.999 + 0.0005 ); vec2 jit = vec2( hj, hk ) - 0.5; jit *= 0.6;
    float sdist = length( cf - jit ), mag = pow( h21( cid + 5.5 ), 5.0 );
    float star = have * smoothstep( 0.2, 0.0, sdist ) * ( 0.35 + mag * 4.0 ) * ( 0.8 + 0.2 * sin( uTime * ( 1.5 + hk * 3.0 ) + hj * 50.0 ) );
    vec3 stc = mix( vec3( 0.7, 0.8, 1.0 ), vec3( 1.0, 0.85, 0.65 ), hk );
    float vis = uStars * ( 1.0 - dens * 0.97 ) * ( 1.0 - clamp( pow( md, 20.0 ) * 1.5 * uMoonAmt, 0.0, 0.9 ) ) * smoothstep( -0.03, 0.18, d.y );
    col += ( stc * star * 1.1 + mwc ) * vis;
  }
  if ( uFlash > 0.001 ) col = col * ( 1.0 + uFlash * 0.5 ) + vec3( 0.5, 0.58, 0.82 ) * uFlash * ( 0.08 + dens * 0.9 * ( 0.6 + 0.4 * fbm( cuv * 2.0 ) ) );   // lightning lights the clouds from inside
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function makeSky() {
  const u = { uHorizon: { value: new THREE.Color(0x8a9a9a) }, uZenith: { value: new THREE.Color(0x6f8aa8) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.9, 0.7) }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uCloudCol: { value: new THREE.Color(0xdad6cf) }, uSunAmt: { value: 1 }, uMoonAmt: { value: 0 }, uCover: { value: 0.5 }, uTime: { value: 0 }, uStars: { value: 0 }, uFlash: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false }));
  m.renderOrder = -1000; m.frustumCulled = false; m.userData.noShadow = true; m.name = 'skydome'; return { mesh: m, u };
}

// ------------------------------------------------------------------ colour grade (display referred, after OutputPass)
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVig: { value: 0.42 }, uSat: { value: 0.93 }, uWarm: { value: 1 }, uContrast: { value: 1.05 }, uAspect: { value: 1.7 }, uRes: { value: new THREE.Vector2(1280, 720) }, uSepia: { value: 0.1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: `
varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVig, uSat, uWarm, uContrast, uAspect, uSepia; uniform vec2 uRes;
float h( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) + uTime ) * 43758.5453 ); }
void main() {
  vec2 q = vUv - 0.5; float r2 = dot( q, q );
  vec2 off = q * r2 * 0.004;                                                              // faint lens fringing at the edges
  vec3 c = vec3( texture2D( tDiffuse, vUv + off ).r, texture2D( tDiffuse, vUv ).g, texture2D( tDiffuse, vUv - off ).b );
  float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
  c = mix( vec3( l ), c, uSat );
  c = mix( c, l * vec3( 1.12, 0.98, 0.78 ), uSepia );                                      // a breath of old-photograph warmth
  c *= mix( vec3( 1.0 ), vec3( 1.05, 1.0, 0.93 ), smoothstep( 0.35, 0.95, l ) * uWarm );   // warm highlights
  c += vec3( -0.004, 0.003, 0.014 ) * ( 1.0 - smoothstep( 0.0, 0.3, l ) ) * uWarm;         // cool shadows
  c = ( c - 0.5 ) * uContrast + 0.5;
  q.x *= uAspect; c *= 1.0 - uVig * smoothstep( 0.32, 0.95, length( q ) * 1.25 );
  c += ( h( vUv * uRes ) - 0.5 ) * uGrain * ( 1.0 - l * 0.7 );
  gl_FragColor = vec4( max( c, 0.0 ), 1.0 );
}`,
};

// ------------------------------------------------------------------ rain (GPU streaks that wrap around the camera)
function makeRain(n) {
  const pos = new Float32Array(n * 6), seed = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) { const a = Math.random(), b = Math.random(), c = Math.random(), s = 0.7 + Math.random() * 0.6; for (let k = 0; k < 2; k++) { const o = i * 6 + k * 3; seed[o] = a; seed[o + 1] = b; seed[o + 2] = c; pos[o] = k; pos[o + 1] = s; pos[o + 2] = 0; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uAmt: { value: 0 }, uWind: { value: new THREE.Vector2(0.5, 0.2) }, uColor: { value: new THREE.Color(0.75, 0.82, 0.9) } },
    vertexShader: `attribute vec3 aSeed; uniform float uT, uAmt; uniform vec2 uWind; varying float vA;
      void main() { float end = position.x, spd = position.y; vec3 box = vec3( 46.0, 28.0, 46.0 );
        vec3 p = aSeed * box; p.y = mod( p.y - uT * 17.0 * spd, box.y );
        p.x = mod( p.x - cameraPosition.x + box.x * 0.5 + uT * uWind.x * 3.0, box.x ) - box.x * 0.5 + cameraPosition.x;
        p.z = mod( p.z - cameraPosition.z + box.z * 0.5 + uT * uWind.y * 3.0, box.z ) - box.z * 0.5 + cameraPosition.z;
        p.y += cameraPosition.y - 8.0;
        vec3 v = normalize( vec3( uWind.x, -3.2, uWind.y ) );
        p += v * ( end * -0.55 * spd );
        float vis = step( fract( aSeed.x * 37.17 + aSeed.z * 91.3 + aSeed.y * 5.7 ), uAmt );
        vA = ( 0.1 + 0.2 * ( 1.0 - end ) ) * vis; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
    fragmentShader: ['varying float vA;', 'uniform vec3 uColor;', 'void main() {', ' gl_FragColor = vec4( uColor, vA );', '#include <tonemapping_fragment>', '#include <colorspace_fragment>', '}'].join('\n'),
    transparent: true, depthWrite: false, fog: false,
  });
  const m = new THREE.LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 50; m.userData.noShadow = true; m.name = 'fxrain'; return m;
}

export class RenderFX {
  constructor(game) {
    const g = this.g = game, r = this.r = g.renderer; this.scene = g.scene; this.camera = g.camera;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.sky = makeSky(); this.scene.add(this.sky.mesh);
    this.pm = new THREE.PMREMGenerator(r); this.envs = {}; this.envKey = null; this.envFade = 1; this.envWant = 'overcast';
    this.buildFallbackEnvs(); this.loadHdris(); this.envKey = 'overcast'; this.scene.environment = this.envs.overcast;
    this.seen = new WeakSet(); this.scanT = 0; this.t = 0; this.frameEMA = 16; this.slowT = 0; this.fastT = 0; this.warm = 0; this.curTier = null; this.rain = null; this.rainN = 0;
    this.fogXBase = FX.fogX.value.clone(); this.wetNow = 0; this.vis = new VisualFX(this); this.vis2 = new Vis2(this);
    // user setting: auto | low | medium | high | ultra  (URL ?q=... wins, not stored)
    const url = new URLSearchParams(location.search).get('q'); this.setting = ORDER.includes(url) || url === 'auto' ? url : (lsGet('from.q') || 'auto');
    if (!ORDER.includes(this.setting) && this.setting !== 'auto') this.setting = 'auto';
    this.urlForced = !!url; this.autoMax = this.detect();
    this.apply(this.setting === 'auto' ? this.autoMax : this.setting);
    this.buildUI(); this.resize(window.innerWidth, window.innerHeight);
  }

  // ---- hardware sniffing: swiftshader/software -> low, integrated/mobile -> medium, otherwise high
  detect() {
    try {
      const gl = this.r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), name = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
      this.gpu = name;
      if (/swiftshader|llvmpipe|software|basic render|softpipe/i.test(name)) return 'low';
      if (/Android|iPhone|iPad/i.test(navigator.userAgent) || /Mali|Adreno|PowerVR|Apple GPU/i.test(name)) return 'medium';
      if (/Intel.*(HD|UHD|Iris)|Microsoft Basic/i.test(name)) return 'medium';
    } catch (e) { /* ignore */ }
    return 'high';
  }

  // ---- environments
  gradEnv(top, hor, bot) {
    const s = new THREE.Scene(), mat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: { value: new THREE.Color(top) }, h: { value: new THREE.Color(hor) }, b: { value: new THREE.Color(bot) } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform vec3 t,h,b; void main(){ float y = normalize(d).y; vec3 c = y > 0. ? mix(h, t, pow(y, .5)) : mix(h, b, pow(-y, .5)); gl_FragColor = vec4(c, 1.); }' });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat)); const t = this.pm.fromScene(s, 0, 0.1, 100).texture; mat.dispose(); return t;
  }
  buildFallbackEnvs() { this.envs.overcast = this.gradEnv(0xa9b4c0, 0xd3d6d2, 0x6b6a62); this.envs.golden = this.gradEnv(0x7f94b8, 0xffb878, 0x4a3a30); this.envs.night = this.gradEnv(0x0a1226, 0x1c2438, 0x0b0c10); this.hdr = {}; }
  loadHdris() {
    const L = new HDRLoader();
    for (const k of ['overcast', 'golden', 'night']) L.load('assets/env/' + k + '.hdr', tx => { tx.mapping = THREE.EquirectangularReflectionMapping; const t = this.pm.fromEquirectangular(tx).texture; tx.dispose(); this.envs[k] = t; this.hdr[k] = true; if (this.envKey === k) this.scene.environment = t; }, undefined, e => { console.warn('HDRI ' + k + ' not loaded, using the procedural sky light', e && e.message || e); });
  }

  // ---- quality
  apply(name) {
    const T = TIERS[name]; if (!T) return; this.tier = name; this.T = T; const r = this.r, g = this.g;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, T.pr)); this.pr = r.getPixelRatio();
    r.shadowMap.enabled = T.shadow > 0;
    const sun = g.sun, was = sun.castShadow; sun.castShadow = T.shadow > 0;
    if (T.shadow > 0) {
      sun.shadow.mapSize.set(T.shadow, T.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      const c = sun.shadow.camera; c.left = -T.R; c.right = T.R; c.top = T.R; c.bottom = -T.R; c.near = 1; c.far = 300; c.updateProjectionMatrix();
      sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.05 * (T.R / 60); sun.shadow.radius = 2.5;
    }
    g.moon.castShadow = name === 'ultra'; if (name === 'ultra') { g.moon.shadow.mapSize.set(2048, 2048); const c = g.moon.shadow.camera; c.left = -50; c.right = 50; c.top = 50; c.bottom = -50; c.near = 1; c.far = 300; c.updateProjectionMatrix(); g.moon.shadow.bias = -0.0004; g.moon.shadow.normalBias = 0.05; }
    if (was !== sun.castShadow) this.scene.traverse(o => { if (o.material) { for (const m of [].concat(o.material)) m.needsUpdate = true; } });
    this.vis.apply(name); this.vis2.apply(name); this.rebuildPost(); this.rebuildRain(); this.refreshUI(); this.frameEMA = 16; this.warm = 0;
  }
  setQuality(s) { this.setting = s; lsSet('from.q', s); this.apply(s === 'auto' ? this.autoMax : s); }
  setTier(s) { this.setQuality(s); }   // public hook: 'auto' | 'low' | 'medium' | 'high' | 'ultra' (the auto watchdog keeps working in 'auto')
  setEffect(k, on) { this.vis.setOpt(k, on); this.refreshPanel(); }   // per-effect toggle (rays, dof, lens, hurt, beams, weather, water, fog)
  cycleQuality() { const all = ['auto', ...ORDER]; this.setQuality(all[(all.indexOf(this.setting) + 1) % all.length]); }

  rebuildPost() {
    const T = this.T, r = this.r;
    if (this.composer) { this.composer.dispose(); this.composer = null; }
    this.gtao = null; this.bloom = null; this.grade = null; this.fxaa = null; this.vis.pass = null; this.visPass = null; this.vis2.pass = null;
    if (!T.post) { r.toneMapping = THREE.ACESFilmicToneMapping; return; }
    const w = this.W || window.innerWidth, h = this.H || window.innerHeight, pr = this.pr;
    const needDepth = !!(this.vis.cfg.rays || this.vis.cfg.dof);   // god rays / DOF read the scene depth
    const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: T.msaa, depthBuffer: true });
    if (needDepth) { rt.depthTexture = new THREE.DepthTexture(w * pr, h * pr); rt.depthTexture.type = THREE.UnsignedIntType; }
    const c = this.composer = new EffectComposer(r, rt); c.setPixelRatio(pr); c.setSize(w, h);
    const rp = new RenderPass(this.scene, this.camera); this.vis.hookRenderPass(rp); c.addPass(rp);
    if (T.gtao) {
      const p = this.gtao = new GTAOPass(this.scene, this.camera, w * pr * T.gtao, h * pr * T.gtao);
      { const sz = p.setSize.bind(p), k = T.gtao; p.setSize = (a, b) => sz(a * k, b * k); p.setSize(w * pr / 1, h * pr / 1); }   // composer resizes every pass to full size: keep the AO at its own scale
      p.output = GTAOPass.OUTPUT.Default; p.blendIntensity = 0.95;
      p.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.2, thickness: 1.5, scale: 1.1, samples: T.gtao >= 1 ? 16 : 10, distanceFallOff: 1.0, screenSpaceRadius: false });
      p.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
      const orig = p._renderOverride.bind(p), sky = this.sky.mesh, rain = () => this.rain;   // keep the sky dome and rain out of the G-buffer
      p._renderOverride = (...a) => { sky.visible = false; const rv = rain(), rvis = rv && rv.visible; if (rv) rv.visible = false; orig(...a); sky.visible = true; if (rv) rv.visible = rvis; };
      c.addPass(p);
    }
    if (T.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(w * pr * 0.5, h * pr * 0.5), 0.55, 0.7, 0.8); c.addPass(this.bloom); }
    this.visPass = this.vis.makePass(); c.addPass(this.visPass);   // V1-V4, V6, V7 in linear HDR, before tone mapping
    { const p2 = this.vis2.makePass(); if (p2) c.addPass(p2); }   // Visual II pass: grade, lens flare, motion blur, status warp
    c.addPass(new OutputPass());
    if (T.grade) { this.grade = new ShaderPass(GradeShader); c.addPass(this.grade); }
    if (T.aa === 'fxaa') { this.fxaa = new ShaderPass(FXAAShader); c.addPass(this.fxaa); }
    if (T.aa === 'smaa') c.addPass(new SMAAPass());
    this.setPostSize();
  }
  setPostSize() { if (this.vis) this.vis.resize(this.W, this.H, this.pr); if (this.vis2) this.vis2.resize(); if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / (this.W * this.pr), 1 / (this.H * this.pr)); if (this.grade) { const u = this.grade.uniforms; u.uAspect.value = this.W / this.H; u.uRes.value.set(this.W * this.pr, this.H * this.pr); } }
  resize(w, h) { this.W = w; this.H = h; this.r.setPixelRatio(this.pr || 1); if (this.composer) { this.composer.setPixelRatio(this.pr); this.composer.setSize(w, h); } this.setPostSize(); }

  rebuildRain() {
    if (this.rain) { this.scene.remove(this.rain); this.rain.geometry.dispose(); this.rain.material.dispose(); this.rain = null; }
    this.rainN = this.T.rain; if (this.rainN > 0) { this.rain = makeRain(this.rainN); this.rain.visible = false; this.scene.add(this.rain); }
  }

  // ---- shadow flags for everything the world / other modules add to the scene (throttled scan)
  scan() {
    this.scene.traverse(o => {
      if (this.seen.has(o)) return; this.seen.add(o);
      if (!o.isMesh || o.userData.noShadow) return;
      const mats = [].concat(o.material || []), trans = mats.some(m => m && (m.transparent || m.opacity < 1 || m.isMeshBasicMaterial));
      o.receiveShadow = !mats.some(m => m && m.isMeshBasicMaterial); if (trans) { o.castShadow = false; return; }
      let big = false; if (o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); big = o.geometry.boundingSphere && o.geometry.boundingSphere.radius > 400; }
      o.castShadow = !big;
    });
  }

  // ---- per-frame state: sky, light, fog, wetness, shadows (reads the game's own clock / weather, never writes game state)
  update(dt) {
    this.vis2.pre(dt);   // photo mode / cinematic camera + fog restore, before anything reads the camera
    const g = this.g, sc = this.scene, cam = this.camera, clock = g.pack.clock, m = g.clock ? g.clock.min : 720;
    if (!(typeof window !== 'undefined' && window.__freezeFx)) this.t += dt; FX.time.value = this.t;   // __freezeFx: deterministic frames for tests (clouds, grain, rain)
    const f = clamp(g.f == null ? 1 : g.f, 0, 1), rain = clamp(g.rain || 0, 0, 1), under = !!g.underground;
    const dusk = clamp(Math.max(0, 1 - Math.abs(m - clock.sunset) / 55) + Math.max(0, 1 - Math.abs(m - clock.sunrise) / 55), 0, 1);
    const sunDir = new THREE.Vector3().subVectors(g.sun.position, g.sun.target.position).normalize();
    const px = g.player ? g.player.x : 0, pz = g.player ? g.player.z : 0;
    // texel-snapped shadow frustum
    if (this.T.shadow > 0 && g.sun.castShadow) {
      const tx = (2 * this.T.R) / this.T.shadow, up = Math.abs(sunDir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up, sunDir).normalize(), upv = new THREE.Vector3().crossVectors(sunDir, right).normalize(), tgt = g.sun.target.position;
      const a = Math.round(tgt.dot(right) / tx) * tx, b = Math.round(tgt.dot(upv) / tx) * tx, d = tgt.dot(sunDir), sn = right.clone().multiplyScalar(a).addScaledVector(upv, b).addScaledVector(sunDir, d);
      const delta = sn.sub(tgt); g.sun.position.add(delta); tgt.add(delta);
      g.sun.shadow.autoUpdate = g.sun.intensity > 0.05 && !under; g.sun.shadow.needsUpdate = true;
    }
    if (g.moon.castShadow) { g.moon.target.position.set(px, 0, pz); if (!g.moon.target.parent) sc.add(g.moon.target); }
    if (g.moon.castShadow) g.moon.shadow.autoUpdate = g.moon.intensity > 0.2 && !under;
    // sky
    const U = this.sky.u, hor = sc.fog.color, night = new THREE.Color(0x050c20), dayZ = new THREE.Color(0x7690b4), dullZ = new THREE.Color(0x8b949c), duskZ = new THREE.Color(0x4a5f88);
    const zen = night.clone().lerp(dayZ.clone().lerp(dullZ, rain * 0.8).lerp(duskZ, dusk * 0.5), f);
    U.uHorizon.value.copy(hor); U.uZenith.value.copy(zen); U.uSunDir.value.copy(sunDir);
    U.uSunCol.value.copy(g.sun.color).multiplyScalar(1.0); U.uSunAmt.value = f * (1 - rain * 0.85) * (sunDir.y > -0.05 ? 1 : 0);
    const md = new THREE.Vector3().subVectors(g.moon.position, new THREE.Vector3(px, 0, pz)).normalize(); U.uMoonDir.value.copy(md); U.uMoonAmt.value = clamp(1 - f * 1.6, 0, 1) * (1 - rain * 0.9);
    U.uCloudCol.value.setRGB(0.07, 0.085, 0.12).lerp(new THREE.Color(0xe2ded6), f).lerp(new THREE.Color(0xf0b890), dusk * 0.45 * f);
    U.uCover.value = clamp(0.42 + rain * 0.5 + (g.weather && g.weather.type === 'fog' ? 0.3 : 0), 0, 0.95); U.uTime.value = this.t; this.sky.mesh.position.copy(cam.position);
    this.sky.mesh.visible = !under && !(g.state === 'dead');
    // fog extras: low mist (stronger at dawn/dusk and in fog weather), in-scatter toward the sun
    const mist = (0.5 + dusk * 1.4 + rain * 0.6) * (g.weather && g.weather.type === 'fog' ? 2.2 : 1) * (under ? 0 : 1);
    FX.fogX.value.set(0.17, mist, (g.player ? (g.player.y || 0) : 0) - 0.4, under ? 0 : (0.9 * f * (1 - rain * 0.7) + 0.25 * dusk)); FX.sunDir.value.copy(sunDir); FX.sunCol.value.copy(g.sun.color).multiplyScalar(0.55);
    // wetness eases in and out
    this.wetNow += ((rain > 0.15 ? rain : 0) - this.wetNow) * Math.min(1, dt * (rain > 0.15 ? 0.25 : 0.04)); FX.wet.value = under ? 0 : this.wetNow;
    // environment (IBL): swap through a short fade; indoors / underground / dark = dimmer
    const want = f < 0.18 ? 'night' : (dusk > 0.35 && rain < 0.5 ? 'golden' : 'overcast');
    if (want !== this.envWant) this.envWant = want;
    if (this.envKey !== this.envWant) { this.envFade -= dt * 3.5; if (this.envFade <= 0) { this.envKey = this.envWant; this.scene.environment = this.envs[this.envKey]; this.envFade = 0; } }
    else this.envFade = Math.min(1, this.envFade + dt * 1.6);
    if (!this.scene.environment && this.envs[this.envWant]) { this.envKey = this.envWant; this.scene.environment = this.envs[this.envKey]; }
    const base = { overcast: 0.5, golden: 0.8, night: 0.5 }[this.envKey || 'overcast'];
    const indoor = g.inside ? 0.4 : 1;
    sc.environmentIntensity = under ? 0.12 : base * this.envFade * indoor * (this.envKey === 'overcast' ? (0.35 + 0.65 * f) * (1 - 0.3 * f * (1 - rain)) : 1);
    if (!under && g.hemi.intensity !== this._hemiSet) { g.hemi.intensity *= 0.4; this._hemiSet = g.hemi.intensity; }   // the HDR supplies most of the ambient light (guard: once per game update)
    if (g.sun.intensity !== this._sunSet) { g.sun.intensity *= 1.3; this._sunSet = g.sun.intensity; }   // keys read stronger against the dimmer ambient
    // grade + bloom follow the light
    if (this.bloom) { this.bloom.threshold = lerp(0.82, 1.15, f); this.bloom.strength = (this.T.bloom > 1 ? 0.42 : 0.32) * lerp(1.0, 0.8, f); this.bloom.radius = 0.5; }
    if (this.grade) { const u = this.grade.uniforms; u.uTime.value = this.t % 100; const tn = clamp(g.tension || 0, 0, 1) * (g.isNight && g.isNight() ? 1 : 0.5); u.uSat.value = lerp(0.86, 0.95, f) - 0.14 * tn; u.uSepia.value = 0.015 + 0.03 * rain; u.uVig.value = lerp(0.58, 0.42, f) + 0.22 * tn; u.uWarm.value = 0.55; u.uContrast.value = 1.06 + 0.05 * tn; }
    this.camera.near = 0.15;
    // rain
    if (this.rain) {
      const show = rain > 0.05 && !under && !g.inside, u = this.rain.material.uniforms; this.rain.visible = show; u.uT.value = this.t; u.uAmt.value = rain; u.uColor.value.setRGB(0.7, 0.78, 0.88).multiplyScalar(0.5 + 0.7 * f);
      if (show && g.rainMesh) g.rainMesh.visible = false;   // our streaks replace the old points
    }
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.8; this.scan(); }
    this.vis.update(dt);   // visual polish effects (after everything above so it can layer on the light / sky state)
    this.vis2.update(dt);  // Visual II (after vis: it adjusts fog, sky and the shared pass uniforms)
  }

  // snap the environment to what the current light wants (tests / after a time jump): no fade
  settle() { this.update(0); this.envKey = this.envWant; this.scene.environment = this.envs[this.envKey]; this.envFade = 1; this.wetNow = clamp(this.g.rain || 0, 0, 1) > 0.15 ? this.g.rain : 0; }

  // ---- the frame
  render(dt) {
    const t0 = performance.now(); dt = clamp(dt || 0, 0, 0.1);   // (the first rAF timestamp can precede the loop's own clock: negative dt)
    this.update(dt);
    if (this.composer) { this.composer.render(dt); } else this.r.render(this.scene, this.camera);
    // watchdog: if the frame time stays high step the quality down (auto mode only); gentle step up when there is lots of headroom
    if (this.setting === 'auto' && !this.urlForced) {
      this.warm += dt; const ft = dt * 1000; this.frameEMA = lerp(this.frameEMA, Math.min(ft, 120), 0.05);
      if (this.warm > 4) {
        if (this.frameEMA > 30) { this.slowT += dt; this.fastT = 0; } else if (this.frameEMA < 15 && ORDER.indexOf(this.tier) < ORDER.indexOf(this.autoMax)) { this.fastT += dt; this.slowT = 0; } else { this.slowT = 0; this.fastT = 0; }
        if (this.slowT > 3 && this.tier !== 'low') { const t = ORDER[ORDER.indexOf(this.tier) - 1]; this.autoMax = t; this.apply(t); this.slowT = 0; }
        else if (this.fastT > 20) { this.apply(ORDER[ORDER.indexOf(this.tier) + 1]); this.fastT = 0; }
      }
    }
    this.cpuMs = performance.now() - t0;
  }

  // ---- settings pill (bottom right)
  buildUI() {
    const b = this.btn = document.createElement('button'); b.id = 'fxq'; b.title = 'Graphics settings (click to open, shift+click cycles the quality)';
    b.style.cssText = 'position:fixed;right:12px;bottom:40px;z-index:30;font-size:12px;padding:3px 9px;opacity:.65;border-radius:12px;pointer-events:auto';
    b.onclick = e => { if (e.shiftKey) this.cycleQuality(); else this.togglePanel(); }; b.onmouseenter = () => b.style.opacity = 1; b.onmouseleave = () => b.style.opacity = .65;
    document.body.appendChild(b); this.refreshUI();
  }
  // settings panel: quality tier + one switch per visual effect
  togglePanel(open) {
    if (!this.panel) {
      const p = this.panel = document.createElement('div'); p.id = 'fxpanel'; p.hidden = true;
      p.style.cssText = 'position:fixed;right:12px;bottom:68px;z-index:31;background:rgba(10,12,16,.92);color:#dfe5e0;font:12px sans-serif;padding:10px 12px;border:1px solid #3a4540;border-radius:8px;min-width:200px;pointer-events:auto';
      document.body.appendChild(p);
    }
    this.panel.hidden = open === undefined ? !this.panel.hidden : !open; this.refreshPanel();
  }
  refreshPanel() {
    const p = this.panel; if (!p || p.hidden) return; const h = [];
    h.push('<b>Graphics quality</b><div style="margin:4px 0 8px">' + ['auto', ...ORDER].map(t => `<label style="margin-right:6px"><input type="radio" name="fxt" value="${t}"${this.setting === t ? ' checked' : ''}> ${t}</label>`).join('') + '</div><b>Effects</b>');
    for (const k of Object.keys(EFFECTS)) h.push(`<div><label><input type="checkbox" data-k="${k}"${this.vis.opts[k] ? ' checked' : ''}> ${EFFECTS[k]}</label></div>`);
    p.innerHTML = h.join(''); p.onchange = e => { const t = e.target; if (t.name === 'fxt') this.setTier(t.value); else if (t.dataset.k) this.setEffect(t.dataset.k, t.checked); };
  }
  refreshUI() { if (this.btn) this.btn.textContent = 'Graphics: ' + (this.setting === 'auto' ? 'Auto (' + this.tier + ')' : this.tier[0].toUpperCase() + this.tier.slice(1)); this.refreshPanel(); }
}
