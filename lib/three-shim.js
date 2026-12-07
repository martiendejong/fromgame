// Import-map target for 'three'. Re-exports everything from the real three.js build, except that MeshLambertMaterial
// becomes a MeshStandardMaterial (rough, non-metal). Every Lambert in the game then gets image-based lighting,
// soft shadows, wet-street reflections and the shared fog/atmosphere patch without touching the call sites.
// (The addons in lib/addons and the GLTFLoader import 'three' too, so they get this module as well: it is a superset.)
export * from './three.module.js';
import { MeshStandardMaterial } from './three.module.js';

export class MeshLambertMaterial extends MeshStandardMaterial {
  constructor(params = {}) {
    // Lambert-only options that MeshStandardMaterial does not know (would trigger console warnings)
    const { combine, reflectivity, refractionRatio, specularMap, ...rest } = params || {};
    super({ roughness: 0.93, metalness: 0, ...rest });
    // NB: do not change this.type: three picks the shader program from it
    this.isMeshLambertLike = true;
  }
}
