// fx_water.js (V8): replaces the flat water plane by a living surface: animated ripple normals, fresnel reflection of the (analytic) sky,
// sun / moon glints, depth tint and shore foam. A small height map of the terrain around the camera (rebuilt in slices) drives depth + foam.
import * as THREE from 'three';
import { FX } from './shaderfx.js';

const SIZE = 128, EXT = 128;         // texels, metres covered (1 m per texel)
const LEVEL = -0.9;                  // water plane height (world.js)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const VERT = `varying vec3 vW;
#include <fog_pars_vertex>
void main() { vec4 wp = modelMatrix * vec4( position, 1.0 ); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const FRAG = `varying vec3 vW;
uniform float uT, uLight, uRain, uSunAmt, uMoonAmt, uFlash, uFoam;
uniform vec3 uSkyH, uSkyZ, uSunDir, uSunCol, uMoonDir, uDeep, uShallow;
uniform sampler2D uHeight; uniform vec3 uOrg;
float h21( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float wh( vec2 p ) {
  float t = uT;
  float h = vn( p * 0.35 + vec2( t * 0.07, t * 0.03 ) ) * 0.5 + vn( p * 0.9 + vec2( -t * 0.11, t * 0.08 ) ) * 0.28;
  #ifdef WATER_HQ
  h += vn( p * 2.3 + vec2( t * 0.23, -t * 0.17 ) ) * 0.12 + vn( p * 5.1 - vec2( t * 0.3, t * 0.2 ) ) * 0.05 * ( 1.0 + uRain * 2.5 );
  #endif
  return h;
}
#include <fog_pars_fragment>
void main() {
  vec3 V = normalize( cameraPosition - vW ); float dist = length( cameraPosition - vW );
  float e = 0.12; vec2 p = vW.xz;
  float h0 = wh( p ), hx = wh( p + vec2( e, 0.0 ) ), hz = wh( p + vec2( 0.0, e ) );
  float amp = ( 0.55 + uRain * 0.5 ) * ( 1.0 - smoothstep( 40.0, 240.0, dist ) * 0.85 );
  vec3 n = normalize( vec3( ( h0 - hx ) / e * amp * 0.5, 1.0, ( h0 - hz ) / e * amp * 0.5 ) );
  vec3 R = reflect( - V, n ); R.y = abs( R.y );
  float F = 0.03 + 0.97 * pow( 1.0 - clamp( dot( n, V ), 0.0, 1.0 ), 5.0 );
  // sky reflection (same gradient as the sky dome) + a few clouds + sun / moon glints
  vec3 sky = mix( uSkyH, uSkyZ, pow( clamp( R.y, 0.0, 1.0 ), 0.42 ) );
  float cl = smoothstep( 0.45, 0.8, vn( R.xz / ( R.y + 0.25 ) * 1.3 + uT * 0.01 ) ); sky = mix( sky, uSkyH * 1.25 + 0.05, cl * 0.35 * smoothstep( 0.0, 0.3, R.y ) );
  float sd = max( dot( R, uSunDir ), 0.0 ), md = max( dot( R, uMoonDir ), 0.0 );
  sky += uSunCol * uSunAmt * ( pow( sd, 700.0 ) * 14.0 + pow( sd, 60.0 ) * 0.6 + pow( sd, 6.0 ) * 0.12 );
  sky += vec3( 0.7, 0.8, 1.0 ) * uMoonAmt * ( pow( md, 900.0 ) * 6.0 + pow( md, 80.0 ) * 0.25 );
  sky += vec3( 0.5, 0.58, 0.8 ) * uFlash * 0.8;
  // depth + foam from the terrain height map (0.0 = at the water line, negative = under water)
  vec2 tuv = ( vW.xz - uOrg.xy ) / uOrg.z + 0.5; float inside = step( 0.02, min( min( tuv.x, tuv.y ), min( 1.0 - tuv.x, 1.0 - tuv.y ) ) );
  float d = ( texture2D( uHeight, clamp( tuv, 0.0, 1.0 ) ).r * 3.0 - 2.5 ); d = mix( -2.5, d, inside );    // depth below the surface is -d
  float depth = clamp( -d, 0.0, 2.5 );
  vec3 body = mix( uShallow, uDeep, smoothstep( 0.0, 1.6, depth ) ) * uLight;
  float foam = 0.0;
  if ( uFoam > 0.5 ) {
    float wob = ( h0 - 0.4 ) * 0.22 + sin( uT * 0.9 + p.x * 0.7 + p.y * 0.5 ) * 0.04;
    float band = 1.0 - smoothstep( 0.0, 0.42, depth + wob );
    float tex = smoothstep( 0.35, 0.75, vn( p * 3.2 + vec2( uT * 0.25, 0.0 ) ) * 0.6 + vn( p * 8.0 - uT * 0.3 ) * 0.4 );
    float rim = 1.0 - smoothstep( 0.0, 0.07, depth + wob * 0.5 );
    foam = clamp( band * tex * 0.85 + rim * 0.8, 0.0, 1.0 ) * inside * ( 1.0 - smoothstep( 30.0, 90.0, dist ) );
  }
  vec3 col = mix( body, sky * mix( 0.55, 1.0, uLight ), F );
  col = mix( col, vec3( 0.82, 0.88, 0.9 ) * ( 0.18 + 0.82 * uLight ) + sky * 0.1, foam );
  float alpha = clamp( mix( 0.45, 0.93, smoothstep( 0.05, 1.1, depth ) ) + F * 0.4 + foam * 0.5, 0.0, 1.0 );
  gl_FragColor = vec4( col, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Water {
  constructor(game) {
    this.g = game; this.mesh = null; this.back = new Uint8Array(SIZE * SIZE); this.front = new Uint8Array(SIZE * SIZE).fill(0);
    this.tex = new THREE.DataTexture(this.front, SIZE, SIZE, THREE.RedFormat, THREE.UnsignedByteType); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping; this.tex.needsUpdate = true;
    this.org = new THREE.Vector3(1e9, 1e9, EXT); this.job = null; this.hq = true; this.foam = true; this.enabled = true;
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uT: { value: 0 }, uLight: { value: 1 }, uRain: { value: 0 }, uSunAmt: { value: 1 }, uMoonAmt: { value: 0 }, uFlash: { value: 0 }, uFoam: { value: 1 },
        uSkyH: { value: new THREE.Color() }, uSkyZ: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.9, 0.7) }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
        uDeep: { value: new THREE.Color(0x0e2a38) }, uShallow: { value: new THREE.Color(0x2c5a58) }, uHeight: { value: this.tex }, uOrg: { value: this.org },
      }]),
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, fog: true, defines: { WATER_HQ: '' },
    });
    this.mat.uniforms.uHeight.value = this.tex;
  }
  attach(mesh) { if (this.mesh === mesh) return; this.mesh = mesh; this.orig = mesh.material; mesh.material = this.mat; mesh.userData.noShadow = true; mesh.receiveShadow = false; mesh.castShadow = false; }
  setEnabled(on) { this.enabled = on; if (this.mesh) this.mesh.material = on ? this.mat : this.orig; }
  setQuality(hq, foam) {
    this.hq = hq; this.foam = foam; const had = 'WATER_HQ' in this.mat.defines; if (hq && !had) { this.mat.defines.WATER_HQ = ''; this.mat.needsUpdate = true; } else if (!hq && had) { delete this.mat.defines.WATER_HQ; this.mat.needsUpdate = true; }
    this.mat.uniforms.uFoam.value = foam ? 1 : 0;
  }
  // rebuild the height map in slices (rows per call), swap when complete
  pump(cam, rows) {
    const W = this.g.world; if (!W || !W.heightAt) return;
    if (!this.job) {
      const dx = cam.x - this.org.x, dz = cam.z - this.org.y;
      if (Math.max(Math.abs(dx), Math.abs(dz)) < 26 && this.org.x < 1e8) return;
      this.job = { cx: Math.round(cam.x / 8) * 8, cz: Math.round(cam.z / 8) * 8, row: 0, min: 1e9 };
    }
    const J = this.job, x0 = J.cx - EXT / 2, z0 = J.cz - EXT / 2;
    for (let n = 0; n < rows && J.row < SIZE; n++, J.row++) {
      for (let c = 0; c < SIZE; c++) { const h = W.heightAt(x0 + (c + 0.5) * (EXT / SIZE), z0 + (J.row + 0.5) * (EXT / SIZE)); const d = h - LEVEL; if (d < J.min) J.min = d; this.back[J.row * SIZE + c] = clamp(Math.round((d + 2.5) / 3 * 255), 0, 255); }
    }
    if (J.row >= SIZE) { this.front.set(this.back); this.tex.needsUpdate = true; this.org.set(J.cx, J.cz, EXT); this.hasWater = J.min < 0.6; this.job = null; }
  }
  update(dt, t, st) {
    const g = this.g; if (!this.mesh && g.world && g.world.water) this.attach(g.world.water); if (!this.mesh || !this.enabled) return;
    const u = this.mat.uniforms; u.uT.value = t; u.uLight.value = st.light; u.uRain.value = st.rain; u.uSunAmt.value = st.sunAmt; u.uMoonAmt.value = st.moonAmt; u.uFlash.value = st.flash;
    u.uSkyH.value.copy(st.horizon); u.uSkyZ.value.copy(st.zenith); u.uSunDir.value.copy(st.sunDir); u.uSunCol.value.copy(st.sunCol); u.uMoonDir.value.copy(st.moonDir);
    this.pump(g.camera.position, this.foam ? 10 : 16);
  }
}
