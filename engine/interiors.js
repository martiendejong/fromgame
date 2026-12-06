// Interiors: room layouts, partition walls and furniture for every building kind. Pure data (plan) plus a renderer (renderItem).
// Local frame of a building: x across (width w), z deep (depth d); the front door is at z = +d/2, x = 0. Stairs sit in the back-left corner.
// An item faces local +z in its own frame; dir 0 faces +z, 1 faces +x, 2 faces -z, 3 faces -x (so a sofa with dir 1 looks towards +x).

const WALL_T = 0.18;
const gap = (at, wdt = 1.2) => [at - wdt / 2, at + wdt / 2];

// ---------- furniture catalogue: parts are [w, h, d, px, py, pz, colorKey] in the item frame; fp = collision footprint [w, d] ----------
const C = { wood: 0x6a4f36, dark: 0x4a3626, light: 0xb89b72, cloth: 0x8c4a4a, blue: 0x46607a, green: 0x4f6a4a, white: 0xe4e1d8, metal: 0x9a9d9f, black: 0x1d1d20, stone: 0x77746d, red: 0x9a2f2f, grey: 0x6d7378, paper: 0xd9cfae, book1: 0x7a3b3b, book2: 0x3b5f7a, book3: 0x6a7a3b, yellow: 0xc9a43a, pink: 0xb97a8a };
export const COLORS = C;
function partsOf(it) {
  const t = it.t, L = it.len || 2, Wd = it.wid || 0.9;
  switch (t) {
    case 'bed': { const cl = it.cloth || 'cloth'; return { fp: [1.0, 2.0], parts: [[1.0, 0.35, 2.0, 0, 0.175, 0, 'wood'], [0.92, 0.16, 1.9, 0, 0.43, 0.02, cl], [0.6, 0.1, 0.36, 0, 0.56, -0.72, 'white'], [1.0, 0.95, 0.08, 0, 0.58, -1.0, 'dark']] }; }
    case 'bunk': return { fp: [1.0, 2.0], parts: [[1.0, 0.25, 2.0, 0, 0.45, 0, 'dark'], [0.9, 0.1, 1.9, 0, 0.6, 0, 'grey']] };
    case 'cot': return { fp: [0.9, 2.0], parts: [[0.9, 0.5, 2.0, 0, 0.25, 0, 'metal'], [0.85, 0.1, 1.9, 0, 0.56, 0, 'white'], [0.5, 0.08, 0.35, 0, 0.64, -0.7, 'white']] };
    case 'sofa': return { fp: [L, 0.95], parts: [[L, 0.4, 0.9, 0, 0.25, 0, it.cloth || 'blue'], [L, 0.55, 0.22, 0, 0.72, -0.34, it.cloth || 'blue'], [0.2, 0.6, 0.9, -L / 2 + 0.1, 0.5, 0, it.cloth || 'blue'], [0.2, 0.6, 0.9, L / 2 - 0.1, 0.5, 0, it.cloth || 'blue']] };
    case 'armchair': return { fp: [0.95, 0.95], parts: [[0.95, 0.4, 0.9, 0, 0.25, 0, 'green'], [0.95, 0.55, 0.2, 0, 0.72, -0.35, 'green'], [0.18, 0.6, 0.9, -0.38, 0.5, 0, 'green'], [0.18, 0.6, 0.9, 0.38, 0.5, 0, 'green']] };
    case 'table': { const l = it.len || 1.6, w = it.wid || 0.9, lx = l / 2 - 0.1, lz = w / 2 - 0.1; return { fp: [l, w], parts: [[l, 0.06, w, 0, 0.76, 0, it.col || 'wood'], [0.07, 0.74, 0.07, lx, 0.37, lz, 'dark'], [0.07, 0.74, 0.07, -lx, 0.37, lz, 'dark'], [0.07, 0.74, 0.07, lx, 0.37, -lz, 'dark'], [0.07, 0.74, 0.07, -lx, 0.37, -lz, 'dark']] }; }
    case 'coffee': return { fp: [1.1, 0.6], parts: [[1.1, 0.05, 0.6, 0, 0.4, 0, 'dark'], [0.06, 0.38, 0.06, 0.5, 0.19, 0.25, 'dark'], [0.06, 0.38, 0.06, -0.5, 0.19, 0.25, 'dark'], [0.06, 0.38, 0.06, 0.5, 0.19, -0.25, 'dark'], [0.06, 0.38, 0.06, -0.5, 0.19, -0.25, 'dark']] };
    case 'chair': return { fp: [0.42, 0.42], parts: [[0.42, 0.05, 0.42, 0, 0.46, 0, it.col || 'light'], [0.04, 0.44, 0.04, 0.17, 0.22, 0.17, 'dark'], [0.04, 0.44, 0.04, -0.17, 0.22, 0.17, 'dark'], [0.04, 0.44, 0.04, 0.17, 0.22, -0.17, 'dark'], [0.04, 0.44, 0.04, -0.17, 0.22, -0.17, 'dark'], [0.42, 0.5, 0.05, 0, 0.74, -0.19, it.col || 'light']] };
    case 'stool': return { fp: [0.4, 0.4], parts: [[0.4, 0.05, 0.4, 0, 0.62, 0, 'red'], [0.06, 0.6, 0.06, 0, 0.3, 0, 'metal']] };
    case 'counter': return { fp: [L, 0.7], parts: [[L, 0.9, 0.6, 0, 0.45, -0.03, it.base || 'dark'], [L + 0.04, 0.06, 0.72, 0, 0.93, 0, it.top || 'white']] };
    case 'stove': return { fp: [0.78, 0.68], parts: [[0.78, 0.9, 0.66, 0, 0.45, 0, 'metal'], [0.18, 0.02, 0.18, -0.18, 0.91, 0.14, 'black'], [0.18, 0.02, 0.18, 0.18, 0.91, 0.14, 'black'], [0.18, 0.02, 0.18, -0.18, 0.91, -0.14, 'black'], [0.18, 0.02, 0.18, 0.18, 0.91, -0.14, 'black'], [0.7, 0.35, 0.05, 0, 0.45, 0.34, 'black']] };
    case 'fridge': return { fp: [0.78, 0.72], parts: [[0.78, 1.85, 0.7, 0, 0.925, 0, 'white'], [0.04, 0.5, 0.05, 0.3, 1.3, 0.37, 'metal'], [0.76, 0.02, 0.02, 0, 1.1, 0.36, 'grey']] };
    case 'sink': return { fp: [1.1, 0.7], parts: [[1.1, 0.9, 0.6, 0, 0.45, -0.03, 'dark'], [1.14, 0.06, 0.72, 0, 0.93, 0, 'white'], [0.5, 0.04, 0.4, 0, 0.94, 0.02, 'grey'], [0.04, 0.25, 0.04, 0, 1.08, -0.2, 'metal']] };
    case 'wardrobe': return { fp: [L > 2.5 ? 1.2 : L, 0.6], parts: [[it.len || 1.2, 1.95, 0.55, 0, 0.975, 0, it.col || 'wood'], [0.02, 1.7, 0.02, 0, 0.98, 0.29, 'dark'], [0.05, 0.2, 0.04, 0.08, 1.0, 0.3, 'metal'], [0.05, 0.2, 0.04, -0.08, 1.0, 0.3, 'metal']] };
    case 'dresser': return { fp: [it.len || 1.1, 0.55], parts: [[it.len || 1.1, 0.9, 0.5, 0, 0.45, 0, it.col || 'wood'], [(it.len || 1.1) - 0.1, 0.02, 0.02, 0, 0.62, 0.26, 'dark'], [(it.len || 1.1) - 0.1, 0.02, 0.02, 0, 0.3, 0.26, 'dark']] };
    case 'nightstand': return { fp: [0.45, 0.4], parts: [[0.45, 0.55, 0.4, 0, 0.275, 0, 'wood'], [0.14, 0.2, 0.14, 0, 0.65, 0, 'yellow']] };
    case 'shelf': { const l = it.len || 1.4, p = [[l, 1.9, 0.34, 0, 0.95, 0, 'dark']]; for (let r = 0; r < 4; r++) { let x = -l / 2 + 0.1; let i = 0; while (x < l / 2 - 0.15) { const wd = 0.07 + (i % 3) * 0.03; p.push([wd, 0.28, 0.24, x + wd / 2, 0.3 + r * 0.42, 0.06, ['book1', 'book2', 'book3', 'paper'][(i + r) % 4]]); x += wd + 0.015; i++; } } return { fp: [l, 0.36], parts: p }; }
    case 'desk': return { fp: [it.len || 1.5, 0.75], parts: [[it.len || 1.5, 0.05, 0.72, 0, 0.76, 0, 'wood'], [0.05, 0.74, 0.65, -((it.len || 1.5) / 2 - 0.05), 0.37, 0, 'dark'], [0.05, 0.74, 0.65, (it.len || 1.5) / 2 - 0.05, 0.37, 0, 'dark'], [0.4, 0.04, 0.3, 0.3, 0.81, -0.1, 'paper']] };
    case 'tvstand': return { fp: [1.2, 0.5], parts: [[1.2, 0.5, 0.45, 0, 0.25, 0, 'dark'], [0.85, 0.52, 0.07, 0, 0.78, 0, 'black'], [0.8, 0.46, 0.02, 0, 0.78, 0.04, 'grey']] };
    case 'rug': return { fp: null, parts: [[it.len || 2.4, 0.02, it.wid || 1.6, 0, 0.012, 0, it.col || 'cloth'], [(it.len || 2.4) - 0.3, 0.025, (it.wid || 1.6) - 0.3, 0, 0.015, 0, 'paper']] };
    case 'pew': { const l = it.len || 2.4; return { fp: [l, 0.55], parts: [[l, 0.06, 0.45, 0, 0.45, 0.02, 'wood'], [l, 0.55, 0.05, 0, 0.78, -0.22, 'wood'], [0.06, 0.45, 0.45, -l / 2 + 0.03, 0.22, 0.02, 'dark'], [0.06, 0.45, 0.45, l / 2 - 0.03, 0.22, 0.02, 'dark']] }; }
    case 'altar': return { fp: [2.0, 0.8], parts: [[2.0, 1.0, 0.8, 0, 0.5, 0, 'stone'], [2.2, 0.08, 0.9, 0, 1.04, 0, 'white'], [0.08, 1.3, 0.06, 0, 1.75, -0.1, 'wood'], [0.55, 0.08, 0.06, 0, 2.05, -0.1, 'wood']] };
    case 'lectern': return { fp: [0.6, 0.5], parts: [[0.5, 1.1, 0.4, 0, 0.55, 0, 'wood'], [0.6, 0.06, 0.5, 0, 1.12, 0, 'dark']] };
    case 'cotbed': return { fp: [0.9, 2.0], parts: [[0.9, 0.5, 2.0, 0, 0.25, 0, 'metal'], [0.85, 0.12, 1.9, 0, 0.56, 0, 'white']] };
    case 'lockers': return { fp: [it.len || 1.6, 0.5], parts: [[it.len || 1.6, 1.9, 0.5, 0, 0.95, 0, 'grey'], [0.02, 1.8, 0.02, -0.26, 0.95, 0.26, 'black'], [0.02, 1.8, 0.02, 0.26, 0.95, 0.26, 'black']] };
    case 'crate': return { fp: [0.75, 0.75], parts: [[0.75, 0.7, 0.75, 0, 0.35, 0, 'wood'], [0.78, 0.04, 0.78, 0, 0.7, 0, 'dark']] };
    case 'barrel': return { fp: [0.7, 0.7], parts: [[0.62, 0.95, 0.62, 0, 0.475, 0, 'dark'], [0.66, 0.05, 0.66, 0, 0.3, 0, 'metal'], [0.66, 0.05, 0.66, 0, 0.7, 0, 'metal']] };
    case 'trunk': return { fp: [1.2, 0.7], parts: [[1.2, 0.5, 0.65, 0, 0.25, 0, 'dark'], [1.22, 0.14, 0.67, 0, 0.57, 0, 'wood'], [0.12, 0.12, 0.04, 0, 0.45, 0.34, 'metal']] };
    case 'fireplace': return { fp: [2.4, 0.75], parts: [[2.4, 1.2, 0.7, 0, 0.6, 0, 'stone'], [1.2, 0.8, 0.1, 0, 0.45, 0.33, 'black'], [2.6, 0.1, 0.8, 0, 1.25, 0, 'dark']] };
    case 'bars': { const l = it.len || 3, p = [[l, 0.07, 0.07, 0, 2.3, 0, 'black'], [l, 0.07, 0.07, 0, 0.1, 0, 'black']]; for (let x = -l / 2 + 0.1; x < l / 2; x += 0.17) p.push([0.035, 2.3, 0.035, x, 1.15, 0, 'black']); return { fp: [l, 0.12], parts: p }; }
    case 'bench': return { fp: [it.len || 1.8, 0.5], parts: [[it.len || 1.8, 0.1, 0.45, 0, 0.42, 0, 'wood'], [0.08, 0.4, 0.4, -(it.len || 1.8) / 2 + 0.1, 0.2, 0, 'dark'], [0.08, 0.4, 0.4, (it.len || 1.8) / 2 - 0.1, 0.2, 0, 'dark']] };
    case 'booth': { const l = it.len || 1.5; return { fp: [l, 2.1], parts: [[l, 0.06, 0.8, 0, 0.76, 0, 'light'], [0.3, 0.74, 0.3, 0, 0.37, 0, 'metal'], [l, 0.45, 0.5, 0, 0.23, 0.72, 'red'], [l, 0.5, 0.12, 0, 0.7, 0.98, 'red'], [l, 0.45, 0.5, 0, 0.23, -0.72, 'red'], [l, 0.5, 0.12, 0, 0.7, -0.98, 'red']] }; }
    case 'jukebox': return { fp: [0.9, 0.6], parts: [[0.9, 1.5, 0.55, 0, 0.75, 0, 'red'], [0.6, 0.5, 0.05, 0, 1.1, 0.29, 'yellow']] };
    case 'board': return { fp: null, parts: [[it.len || 1.6, 1.0, 0.04, 0, 1.5, 0, 'paper'], [(it.len || 1.6) - 0.2, 0.9, 0.05, 0, 1.5, 0.02, 'green']] };
    case 'curtain': return { fp: null, parts: [[it.len || 1.6, 2.0, 0.04, 0, 1.4, 0, 'pink']] };
    case 'cross': return { fp: null, parts: [[0.1, 1.6, 0.06, 0, 2.6, 0, 'wood'], [0.7, 0.1, 0.06, 0, 3.0, 0, 'wood']] };
    case 'candles': return { fp: null, parts: [[0.06, 0.25, 0.06, -0.2, 1.17, 0, 'yellow'], [0.06, 0.3, 0.06, 0.2, 1.17, 0, 'yellow']] };
    case 'plant': return { fp: [0.5, 0.5], parts: [[0.4, 0.4, 0.4, 0, 0.2, 0, 'dark'], [0.55, 0.9, 0.55, 0, 0.85, 0, 'green']] };
    case 'lamp': return { fp: null, parts: [[0.06, 1.5, 0.06, 0, 0.75, 0, 'dark'], [0.4, 0.3, 0.4, 0, 1.55, 0, 'yellow']] };
    case 'radio': return { fp: [0.7, 0.5], parts: [[0.7, 0.9, 0.5, 0, 0.45, 0, 'dark'], [0.5, 0.3, 0.3, 0, 1.05, 0, 'black'], [0.04, 0.6, 0.04, 0.25, 1.4, 0, 'metal']] };
    case 'safe': return { fp: [0.7, 0.7], parts: [[0.7, 0.9, 0.7, 0, 0.45, 0, 'grey'], [0.2, 0.2, 0.04, 0, 0.5, 0.36, 'metal']] };
    case 'toilet': return { fp: [0.5, 0.7], parts: [[0.45, 0.4, 0.55, 0, 0.2, 0.05, 'white'], [0.4, 0.5, 0.2, 0, 0.6, -0.25, 'white']] };
    case 'bath': return { fp: [0.8, 1.7], parts: [[0.8, 0.55, 1.7, 0, 0.275, 0, 'white']] };
    case 'telescope': return { fp: [0.7, 0.7], parts: [[0.08, 1.2, 0.08, 0, 0.6, 0, 'metal'], [0.08, 1.1, 0.08, 0.25, 0.55, 0.2, 'metal'], [0.08, 1.1, 0.08, -0.25, 0.55, 0.2, 'metal'], [0.2, 0.2, 1.0, 0, 1.3, 0, 'dark'], [0.14, 0.14, 0.2, 0, 1.3, 0.55, 'metal']] };
    case 'organ': return { fp: [1.6, 0.8], parts: [[1.6, 1.0, 0.7, 0, 0.5, 0, 'dark'], [1.5, 1.3, 0.2, 0, 1.6, -0.3, 'wood']] };
    default: return { fp: null, parts: [] };
  }
}
const rotPt = (dir, px, pz) => dir === 0 ? [px, pz] : dir === 1 ? [pz, -px] : dir === 2 ? [-px, -pz] : [-pz, px];
// returns world-in-building-frame boxes [w,h,d,x,y,z,colorKey] and the collision footprint {x,z,hx,hz} of an item
export function itemGeometry(it) {
  const { parts, fp } = partsOf(it), dir = it.dir || 0, odd = dir % 2 === 1, boxes = [];
  for (const [w, h, d, px, py, pz, ck] of parts) { const [rx, rz] = rotPt(dir, px, pz); boxes.push([odd ? d : w, h, odd ? w : d, it.x + rx, py, it.z + rz, ck]); }
  return { boxes, fp: fp && it.nocol !== true ? { x: it.x, z: it.z, hx: (odd ? fp[1] : fp[0]) / 2, hz: (odd ? fp[0] : fp[1]) / 2 } : null };
}

