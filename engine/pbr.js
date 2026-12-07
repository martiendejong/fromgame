// Shared PBR material helper (CC0 Poly Haven textures in assets/pbr/<set>/{diff,nor,rough}.jpg, 1k).
// Sets: plaster, slate, brick, wood, iron, forest (ground), bark, asphalt.   See tools/fetch_render_assets.py and README credits.
//
//   import { pbrMaterial } from './pbr.js';
//   const wall = pbrMaterial('plaster', { metres: 3, tint: 0xe6dcc8 });           // world-space mapping: one tile = 3 m, no UVs needed
//   const road = pbrMaterial('asphalt',  { metres: 2.2, vertexColors: false });
//   const mesh = new THREE.Mesh(geometry, wall);
//
// metres  : size of one texture tile in the world (box/"triplanar-ish" projection by dominant normal axis: walls, roofs, floors all work)
// uv:true : use the geometry's own UVs instead (then set repeat with `repeat: [u, v]`)
// tint    : multiplies the diffuse map (e.g. warm limestone vs grey); vertexColors also multiplies when true
import * as THREE from 'three';

const loader = new THREE.TextureLoader(), cache = new Map();
export const PBR_SETS = ['plaster', 'slate', 'brick', 'wood', 'iron', 'forest', 'bark', 'asphalt'];
const DEFAULT_ROUGH = { plaster: 1, slate: 0.9, brick: 1, wood: 1, iron: 0.9, forest: 1, bark: 1, asphalt: 0.95 };

function tex(set, file, srgb) {
  const key = set + '/' + file; let t = cache.get(key); if (t) return t;
  t = loader.load('assets/pbr/' + key + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t); return t;
}

export function pbrMaterial(set, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex(set, 'diff', true), normalMap: tex(set, 'nor', false), roughnessMap: tex(set, 'rough', false),
    color: o.tint != null ? o.tint : 0xffffff, roughness: o.roughness != null ? o.roughness : (DEFAULT_ROUGH[set] || 1), metalness: o.metalness != null ? o.metalness : (set === 'iron' ? 0.6 : 0),
    vertexColors: !!o.vertexColors, side: o.side != null ? o.side : THREE.FrontSide, flatShading: !!o.flatShading,
  });
  if (o.normalScale != null) m.normalScale.set(o.normalScale, o.normalScale);
  if (!o.uv) { m.defines = { WORLDUV: '' }; m.userData.worldUV = 1 / (o.metres || 2); }
  else if (o.repeat) for (const k of ['map', 'normalMap', 'roughnessMap']) { m[k] = m[k].clone(); m[k].needsUpdate = true; m[k].repeat.set(o.repeat[0], o.repeat[1]); }
  m.userData.pbrSet = set;
  return m;
}

// Convert an existing Lambert/Standard material to a PBR set while keeping its colour as a tint (handy for retrofits).
export function pbrify(material, set, o = {}) {
  const m = pbrMaterial(set, Object.assign({ tint: material.color ? material.color.getHex() : 0xffffff, vertexColors: material.vertexColors }, o));
  return m;
}
