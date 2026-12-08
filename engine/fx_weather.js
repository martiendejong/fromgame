// fx_weather.js (V7): rain splashes on the ground, lightning (flash that lights the whole scene, a bolt, delayed thunder event).
// Thunder hook for audio: window event 'from:thunder' with detail { delay (seconds the sound should wait), distance (m), intensity 0..1 },
// fired at the moment of the flash; 'from:lightning' fires at the same moment with { intensity }.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------------------------------------------------------------- splashes: one quad per splash, animated entirely on the GPU
export class Splashes {
  constructor(scene, n) {
    this.scene = scene; this.n = n; this.i = 0; this.acc = 0;
    const pos = new Float32Array(n * 12), cor = new Float32Array(n * 8), birth = new Float32Array(n * 4).fill(-1e3), seed = new Float32Array(n * 4), idx = new Uint32Array(n * 6);
    const C = [-1, -1, 1, -1, 1, 1, -1, 1];
    for (let i = 0; i < n; i++) { for (let k = 0; k < 8; k++) cor[i * 8 + k] = C[k]; const b = i * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6); const s = Math.random(); for (let k = 0; k < 4; k++) seed[b + k] = s; }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCorner', new THREE.BufferAttribute(cor, 2)); g.setAttribute('aBirth', new THREE.BufferAttribute(birth, 1)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uAmt: { value: 0 }, uCol: { value: new THREE.Color(0.8, 0.86, 0.95) } },
      vertexShader: `attribute vec2 aCorner; attribute float aBirth, aSeed; uniform float uT; varying vec2 vC; varying float vK;
        void main() { float k = ( uT - aBirth ) / 0.5; vK = k; vC = aCorner; float rad = ( 0.04 + 0.27 * sqrt( clamp( k, 0.0, 1.0 ) ) ) * ( 0.7 + aSeed * 0.7 ); if ( k < 0.0 || k > 1.0 ) rad = 0.0;
          vec3 p = position + vec3( aCorner.x, 0.0, aCorner.y ) * rad; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: `varying vec2 vC; varying float vK; uniform float uAmt; uniform vec3 uCol;
        void main() { float d = length( vC ); float ring = smoothstep( 0.45, 0.75, d ) * ( 1.0 - smoothstep( 0.8, 1.0, d ) ); float dot0 = ( 1.0 - smoothstep( 0.0, 0.35, d ) ) * ( 1.0 - smoothstep( 0.0, 0.25, vK ) );
          float a = ( ring * pow( 1.0 - clamp( vK, 0.0, 1.0 ), 1.2 ) * 0.8 + dot0 * 0.6 ) * uAmt; gl_FragColor = vec4( uCol, a );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 40; this.mesh.userData.noShadow = true; this.mesh.name = 'fxsplash'; this.mesh.visible = false; scene.add(this.mesh);
  }
  update(dt, t, rain, light, cam, world, on) {
    this.mesh.visible = on && rain > 0.1; if (!this.mesh.visible) return;
    this.mat.uniforms.uT.value = t; this.mat.uniforms.uAmt.value = clamp(rain * 1.2, 0, 1); this.mat.uniforms.uCol.value.setRGB(0.8, 0.86, 0.95).multiplyScalar(0.35 + 0.65 * light);
    this.acc += dt * this.n / 0.5 * rain * 0.9; const P = this.geo.attributes.position, B = this.geo.attributes.aBirth; let ch = false;
    while (this.acc >= 1) {
      this.acc -= 1; const i = this.i; this.i = (this.i + 1) % this.n;
      const a = Math.random() * 6.2832, r = 1.0 + Math.pow(Math.random(), 0.75) * 20, x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r;
      const y = Math.max(world && world.heightAt ? world.heightAt(x, z) : 0, -0.9) + 0.07;
      for (let k = 0; k < 4; k++) { P.setXYZ(i * 4 + k, x, y, z); B.setX(i * 4 + k, t); } ch = true;
    }
    if (ch) { P.needsUpdate = true; B.needsUpdate = true; }
  }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- lightning
export class Lightning {
  constructor(scene) {
    this.scene = scene; this.t = 99; this.next = 15 + Math.random() * 20; this.k = 0; this.strikes = [];
    this.light = new THREE.DirectionalLight(0xbfd0ff, 0); this.light.castShadow = false; this.light.userData.noShadow = true; scene.add(this.light);   // created at start: the light count never changes
    this.bolt = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.bolt.frustumCulled = false; this.bolt.visible = false; this.bolt.userData.noShadow = true; this.bolt.renderOrder = 60; scene.add(this.bolt);
    this.flash = 0;
  }
  // strike now: intensity 0..1, distance in metres (decides the thunder delay), dir = azimuth of the bolt
  strike(cam, intensity = 1, distance = 600 + Math.random() * 1800, az = Math.random() * 6.2832) {
    this.t = 0; this.k = intensity; this.seed = Math.random(); const D = clamp(distance * 0.5, 160, 520);
    const dx = Math.cos(az), dz = Math.sin(az), pts = []; let x = cam.x + dx * D, z = cam.z + dz * D, y = 360;
    const seg = (ax, ay, az2, bx, by, bz) => pts.push(ax, ay, az2, bx, by, bz), walk = (sx, sy, sz, n, drift) => { for (let i = 0; i < n; i++) { const nx = sx + (Math.random() - 0.5) * 34 + drift, ny = sy - (330 / 14) * (0.6 + Math.random() * 0.8), nz = sz + (Math.random() - 0.5) * 34; seg(sx, sy, sz, nx, Math.max(ny, 0), nz); if (Math.random() < 0.18 && i > 1) walk(nx, ny, nz, 3 + (Math.random() * 3 | 0), (Math.random() - 0.5) * 30); sx = nx; sy = ny; sz = nz; if (sy <= 0) break; } };
    walk(x, y, z, 15, 0); this.bolt.geometry.dispose(); this.bolt.geometry = new THREE.BufferGeometry(); this.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.az = az; this.dist = distance;
    const delay = distance / 343;
    try { window.dispatchEvent(new CustomEvent('from:lightning', { detail: { intensity } })); window.dispatchEvent(new CustomEvent('from:thunder', { detail: { delay, distance, intensity } })); } catch (e) { /* no window */ }
    return delay;
  }
  update(dt, cam, rain, allowed, sunDir) {
    this.t += dt;
    if (allowed && rain > 0.6 && (this.next -= dt) <= 0) { this.next = 10 + Math.random() * 38; this.strike(cam, 0.6 + Math.random() * 0.4); }
    // flicker envelope: a main stroke and one or two re-strikes
    const t = this.t, e = (a, w) => Math.exp(-Math.pow((t - a) / w, 2));
    this.flash = clamp(this.k * (e(0.03, 0.05) * 1.0 + e(0.17, 0.04) * 0.75 + e(0.3, 0.07) * 0.5), 0, 1.2);
    if (t > 1.2) this.flash = 0;
    this.light.intensity = this.flash * 14; this.light.position.set(cam.x + Math.cos(this.az || 0) * 60, 160, cam.z + Math.sin(this.az || 0) * 60); this.light.target.position.set(cam.x, 0, cam.z);
    if (!this.light.target.parent) this.scene.add(this.light.target);
    this.bolt.visible = t < 0.45 && this.flash > 0.02; this.bolt.material.opacity = clamp(this.flash * 1.4, 0, 1) * (t < 0.12 || (t > 0.15 && t < 0.25) ? 1 : 0.4);
  }
  dispose() { this.scene.remove(this.light, this.bolt); this.bolt.geometry.dispose(); this.bolt.material.dispose(); this.light.dispose && this.light.dispose(); }
}