// ---------- small helpers to write plans ----------
const mk = () => ({ walls: [], items: [] });
const wall = (lv, ax, c, a0, a1, gaps = [], o = {}) => lv.walls.push({ ax, c, a0, a1, gaps, ...o });
const put = (lv, t, x, z, dir = 0, o = {}) => lv.items.push({ t, x, z, dir, ...o });
// a table with chairs around it; chairs face the table
function diningSet(lv, x, z, len, wid, seatsLong, seatsEnd, dirTable = 0) {
  put(lv, 'table', x, z, dirTable, { len, wid }); const alongX = dirTable % 2 === 0, L = alongX ? len : wid, Wd = alongX ? wid : len, ox = alongX ? 1 : 0;
  for (let i = 0; i < seatsLong; i++) { const t = (i + 0.5) / seatsLong - 0.5, a = t * (alongX ? len : len) * 0.9; if (alongX) { put(lv, 'chair', x + a, z + Wd / 2 + 0.38, 2); put(lv, 'chair', x + a, z - Wd / 2 - 0.38, 0); } else { put(lv, 'chair', x + Wd / 2 + 0.38, z + a, 3); put(lv, 'chair', x - Wd / 2 - 0.38, z + a, 1); } }
  if (seatsEnd) { if (alongX) { put(lv, 'chair', x - L / 2 - 0.38, z, 1); put(lv, 'chair', x + L / 2 + 0.38, z, 3); } else { put(lv, 'chair', x, z - L / 2 - 0.38, 0); put(lv, 'chair', x, z + L / 2 + 0.38, 2); } }
}
const bedroomSet = (lv, bx, bz, o = {}) => { put(lv, 'bed', bx, bz, 0, o); put(lv, 'nightstand', bx + 0.95, bz - 0.8, 0); };

