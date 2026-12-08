// Global shader patches, installed once (imported by render.js before the first material compiles).
//  * fog: height-dependent mist (thicker near the ground), sun in-scatter (glow toward the sun), via a patched fog chunk
//  * wet streets: when it rains, up-facing surfaces get darker, glossier and develop puddles (mirror-like, reflect the IBL sky)
//  * optional world-space ("box") texture mapping for materials with `defines: { WORLDUV: '' }` and userData.worldUV = 1/metres-per-tile
// All values are shared uniform objects, so one update per frame drives every material.
import * as THREE from 'three';

export const FX = {
  fogX: { value: new THREE.Vector4(0.16, 0.0, 0.0, 0.0) },   // x: height falloff (1/m), y: low mist amount, z: mist base height, w: sun in-scatter strength
  sunDir: { value: new THREE.Vector3(0, 1, 0) },            // world direction toward the sun
  sunCol: { value: new THREE.Color(1, 0.85, 0.6) },
  wet: { value: 0 },                                         // 0..1 rain wetness
  time: { value: 0 },
  fogBank: { value: new THREE.Vector2(0, 0) },
  refl: { value: 0 }, sunAmt: { value: 0 }, skyH: { value: new THREE.Color(0x8a9a9a) }, skyZ: { value: new THREE.Color(0x6f8aa8) },   // Visual II: fake sky reflection on puddles / wet road / glass (vis2.js sets them; refl = tier strength)               // x: drifting ground-fog bank strength (0 = off, tier gated), y: drift time
};

let installed = false;
export function installShaderFx() {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk;
  // ---- fog chunks
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogWP;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogWP = cameraPosition + transpose( mat3( viewMatrix ) ) * mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor;\n varying float vFogDepth;\n varying vec3 vFogWP;\n uniform vec4 uFogX;\n uniform vec3 uSunDirV;\n uniform vec3 uSunColV;\n uniform vec2 uFogB;\n float fogH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }\n float fogVN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( fogH( i ), fogH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( fogH( i + vec2( 0.0, 1.0 ) ), fogH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }\n#ifdef FOG_EXP2\n uniform float fogDensity;\n#else\n uniform float fogNear;\n uniform float fogFar;\n#endif\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
 #ifdef FOG_EXP2
  float hMist = 1.0 + uFogX.y * exp( - max( vFogWP.y - uFogX.z, 0.0 ) * uFogX.x );
  if ( uFogB.x > 0.001 ) {   // drifting ground-fog banks: slow value noise in world space, hugging the ground
   vec2 fbp = vFogWP.xz * 0.012 + vec2( uFogB.y * 0.9, uFogB.y * 0.35 );
   float fbn = fogVN( fbp ) * 0.65 + fogVN( fbp * 2.7 + 7.0 ) * 0.35;
   hMist += uFogB.x * smoothstep( 0.38, 0.78, fbn ) * exp( - max( vFogWP.y - uFogX.z, 0.0 ) * 0.3 ) * 4.0;
  }
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * hMist );
 #else
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
 #endif
 vec3 fogVD = normalize( vFogWP - cameraPosition );
 float fogSun = pow( max( dot( fogVD, uSunDirV ), 0.0 ), 4.0 );
 gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + uSunColV * ( fogSun * uFogX.w ), fogFactor );
