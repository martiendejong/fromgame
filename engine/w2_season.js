// World II item 1: seasons. One of spring / summer / autumn / winter per run (run seed) that advances every few game days.
// Shader patches (shared uniforms) tint leaves, grass and ground, cover ground, roofs and props with snow and frost; winter makes the
// broadleaf trees bare; falling snow (winter), leaves (autumn) or petals (spring) are a tier gated points system. window.__game.world2.season
import * as THREE from 'three';
import * as S from './scenery.js';
import { propMat, propMatDouble, tierN, reduced, frozen, DOC, cvs, G } from './w2_util.js';
import { smoothstep, lerp, clamp } from './util.js';

export const NAMES = ['summer', 'autumn', 'winter', 'spring'];
export const DAYS_PER_SEASON = 3;
const SEA = {   // target look per season: ground multiplier, leaf tint + mix, plant tint + mix, snow cover, leaves visible
  summer: { g: [1.04, 1.0, 0.9], gm: 1, lt: [0.35, 1.0, 0.2], lm: 0, pt: [0.5, 0.8, 0.3], pm: 0, snow: 0, bare: 0, sun: [1, 1, 1], fog: 0 },
  autumn: { g: [1.2, 0.92, 0.6], gm: 1, lt: [1.0, 0.42, 0.08], lm: 0.88, pt: [0.62, 0.48, 0.18], pm: 0.6, snow: 0, bare: 0, sun: [1.04, 0.93, 0.8], fog: 0.08 },
  winter: { g: [0.86, 0.92, 1.04], gm: 1, lt: [0.6, 0.5, 0.3], lm: 0, pt: [0.55, 0.55, 0.5], pm: 0.65, snow: 1, bare: 1, sun: [0.86, 0.95, 1.12], fog: 0.2 },
  spring: { g: [0.9, 1.1, 0.88], gm: 1, lt: [0.45, 1.0, 0.2], lm: 0.5, pt: [0.45, 1.0, 0.3], pm: 0.3, snow: 0, bare: 0, sun: [1, 1.0, 1.04], fog: 0.05 },
};
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const GL = {
  decl: `uniform float uSnow; uniform vec3 uGMul; uniform vec3 uLTint; uniform float uLMix; uniform vec3 uPTint; uniform float uPMix; uniform float uFrost;`,
  leaf: `#include <color_fragment>
 { float w2l = dot( diffuseColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) * 2.3; vec3 w2a = uLTint * w2l, w2b = vec3( uLTint.r, min( 1.0, uLTint.g * 1.7 ), uLTint.b * 1.4 ) * w2l; diffuseColor.rgb = mix( diffuseColor.rgb, mix( w2a, w2b, smoothstep( 0.35, 0.65, fract( w2l * 41.0 ) ) ), uLMix ); }`,
  plant: `#include <color_fragment>
 { float w2l = dot( diffuseColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) * 2.0; diffuseColor.rgb = mix( diffuseColor.rgb, uPTint * w2l, uPMix ); }`,
  needle: `#include <color_fragment>
 { diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.7, 0.8, 0.82 ) * dot( diffuseColor.rgb, vec3( 0.33 ) ) * 3.0, uSnow * 0.38 ); }`,
  ground: `#include <color_fragment>
 diffuseColor.rgb *= uGMul;`,
  snowTerrain: `#include <normal_fragment_maps>
 if ( uSnow > 0.01 ) { vec3 sUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float sF = smoothstep( 0.4, 0.72, dot( normal, sUp ) );
   float sn = skN( vWWP.xz / 6.0, 911.0 ) * 0.65 + skN( vWWP.xz / 1.7, 2111.0 ) * 0.35; float cover = uSnow * 1.25 - 0.1; sF *= smoothstep( 1.0 - cover, 1.0 - cover + 0.22, sn * 0.9 + 0.2 ) ;
   diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.74, 0.79, 0.86 ), sF ); roughnessFactor = mix( roughnessFactor, 0.85, sF ); }`,
  snowFlat: `#include <normal_fragment_maps>
 if ( uSnow > 0.05 ) { vec3 sUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float sF = smoothstep( 0.45, 0.8, dot( normal, sUp ) ) * smoothstep( 0.05, 0.45, uSnow );
   diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.78, 0.82, 0.88 ), sF ); roughnessFactor = mix( roughnessFactor, 0.8, sF ); }`,
};

