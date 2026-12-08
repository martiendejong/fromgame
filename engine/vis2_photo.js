// vis2_photo.js (Visual II, item 9): photo mode and the HUD toggle.
//   F9  photo mode: the game pauses, a free orbit camera takes over (drag = orbit, wheel = zoom, WASD / arrows = move the focus point, R / F = up / down,
//       Shift = faster), a small panel offers depth of field, field of view, filters and Save PNG. F9 or Esc leaves it.
//   F8  hide / show the whole HUD (for clean screenshots), also outside photo mode.
// Filters are CSS filters on the canvas, so they work on every tier (and are baked into the saved PNG); the depth-of-field slider needs a tier with
// the depth pass (medium and up, the same one the game uses for dialogue focus). `fx.vis2.photo.save()` returns the data URL (also kept in `.last`).
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const FILTERS = { none: '', vivid: 'saturate(1.35) contrast(1.08)', noir: 'grayscale(1) contrast(1.25) brightness(0.95)', sepia: 'sepia(0.85) contrast(1.05)', cold: 'saturate(0.85) hue-rotate(-12deg) brightness(1.03)', warm: 'sepia(0.3) saturate(1.2) hue-rotate(-8deg)', faded: 'contrast(0.85) saturate(0.7) brightness(1.1)' };

