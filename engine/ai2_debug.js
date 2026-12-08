// AI II · item 12: AI developer overlay (Backquote): creature states, roles, personalities, paths, perception radii, NPC goals, and live
// numbers (AI ms per frame, A* count and cache hits, LOD buckets). Plus the distance-LOD helper used by the budgeted AI tick.
import * as THREE from 'three';

export class Debug {
  constructor(a) {
    this.a = a; this.g = a.g; this.on = false; this.v = new THREE.Vector3(); this.cv = null; this.cx = null; this.panel = null; this.acc = 0; this.lod = [0, 0, 0, 0];
    if (typeof window !== 'undefined') window.addEventListener('keydown', e => { if (e.code === 'Backquote' && !e.repeat && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) this.toggle(); });
  }
  toggle(v) { this.on = v === undefined ? !this.on : !!v; this.ensure(); this.cv.style.display = this.panel.style.display = this.on ? 'block' : 'none'; }
  ensure() {
    if (this.cv) return; const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:40;display:none'; document.body.appendChild(c); this.cv = c; this.cx = c.getContext('2d');
    const p = document.createElement('pre'); p.style.cssText = 'position:fixed;left:8px;top:8px;margin:0;padding:6px 8px;background:rgba(0,0,0,.72);color:#9fe8a8;font:11px/1.35 Consolas,monospace;z-index:41;pointer-events:none;display:none;max-width:44vw;white-space:pre-wrap'; document.body.appendChild(p); this.panel = p;
  }
  // distance LOD: how often an entity at distance d gets a full AI step (1 = every frame)
  stride(d, hot) { const b = this.a.lodBoost || 1; if (hot) return 1; return d < 60 ? 1 : d < 130 ? 2 * b : d < 260 ? 4 * b : 8 * b; }
  proj(x, y, z) { const v = this.v.set(x, y, z).project(this.g.camera); if (v.z > 1) return null; return [(v.x * 0.5 + 0.5) * this.cv.width, (-v.y * 0.5 + 0.5) * this.cv.height]; }
  update(dt) {
    this.acc += dt; if (!this.on) return; this.ensure(); const g = this.g, W = window.innerWidth, H = window.innerHeight; if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } const cx = this.cx; cx.clearRect(0, 0, W, H); cx.font = '11px Consolas,monospace'; cx.lineWidth = 1.5;
    const R = (g.pack.rules.creature.sightRange || 30) * (g.play ? g.play.diff('perception') : 1);
    for (const c of g.creatures) {
      if (!!c.ug !== !!g.underground) continue; const y = (c.y ?? g.world.heightAt(c.x, c.z)), p = this.proj(c.x, y + 2.1, c.z); if (!p) continue; const col = c.state === 'hunt' ? '#ff5a4a' : c.state === 'investigate' || c.state === 'search' ? '#ffb347' : c.state === 'flee' || c.state === 'retreat' ? '#6ab0ff' : c.sleeping ? '#777' : '#9fe8a8';
      cx.fillStyle = col; cx.fillText(`${(c.pers || '?').slice(0, 4)}/${c.role || '-'} ${c.sleeping ? 'sleep' : c.state}${c.vault ? ' vault' : ''}${c.loot ? ' +' + c.loot : ''}`, p[0] - 40, p[1]); cx.fillText(`hp${Math.round(c.hp)}`, p[0] - 12, p[1] + 11);
      if (c.tgt) { const q = this.proj(c.tgt[0], g.world.heightAt(c.tgt[0], c.tgt[1]) + 1, c.tgt[1]), s = this.proj(c.x, y + 1, c.z); if (q && s) { cx.strokeStyle = col; cx.beginPath(); cx.moveTo(s[0], s[1]); cx.lineTo(q[0], q[1]); cx.stroke(); } }
      if (c.np && c.np.pts.length) { cx.strokeStyle = '#4af'; cx.beginPath(); let s = this.proj(c.x, y + 0.3, c.z); if (s) { cx.moveTo(s[0], s[1]); for (const w of c.np.pts) { const q = this.proj(w[0], g.world.heightAt(w[0], w[1]) + 0.3, w[1]); if (q) cx.lineTo(q[0], q[1]); } cx.stroke(); } }
      // perception: sight radius ring on the ground + facing cone
      if (!c.sleeping && !c.ug && this.proj(c.x, y, c.z)) { cx.strokeStyle = 'rgba(255,90,70,.35)'; cx.beginPath(); let first = true; for (let k = 0; k <= 24; k++) { const a = k / 24 * 6.283, q = this.proj(c.x + Math.cos(a) * Math.min(R, 30), g.world.heightAt(c.x, c.z) + 0.1, c.z + Math.sin(a) * Math.min(R, 30)); if (!q) { first = true; continue; } if (first) { cx.moveTo(q[0], q[1]); first = false; } else cx.lineTo(q[0], q[1]); } cx.stroke();
        cx.strokeStyle = 'rgba(255,220,90,.7)'; cx.beginPath(); const s0 = this.proj(c.x, y + 0.2, c.z); if (s0) { cx.moveTo(s0[0], s0[1]); for (const da of [-0.55, 0.55]) { const a = c.a + da, q = this.proj(c.x - Math.sin(a) * 12, y + 0.2, c.z - Math.cos(a) * 12); if (q) cx.lineTo(q[0], q[1]); } cx.closePath(); cx.stroke(); } }
    }
    for (const n of g.npcs) { if (!n.alive || Math.hypot(n.x - g.player.x, n.z - g.player.z) > 70) continue; const p = this.proj(n.x, g.world.heightAt(n.x, n.z) + 2.2, n.z); if (!p) continue; const ov = n.override ? (n.override.place || 'pos') : 'sched'; cx.fillStyle = n.raider ? '#ff9a3c' : '#9ac8ff'; cx.fillText(`${n.id.slice(0, 8)} ${n.raider ? n.rstate : ov}${n.stunT > 0 ? ' STUN' : ''}${n.captive ? ' CAPT' : ''}`, p[0] - 30, p[1]); }
    const pts = this.a.scent.pts; cx.fillStyle = 'rgba(120,255,160,.7)'; for (let i = 0; i < pts.length; i += 2) { const q = this.proj(pts[i].x, g.world.heightAt(pts[i].x, pts[i].z) + 0.2, pts[i].z); if (q) cx.fillRect(q[0] - 1, q[1] - 1, 2 + pts[i].s * 2, 2 + pts[i].s * 2); }
    const nv = this.a.nav.stats, A = this.a, b = [0, 0, 0, 0]; for (const c of g.creatures) { const d = Math.hypot(c.x - g.player.x, c.z - g.player.z); b[d < 60 ? 0 : d < 130 ? 1 : d < 260 ? 2 : 3]++; }
    this.panel.textContent = `AI II  [\`] toggle\nai ${A.aiMs.toFixed(2)} ms/frame (budget ${A.budgetMs})  lodBoost x${A.lodBoost}\ncreatures ${g.creatures.length}  npcs ${g.npcs.length}  LOD near/mid/far/vfar ${b.join('/')}\nA* ${nv.astar} (fail ${nv.fail}) avg ${(nv.ms / Math.max(1, nv.astar)).toFixed(2)} ms  cache hits ${nv.hits}  cells ${A.nav.cache.size}\nscent pts ${pts.length}  fear ${A.fearSys.v.toFixed(0)} (stage ${A.fearSys.stage})  raid ${A.human.raid ? A.human.raid.phase : '-'}  siege ${A.siege.s ? A.siege.s.phase + ' w' + A.siege.s.wave : '-'}`;
  }
}