export function createSeasons(g) {
  const W = g.world, MAT = S.mats();
  const U = { uSnow: { value: 0 }, uGMul: { value: V3([1, 1, 1]) }, uLTint: { value: V3([1, 1, 1]) }, uLMix: { value: 0 }, uPTint: { value: V3([1, 1, 1]) }, uPMix: { value: 0 }, uFrost: { value: 0 } };
  const SS = { name: 'summer', idx: 0, target: 'summer', U, cur: JSON.parse(JSON.stringify(SEA.summer)), leafMats: [], mode: 'none', particles: null, list: [] };
  const seen = new WeakSet();
  function patch(mat, kind) {
    if (!mat || seen.has(mat)) return; seen.add(mat); const old = mat.onBeforeCompile, k0 = mat.customProgramCacheKey;
    mat.onBeforeCompile = function (sh, r) {
      if (old) old.call(this, sh, r); Object.assign(sh.uniforms, U);
      let f = sh.fragmentShader.replace('void main() {', GL.decl + '\nvoid main() {');
      if (kind === 'leaf') f = f.replace('#include <color_fragment>', GL.leaf); else if (kind === 'plant') f = f.replace('#include <color_fragment>', GL.plant);
      else if (kind === 'needle') f = f.replace('#include <color_fragment>', GL.needle);
      else if (kind === 'ground') f = f.replace('#include <color_fragment>', GL.ground).replace('#include <normal_fragment_maps>', f.includes('skN(') ? GL.snowTerrain : GL.snowFlat);
      else if (kind === 'roof' || kind === 'prop') f = f.replace('#include <normal_fragment_maps>', GL.snowFlat);
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => (k0 ? k0.call(mat) : '') + 'w2' + kind; mat.needsUpdate = true;
  }
  // ground + vegetation + roofs + props
  patch(MAT.terrain, 'ground'); patch(MAT.shoulder, 'ground');
  for (const k of ['leaf', 'leaf2']) if (MAT[k]) { patch(MAT[k], 'leaf'); SS.leafMats.push(MAT[k]); }
  for (const k of ['grass', 'tuft', 'fern', 'bush', 'cover']) patch(MAT[k], 'plant');
  patch(MAT.needle, 'needle');
  for (const k of ['shingle', 'slate', 'metal']) patch(MAT[k], 'roof');
  patch(propMat(), 'prop'); patch(propMatDouble(), 'prop');
  W.group.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material) && o.material.userData && o.material.userData.pbrSet && /shingle|slate|iron/.test(o.material.userData.pbrSet) && !o.material.vertexColors) patch(o.material, 'roof'); });

  // ---- falling particles: snow (winter), leaves (autumn), petals (spring); tier gated, off with reduced motion
  const MAXN = 1500; let pts = null, pos, vel, N = 0;
  function makeParticles() {
    if (!DOC || pts) return; const geo = new THREE.BufferGeometry(); pos = new Float32Array(MAXN * 3); vel = new Float32Array(MAXN * 3); const colr = new Float32Array(MAXN * 3);
    for (let i = 0; i < MAXN; i++) { pos[i * 3] = (Math.random() - 0.5) * 50; pos[i * 3 + 1] = Math.random() * 20; pos[i * 3 + 2] = (Math.random() - 0.5) * 50; vel[i * 3] = Math.random() * 6.28; vel[i * 3 + 1] = 0.6 + Math.random() * 0.9; vel[i * 3 + 2] = Math.random() * 6.28; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colr, 3)); geo.setDrawRange(0, 0);
    const c = cvs(32, 32), x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const tx = new THREE.CanvasTexture(c); pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, map: tx, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, opacity: 0.9 }));
    pts.frustumCulled = false; pts.visible = false; pts.userData.noAO = true; g.scene.add(pts); SS.particles = pts;
  }
  function recolor(mode) {
    if (!pts) return; const a = pts.geometry.attributes.color.array; SS.mode = mode;
    for (let i = 0; i < MAXN; i++) { const r = Math.random(); let c; if (mode === 'snow') c = [1, 1, 1]; else if (mode === 'leaf') c = r < 0.4 ? [0.85, 0.35, 0.08] : r < 0.75 ? [0.9, 0.62, 0.12] : [0.55, 0.25, 0.08]; else c = r < 0.5 ? [1, 0.82, 0.88] : [1, 0.95, 0.96]; a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
    pts.geometry.attributes.color.needsUpdate = true; pts.material.size = mode === 'snow' ? 0.09 : 0.16; pts.material.opacity = mode === 'snow' ? 0.9 : 0.95;
  }
  SS.setSeason = (name, instant) => { if (!SEA[name]) return; SS.target = name; SS.idx = NAMES.indexOf(name); if (instant) { SS.cur = JSON.parse(JSON.stringify(SEA[name])); SS.apply(); } };
  SS.apply = () => {
    const c = SS.cur; U.uSnow.value = clamp(c.snow + (c.frostAdd || 0), 0, 1); U.uGMul.value.set(c.g[0], c.g[1], c.g[2]); U.uLTint.value.set(c.lt[0], c.lt[1], c.lt[2]); U.uLMix.value = c.lm; U.uPTint.value.set(c.pt[0], c.pt[1], c.pt[2]); U.uPMix.value = c.pm;
    const bare = c.bare > 0.5; for (const m of SS.leafMats) m.visible = !bare;   // winter: the broadleaf crowns are gone, the trunks stay
    if (W.water && W.water.material && W.water.material.color) { W.water.material.color.setRGB(lerp(0.11, 0.55, c.snow * 0.6), lerp(0.23, 0.68, c.snow * 0.6), lerp(0.29, 0.75, c.snow * 0.6)); }
  };
  // season for a given game day (run seed picks the starting season)
  SS.seasonFor = day => { const q = new URLSearchParams(location.search).get('season'); if (q && SEA[q]) return q; const seed = (g.story && g.story.seed) || 0; return NAMES[(Math.abs(seed | 0) + Math.floor((Math.max(1, day) - 1) / DAYS_PER_SEASON)) % 4]; };
  let lastDay = -1;
  SS.tick = (dt) => {
    const day = g.clock.day; if (day !== lastDay) { lastDay = day; const n = SS.seasonFor(day); if (!SS._init) { SS._init = true; SS.setSeason(n, true); } else if (n !== SS.target) SS.setSeason(n); }
    const T = SEA[SS.target], c = SS.cur, k = Math.min(1, dt * 0.35); SS.name = SS.target;
    const mixv = (a, b) => a.map((v, i) => lerp(v, b[i], k)); c.g = mixv(c.g, T.g); c.lt = mixv(c.lt, T.lt); c.pt = mixv(c.pt, T.pt); c.sun = mixv(c.sun, T.sun);
    for (const key of ['lm', 'pm', 'snow', 'fog']) c[key] = lerp(c[key], T[key], k); c.bare = T.bare;
    const m = g.clock.min, rise = g.pack.clock.sunrise; const frost = SS.target === 'autumn' ? 0.28 * (1 - smoothstep(rise, rise + 150, m)) * (m < rise + 160 ? 1 : 0) : SS.target === 'spring' ? 0.12 * (1 - smoothstep(rise, rise + 90, m)) * (m < rise + 100 ? 1 : 0) : 0; c.frostAdd = lerp(c.frostAdd || 0, frost, k);
    SS.apply();
    // season light (after the game's updateLight has run this frame)
    if (!g.underground) { const s = c.sun; g.sun.color.r *= s[0]; g.sun.color.g *= s[1]; g.sun.color.b *= s[2]; if (c.snow > 0.02) { g.hemi.intensity *= 1 + 0.04 * c.snow; g.sun.intensity *= 1 - 0.1 * c.snow; } if (c.fog > 0) { g.scene.fog.density *= 1 + c.fog; if (c.snow > 0.05) g.scene.fog.color.lerp(new THREE.Color(0xc9d3dc), 0.18 * c.snow * (g.f || 0)); } }
    if (g.rainMesh && c.snow > 0.5) g.rainMesh.visible = false;   // winter: precipitation falls as snow, not rain
    // particles
    const tn = tierN(), want = SS.target === 'winter' ? 'snow' : SS.target === 'autumn' ? 'leaf' : SS.target === 'spring' ? 'petal' : 'none';
    const base = [0, 260, 700, 1300][tn] * (want === 'snow' ? (0.3 + 0.7 * clamp(g.rain, 0, 1) + 0.0) : want === 'leaf' ? 0.18 : want === 'petal' ? 0.1 : 0);
    N = (reduced() || frozen() || g.underground || want === 'none' || tn === 0) ? 0 : Math.round(base * (want === 'snow' && g.rain > 0.3 ? 1 : want === 'snow' ? 0.35 : 1));
    if (N > 0) { makeParticles(); if (SS.mode !== want) recolor(want); }
    if (!pts) return; pts.visible = N > 0; if (!N) return; pts.geometry.setDrawRange(0, N);
    const cam = g.camera.position, now = performance.now() / 1000, fall = want === 'snow' ? 1.3 : 0.9, wd = 0.7 + Math.sin(now * 0.2) * 0.4;
    for (let i = 0; i < N; i++) { const j = i * 3; pos[j] += (Math.sin(now * vel[j] * 0.4 + vel[j + 2]) * 0.5 + wd) * dt * (want === 'snow' ? 0.6 : 1.6); pos[j + 2] += Math.cos(now * 0.5 + vel[j]) * 0.4 * dt; pos[j + 1] -= vel[j + 1] * fall * dt;
      pos[j + 1] = cam.y - 7 + (((pos[j + 1] - cam.y + 7) % 22) + 22) % 22; pos[j] = cam.x - 25 + (((pos[j] - cam.x + 25) % 50) + 50) % 50; pos[j + 2] = cam.z - 25 + (((pos[j + 2] - cam.z + 25) % 50) + 50) % 50; }
    pts.geometry.attributes.position.needsUpdate = true;
  };
  return SS;
}