export class Photo {
  constructor(v) {
    this.v = v; this.g = v.g; this.fx = v.fx; this.active = false; this.yaw = 0; this.pitch = 0.2; this.dist = 6; this.fov = 55; this.dof = 0; this.filter = 'none'; this.focus = 6; this.tgt = new THREE.Vector3(); this.last = null; this.keys = {}; this.hideHud = true; this.drag = null;
    const st = document.createElement('style'); st.textContent = 'body.fx-nohud #ui, body.fx-nohud #fxq, body.fx-nohud #fxpanel { display: none !important }#fxphoto{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:40;background:rgba(10,12,16,.88);color:#dfe5e0;font:12px sans-serif;padding:8px 12px;border:1px solid #3a4540;border-radius:8px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;max-width:94vw;pointer-events:auto}#fxphoto label{display:flex;gap:6px;align-items:center}#fxphoto input[type=range]{width:90px}#fxphoto button{font-size:12px;padding:3px 10px}#fxphoto b{letter-spacing:.06em}'; document.head.appendChild(st);
    addEventListener('keydown', e => this.key(e, true), true); addEventListener('keyup', e => this.key(e, false), true);
    addEventListener('mousedown', e => { if (!this.active || (this.panel && this.panel.contains(e.target))) return; e.stopPropagation(); this.drag = { x: e.clientX, y: e.clientY }; }, true);
    addEventListener('mouseup', () => { this.drag = null; }, true);
    addEventListener('mousemove', e => { if (!this.active || !this.drag) return; this.yaw -= (e.clientX - this.drag.x) * 0.006; this.pitch = clamp(this.pitch + (e.clientY - this.drag.y) * 0.005, -1.2, 1.45); this.drag.x = e.clientX; this.drag.y = e.clientY; }, true);
    addEventListener('wheel', e => { if (!this.active) return; this.dist = clamp(this.dist * (1 + Math.sign(e.deltaY) * 0.1), 1.2, 60); }, { passive: true, capture: true });
  }
  key(e, down) {
    const tag = (e.target && e.target.tagName || '').toLowerCase(); if (tag === 'input' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
    if (down && e.code === 'F8') { e.preventDefault(); this.toggleHud(); return; }
    if (down && e.code === 'F9') { e.preventDefault(); this.toggle(); return; }
    if (!this.active) return; this.keys[e.code] = down; if (down && e.code === 'Escape') { e.stopPropagation(); this.exit(); } if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.stopPropagation();
  }
  toggleHud(on) { const b = document.body.classList; const want = on === undefined ? !b.contains('fx-nohud') : !!on; b.toggle('fx-nohud', want); return want; }
  toggle() { this.active ? this.exit() : this.enter(); }
  enter() {
    const g = this.g; if (this.active || g.state !== 'play' || g.dead || (g.paused && !this._ours)) return;
    this.v.cine && this.v.cine.stop(true); document.exitPointerLock && document.exitPointerLock(); for (const k in g.keys) g.keys[k] = false;
    const cam = g.camera, t = g.inCar ? new THREE.Vector3(g.car.x, 1.5, g.car.z) : new THREE.Vector3(g.player.x, (g.player.y || 0) + 1.4, g.player.z); this.tgt.copy(t);
    const o = cam.position.clone().sub(t); this.dist = clamp(o.length(), 2, 40); this.yaw = Math.atan2(o.x, o.z); this.pitch = Math.asin(clamp(o.y / (this.dist || 1), -1, 1)); this.fov = cam.fov; this.focus = this.dist;
    g.paused = true; this._ours = true; this.active = true; this.buildPanel(); if (this.hideHud) this.hudWas = this.toggleHud(true) || true; this.emit('enter');
  }
  exit() {
    if (!this.active) return; this.active = false; this.g.paused = false; this._ours = false; this.drag = null; this.keys = {}; if (this.panel) { this.panel.remove(); this.panel = null; }
    this.fx.r.domElement.style.filter = ''; this.toggleHud(false); const cam = this.g.camera; cam.fov = (window.__settings && window.__settings.fov) || 62; cam.updateProjectionMatrix(); this.emit('exit'); this.g.canvas.focus();
  }
  emit(p) { try { window.dispatchEvent(new CustomEvent('from:photo', { detail: { phase: p } })); } catch (e) { /* no window */ } }
  buildPanel() {
    const p = this.panel = document.createElement('div'); p.id = 'fxphoto';
    const canDof = !!(this.fx.vis && this.fx.vis.cfg && this.fx.vis.cfg.dof);
    p.innerHTML = `<b>PHOTO</b><label>Depth of field <input type="range" id="ph-dof" min="0" max="1" step="0.05" value="${this.dof}"${canDof ? '' : ' disabled title="needs Medium+ graphics with depth of field (High)"'}></label>
      <label>Focus <input type="range" id="ph-focus" min="1" max="60" step="0.5" value="${this.focus}"${canDof ? '' : ' disabled'}></label>
      <label>FOV <input type="range" id="ph-fov" min="25" max="95" step="1" value="${Math.round(this.fov)}"></label>
      <label>Filter <select id="ph-filter">${Object.keys(FILTERS).map(k => `<option>${k}</option>`).join('')}</select></label>
      <label><input type="checkbox" id="ph-hud" checked> hide HUD</label><button id="ph-save">Save PNG</button><button id="ph-exit">Close (F9)</button><span style="opacity:.6">drag orbit · wheel zoom · WASD move · R/F height</span>`;
    document.body.appendChild(p); const q = s => p.querySelector(s);
    q('#ph-dof').oninput = e => this.dof = +e.target.value; q('#ph-focus').oninput = e => this.focus = +e.target.value; q('#ph-fov').oninput = e => this.fov = +e.target.value;
    q('#ph-filter').onchange = e => this.setFilter(e.target.value); q('#ph-hud').onchange = e => { this.hideHud = e.target.checked; this.toggleHud(this.hideHud); };
    q('#ph-save').onclick = () => this.save(true); q('#ph-exit').onclick = () => this.exit(); this.setFilter(this.filter);
  }
  setFilter(k) { this.filter = FILTERS[k] !== undefined ? k : 'none'; this.fx.r.domElement.style.filter = FILTERS[this.filter] || ''; }
  // render one fresh frame and read the canvas back in the same task (the drawing buffer is not preserved between tasks); the filter is baked into the copy
  save(download) {
    const fx = this.fx, cv = fx.r.domElement; fx.render(0); const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height; const x = out.getContext('2d'); x.filter = FILTERS[this.filter] || 'none'; x.drawImage(cv, 0, 0);
    this.last = out.toDataURL('image/png');
    if (download) { const a = document.createElement('a'); a.href = this.last; a.download = 'from-photo-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.png'; document.body.appendChild(a); a.click(); a.remove(); }
    return this.last;
  }
  // render stage, after the game placed its camera
  update(dt) {
    if (!this.active) return false; const g = this.g, cam = g.camera, k = this.keys, sp = (k.ShiftLeft ? 14 : 5) * dt;
    if (dt > 0) { const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); let mx = 0, mz = 0; if (k.KeyW || k.ArrowUp) { mx += fx; mz += fz; } if (k.KeyS || k.ArrowDown) { mx -= fx; mz -= fz; } if (k.KeyD || k.ArrowRight) { mx += rx; mz += rz; } if (k.KeyA || k.ArrowLeft) { mx -= rx; mz -= rz; } this.tgt.x += mx * sp; this.tgt.z += mz * sp; if (k.KeyR) this.tgt.y += sp; if (k.KeyF) this.tgt.y -= sp; }
    const cp = Math.cos(this.pitch), px = this.tgt.x + Math.sin(this.yaw) * cp * this.dist, pz = this.tgt.z + Math.cos(this.yaw) * cp * this.dist; let py = this.tgt.y + Math.sin(this.pitch) * this.dist;
    const gh = g.world.heightAt(px, pz) + 0.35; if (py < gh) py = gh; cam.position.set(px, py, pz); cam.lookAt(this.tgt); if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    return true;
  }
}
