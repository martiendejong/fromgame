// Performance layer II: frame-time statistics (frame / update / render, draw calls, triangles, geometries, textures, JS heap), numbers published to the
// dev overlay through window.__devStats.push(fn), an optional small frame HUD (?perf=1 or __ux2.perfHud(true)), the phone preset, and a leak test helper.
// Nothing here changes game rules; it wraps g.update / g.fx.render only to time them.
import * as THREE from 'three';
import { clamp } from './ux2_util.js';

export function isPhone() { return /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820); }

// exact geometry accounting for the leak test: three registers a 'dispose' listener named onGeometryDispose when a geometry is first uploaded to the GPU, so wrapping
// addEventListener on BufferGeometry gives the set of geometries the renderer currently holds (removed again when they are disposed). Cost: one Set entry per upload.
const uploaded = new Set();
(() => { const proto = THREE.BufferGeometry.prototype; if (proto.__ux2track) return; proto.__ux2track = true; const add = proto.addEventListener;
  proto.addEventListener = function (type, fn) { if (type === 'dispose' && fn && fn.name === 'onGeometryDispose') { const self = this, h = () => { uploaded.delete(self); self.removeEventListener('dispose', h); }; uploaded.add(self); add.call(this, 'dispose', h); } return add.apply(this, arguments); }; })();

