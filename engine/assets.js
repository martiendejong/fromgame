// Open-source (CC0) models by Kenney: Car Kit, Blocky Characters and Nature Kit (see assets/models/*/LICENSE-*.txt).
// Loaded once before the game starts. Every factory returns null when the files are missing, and engine/models.js then falls back to the procedural models.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';

const loader = new GLTFLoader(), store = {}, base = './assets/models/';
export const A = { ready: false };
const CARS = ['sedan', 'suv', 'truck', 'van', 'hatchback-sports', 'taxi', 'delivery'], CHARS = 'abcdefghijklmnopqr'.split('').map(c => 'character-' + c);
const NATURE = ['tree_pineTallA', 'tree_pineTallB', 'tree_pineDefaultA', 'tree_pineDefaultB', 'tree_pineRoundA', 'tree_oak', 'tree_oak_dark', 'tree_default_dark', 'tree_detailed_dark', 'tree_fat', 'tree_cone_dark', 'tree_thin', 'tree_thin_dark', 'plant_bush', 'plant_bushLarge', 'plant_bushDetailed', 'rock_largeA', 'rock_largeB', 'rock_tallA', 'stump_old', 'stump_oldTall', 'log', 'log_large', 'grass_large', 'plant_flatTall'];
export async function preload() {
  const jobs = [...CARS.map(n => ['cars', n]), ...CHARS.map(n => ['characters', n]), ...NATURE.map(n => ['nature', n])];
  await Promise.all(jobs.map(async ([dir, n]) => { try { store[n] = await loader.loadAsync(`${base}${dir}/${n}.glb`); } catch (e) { /* missing: procedural fallback */ } }));
  A.ready = Object.keys(store).length > 0; return A.ready;
}
export const has = n => !!store[n];
const bbox = o => new THREE.Box3().setFromObject(o);

// ---- cars: a texture-painted body; scaled to a real car length, facing the game's forward direction (-z) ----
export function car(name, length = 4.5) {
  const g = store[name]; if (!g) return null; const inner = g.scene.clone(true), box = bbox(inner), size = box.getSize(new THREE.Vector3()), k = length / Math.max(size.x, size.z), pivot = new THREE.Group();
  inner.scale.setScalar(k); inner.updateMatrixWorld(true); const b2 = bbox(inner), c = b2.getCenter(new THREE.Vector3()); inner.position.set(-c.x, -b2.min.y, -c.z); inner.rotation.y = Math.PI + (size.x > size.z ? Math.PI / 2 : 0);   // long axis along z
  pivot.add(inner); const wheels = []; inner.traverse(o => { if (/wheel/i.test(o.name)) wheels.push(o); }); pivot.userData.wheels = wheels; pivot.userData.lampMat = new THREE.MeshBasicMaterial({ color: 0x777755 }); pivot.userData.glb = true; pivot.userData.model = name; inner.userData.frontFlip = true; return pivot;
}
// ---- characters: animated (idle, walk, sprint, die, ...) ----
export function character(i, height = 1.8) {
  const g = store[CHARS[i % CHARS.length]]; if (!g) return null; const inner = g.scene.clone(true), box = bbox(inner), size = box.getSize(new THREE.Vector3()), k = height / size.y, holder = new THREE.Group();
  inner.scale.setScalar(k); inner.updateMatrixWorld(true); const b2 = bbox(inner); inner.position.y = -b2.min.y; inner.rotation.y = Math.PI; holder.add(inner);
  const mixer = new THREE.AnimationMixer(inner), act = {}; for (const clip of g.animations) act[clip.name] = mixer.clipAction(clip); const parts = {}; inner.traverse(o => { const n = o.name; if (n === 'arm-right') parts.armR = o; else if (n === 'arm-left') parts.armL = o; else if (n === 'head') parts.head = o; else if (n === 'leg-right') parts.legR = o; else if (n === 'leg-left') parts.legL = o; else if (n === 'torso') parts.torso = o; });
  return { group: holder, inner, mixer, act, parts };
}
// ---- vegetation and props: merged into one vertex-coloured geometry each, so they can be instanced by the forest ----
const PAL = { leafsDark: 0x23422a, leafsGreen: 0x3f6130, grass: 0x3b5b2b, woodBark: 0x4f3a2a, woodBarkDark: 0x3a2b20, woodInner: 0x8a6a45, dirt: 0x5a4a38, _defaultMat: 0x66665f };
// opts: omit (regexp of material names to leave out, e.g. the leaves for a dead tree), long (scale by the longest side instead of the height)
export function geometry(name, targetH, tint = [1, 1, 1], opts = {}) {
  const g = store[name]; if (!g) return null; const scene = g.scene.clone(true); scene.updateMatrixWorld(true); const geos = [];
  scene.traverse(o => { if (!o.isMesh) return; const mname = (Array.isArray(o.material) ? o.material[0] : o.material).name || ''; if (opts.omit && opts.omit.test(mname)) return; const ge = o.geometry.clone(); ge.applyMatrix4(o.matrixWorld); const n = ge.attributes.position.count, colr = new Float32Array(n * 3), c = new THREE.Color(name.startsWith('rock') && mname === 'dirt' ? 0x6b6a64 : (PAL[mname] ?? 0x66665f));
    for (let i = 0; i < n; i++) { colr[i * 3] = c.r * tint[0]; colr[i * 3 + 1] = c.g * tint[1]; colr[i * 3 + 2] = c.b * tint[2]; } ge.setAttribute('color', new THREE.BufferAttribute(colr, 3)); for (const a of ['uv', 'uv1', 'tangent']) if (ge.attributes[a]) ge.deleteAttribute(a); geos.push(ge); });
  if (!geos.length) return null; const merged = mergeGeometries(geos, false); merged.computeBoundingBox(); const bb = merged.boundingBox, ext = opts.long ? Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) : bb.max.y - bb.min.y, k = targetH / Math.max(0.001, ext); merged.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); merged.scale(k, k, k); merged.computeVertexNormals(); return merged;
}