// ---------- plans per building kind ----------
// returns { levels: [ {walls, items} ], spots: [[x,z],...] (free places in the open front area for people), anchors: {name: [x, z, level]} }
export function plan(p, w, d, levels) {
  const hw = w / 2, hd = d / 2, n = levels.length, L = Array.from({ length: n }, mk), A = {}, spots = [];
  const kind = p.kind, id = p.id;
  const frontSpots = (pts) => { for (const q of pts) spots.push(q); };
  if (kind === 'house' || kind === 'cabin_big') {
    const g = L[0], zb = 0.4; // back zone z < zb, front zone z > zb
    wall(g, 'x', zb, -hw, hw, [gap(-hw + 1.9, 1.3), gap(hw - 6.5, 1.2)]);            // front/back partition: door to the stairs hall and to the east bedroom hall
    wall(g, 'z', -hw + 4.4, -hd, zb, [gap(-1.5, 1.2)]);                                  // stairs hall | bedroom 1
    wall(g, 'z', hw - 7.8, -hd, zb, [gap(-hd + 5, 1.2)]);                                // bedroom 1 | bedroom 2
    wall(g, 'z', 0.4, zb, hd - 3.2, []);                                                 // living | kitchen, open towards the front door
    bedroomSet(g, -hw + 7.2, -hd + 1.25); put(g, 'wardrobe', -hw + 4.9, -2.5, 1); put(g, 'dresser', -hw + 9.3, -0.4 - 0.3, 0, { len: 1.1 });
    bedroomSet(g, hw - 3.3, -hd + 1.25, { cloth: 'blue' }); put(g, 'wardrobe', hw - 0.7, -2.5, 3); put(g, 'desk', hw - 5.3, -hd + 0.55, 0, { len: 1.3 });
    // living room (left front)
    put(g, 'rug', -hw + 5.4, 4.2, 0, { len: 3.4, wid: 2.4 }); put(g, 'sofa', -hw + 3.8, 4.2, 1, { len: 2.2 }); put(g, 'coffee', -hw + 5.6, 4.2, 1); put(g, 'tvstand', -hw + 8.4, 4.2, 3); put(g, 'armchair', -hw + 5.7, 6.8, 2); put(g, 'shelf', -hw + 3.2, zb + 0.3, 0, { len: 1.6 }); put(g, 'plant', -hw + 0.6, hd - 0.6, 0); put(g, 'lamp', -hw + 0.7, 2.0, 0);
    // kitchen + dining (right front)
    put(g, 'sink', hw - 6.6, zb + 0.8, 0); put(g, 'counter', hw - 5.05, zb + 0.8, 0, { len: 1.9 }); put(g, 'stove', hw - 3.7, zb + 0.78, 0); put(g, 'counter', hw - 2.35, zb + 0.8, 0, { len: 1.9 }); put(g, 'fridge', hw - 0.7, zb + 0.8, 0); put(g, 'dresser', hw - 0.45, 5.4, 3, { len: 1.6, col: 'dark' });
    diningSet(g, hw - 4.2, 4.6, 2.2, 1.0, 2, 1); put(g, 'lamp', 2.8, hd - 0.6, 0);
    A.cupboard = [hw - 2.2, zb + 1.5, 0]; A.bed = [-hw + 7.2, -hd + 1.25, 0];
    frontSpots([[-hw + 6.8, 5.6], [-3.4, 3.6], [2.8, 3.2], [hw - 2.8, 3.0], [-2.0, hd - 2.4], [hw - 4.2, 6.9]]);
    for (let k = 1; k < n; k++) { const u = L[k], zm = -1.0; // upper floor: stairs hall + landing, 3 bedrooms
      wall(u, 'x', zm, -hw, hw, [gap(-hw + 1.9, 1.3), gap(-1.0, 1.2), gap(hw - 5, 1.2)]); wall(u, 'z', -hw + 4.4, -hd, zm, [gap(-hd + 4, 1.1)]); wall(u, 'z', 2.0, -hd, zm, [gap(-3.5, 1.1)]);
      wall(u, 'z', -1.0, zm, hd - 1.0, []);
      bedroomSet(u, -hw + 7.5, -hd + 1.25); put(u, 'wardrobe', -hw + 5.0, -3.5, 1); bedroomSet(u, hw - 3.2, -hd + 1.25, { cloth: 'blue' }); put(u, 'dresser', hw - 0.5, -4.0, 3, { len: 1.1 }); put(u, 'trunk', hw - 6.2, -hd + 0.6, 0);
      bedroomSet(u, -hw + 3.0, 3.2, { cloth: 'green' }); put(u, 'wardrobe', -hw + 0.4, 6.4, 1); put(u, 'desk', -hw + 6.4, hd - 0.5, 2, { len: 1.3 }); put(u, 'chair', -hw + 6.4, hd - 1.2, 0); put(u, 'bed', hw - 4.0, 4.0, 0, { cloth: 'pink' }); put(u, 'nightstand', hw - 3.0, 3.2, 0); put(u, 'shelf', hw - 0.4, 6.0, 3, { len: 1.4 }); put(u, 'rug', 3.5, 4.0, 0, { len: 3, wid: 2 });
      if (k === 1) A.wardrobe1 = [-hw + 5.0, -3.5, 1]; }
  } else if (kind === 'station') {
    const g = L[0], zb = 0.6;
    wall(g, 'x', zb, -hw, hw, [gap(-hw + 4.5, 1.3), gap(2.0, 1.4), gap(hw - 5.5, 1.3)]);   // public room | back offices
    wall(g, 'z', -hw + 8.8, -hd, zb, [gap(-2.6, 1.2)]); wall(g, 'z', 3.8, -hd, zb, [gap(-2.6, 1.3)]);   // office | break room | cells
    wall(g, 'x', -3.6, 3.8, hw, [gap(hw - 3.9, 1.0), gap(hw - 8.0, 1.0)], { bars: true });          // bars line of the cells (cells are open, doors ajar)
    wall(g, 'z', hw - 5.9, -hd, -3.6, []);                                                // between the two cells
    // public room: counter, waiting benches, notice board, plants
    put(g, 'counter', -hw + 5.2, 4.4, 2, { len: 6.0, top: 'wood', base: 'dark' }); put(g, 'chair', -hw + 3.0, 3.4, 0); put(g, 'desk', -hw + 8.8 - 0.3, 6.3, 3, { len: 1.5 }); put(g, 'bench', 4.2, hd - 0.7, 2, { len: 2.6 }); put(g, 'bench', hw - 3.5, hd - 0.7, 2, { len: 2.6 }); put(g, 'board', 7.0, zb, 0, { len: 2.2 }); put(g, 'plant', hw - 0.6, 2.5, 0); put(g, 'lockers', hw - 0.5, 5.8, 3, { len: 1.6 }); put(g, 'rug', 1.0, 5.2, 0, { len: 4, wid: 2.4, col: 'blue' }); put(g, 'table', 6.4, 5.6, 0, { len: 1.2, wid: 0.7 });
    // office (Boyd): desk, radio, filing, map board
    put(g, 'desk', -hw + 4.4, -4.6, 2, { len: 1.8 }); put(g, 'chair', -hw + 4.4, -3.7, 2); put(g, 'chair', -hw + 4.4, -6.0, 0); put(g, 'radio', -hw + 1.2, -hd + 0.8, 1); put(g, 'lockers', -hw + 0.5, -2.4, 1, { len: 1.8 }); put(g, 'board', -hw + 7.4, -hd + 0.1, 0, { len: 2.0 }); put(g, 'safe', -hw + 7.8, -hd + 1.0, 0);
    // break room: table, chairs, counter with the coffee maker, cot
    diningSet(g, -1.9, -5.2, 2.2, 1.0, 2, 0); put(g, 'counter', -1.4, -hd + 0.5, 0, { len: 3.4 }); put(g, 'fridge', 2.9, -hd + 0.6, 0); put(g, 'cot', -4.0, -3.2, 2);
    // cells: bunks and a bucket (crate)
    put(g, 'bunk', hw - 2.1, -hd + 1.2, 0); put(g, 'bunk', hw - 8.0, -hd + 1.2, 0); put(g, 'crate', hw - 0.8, -hd + 0.7, 0); put(g, 'crate', hw - 6.6, -hd + 0.7, 0);
    A.radio = [-hw + 1.2, -hd + 2.6, 0]; A.notebook = [-hw + 4.4, -4.0, 0]; A.bed = [-4.0, -3.2, 0];
    frontSpots([[-hw + 4.5, 2.4], [-2.0, 4.2], [3.0, 3.0], [hw - 4.5, 3.5], [-4.8, hd - 2.2], [1.0, 6.6]]);
  } else if (kind === 'diner') {
    const g = L[0], zb = -1.6;
    wall(g, 'x', zb, -hw, hw, [gap(-6, 1.6), gap(4.2, 1.2), gap(hw - 3.0, 1.1), gap(-hw + 2.3, 1.1)]);  // dining hall | kitchen, storage, restrooms
    wall(g, 'z', 1.0, -hd, zb, []); wall(g, 'z', hw - 6.0, -hd, zb, [gap(-hd + 3.2, 1.1)]);
    // dining hall: booths along the windows, tables in the middle, counter with stools
    for (let i = 0; i < 4; i++) { put(g, 'booth', -hw + 1.3, 2.6 + i * 1.5 - 0.0, 1, { len: 1.5 }); put(g, 'booth', hw - 1.3, 2.6 + i * 1.5, 3, { len: 1.5 }); }
    put(g, 'counter', -4.2, zb + 1.2, 2, { len: 8.0, top: 'light', base: 'red' }); for (let i = 0; i < 6; i++) put(g, 'stool', -7.4 + i * 1.4, zb + 2.2, 0);
    diningSet(g, -1.6, 5.6, 1.7, 0.9, 2, 0); diningSet(g, 5.0, 5.0, 1.7, 0.9, 2, 0); put(g, 'jukebox', hw - 0.9, 1.2, 3); put(g, 'plant', -hw + 0.8, hd - 0.7, 0); put(g, 'board', 7.0, zb, 0, { len: 2.0 });
    // kitchen: stoves, prep table, fridge, sinks
    put(g, 'counter', -hw + 7.0, -hd + 0.6, 0, { len: 8.0 }); put(g, 'stove', -hw + 3.5, -hd + 0.65, 0); put(g, 'stove', -hw + 4.6, -hd + 0.65, 0); put(g, 'sink', -hw + 9.8, -hd + 0.65, 0); put(g, 'fridge', -hw + 11.8, -hd + 0.6, 0); put(g, 'table', -hw + 7.5, -4.0, 0, { len: 3.0, wid: 1.0, col: 'metal' });
    // storage + restrooms
    put(g, 'crate', 2.0, -hd + 0.8, 0); put(g, 'crate', 3.0, -hd + 0.8, 0); put(g, 'barrel', 5.2, -hd + 0.8, 0); put(g, 'shelf', 1.6, -3.5, 1, { len: 2.4 }); put(g, 'shelf', hw - 7.4, -2.5, 3, { len: 2.4 }); put(g, 'toilet', hw - 1.0, -hd + 0.8, 0); put(g, 'toilet', hw - 2.6, -hd + 0.8, 0);
    A.counter = [-4.2, zb + 0.1, 0]; A.bed = null; frontSpots([[-1.6, 3.0], [-4.0, 3.0], [3.2, 2.8], [8.0, 3.2], [1.0, hd - 2.0], [-6.8, hd - 2.0]]);
    for (let k = 1; k < n; k++) { const u = L[k]; wall(u, 'x', -1.0, -hw, hw, [gap(-hw + 1.9, 1.3), gap(2.5, 1.2)]); wall(u, 'z', -hw + 4.4, -hd, -1.0, [gap(-3, 1.1)]); wall(u, 'z', 6.0, -hd, -1.0, [gap(-5, 1.1)]);
      bedroomSet(u, -hw + 7.6, -hd + 1.25); put(u, 'wardrobe', -hw + 5, -3.5, 1); bedroomSet(u, hw - 4, -hd + 1.25, { cloth: 'blue' }); put(u, 'dresser', hw - 0.5, -3.5, 3); put(u, 'sofa', -hw + 8, 4, 1, { len: 2.2 }); put(u, 'coffee', -hw + 9.8, 4, 1); put(u, 'table', 4, 4.5, 0, { len: 1.6, wid: 0.9 }); put(u, 'chair', 4, 5.4, 2); put(u, 'chair', 4, 3.6, 0); put(u, 'counter', hw - 4, 7.0, 2, { len: 4 }); put(u, 'stove', hw - 6.4, 7.0, 2); put(u, 'fridge', hw - 0.7, 6.6, 3); }
  } else if (kind === 'clinic') {
    const g = L[0], zb = -0.6;
    wall(g, 'x', zb, -hw, hw, [gap(-hw + 1.9, 1.3), gap(-2.5, 1.3), gap(hw - 4.5, 1.2)]);   // waiting room | treatment rooms
    wall(g, 'z', -hw + 4.4, -hd, zb, []); wall(g, 'z', 2.0, -hd, zb, [gap(-3.4, 1.2)]);
    wall(g, 'x', -hd + 4.0, 2.0, hw, [gap(hw - 3.5, 1.2)]);
    put(g, 'desk', -3.0, 5.2, 2, { len: 2.2 }); put(g, 'chair', -3.0, 4.4, 2); for (let i = 0; i < 4; i++) put(g, 'chair', hw - 1.2, 1.4 + i * 1.2, 3); for (let i = 0; i < 3; i++) put(g, 'chair', -hw + 0.8, 3.2 + i * 1.2, 1); put(g, 'table', hw - 4.2, 6.0, 0, { len: 1.0, wid: 0.6 }); put(g, 'plant', -hw + 0.6, hd - 0.6, 0); put(g, 'board', 4.5, zb, 0, { len: 2.2 }); put(g, 'rug', 0.0, 3.0, 0, { len: 4, wid: 2, col: 'blue' });
    put(g, 'cotbed', -hw + 6.5, -hd + 1.3, 0); put(g, 'cotbed', -hw + 8.6, -hd + 1.3, 0); put(g, 'curtain', -hw + 7.5, -hd + 3.0, 0, { len: 4.2 }); put(g, 'dresser', -hw + 5.0, -3.2, 1, { len: 1.5 }); put(g, 'lockers', hw - 0.6, -2.0, 3, { len: 1.8 }); put(g, 'desk', 6.0, -hd + 0.6, 0, { len: 1.6 }); put(g, 'chair', 6.0, -hd + 1.5, 2); put(g, 'lockers', hw - 5.0, -hd + 0.4, 0, { len: 1.8 }); put(g, 'cotbed', 5.0, -hd + 5.2, 0, { cloth: 'cloth' }); put(g, 'table', 8.0, -hd + 6.2, 0, { len: 2.0, wid: 0.9, col: 'metal' });
    A.cabinet = [hw - 5.0, -hd + 1.4, 0]; A.bed = [-hw + 8.6, -hd + 1.3, 0]; frontSpots([[0.0, 2.6], [-6.0, 2.2], [5.0, 2.8], [-1.0, 5.6]]);
    for (let k = 1; k < n; k++) { const u = L[k]; wall(u, 'x', 0.0, -hw, hw, [gap(-hw + 1.9, 1.3), gap(1.5, 1.2), gap(hw - 4.5, 1.2)]); wall(u, 'z', -hw + 4.4, -hd, 0, []); wall(u, 'z', 2.5, -hd, 0, [gap(-3, 1.1)]); for (let i = 0; i < 3; i++) put(u, 'cotbed', 4.5 + i * 2.2, -hd + 1.3, 0); put(u, 'cotbed', -hw + 6.5, -hd + 1.3, 0); for (let i = 0; i < 4; i++) put(u, 'cotbed', -hw + 3 + i * 2.4, 5.5, 2); put(u, 'lockers', hw - 0.5, 4.0, 3, { len: 1.6 }); }
  } else if (kind === 'church') {
    const g = L[0];
    wall(g, 'x', -hd + 3.6, -hw, hw, [gap(-3.8, 1.2), gap(3.8, 1.2)]);                      // chancel | nave: side doors only (the centre stays open)
    // overwrite: keep the chancel open in the middle by splitting the partition into two short pieces instead
    g.walls.pop(); wall(g, 'x', -hd + 3.6, -hw, -2.6, []); wall(g, 'x', -hd + 3.6, 2.6, hw, []);
    wall(g, 'z', hw - 3.6, -hd, -hd + 3.6, []); // vestry wall
    put(g, 'altar', 0, -hd + 1.5, 0); put(g, 'cross', 0, -hd + 0.15, 0); put(g, 'candles', 0, -hd + 1.5, 0); put(g, 'lectern', -3.2, -hd + 2.2, 0); put(g, 'organ', -hw + 1.6, -hd + 1.4, 0);
    for (let i = 0; i < 6; i++) { put(g, 'pew', -3.2, -hd + 5.6 + i * 1.9, 0, { len: 3.6 }); put(g, 'pew', 3.2, -hd + 5.6 + i * 1.9, 0, { len: 3.6 }); }
    put(g, 'dresser', hw - 1.8, -hd + 1.4, 0, { len: 1.6 }); put(g, 'table', hw - 1.8, -hd + 2.8, 0, { len: 1.2, wid: 0.7 }); put(g, 'shelf', -hw + 0.4, -hd + 6, 1, { len: 1.8 }); put(g, 'plant', hw - 0.6, hd - 0.7, 0); put(g, 'plant', -hw + 0.6, hd - 0.7, 0);
    A.altar = [0, -hd + 2.3, 0]; A.bed = [hw - 1.8, -hd + 2.0, 0]; frontSpots([[-6.3, -hd + 6], [6.3, -hd + 6], [0, 0], [-6.3, 2.0], [6.3, 2.0]]);
  } else if (kind === 'lighthouse') {
    const g = L[0]; put(g, 'table', 1.0, 1.4, 0, { len: 1.4, wid: 0.8 }); put(g, 'chair', 1.0, 2.2, 2); put(g, 'barrel', 2.6, -2.6, 0); put(g, 'barrel', 2.6, -1.6, 0); put(g, 'shelf', 3.2, 0.2, 3, { len: 1.6 }); put(g, 'crate', 2.4, 2.8, 0);
    if (n > 1) { const u = L[1]; bedroomSet(u, 0.8, -2.2); put(u, 'wardrobe', 3.0, 0.6, 3); put(u, 'chair', 1.6, 1.8, 0); put(u, 'rug', 0.6, 0.6, 0, { len: 2, wid: 1.4 }); }
    if (n > 2) { const u = L[2]; put(u, 'desk', 1.2, -2.8, 0, { len: 1.5 }); put(u, 'chair', 1.2, -2.0, 2); put(u, 'shelf', 3.2, 0.6, 3, { len: 1.8 }); put(u, 'shelf', -0.4, 3.2, 2, { len: 1.8 }); }
    if (n > 3) { const u = L[3]; put(u, 'barrel', 2.8, -2.4, 0); put(u, 'barrel', 2.8, -1.4, 0); put(u, 'crate', 2.6, 2.6, 0); put(u, 'crate', 1.6, 2.8, 0); put(u, 'trunk', 0.2, -3.0, 0); }
    if (n > 4) { const u = L[4]; put(u, 'telescope', 1.0, 0.2, 1); put(u, 'lamp', -0.2, 1.4, 0); put(u, 'chair', 2.4, -2.0, 0); }
    A.telescope = [1.0, 1.1, n - 1]; frontSpots([[1.5, 3.0], [2.4, 0.8]]);
  } else if (kind === 'mansion') {
    const g = L[0];
    // ground: stairs alcove (back-left), office, pantry, kitchen, great hall with a long table, common room
    wall(g, 'z', -hw + 3.9, -hd, -hd + 6.2, []);                                           // stairs alcove, open to the south
    wall(g, 'x', -4.5, -hw + 3.9, 1.0, [gap(-8.5, 1.3), gap(-2.0, 1.2)]);                   // office | pantry on the hall side
    wall(g, 'z', -4.0, -hd, -4.5, []); wall(g, 'z', 1.0, -hd, -3.0, [gap(-8.0, 1.2)]);
    wall(g, 'x', -3.0, 1.0, hw, [gap(5.5, 2.4), gap(hw - 3.0, 1.1)]);                       // kitchen on the east: wide pass-through to the hall
    wall(g, 'z', -hw + 8.8, -4.5, hd - 3.2, [gap(0.5, 2.6)]);                               // common room | great hall
    put(g, 'table', 4.0, 3.2, 0, { len: 9.0, wid: 1.3 }); for (let i = 0; i < 6; i++) { put(g, 'chair', 0.4 + i * 1.5, 4.2, 2); put(g, 'chair', 0.4 + i * 1.5, 2.2, 0); } put(g, 'chair', -1.2, 3.2, 1); put(g, 'chair', 9.2, 3.2, 3);
    put(g, 'fireplace', 4.0, -3.0 + 0.4, 0); put(g, 'lamp', 10.8, 1.0, 0); put(g, 'plant', 10.8, hd - 0.7, 0); put(g, 'plant', -1.5, hd - 0.7, 0); put(g, 'board', 12.0, -3.0, 0, { len: 2.0 }); put(g, 'rug', 4.0, 3.2, 0, { len: 10, wid: 3.4 });
    put(g, 'sofa', -hw + 2.4, 1.0, 1, { len: 2.4, cloth: 'cloth' }); put(g, 'sofa', -hw + 6.4, 1.0, 3, { len: 2.4, cloth: 'green' }); put(g, 'coffee', -hw + 4.4, 1.0, 1); put(g, 'armchair', -hw + 4.4, 5.4, 2); put(g, 'armchair', -hw + 6.0, -2.4, 0); put(g, 'shelf', -hw + 0.4, 5.0, 1, { len: 2.0 }); put(g, 'shelf', -hw + 0.4, 8.0, 1, { len: 2.0 }); put(g, 'rug', -hw + 4.4, 1.0, 0, { len: 5, wid: 3.2, col: 'blue' });
    put(g, 'desk', -hw + 9.4, -hd + 1.3, 2, { len: 2.0 }); put(g, 'chair', -hw + 9.4, -hd + 2.3, 0); put(g, 'safe', -hw + 12.0, -hd + 0.8, 0); put(g, 'shelf', -hw + 5.4, -hd + 0.3, 0, { len: 2.4 }); put(g, 'board', -hw + 13.2, -hd + 0.1, 0, { len: 1.6 });
    put(g, 'shelf', -2.0, -hd + 0.3, 0, { len: 2.4 }); put(g, 'crate', -3.3, -hd + 1.0, 0); put(g, 'crate', -3.3, -hd + 2.0, 0); put(g, 'barrel', -0.4, -hd + 1.0, 0); put(g, 'barrel', -0.4, -hd + 2.0, 0);
    put(g, 'counter', hw - 5.6, -hd + 0.6, 0, { len: 8.0 }); put(g, 'stove', hw - 9.8, -hd + 0.65, 0); put(g, 'sink', hw - 2.6, -hd + 0.65, 0); put(g, 'fridge', hw - 0.7, -hd + 0.6, 0); put(g, 'fridge', hw - 0.7, -hd + 2.0, 3); put(g, 'table', hw - 6.0, -6.4, 0, { len: 3.0, wid: 1.2 }); put(g, 'stool', hw - 4.9, -5.3, 0); put(g, 'stool', hw - 7.1, -5.3, 0);
    A.table = [4.0, 4.9, 0]; A.ledger = [-hw + 9.4, -hd + 2.1, 0]; A.bed = null; frontSpots([[-hw + 5.4, -0.6], [2.0, 6.4], [8.0, 6.4], [-1.0, 8.4], [12.0, 8.0], [-hw + 5.4, 6.6]]);
    for (let k = 1; k < n; k++) {
      const u = L[k], att = k === n - 1 && n > 2;
      if (!att) { // first floor: central corridor with bedrooms on both sides
        wall(u, 'z', -hw + 3.9, -hd, -1.2, []);                                         // stairs alcove
        wall(u, 'x', -1.4, -hw + 3.9, hw, [gap(-10, 1.1), gap(-2, 1.1), gap(6.5, 1.1), gap(12.5, 1.1)]); wall(u, 'x', 1.4, -hw, hw, [gap(-12, 1.1), gap(-4, 1.1), gap(6.5, 1.1), gap(12.5, 1.1)]);
        wall(u, 'z', -3.5, -hd, -1.4, []); wall(u, 'z', 4.5, -hd, -1.4, []); wall(u, 'z', 10.5, -hd, -1.4, []); wall(u, 'z', -5.5, 1.4, hd, []); wall(u, 'z', 5.0, 1.4, hd, []);
        for (const [x0, z0, c] of [[-8.5, -hd + 1.3, 'cloth'], [0.5, -hd + 1.3, 'blue'], [7.5, -hd + 1.3, 'green'], [13.8, -hd + 1.3, 'pink']]) { put(u, 'bed', x0, z0, 0, { cloth: c }); put(u, 'nightstand', x0 + 0.95, z0 - 0.8, 0); }
        put(u, 'wardrobe', -9.6, -3.0, 1); put(u, 'wardrobe', -2.5, -3.0, 3); put(u, 'wardrobe', 4.9, -3.0, 3); put(u, 'dresser', 11.0, -3.0, 1, { len: 1.1 });
        put(u, 'bed', -hw + 2.0, 4.2, 0, { cloth: 'blue' }); put(u, 'bed', -hw + 4.4, 4.2, 0, { cloth: 'cloth' }); put(u, 'dresser', -hw + 7.4, 9.0, 2, { len: 1.1 }); put(u, 'bed', -1.2, 4.5, 0, { cloth: 'green' }); put(u, 'bed', 1.2, 4.5, 0, { cloth: 'cloth' }); put(u, 'wardrobe', -4.8, 8.6, 1); put(u, 'bed', hw - 3.0, 4.2, 0, { cloth: 'pink' }); put(u, 'bed', hw - 6.0, 4.2, 0, { cloth: 'blue' }); put(u, 'wardrobe', 5.6, 9.2, 0, { len: 1.2 }); put(u, 'trunk', hw - 1.5, 9.4, 0);
        put(u, 'rug', 2.5, 0, 0, { len: 8, wid: 1.2, col: 'cloth' }); put(u, 'plant', -4.8, 0, 0); put(u, 'lamp', 9.4, 0, 0);
        A.wardrobe1 = [-9.6, -3.0, k];
      } else { // attic: open storage with two partitions, trunks, a bed and a round window
        wall(u, 'z', -hw + 3.9, -hd, -hd + 6.2, []); wall(u, 'z', -3.0, -hd + 2.0, hd - 2.0, [gap(2.0, 1.5), gap(-3.0, 1.5)]); wall(u, 'z', 8.0, -hd + 2.0, hd - 2.0, [gap(0, 1.5)]);
        for (const [x0, z0] of [[-8.5, -5.5], [-8.5, 2.5], [2.5, -7.0], [5.5, 5.5], [12.5, -2.0], [14.5, 6.0]]) { put(u, 'crate', x0, z0, 0); put(u, 'crate', x0 + 0.9, z0, 0); }
        put(u, 'trunk', -hw + 3.0, hd - 2.5, 2); put(u, 'bed', 3.0, -hd + 1.4, 0); put(u, 'bunk', 13.0, hd - 3.0, 0); put(u, 'bunk', 14.4, hd - 3.0, 0); put(u, 'shelf', 6.6, -hd + 0.3, 0, { len: 2.0 }); put(u, 'barrel', -4.5, 1.0, 0); put(u, 'barrel', -4.5, 2.1, 0);
        A.trunk = [-hw + 3.0, hd - 2.5, k]; A.attic = [0, hd - 0.9, k];
      }
    }
  }
  return { levels: L, spots, anchors: A };
}
export { WALL_T };