export function initPerf(g, X) {
  const N = 180, ft = new Float32Array(N), ut = new Float32Array(N), rt = new Float32Array(N); let i = 0, filled = 0, last = performance.now(), updMs = 0, renMs = 0;
  const wrapT = (obj, name, set) => { const o = obj[name].bind(obj); obj[name] = (...a) => { const t = performance.now(); try { return o(...a); } finally { set(performance.now() - t); } }; };
  wrapT(g, 'update', ms => { updMs = ms; });
  if (g.fx && g.fx.render) wrapT(g.fx, 'render', ms => { renMs = ms; });
  const frame = now => { requestAnimationFrame(frame); const dt = now - last; last = now; if (dt > 5000 || dt <= 0) return; ft[i] = dt; ut[i] = updMs; rt[i] = renMs; i = (i + 1) % N; filled = Math.min(N, filled + 1); };
  requestAnimationFrame(frame);
  const pct = (a, p) => { const s = Array.from(a.subarray(0, filled)).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
  const avg = a => { let t = 0; for (let k = 0; k < filled; k++) t += a[k]; return filled ? t / filled : 0; };
  const stats = () => {
    const info = g.renderer.info, f = avg(ft); const mem = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0;
    return { fps: f ? 1000 / f : 0, frameMs: f, p95: pct(ft, 0.95), worst: pct(ft, 1), updateMs: avg(ut), renderMs: avg(rt), calls: info.render.calls, tris: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : 0, heapMB: mem, tier: g.fx && g.fx.tier, pr: g.fx && g.fx.pr };
  };
  const line = () => { const s = stats(); return `frame ${s.frameMs.toFixed(1)} ms (${s.fps.toFixed(0)} fps) p95 ${s.p95.toFixed(1)} worst ${s.worst.toFixed(0)} | update ${s.updateMs.toFixed(1)} render ${s.renderMs.toFixed(1)} | calls ${s.calls} tris ${(s.tris / 1000).toFixed(0)}k | geo ${s.geometries} tex ${s.textures} prog ${s.programs}${s.heapMB ? ' | heap ' + s.heapMB.toFixed(0) + ' MB' : ''}`; };
  // dev overlay hook (the AI debug agent owns the overlay and reads window.__devStats): push our line provider, again later in case the array is replaced
  const publish = () => { const a = window.__devStats = window.__devStats || []; if (Array.isArray(a) && !a.includes(devFn)) a.push(devFn); };
  const devFn = () => 'perf: ' + line(); devFn.label = 'perf'; devFn.stats = stats; publish(); setTimeout(publish, 1500); setTimeout(publish, 5000);

  // frustum culling pass: the forest/undergrowth InstancedMeshes are created with frustumCulled = false (a default instanced bounding sphere would be the single
  // base geometry and make trees vanish), so every chunk behind the camera is drawn too. Give each one a real bounding sphere over its instances and let three cull per chunk
  // (per camera, so the shadow pass still culls against the light frustum). Done from here so engine/world.js stays untouched; ?nocull in the URL disables it.
  const seen = new WeakSet(); let culled = []; let scanT = 0, culling = !/[?&]nocull/.test(location.search);
  const cullScan = () => { if (!g.world || !g.world.group) return; culled = culled.filter(o => o.parent && o.parent.parent);   // forget meshes of evicted chunks (no strong refs kept)
    g.world.group.traverse(o => { if (!o.isInstancedMesh || o.frustumCulled !== false || seen.has(o) || !(o.count > 0) || o.userData.noCull) return; seen.add(o);
    try { o.computeBoundingSphere(); const bs = o.boundingSphere; if (bs && isFinite(bs.radius) && bs.radius > 0) { bs.radius += 6; o.frustumCulled = culling; culled.push(o); } } catch { /* leave it uncullable */ } }); };
  // leak guard: engine/world.js drops a forest chunk by disposing its InstancedMeshes only; the per-chunk points of interest (tents, shacks, graves, ... built by def.make())
  // keep their own BufferGeometries on the GPU forever (found by the teleport leak test: ~+25 geometries per 250 frames). Chunk groups that left world.group get their
  // non-instanced geometries disposed here (three re-uploads a shared geometry if it is ever used again). Proper fix for engine/world.js: traverse ch.g in the eviction line.
  let known = new Set(), disposedGeo = 0, guardOn = !/[?&]noguard/.test(location.search);
  const guardScan = () => { const gr = g.world && g.world.group; if (!gr || !guardOn) return; const cur = new Set(); for (const c of gr.children) if (c.isGroup) cur.add(c);
    for (const c of known) if (!cur.has(c) && !c.parent) c.traverse(o => { if (!o.isInstancedMesh && o.geometry) { o.geometry.dispose(); disposedGeo++; } }); known = cur; };
  const setCulling = on => { culling = !!on; for (const o of culled) o.frustumCulled = culling; };
  // optional small HUD
  let hud = null; const showHud = on => { if (on && !hud) { hud = document.createElement('div'); hud.id = 'ux2perf'; document.body.appendChild(hud); } if (hud) hud.hidden = !on; X.perfHudOn = !!on; };
  if (/[?&]perf(=1|&|$)/.test(location.search)) showHud(true);
  let acc = 0; X.tickPerf = dt => { scanT -= dt; if (scanT <= 0) { scanT = 1.2; cullScan(); guardScan(); } acc += dt; if (acc > 0.5) { acc = 0; if (hud && !hud.hidden) hud.textContent = line(); } };

  // adaptive HUD: the HUD module redraws its compass every frame; when frames are slow (> 28 ms) run it at ~20 Hz instead
  { const th = X.tickHud; let hacc = 0; if (th) X.tickHud = dt => { hacc += dt; if (avg(ft) > 28 && hacc < 0.05) return; const d = hacc; hacc = 0; th(d); }; }
  // phone preset: pixel ratio 1, cap the auto tier at medium; applied when perfPreset is 'phone' or (auto and this is a phone)
  const preset = () => { const S = window.__settings, want = S.perfPreset === 'phone' || (S.perfPreset === 'auto' && isPhone()); if (X.phoneMode === want) return; X.phoneMode = want; document.documentElement.classList.toggle('phone', want);
    try { if (want) { g.renderer.setPixelRatio(1); if (g.fx) { g.fx.pr = 1; if (g.fx.autoMax === 'high' || g.fx.autoMax === 'ultra') g.fx.autoMax = 'medium'; if (g.fx.setting === 'auto') g.fx.apply(g.fx.autoMax); } g.resize(); } } catch (e) { console.warn('phone preset', e); } };
  window.addEventListener('from:settings', preset); setTimeout(preset, 50);

  // leak test: run n simulation frames while teleporting around (a new spot every `step` frames) and report geometry / texture / program counts every 250 frames.
  // The simulation steps synchronously (update every frame, a real render every `renderEvery` frames so resources get uploaded and counted), which makes 2000 frames
  // affordable even on software GL. Used by tests/r2_ux2.py; the counts must not grow.
  const leak = async (n = 2000, step = 40, renderEvery = 20) => {
    const r0 = stats(), P = g.player, ox = P.x, oz = P.z, samples = [], tick = () => new Promise(r => setTimeout(r, 0)), was = g.paused; g.paused = false;
    for (let k = 0; k < n; k++) {
      if (k % step === 0) { const a = (k / step) * 2.399, d = 60 + ((k / step) % 40) * 9; P.x = ox + Math.cos(a) * d; P.z = oz + Math.sin(a) * d; }
      g.update(1 / 30); if (k % renderEvery === 0) g.fx.render(1 / 30);
      if (k % 50 === 49) { guardScan(); await tick(); }
      if (k % 250 === 249) {   // settle: stand still so the chunk builder catches up and evictions happen, then count; also count geometries the renderer holds that no object in the scene uses any more
        for (let j = 0; j < 90; j++) g.update(1 / 30); guardScan(); g.fx.render(1 / 30); const s = stats(), reach = new Set(); g.scene.traverse(o => { if (o.geometry) reach.add(o.geometry); });
        const lost = [...uploaded].filter(ge => !reach.has(ge)), by = {}; for (const ge of lost) { const key = ge.type + ' v' + (ge.attributes.position ? ge.attributes.position.count : 0) + ' ' + Object.keys(ge.attributes).join(','); by[key] = (by[key] || 0) + 1; }
        samples.push({ k: k + 1, geo: s.geometries, tracked: uploaded.size, lost: lost.length, top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4), tex: s.textures, prog: s.programs, heap: Math.round(s.heapMB) }); }
    }
    P.x = ox; P.z = oz; g.paused = was; return { start: { geo: r0.geometries, tex: r0.textures }, samples, end: stats() };
  };
  X.perf = { stats, line, leak, showHud, isPhone, clamp, setCulling, cullScan, guardScan, setGuard: on => { guardOn = !!on; }, culledCount: () => culled.length, disposedCount: () => disposedGeo };
  return X.perf;
}
