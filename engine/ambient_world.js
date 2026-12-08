// Ambient world life, driven by one tick (called from the atmosphere hook in scenery.js, skipped when window.__freezeFx is set):
// shared wind + cloud shadow + puddle uniforms (W3, W6), fireflies and pollen (W2), chimney smoke that follows the wind (W5),
// lantern glow at dusk (W5), cat's eyes (W6), beacons and the water tower silhouette (W7), and the wildlife manager (W1).
import * as THREE from 'three';
import { WIND, glowTex } from './scenery.js';
import { createWildlife } from './wildlife.js';
import { fbm, smoothstep, lerp, rng } from './util.js';

const TIER_N = { low: 0, medium: 1, high: 2, ultra: 3 };

// a small shader for soft round points: per-point size and alpha, own fog, additive or normal blending
function pointsFX(N, { additive = false, tint = [1, 1, 1] } = {}) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: glowTex() }, uTint: { value: new THREE.Vector3(...tint) }, uScale: { value: 500 }, uFogC: { value: new THREE.Color(0x888888) }, uFogD: { value: 0.01 } },
    vertexShader: 'attribute float aSize; attribute float aAlpha; uniform float uScale; varying float vA; varying float vD; void main() { vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mv; vD = -mv.z; vA = aAlpha; gl_PointSize = clamp( aSize * uScale / max( vD, 0.5 ), 0.0, 96.0 ); }',
    fragmentShader: 'uniform sampler2D uMap; uniform vec3 uTint; uniform vec3 uFogC; uniform float uFogD; varying float vA; varying float vD; void main() { vec4 t = texture2D( uMap, gl_PointCoord ); float f = exp( - uFogD * uFogD * vD * vD ); float a = t.a * vA * ' + (additive ? 'f' : '1.0') + '; if ( a < 0.004 ) discard; vec3 c = uTint * ' + (additive ? '1.0' : 'mix( uFogC, vec3( 1.0 ), f )') + '; gl_FragColor = vec4( c, a ); }',
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.userData.noAO = true; pts.userData.arrays = { pos, size, alpha };
  return pts;
}