#endif`;

  // ---- per-material hook: injects the shared uniforms and the wet / world-uv code
  THREE.Material.prototype.onBeforeCompile = function (shader) {
    shader.uniforms.uFogX = FX.fogX; shader.uniforms.uSunDirV = FX.sunDir; shader.uniforms.uSunColV = FX.sunCol; shader.uniforms.uFogB = FX.fogBank;
    const std = this.isMeshStandardMaterial, wuv = this.defines && this.defines.WORLDUV !== undefined;
    if (!std) return;
    shader.uniforms.uWet = FX.wet; shader.uniforms.uRefl = FX.refl; shader.uniforms.uSunAmtR = FX.sunAmt; shader.uniforms.uSunDirR = FX.sunDir; shader.uniforms.uSunColR = FX.sunCol; shader.uniforms.uSkyH = FX.skyH; shader.uniforms.uSkyZ = FX.skyZ; shader.uniforms.uSkyRefl = { value: (this.userData && this.userData.skyRefl) || 0 }; shader.uniforms.uFxTime = FX.time; shader.uniforms.uWorldUV = { value: (this.userData && this.userData.worldUV) || 0.25 };
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vWWP;\n#ifdef WORLDUV\n uniform float uWorldUV;\n#endif\nvoid main() {')
      .replace('#include <project_vertex>', `#include <project_vertex>
 {
  #ifdef USE_INSTANCING
   vec4 fxWp = modelMatrix * instanceMatrix * vec4( transformed, 1.0 );
  #else
   vec4 fxWp = modelMatrix * vec4( transformed, 1.0 );
  #endif
  vWWP = fxWp.xyz;
  #ifdef WORLDUV
   vec3 fxN = abs( normalize( mat3( modelMatrix ) * objectNormal ) ); vec3 fxW = fxWp.xyz * uWorldUV;
   vec2 fxUV = ( fxN.y > 0.6 ) ? fxW.xz : ( fxN.x > fxN.z ? fxW.zy : fxW.xy );
   #ifdef USE_MAP
    vMapUv = ( mapTransform * vec3( fxUV, 1.0 ) ).xy;
   #endif
   #ifdef USE_NORMALMAP
    vNormalMapUv = fxUV;
   #endif
   #ifdef USE_ROUGHNESSMAP
    vRoughnessMapUv = fxUV;
   #endif
  #endif
 }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vWWP;
uniform float uWet; uniform float uFxTime; uniform float uRefl, uSunAmtR, uSkyRefl; uniform vec3 uSkyH, uSkyZ, uSunDirR, uSunColR;
float fxH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float fxN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( fxH( i ), fxH( i + vec2( 1, 0 ) ), f.x ), mix( fxH( i + vec2( 0, 1 ) ), fxH( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {`)
      .replace('#include <normal_fragment_maps>', `float fxRefl = 0.0;
#include <normal_fragment_maps>
 if ( uWet > 0.001 ) {
  vec3 fxUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float fxUpF = smoothstep( 0.55, 0.92, dot( normal, fxUp ) );
  float fxPud = smoothstep( 0.52, 0.66, fxN( vWWP.xz * 0.23 ) * 0.62 + fxN( vWWP.xz * 0.9 ) * 0.38 ) * smoothstep( 0.35, 0.9, uWet );
  float fxWetK = uWet * fxUpF;
  roughnessFactor = mix( roughnessFactor, roughnessFactor * 0.32, fxWetK );
  diffuseColor.rgb *= mix( 1.0, 0.66, fxWetK );
  float fxP = fxPud * fxUpF;
  roughnessFactor = mix( roughnessFactor, 0.03, fxP );
  diffuseColor.rgb *= mix( 1.0, 0.6, fxP );
  normal = normalize( mix( normal, fxUp, fxP * 0.92 ) );
  fxRefl = fxP * 1.0 + fxWetK * 0.28;
 }`)
      .replace('#include <opaque_fragment>', `
 if ( uRefl > 0.001 && ( fxRefl > 0.001 || uSkyRefl > 0.001 ) ) {   // Visual II: cheap sky reflection (no cubemap read, the dome colours + sun glint, fresnel weighted)
  vec3 fxV = normalize( vViewPosition ), fxR = reflect( - fxV, normal ), fxRw = normalize( fxR * mat3( viewMatrix ) );
  float fxF = pow( 1.0 - clamp( dot( normal, fxV ), 0.0, 1.0 ), 4.0 );
  vec3 fxSky = mix( uSkyH, uSkyZ, pow( clamp( fxRw.y, 0.0, 1.0 ), 0.45 ) ) + uSunColR * pow( max( dot( fxRw, uSunDirR ), 0.0 ), 90.0 ) * 5.0 * uSunAmtR;
  float fxK = ( fxRefl + uSkyRefl ) * ( 0.05 + 0.95 * fxF ) * uRefl;
  outgoingLight += fxSky * fxK; diffuseColor.a = clamp( diffuseColor.a + uSkyRefl * fxK * 0.8, 0.0, 1.0 );
 }
 #include <opaque_fragment>`);
  };
  // shaders differ only by uniforms/defines (defines are part of the cache key) -> one stable key
  const protoHook = THREE.Material.prototype.onBeforeCompile;
  THREE.Material.prototype.customProgramCacheKey = function () { return this.onBeforeCompile === protoHook ? 'fx1' : this.onBeforeCompile.toString(); };
}
