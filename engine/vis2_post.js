// vis2_post.js: the second combined screen pass of Visual II (linear HDR, after the fx_post pass, before OutputPass).
//  grade (time of day / place tint, saturation, shadow lift), sun lens flare + bloom streaks (only when the sun is in view and unoccluded: depth read),
//  motion blur (camera: radial + sideways, depth weighted so near roadside smears more and the car stays sharp), poison wobble, engine heat shimmer.
// Tier gating via defines (taps) and uniform branches; the pass is only built on tiers with a post chain.
import * as THREE from 'three';
import { ShaderPass } from '../lib/addons/postprocessing/ShaderPass.js';

const FRAG = `
#include <packing>
varying vec2 vUv;
uniform sampler2D tDiffuse, tDepth;
uniform vec2 uPx, uSun, uHeatC;
uniform float uAspect, uTime, uNear, uFar, uDepthOK;
uniform vec3 uTint, uLift, uSunCol, uMB;      // uMB: x radial, y sideways, z depth weighting (0/1)
uniform float uSat, uFlare, uWarp, uHeat, uHeatR, uVig;
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float linZ( vec2 uv ) { float d = texture2D( tDepth, uv ).x; return d >= 0.99999 ? 1.0e4 : - perspectiveDepthToViewZ( d, uNear, uFar ); }
float skyAt( vec2 uv ) { return ( uDepthOK > 0.5 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ) ? ( texture2D( tDepth, uv ).x >= 0.99999 ? 1.0 : 0.0 ) : ( uDepthOK > 0.5 ? 0.0 : 1.0 ); }
void main() {
  vec2 uv = vUv, q = uv - 0.5; q.x *= uAspect; float rr = length( q );
  // ---- poison wobble + heat shimmer: small uv offsets before any sampling
  if ( uWarp > 0.001 ) uv += vec2( sin( uv.y * 17.0 + uTime * 1.7 ), cos( uv.x * 13.0 + uTime * 1.3 ) ) * 0.0045 * uWarp * smoothstep( 0.12, 0.8, rr );
  if ( uHeat > 0.001 ) {
    vec2 hd = ( uv - uHeatC ) * vec2( uAspect, 1.0 ); float fall = exp( - dot( hd * vec2( 1.0, 0.55 ), hd * vec2( 1.0, 0.55 ) ) / ( uHeatR * uHeatR ) ) * smoothstep( -0.05, 0.05, uv.y - uHeatC.y + 0.04 );
    uv += vec2( sin( uv.y * 140.0 - uTime * 7.0 ) * 0.0032 + sin( uv.y * 61.0 - uTime * 4.3 ) * 0.0021, cos( uv.x * 90.0 + uTime * 5.0 ) * 0.0012 ) * uHeat * fall;
  }
  vec3 col = texture2D( tDiffuse, uv ).rgb;
  // ---- motion blur
  #if MB_TAPS > 0
  if ( uMB.x + uMB.y > 0.0005 ) {
    float k = 1.0;
    if ( uMB.z > 0.5 && uDepthOK > 0.5 ) { float zc = linZ( uv ); k = clamp( 11.0 / max( zc, 2.5 ), 0.12, 1.6 ); }
    float mask = smoothstep( 0.10, 0.5, rr );                                              // the middle of the screen (the car, the road ahead) stays sharp
    vec2 dv = ( ( uv - 0.5 ) * uMB.x + vec2( uMB.y, 0.0 ) ) * k * mask;
    vec3 acc = col; float n = 1.0;
    for ( int i = 1; i <= MB_TAPS; i ++ ) { float t = float( i ) / float( MB_TAPS ) - 0.5; acc += texture2D( tDiffuse, uv + dv * t ).rgb; n += 1.0; }
    col = acc / n;
  }
  #endif
  // ---- colour grade (linear): tint, saturation, cool/warm shadow lift
  float l = lum( col );
  col = mix( vec3( l ), col, uSat ) * uTint;
  col += uLift * ( 1.0 - smoothstep( 0.0, 0.35, l ) );
  // ---- sun lens flare + bloom streaks: visible only when the sun disc is on screen and not behind anything
  #if FLARE > 0
  if ( uFlare > 0.002 ) {
    vec2 sc = uSun; vec2 ad = vec2( uAspect, 1.0 );
    float vis = ( skyAt( sc ) * 2.0 + skyAt( sc + vec2( 0.012, 0.0 ) / ad.x * 1.0 ) + skyAt( sc - vec2( 0.012, 0.0 ) / ad.x ) + skyAt( sc + vec2( 0.0, 0.016 ) ) + skyAt( sc - vec2( 0.0, 0.016 ) ) ) / 6.0;
    vis *= smoothstep( 0.0, 0.12, sc.x ) * smoothstep( 1.0, 0.88, sc.x ) * smoothstep( 0.0, 0.1, sc.y ) * smoothstep( 1.0, 0.9, sc.y );
    float F = uFlare * vis;
    if ( F > 0.002 ) {
      vec2 d = ( uv - sc ) * ad; float r = length( d );
      vec3 sCol = mix( uSunCol, vec3( 1.0 ), 0.45 );
      vec3 fl = sCol * ( 0.5 * exp( - r * 9.0 ) + 0.12 * exp( - r * 2.6 ) );                                    // soft bloom around the disc
      fl += mix( sCol, vec3( 0.55, 0.72, 1.0 ), 0.55 ) * 0.55 * exp( - abs( d.y ) * 120.0 ) * exp( - abs( d.x ) * 2.3 );   // anamorphic horizontal streak
      fl += sCol * 0.12 * exp( - abs( d.x ) * 150.0 ) * exp( - abs( d.y ) * 5.0 );                                   // thin vertical streak
      float ang = atan( d.y, d.x ); fl += sCol * 0.07 * pow( 0.5 + 0.5 * cos( ang * 6.0 + 0.7 ), 6.0 ) * exp( - r * 6.0 );   // diffraction spikes
      vec2 cen = ( vec2( 0.5 ) - sc ) * ad;                                                                       // ghosts along the line through the screen centre
      for ( int i = 0; i < 4; i ++ ) {
        float fi = float( i ), t = 0.35 + fi * 0.55 + ( i == 2 ? 0.4 : 0.0 );
        vec2 gp = ( sc * ad ) + cen * t; float gr = 0.035 + fi * 0.025 + ( i == 3 ? 0.05 : 0.0 ), gd = length( uv * ad - gp );
        vec3 gc = i == 0 ? vec3( 1.0, 0.8, 0.5 ) : i == 1 ? vec3( 0.5, 0.9, 0.7 ) : i == 2 ? vec3( 0.6, 0.6, 1.0 ) : vec3( 1.0, 0.6, 0.6 );
        fl += gc * ( smoothstep( gr, gr * 0.2, gd ) * 0.05 + smoothstep( gr * 0.12, 0.0, abs( gd - gr * 0.9 ) ) * 0.05 );
      }
      float hr = length( uv * ad - ( sc * ad + cen * 1.0 ) ); fl += vec3( 0.9, 0.75, 0.6 ) * 0.035 * smoothstep( 0.012, 0.0, abs( hr - 0.34 ) );   // faint halo ring
      col += fl * F;
    }
  }
  #endif
  gl_FragColor = vec4( col, 1.0 );
}`;

export function makeVis2Pass(cfg) {
  const u = {
    tDiffuse: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uHeatC: { value: new THREE.Vector2(0.5, 0.4) },
    uAspect: { value: 1.7 }, uTime: { value: 0 }, uNear: { value: 0.15 }, uFar: { value: 1200 }, uDepthOK: { value: 0 },
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uSunCol: { value: new THREE.Color(1, 0.85, 0.6) }, uMB: { value: new THREE.Vector3(0, 0, 1) },
    uSat: { value: 1 }, uFlare: { value: 0 }, uWarp: { value: 0 }, uHeat: { value: 0 }, uHeatR: { value: 0.12 }, uVig: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: FRAG,
    defines: { MB_TAPS: cfg.mb | 0, FLARE: cfg.flare ? 1 : 0 },
  });
  const pass = new ShaderPass(mat, 'tDiffuse'); pass.uniforms = u; return pass;
}