export function createAmbient(W, group) {
  const A = { t: 0, wetness: 0, rainSm: 0 }, tmp = new THREE.Vector3(), r = rng(4242);
  const ff = pointsFX(160, { additive: true, tint: [0.75, 1, 0.3] }), ffS = new Float32Array(160 * 4);   // fireflies: x, z offsets live in pos; ffS = phase, speed, home dx, home dz
  const pol = pointsFX(120, { additive: false, tint: [1, 0.97, 0.8] }), polS = new Float32Array(120 * 3);
  const smoke = pointsFX(300, { additive: false, tint: [0.62, 0.62, 0.64] }), emit = [], smokeS = [];
  group.add(ff, pol, smoke);
  for (let i = 0; i < 160; i++) { ffS[i * 4] = r() * 6.28; ffS[i * 4 + 1] = 0.5 + r(); ffS[i * 4 + 2] = r(); ffS[i * 4 + 3] = r(); }
  for (let i = 0; i < 120; i++) { polS[i * 3] = r() * 6.28; polS[i * 3 + 1] = 0.3 + r() * 0.7; polS[i * 3 + 2] = r(); }
  let lastEmitScan = -99, wl = null;
  const wildlife = createWildlife(W, group);
  const place = (arr, i, cx, cz, R) => { arr.pos[i * 3] = cx + (r() - 0.5) * 2 * R; arr.pos[i * 3 + 2] = cz + (r() - 0.5) * 2 * R; };
  // firefly home spots: low wet ground and meadows
  const goodFly = (x, z) => { const y = W.heightAt(x, z); return y > -0.6 && y < 1.6 && W.roadDist(x, z) > 3 || fbm(x / 260, z / 260, 41) > 0.62; };

  A.tick = (dt, cam, G) => {
    A.t += dt; const now = performance.now() / 1000, tier = TIER_N[(G.fx && G.fx.tier) || 'low'] || 0, f = G.f == null ? 1 : G.f, rain = G.rain || 0, fog = G.weather && G.weather.type === 'fog' ? 1 : 0;
    // ---- wind: slow strength variation, stronger in rain; clouds drift with it, their shadows darken the ground in sunlight
    const gustBase = 0.38 + 0.25 * Math.sin(now * 0.021) + 0.17 * Math.sin(now * 0.067 + 1.3) + rain * 0.35 - fog * 0.2; WIND.g.value.z = Math.max(0.08, Math.min(1, gustBase));
    WIND.cl.value.x = 0.34 * smoothstep(0.3, 0.9, f) * (1 - rain * 0.7) * (1 - fog * 0.6); WIND.cl.value.y = 4.5 + WIND.g.value.z * 5; WIND.cl.value.z = 1.6 + WIND.g.value.z * 1.5;
    // ---- puddles: rise while it rains, dry slowly afterwards (~6 game-minutes of real time)
    A.wetness = rain > 0.3 ? Math.min(1, A.wetness + dt * 0.08 * rain) : Math.max(0, A.wetness - dt * 0.006); WIND.pud.value = A.wetness;
    WIND.haze.value = smoothstep(0.55, 0.95, f) * (1 - rain) * (1 - fog);
    const sc = G.scene, fogC = sc && sc.fog ? sc.fog.color : null, fogD = sc && sc.fog ? sc.fog.density : 0.01, night = 1 - smoothstep(0.1, 0.5, f), dusk = smoothstep(0.7, 0.35, f) * smoothstep(-0.05, 0.12, f + 0.05);
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, under = !!G.underground;
    // fog + projection scale for the point systems
    for (const o of [ff, pol, smoke]) { o.visible = !under; const u = o.material.uniforms; if (fogC) u.uFogC.value.copy(fogC); u.uFogD.value = fogD; u.uScale.value = (G.H || 600) / (2 * Math.tan(cam.fov * Math.PI / 360)); }
    // ---- cat's eyes glint a little more at night; lantern glass and glow
    if (W.catsEyes) for (const m of W.catsEyes) m.emissiveIntensity = night * 0.9;
    { const lit = (1 - smoothstep(0.1, 0.5, f)) * (G.blackoutT > 0 ? 0 : 1), flick = 0.9 + 0.1 * Math.sin(now * 9) * Math.sin(now * 2.3), K = W.lanternKit && W.lanternKit(); if (K) { K.glass.color.setRGB(lerp(0.29, 1, lit), lerp(0.25, 0.72, lit), lerp(0.19, 0.3, lit)); K.glow.opacity = lit * 0.85 * flick; } }
    // ---- beacons: alternating red lights on the radio tower, a slow warning light on the water tower; water tower goes dark against the dusk sky
    if (W.beacons) for (const b of W.beacons) { const on = b.slow ? Math.sin(now * 1.1) > 0.2 : (Math.floor(now / 0.9) % 2 === (b.y < 18 ? 0 : 1)); b.m.visible = on && (night > 0.05 || f < 0.8); }
    if (W.silhouette) { const k = lerp(1, 0.22, smoothstep(0.1, 0.45, dusk + night * 0.8)); for (const m of W.silhouette) { m.color.setScalar(k); } }
    // ---- fireflies: dusk and early night, near water and meadows, not in rain; tier-gated count
    { const nF = [40, 80, 120, 160][tier], k = under ? 0 : smoothstep(0.62, 0.3, f) * smoothstep(-0.02, 0.2, f + 0.05 + (1 - night) * 0.2) * (1 - rain) * (1 - fog * 0.5), a = ff.userData.arrays; ff.visible = k > 0.02 && !under;
      if (ff.visible) for (let i = 0; i < 160; i++) { if (i >= nF) { a.alpha[i] = 0; continue; } const ph = ffS[i * 4], sp = ffS[i * 4 + 1];
        let x = a.pos[i * 3], z = a.pos[i * 3 + 2]; if (!a.pos[i * 3 + 1] || Math.hypot(x - cx, z - cz) > 46) { let ok = false; for (let tr = 0; tr < 6 && !ok; tr++) { place(a, i, cx, cz, 40); x = a.pos[i * 3]; z = a.pos[i * 3 + 2]; ok = goodFly(x, z); } a.pos[i * 3 + 1] = 1; }
        x += Math.sin(now * 0.4 * sp + ph) * 0.35 * dt * 3; z += Math.cos(now * 0.33 * sp + ph * 1.7) * 0.35 * dt * 3; a.pos[i * 3] = x; a.pos[i * 3 + 2] = z;
        a.pos[i * 3 + 1] = W.heightAt(x, z) + 0.6 + 0.5 * ffS[i * 4 + 2] + Math.sin(now * 0.7 * sp + ph) * 0.35; const blink = Math.pow(Math.max(0, Math.sin(now * 1.6 * sp + ph * 3)), 3); a.alpha[i] = blink * k; a.size[i] = 0.1; }
      ff.geometry.attributes.position.needsUpdate = ff.geometry.attributes.aAlpha.needsUpdate = ff.geometry.attributes.aSize.needsUpdate = true; }
    // ---- pollen / dust motes by day in the sun, drifting with the wind
    { const nP = [30, 60, 90, 120][tier], k = smoothstep(0.6, 0.95, f) * (1 - rain) * (1 - fog), a = pol.userData.arrays; pol.visible = k > 0.02 && !under; const wz = WIND.g.value;
      if (pol.visible) for (let i = 0; i < 120; i++) { if (i >= nP) { a.alpha[i] = 0; continue; } let x = a.pos[i * 3], y = a.pos[i * 3 + 1], z = a.pos[i * 3 + 2];
        if (Math.hypot(x - cx, z - cz) > 28 || !y) { place(a, i, cx, cz, 24); x = a.pos[i * 3]; z = a.pos[i * 3 + 2]; y = W.heightAt(x, z) + 0.5 + polS[i * 3 + 2] * 4; }
        const sp = polS[i * 3 + 1], ph = polS[i * 3]; x += (wz.x * (0.5 + wz.z * 2) + Math.sin(now * 0.6 * sp + ph) * 0.3) * dt; z += (wz.y * (0.5 + wz.z * 2) + Math.cos(now * 0.5 * sp + ph) * 0.3) * dt; y += Math.sin(now * 0.8 * sp + ph * 2) * 0.12 * dt;
        a.pos[i * 3] = x; a.pos[i * 3 + 1] = y; a.pos[i * 3 + 2] = z; a.size[i] = 0.06 + 0.04 * polS[i * 3 + 2]; a.alpha[i] = k * (0.35 + 0.35 * Math.sin(now * sp * 2 + ph)); }
      pol.geometry.attributes.position.needsUpdate = pol.geometry.attributes.aAlpha.needsUpdate = pol.geometry.attributes.aSize.needsUpdate = true; }
    // ---- chimney smoke: grey puffs that rise, widen, fade and lean with the wind; thicker in the evening and morning, in rain and fog
    if (now - lastEmitScan > 3) { lastEmitScan = now; emit.length = 0; for (const id in W.places) { const p = W.places[id]; if (!p.chimneys || !p.group) continue; if (Math.hypot(p.at[0] - cx, p.at[1] - cz) > 190) continue; if (((Math.abs(Math.round(p.at[0] * 3 + p.at[1])) % 5) === 0)) continue; if (W.occupied && !W.occupied(p)) continue; p.group.updateMatrixWorld(true); for (const c of p.chimneys) { tmp.set(c[0], c[1], c[2]); p.group.localToWorld(tmp); emit.push([tmp.x, tmp.y, tmp.z]); } } }
    { const m = smoke.userData.arrays, per = 12, cold = Math.max(night, dusk, smoothstep(0.7, 0.4, f), rain * 0.7, fog * 0.6), rate = 0.25 + 0.75 * cold, wz = WIND.g.value, nE = Math.min(emit.length, 25);
      smoke.visible = nE > 0 && !under; if (smoke.visible) { while (smokeS.length < nE * per) smokeS.push(r()); const lean = 0.8 + wz.z * 3.2;
        for (let e = 0; e < nE; e++) for (let k = 0; k < per; k++) { const i = e * per + k, age = ((now * 0.25 * (0.8 + smokeS[i] * 0.4) + k / per + smokeS[i]) % 1), s = age * 7 * lean;
          m.pos[i * 3] = emit[e][0] + wz.x * s * 0.55 + Math.sin(age * 6 + smokeS[i] * 9) * 0.15 * age; m.pos[i * 3 + 1] = emit[e][1] + age * 5.5 - s * 0.05; m.pos[i * 3 + 2] = emit[e][2] + wz.y * s * 0.55;
          m.size[i] = 0.7 + age * 3.2; m.alpha[i] = Math.sin(Math.min(1, age * 5) * 1.57) * (1 - age) * (1 - age) * 0.95 * rate * (e % 3 === 0 ? 0.6 : 1); }
        for (let i = nE * per; i < 300; i++) m.alpha[i] = 0; smoke.geometry.attributes.position.needsUpdate = smoke.geometry.attributes.aAlpha.needsUpdate = smoke.geometry.attributes.aSize.needsUpdate = true; } }
    wildlife.tick(dt, cam, G, { tier, f, night, rain, fog, under, now });
  };
  A.wildlife = wildlife;
  return A;
}
