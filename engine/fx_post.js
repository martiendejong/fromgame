// fx_post.js: one combined screen-space pass (runs in linear HDR, between bloom and OutputPass).
//  V1 god rays (radial march toward the sun through the sky mask), V2 depth of field, V3 lens dirt + chromatic aberration,
//  V4 low-health red vignette / desaturation / heartbeat breathing blur, V6 night shadow lift, V7 lightning flash.
// Every feature sits behind a uniform branch and a compile-time tap count (defines), so a tier only pays for what it uses.
import * as THREE from 'three';
import { ShaderPass } from '../lib/addons/postprocessing/ShaderPass.js';

const FRAG = `
#include <packing>
varying vec2 vUv;
uniform sampler2D tDiffuse, tDepth;
uniform vec2 uPx, uSun;
uniform float uNear, uFar, uTime, uAspect;
uniform float uRay, uDof, uFocus, uAberr, uDirt, uLow, uHeart, uHurt, uNight, uFlash, uSunAmt;
uniform vec3 uSunCol;
float h21( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h21( i + vec2( 0.0, 1.0 ) ), h21( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float linZ( vec2 uv ) { float d = texture2D( tDepth, uv ).x; return d >= 0.99999 ? 1.0e4 : - perspectiveDepthToViewZ( d, uNear, uFar ); }
void main() {
  vec2 uv = vUv, q = uv - 0.5; q.x *= uAspect; float r2 = dot( q, q ), rr = sqrt( r2 );
  vec3 col;
  // ---- lens: chromatic aberration (grows with the square of the distance from the centre)
  float ab = uAberr;
  vec2 off = ( uv - 0.5 ) * r2 * ab;
  #if DOF_TAPS > 0
  float zc = linZ( uv );
  float coc = uDof > 0.001 ? clamp( uDof * abs( zc - uFocus ) / max( zc, 0.5 ), 0.0, 1.0 ) : 0.0;
  float rad = coc * 5.0;                                        // blur radius in pixels (subtle)
  if ( rad > 0.35 ) {
    vec3 acc = vec3( 0.0 ); float wsum = 0.0;
    for ( int i = 0; i < DOF_TAPS; i ++ ) {
      float fi = float( i ) + 0.5, a = fi * 2.39996, rd = sqrt( fi / float( DOF_TAPS ) ) * rad;
      vec2 o = vec2( cos( a ), sin( a ) ) * rd * uPx;
      float zt = linZ( uv + o ); float w = ( zt < uFocus * 0.7 && zt < zc * 0.8 ) ? 0.0 : 1.0;   // do not smear near objects over the far blur
      acc += texture2D( tDiffuse, uv + o ).rgb * w; wsum += w;
    }
    col = wsum > 0.0 ? acc / wsum : texture2D( tDiffuse, uv ).rgb;
  } else
  #endif
  {
    col = ab > 0.0 ? vec3( texture2D( tDiffuse, uv + off ).r, texture2D( tDiffuse, uv ).g, texture2D( tDiffuse, uv - off ).b ) : texture2D( tDiffuse, uv ).rgb;
  }
  // ---- V4 heartbeat breathing: radial blur at the edges, pulsing with the beat
  float breath = uLow * uHeart * 0.05;
  if ( breath > 0.001 ) {
    vec2 dv = ( 0.5 - uv ) * breath * smoothstep( 0.1, 0.7, rr ); vec3 b = col;
    b += texture2D( tDiffuse, uv + dv ).rgb + texture2D( tDiffuse, uv + dv * 2.0 ).rgb + texture2D( tDiffuse, uv + dv * 3.0 ).rgb;
    col = mix( col, b * 0.25, smoothstep( 0.1, 0.6, rr ) );
  }
  #if RAY_TAPS > 0
  // ---- V1 god rays: march from this pixel toward the sun; only sky pixels (depth at the far plane) let light through
  if ( uRay > 0.001 ) {
    vec2 sd = uSun - uv; float sl = length( sd * vec2( uAspect, 1.0 ) );
    vec2 stp = sd * 0.92 / float( RAY_TAPS ); vec2 p = uv + stp * ( h21( uv * 733.0 + uTime ) - 0.5 );
    float acc = 0.0, illum = 1.0;
    for ( int i = 0; i < RAY_TAPS; i ++ ) {
      p += stp; vec2 pc = clamp( p, 0.001, 0.999 );
      float sky = texture2D( tDepth, pc ).x >= 0.99999 ? 1.0 : 0.0;
      float l = lum( texture2D( tDiffuse, pc ).rgb );
      acc += sky * smoothstep( 0.35, 1.6, l ) * illum; illum *= 0.968;
    }
    float ray = acc / float( RAY_TAPS ) * uRay * ( 1.0 - smoothstep( 0.0, 1.5, sl ) * 0.6 ) * smoothstep( 1.8, 0.2, sl );
    col += uSunCol * ray * 1.15;
  }
  #endif
  // ---- V3 lens dirt: smudges that only show where light is bright (sun glints, lamps, lightning)
  if ( uDirt > 0.001 ) {
    vec2 du = uv * vec2( uAspect, 1.0 );
    float d = smoothstep( 0.58, 0.88, vn( du * 4.0 + 3.1 ) * 0.6 + vn( du * 9.0 ) * 0.4 ) * 0.8 + smoothstep( 0.78, 0.95, vn( du * 38.0 ) ) * 0.5;
    d *= 0.55 + 0.45 * smoothstep( 0.1, 0.8, rr );
    float sg = uSunAmt * smoothstep( 0.9, 0.0, length( ( uSun - uv ) * vec2( uAspect, 1.0 ) ) );
    float lit = smoothstep( 0.8, 3.0, lum( col ) ) + sg * 0.6 + uFlash * 0.8;
    col += d * lit * uDirt * mix( vec3( 0.85, 0.9, 1.0 ), uSunCol, 0.6 ) * 0.35;
  }
  // ---- V6 night: lift the deepest shadows toward a dark blue so the dark is scary but readable
  if ( uNight > 0.001 ) { float l = lum( col ); col += uNight * vec3( 0.0035, 0.0075, 0.019 ) * ( 1.0 - smoothstep( 0.0, 0.25, l ) ); }
  // ---- V7 lightning
  if ( uFlash > 0.001 ) col = col * ( 1.0 + uFlash * 0.35 ) + vec3( 0.55, 0.62, 0.85 ) * uFlash * 0.22;
  // ---- V4 low health / damage: desaturate, red pulsing vignette
  if ( uLow > 0.001 || uHurt > 0.001 ) {
    float l = lum( col ); col = mix( vec3( l ), col, 1.0 - 0.7 * uLow );
    float v = smoothstep( 0.3, 0.82, rr );
    float amt = uLow * ( 0.25 + 0.75 * uHeart ) * 0.85 + uHurt * 0.8;
    col = mix( col, col * vec3( 1.0, 0.22, 0.18 ) + vec3( 0.16, 0.0, 0.0 ) * amt, clamp( v * amt, 0.0, 0.95 ) );
  }
  gl_FragColor = vec4( col, 1.0 );
}`;

export function makePostPass(tierCfg) {
  const u = {
    tDiffuse: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uNear: { value: 0.15 }, uFar: { value: 1200 }, uTime: { value: 0 }, uAspect: { value: 1.7 },
    uRay: { value: 0 }, uDof: { value: 0 }, uFocus: { value: 6 }, uAberr: { value: 0 }, uDirt: { value: 0 }, uLow: { value: 0 }, uHeart: { value: 0 }, uHurt: { value: 0 },
    uNight: { value: 0 }, uFlash: { value: 0 }, uSunAmt: { value: 0 }, uSunCol: { value: new THREE.Color(1, 0.85, 0.6) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: FRAG,
    defines: { DOF_TAPS: tierCfg.dof | 0, RAY_TAPS: tierCfg.rays | 0 },
  });
  const pass = new ShaderPass(mat, 'tDiffuse'); pass.uniforms = u; return pass;
}
