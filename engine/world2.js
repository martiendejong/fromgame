// WORLD II (round 2 polish): seasons, trails and bridges, the boat, caves (tunnels.js), farmland, ruins and camps, power / water / fuel, village streets,
// cemetery, ambient animation, terrain variety (world.js h0 + w2_terrain.js) and distant scenery. One entry point, one tick, a few tiny hooks in game.js:
//   this.world2 = createWorld2(this)  after createWorld;  world2.tick(dt) before computeInteract;  world2.postLight(dt) after updateLight;  it.onUse in useThing.
// Public API on window.__game.world2: season (name, setSeason), land, utils (power, water, fuel), town, boat, far, anim, flush(), stats().
import * as THREE from 'three';
import { createSeasons, NAMES } from './w2_season.js';
import { createUtils } from './w2_utils.js';
import { createTown } from './w2_town.js';
import { createLand } from './w2_land.js';
import { createBoat } from './w2_boat.js';
import { createFar } from './w2_far.js';
import { createAnim } from './w2_anim.js';
import { frozen, settings } from './w2_util.js';

export function createWorld2(g) {
  const W = g.world, group = new THREE.Group(); group.name = 'world2'; W.group.add(group);
  const pts = g.pack.road.points.concat(g.pack.town.road.slice(1));
  const roadX = z => { if (z <= pts[0][1]) return pts[0][0]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (z >= a[1] && z <= b[1]) return a[0] + (b[0] - a[0]) * (z - a[1]) / Math.max(1e-6, b[1] - a[1]); } return pts[pts.length - 1][0]; };
  const X = { g, W, group, swing: [], rotors: [], roadX, utils: null };
  const T = { X, names: NAMES };
  const guard = (name, f) => { try { return f(); } catch (e) { console.error('world2 ' + name, e); return null; } };
  T.season = guard('season', () => createSeasons(g)); X.season = T.season;
  T.utils = X.utils = guard('utils', () => createUtils(X));
  T.town = guard('town', () => createTown(X));
  T.land = X.land = guard('land', () => createLand(X));
  T.boat = guard('boat', () => createBoat(X));
  T.far = guard('far', () => createFar(X));
  T.anim = guard('anim', () => createAnim(X));
  let first = true;
  T.tick = dt => {
    if (!g.player || !g.camera) return; const now = performance.now() / 1000, cam = g.camera.position, px = g.inCar ? g.car.x : g.player.x, pz = g.inCar ? g.car.z : g.player.z;
    if (g.underground) { if (T.boat && T.boat.aboard) T.boat.aboard = false; if (T.far) T.far.tick(dt, now); return; }
    const run = (o, ...a) => { if (o && o.tick) try { o.tick(...a); } catch (e) { if (!T._err) { T._err = true; console.error('world2 tick', e); } } };
    if (T.land) { try { T.land.update(px, pz, first); } catch (e) { console.error('world2 land', e); } first = false; }
    run(T.utils, dt); run(T.boat, dt, now); run(T.town, dt, now);
    if (!frozen()) { run(T.land, dt, now); run(T.anim, dt, now); run(T.far, dt, now); }
  };
  T.postLight = dt => { if (T.season) try { T.season.tick(dt); } catch (e) { if (!T._err2) { T._err2 = true; console.error('world2 season', e); } } };
  T.flush = () => { const p = g.inCar ? g.car : g.player; if (T.land) T.land.flush(p.x, p.z); };
  T.stats = () => ({ season: T.season && T.season.name, land: T.land && T.land.stats(), power: T.utils && T.utils.powerOn(), fuel: T.utils && T.utils.fuel.pumps.map(p => p.stock), boat: T.boat && T.boat.ok });
  return T;
}
