// AI II · item 1: real outdoor pathfinding for creatures. A lazy 2 m nav grid over the world colliders (trees, rocks, walls, talisman
// barriers), A* with obstacle cost (water, slopes, tight gaps), string-pulled waypoints, and a path cache shared by all creatures,
// with a per-frame A* budget so 20+ creatures stay cheap. Indoors the existing navPath (world.js) still rules.
const CELL = 2, OFF = 32768;
const kk = (ix, iz) => (ix + OFF) * 65536 + (iz + OFF);

export class Nav {
  constructor(g) { this.g = g; this.cache = new Map(); this.paths = new Map(); this.used = 0; this.budget = 3; this.clearT = 0; this.stats = { astar: 0, hits: 0, fail: 0, ms: 0, exp: 0, frameMs: 0 }; }
  // cost of a cell: 0 = blocked, otherwise 1 + penalties
  cost(ix, iz) {
    const k = kk(ix, iz); let v = this.cache.get(k); if (v !== undefined) return v; const W = this.g.world, x = (ix + 0.5) * CELL, z = (iz + 0.5) * CELL; v = 1;
    if (W.collide(x, z, 0.6, true)[2]) v = 0;
    else { const h = W.heightAt(x, z); if (h < -1.0) v = 0; else { if (h < -0.4) v += 3; const sl = Math.abs(W.heightAt(x + 2, z) - h) + Math.abs(W.heightAt(x, z + 2) - h); if (sl > 2.6) v = 0; else if (sl > 1.3) v += 2; if (v && W.collide(x, z, 1.4, true)[2]) v += 1.2; } }
    this.cache.set(k, v); return v;
  }
  cellOf(x, z) { return [Math.floor(x / CELL), Math.floor(z / CELL)]; }
  clear(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.5); for (let i = 1; i < n; i++) { const t = i / n, ix = Math.floor((ax + (bx - ax) * t) / CELL), iz = Math.floor((az + (bz - az) * t) / CELL); if (!this.cost(ix, iz)) return false; } return true; }
  free(ix, iz) { if (this.cost(ix, iz)) return [ix, iz]; for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; if (this.cost(ix + dx, iz + dz)) return [ix + dx, iz + dz]; } return null; }
  // A* from world (sx,sz) to (gx,gz); returns [[x,z],...] or null. Limited by an expansion cap.
  find(sx, sz, gx, gz, cap = 1200) {
    const t0 = performance.now(), s = this.free(...this.cellOf(sx, sz)), e = this.free(...this.cellOf(gx, gz)); if (!s || !e) { this.stats.fail++; return null; }
    const mx = (s[0] + e[0]) / 2, mz = (s[1] + e[1]) / 2, R = Math.max(24, Math.hypot(s[0] - e[0], s[1] - e[1]) * 0.75 + 14), open = [], g = new Map(), from = new Map(), closed = new Set();
    const push = (f, k, ix, iz) => { open.push([f, k, ix, iz]); let i = open.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (open[q][0] <= open[i][0]) break; [open[q], open[i]] = [open[i], open[q]]; i = q; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; };
    const h = (ix, iz) => { const dx = Math.abs(ix - e[0]), dz = Math.abs(iz - e[1]); return 1.4 * (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz)); };   // weighted A*: a little greedy, far fewer expansions
    const sk = kk(s[0], s[1]), ek = kk(e[0], e[1]); g.set(sk, 0); push(h(s[0], s[1]), sk, s[0], s[1]); let found = false, exp = 0;
    while (open.length && exp < cap) {
      if ((exp & 63) === 63 && performance.now() - t0 > 7) break;   // hard time cap: give up, the cell cache stays warm for the retry
      const [, k, ix, iz] = pop(); if (closed.has(k)) continue; closed.add(k); exp++; if (k === ek) { found = true; break; }
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const jx = ix + dx, jz = iz + dz; if (Math.hypot(jx - mx, jz - mz) > R) continue; const c = this.cost(jx, jz); if (!c) continue; const k2 = kk(jx, jz); if (closed.has(k2)) continue;
        if (dx && dz && (!this.cost(ix + dx, iz) || !this.cost(ix, iz + dz))) continue; const ng = g.get(k) + (dx && dz ? Math.SQRT2 : 1) * c;
        if (ng < (g.get(k2) ?? 1e9)) { g.set(k2, ng); from.set(k2, k); push(ng + h(jx, jz), k2, jx, jz); } }
    }
    this.stats.exp += exp; this.stats.astar++; this.stats.ms += performance.now() - t0; if (!found) { this.stats.fail++; return null; }
    const cells = []; for (let k = ek; k !== undefined; k = from.get(k)) { const iz = (k % 65536) - OFF, ix = Math.floor(k / 65536) - OFF; cells.push([(ix + 0.5) * CELL, (iz + 0.5) * CELL]); } cells.reverse();
    // string-pull: keep only the waypoints needed to avoid the blocked cells
    const out = []; let a = [sx, sz], i = 0; while (i < cells.length) { let j = cells.length - 1; while (j > i && !this.clear(a[0], a[1], cells[j][0], cells[j][1])) j--; out.push(cells[j]); a = cells[j]; i = j + 1; }
    return out;
  }
  // next waypoint for a creature heading to (gx,gz), or null when the straight line is fine
  steer(c, gx, gz, dt) {
    const d = Math.hypot(gx - c.x, gz - c.z); if (d < 4) { c.np = null; return null; }
    if (this.clear(c.x, c.z, gx, gz)) { c.np = null; return null; }
    let np = c.np; if (np) np.age += dt;
    if (!np || Math.hypot(np.g[0] - gx, np.g[1] - gz) > 6 || np.age > 4 || (c.stuck > 0.45 && np.age > 0.8)) {
      const key = Math.round(c.x / 6) + ',' + Math.round(c.z / 6) + '>' + Math.round(gx / 6) + ',' + Math.round(gz / 6), hit = this.paths.get(key);
      if (hit && this.g.time - hit.t < 4) { this.stats.hits++; np = c.np = { g: [gx, gz], pts: hit.pts.slice(), age: 0 }; }
      else if (this.used >= this.budget) return np && np.pts.length ? np.pts[0] : null;
      else { this.used++; const pts = this.find(c.x, c.z, gx, gz); this.paths.set(key, { pts: pts || [], t: this.g.time }); np = c.np = { g: [gx, gz], pts: pts ? pts.slice() : [], age: 0 }; if (!pts) return null; }
    }
    while (np.pts.length > 1 && Math.hypot(np.pts[0][0] - c.x, np.pts[0][1] - c.z) < 1.8) np.pts.shift();
    if (np.pts.length === 1 && Math.hypot(np.pts[0][0] - c.x, np.pts[0][1] - c.z) < 1.8) { c.np = null; return null; }
    return np.pts[0] || null;
  }
  frame(dt) { this.used = 0; this.clearT += dt; if (this.clearT > 45 || this.cache.size > 90000) { this.clearT = 0; this.cache.clear(); } if (this.paths.size > 400) this.paths.clear(); }
}
