// World II terrain features (item 12): ponds, small meadow hills, mesas with cliff faces (cave hints) and waterfalls. A pure function of (x, z):
// world.js adds terrainDelta() into its height function, w2_land.js builds the props from the very same featureAt() list, so both always agree.
// The feature grid is 320 m, which divides the loop period (5760 m), and no feature lives near the blend zone of the loop seam.
import { hash2, fbm, smoothstep, lerp } from './util.js';

export const FC = 320;
let avoid = [];
export const setAvoid = pts => { avoid = pts.map(p => [p[0], p[1]]); };
const cache = new Map();
// type: pond | hill | mesa | falls; (x,z) centre, r radius (m), a = direction of the cliff face, H = plateau height
export function featureAt(cx, cz) {
  const key = cx * 100003 + cz; if (cache.has(key)) return cache.get(key);
  let f = null; const h1 = hash2(cx, cz, 4411), h2 = hash2(cx, cz, 4412), h3 = hash2(cx, cz, 4413), h4 = hash2(cx, cz, 4414);
  const x = cx * FC + 90 + h2 * (FC - 180), z = cz * FC + 90 + h3 * (FC - 180);
  if (Math.hypot(x, (z - 30) * 0.8) > 560 && !(z > 3640 && z < 4640)) {
    const r = 26 + h4 * 34, a = h2 * 6.283; let type = null;
    if (h1 < 0.20) type = 'pond'; else if (h1 < 0.38) type = 'hill'; else if (h1 < 0.52) type = 'mesa'; else if (h1 < 0.58) type = 'falls';
    if (type && avoid.every(p => Math.hypot(p[0] - x, p[1] - z) > r + 140)) f = { type, x, z, r: type === 'pond' ? r * 0.5 : r, a, H: type === 'hill' ? 3.2 + h3 * 2.5 : 4.5 + h4 * 2.5, id: key };
  }
  cache.set(key, f); if (cache.size > 4000) cache.clear(); return f;
}
const lin = (a, b, t) => a + (b - a) * t;
export function featureNear(x, z) { return featureAt(Math.floor(x / FC), Math.floor(z / FC)); }
export function pondOf(f) { // the pond belonging to a feature (own centre for ponds, foot of the cliff for falls)
  if (f.type === 'pond') return { x: f.x, z: f.z, r: f.r };
  if (f.type === 'falls') return { x: f.x + Math.cos(f.a) * f.r * 1.02, z: f.z + Math.sin(f.a) * f.r * 1.02, r: f.r * 0.42 };
  return null;
}
// returns the new height. `open` (0..1) already keeps roads and the town free.
export function terrainDelta(x, z, h, open) {
  if (open <= 0) return h;
  const f = featureAt(Math.floor(x / FC), Math.floor(z / FC)); if (!f) return h;
  const d = Math.hypot(x - f.x, z - f.z);
  if (f.type === 'hill') { if (d < f.r * 1.4) h += open * f.H * (1 - smoothstep(0, f.r * 1.4, d)) * (0.85 + 0.3 * fbm(x / 20, z / 20, 9)); return h; }
  if (f.type === 'mesa' || f.type === 'falls') { const m = 1 - smoothstep(f.r * 0.62, f.r, d); if (m > 0) h += open * f.H * m * (0.9 + 0.2 * fbm(x / 9, z / 9, 15)); }
  const p = pondOf(f); if (p) { const pd = Math.hypot(x - p.x, z - p.z), pm = (1 - smoothstep(p.r * 0.5, p.r, pd)) * open; if (pm > 0) h = lin(h, -1.7, pm); }
  return h;
}
