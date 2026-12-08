// Accessibility extras: outline of the thing you can use (highlight while its prompt is shown), applied together with the CSS classes
// from ux2_settings.js (high contrast, larger prompt text, dyslexia friendly font stack) and the live region from ux2_notify.js.
import * as THREE from 'three';

export function initA11y(g, X) {
  const S = () => window.__settings;
  const mat = new THREE.LineBasicMaterial({ color: 0xffe066, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false });
  let helper = null, ring = null, cur = null;
  const ringGeo = new THREE.RingGeometry(0.55, 0.7, 40); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe066, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const objOf = t => { if (!t) return null; for (const o of [t.h && t.h.group, t.group, t.mesh, t.g, t.obj, t.stone]) if (o && o.isObject3D) return o; return null; };
  const posOf = t => { if (!t) return null; if (typeof t.x === 'number' && typeof t.z === 'number') return [t.x, t.z]; if (typeof t.wx === 'number') return [t.wx, t.wz]; if (t.door && typeof t.door.wx === 'number') return [t.door.wx, t.door.wz]; if (t.at) return [t.at[0], t.at[1]]; return null; };
  const hide = () => { if (helper) helper.visible = false; if (ring) ring.visible = false; cur = null; };
  X.tickA11y = () => {
    if (!S().outlines || g.state !== 'play' || g.paused || g.talking || g.dead) { if (cur) hide(); return; }
    const it = g.interact, t = it && it.target; if (!it || !t || it.kind === 'sleep') { if (cur) hide(); return; }
    const o = objOf(t);
    if (o && !(o.visible === false)) {
      if (cur !== o) { if (helper) { g.scene.remove(helper); helper.geometry.dispose(); } helper = new THREE.BoxHelper(o, 0xffe066); helper.material = mat; helper.renderOrder = 999; helper.frustumCulled = false; g.scene.add(helper); cur = o; }
      helper.update(); helper.visible = true; if (ring) ring.visible = false;
    } else {
      const p = posOf(t); if (!p) { if (cur) hide(); return; }
      if (!ring) { ring = new THREE.Mesh(ringGeo, ringMat); ring.renderOrder = 999; ring.frustumCulled = false; g.scene.add(ring); }
      ring.position.set(p[0], g.world.heightAt(p[0], p[1]) + 0.12, p[1]); ring.visible = true; if (helper) helper.visible = false; cur = ring;
    }
  };
  return {};
}
