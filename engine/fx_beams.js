// fx_beams.js (V5): volumetric light cones for the torch and the car headlights (additive, fades with fog / night / rain, dust motes inside),
// plus softer spot penumbra and, on high tiers, real soft shadows from the torch (headlights on ultra).
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function coneGeo(seg) { const g = new THREE.ConeGeometry(1, 1, seg, 1, false); g.translate(0, -0.5, 0); g.rotateX(-Math.PI / 2); return g; }   // apex at the origin, opens along +Z, length 1, radius 1 at the far end

function beamMat() {
  // Analytic ray / cone integral: for every pixel covered by the (back faces of the) cone we intersect the view ray with the cone in its local space,
  // take the chord length inside the cone and weight it by the beam density at the chord's midpoint. Looks right from the side, from behind and from inside.
  return new THREE.ShaderMaterial({
    uniforms: { uAmt: { value: 0 }, uCol: { value: new THREE.Color(1, 0.94, 0.8) }, uT: { value: 0 }, uInv: { value: new THREE.Matrix4() } },
    vertexShader: `varying vec3 vW; void main() { vec4 wp = modelMatrix * vec4( position, 1.0 ); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `varying vec3 vW; uniform float uAmt, uT; uniform vec3 uCol; uniform mat4 uInv;
      float h( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
      float n3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h( i ), h( i + vec3( 1, 0, 0 ) ), f.x ), mix( h( i + vec3( 0, 1, 0 ) ), h( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h( i + vec3( 0, 0, 1 ) ), h( i + vec3( 1, 0, 1 ) ), f.x ), mix( h( i + vec3( 0, 1, 1 ) ), h( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
      void main() {
        vec3 o = ( uInv * vec4( cameraPosition, 1.0 ) ).xyz, q = ( uInv * vec4( vW, 1.0 ) ).xyz, dd = q - o; float tF = length( dd ); vec3 d = dd / tF;
        float a = d.x * d.x + d.y * d.y - d.z * d.z, b = 2.0 * ( o.x * d.x + o.y * d.y - o.z * d.z ), c = o.x * o.x + o.y * o.y - o.z * o.z;
        float entry = 0.0, disc = b * b - 4.0 * a * c;
        if ( abs( a ) > 1.0e-5 && disc > 0.0 ) {   // entry = a root where the ray crosses into the real (z >= 0) nappe before this fragment
          float sq = sqrt( disc ), r1 = ( - b - sq ) / ( 2.0 * a ), r2 = ( - b + sq ) / ( 2.0 * a );
          if ( r1 > 0.0 && r1 < tF && o.z + d.z * r1 >= 0.0 && 2.0 * a * r1 + b < 0.0 ) entry = max( entry, r1 );
          if ( r2 > 0.0 && r2 < tF && o.z + d.z * r2 >= 0.0 && 2.0 * a * r2 + b < 0.0 ) entry = max( entry, r2 );
        }
        float chord = ( tF - entry ) / tF * length( vW - cameraPosition );                        // metres inside the beam along this ray
        float tm = 0.5 * ( entry + tF ); vec3 m = o + d * tm; float zm = clamp( m.z, 0.0, 1.0 ), rm = length( m.xy ) / max( zm, 0.02 );
        float dens = pow( 1.0 - zm, 1.3 ) * smoothstep( 0.0, 0.07, zm ) * ( 1.0 - smoothstep( 0.2, 1.0, rm ) );
        vec3 wm = cameraPosition + ( vW - cameraPosition ) * ( 0.5 * ( entry + tF ) / tF );
        float dust = 0.75 + 0.45 * n3( wm * 0.5 + vec3( 0.0, uT * 0.12, uT * 0.07 ) ) + 0.25 * n3( wm * 1.8 - uT * 0.05 );
        float a2 = ( 1.0 - exp( - chord * dens * dust * uAmt * 0.26 ) );
        gl_FragColor = vec4( uCol * a2, a2 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false,
  });
}

export class Beams {
  constructor(scene) {
    this.scene = scene; this.geo = coneGeo(20); this.torch = new THREE.Mesh(this.geo, beamMat()); this.cars = [0, 1].map(() => new THREE.Mesh(this.geo, beamMat()));
    for (const m of [this.torch, ...this.cars]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 30; m.userData.noShadow = true; scene.add(m); }
    this.torch.name = 'fxbeam_torch'; this.on = false;
  }
  place(m, from, to, ang, len, amt, col, t) {
    const dir = to.clone().sub(from).normalize(); m.visible = amt > 0.004; if (!m.visible) return;
    m.position.copy(from); m.lookAt(from.clone().add(dir)); const r = Math.tan(ang) * len; m.scale.set(r, r, len);
    m.updateMatrixWorld(true); const u = m.material.uniforms; u.uInv.value.copy(m.matrixWorld).invert(); u.uAmt.value = amt; u.uT.value = t; u.uCol.value.copy(col);
  }
  // amtBase: how much beam is visible (0..1), already combined from darkness, fog density, rain
  update(g, t, on, amtBase) {
    const T = g.torch, H = g.headL;
    if (!on) { this.torch.visible = false; for (const c of this.cars) c.visible = false; return; }
    const tAmt = T.intensity > 1 ? amtBase * clamp(T.intensity / 150, 0, 1.2) * (g.underground ? 0.8 : 1) : 0;
    this.place(this.torch, T.position, T.target.position, T.angle * 0.9, 26, tAmt * 0.85, T.color, t);
    const hAmt = H.intensity > 1 && g.inCar ? amtBase : 0, c = g.car, a = c.a, sx = Math.cos(a), sz = -Math.sin(a);   // right vector of the car
    for (let i = 0; i < 2; i++) {
      const s = i ? 0.62 : -0.62, from = new THREE.Vector3(c.x - Math.sin(a) * 2.0 + sx * s, 0.75, c.z - Math.cos(a) * 2.0 + sz * s), to = new THREE.Vector3(c.x - Math.sin(a) * 20 + sx * s * 0.4, 0.45, c.z - Math.cos(a) * 20 + sz * s * 0.4);
      this.place(this.cars[i], from, to, H.angle * 0.55, 34, hAmt * 0.8, H.color, t);
    }
  }
  dispose() { for (const m of [this.torch, ...this.cars]) { this.scene.remove(m); m.material.dispose(); } this.geo.dispose(); }
}

// shadows + softness for the lights (apply per tier; autoUpdate follows the light so an unlit torch costs no shadow pass)
export function configureLights(g, tier) {
  const T = g.torch, H = g.headL, want = { t: tier === 'high' || tier === 'ultra', h: tier === 'ultra' };
  T.penumbra = 0.85; H.penumbra = 0.75;                                   // soft edge instead of a hard disc
  let changed = false;
  if (T.castShadow !== want.t) { T.castShadow = want.t; changed = true; }
  if (H.castShadow !== want.h) { H.castShadow = want.h; changed = true; }
  if (want.t) { T.shadow.mapSize.set(1024, 1024); T.shadow.camera.near = 0.6; T.shadow.camera.far = 50; T.shadow.bias = -0.0004; T.shadow.normalBias = 0.03; T.shadow.radius = 4; if (T.shadow.map) { T.shadow.map.dispose(); T.shadow.map = null; } }
  if (want.h) { H.shadow.mapSize.set(1024, 1024); H.shadow.camera.near = 0.8; H.shadow.camera.far = 55; H.shadow.bias = -0.0004; H.shadow.normalBias = 0.04; H.shadow.radius = 4; if (H.shadow.map) { H.shadow.map.dispose(); H.shadow.map = null; } }
  if (changed) g.scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
}
