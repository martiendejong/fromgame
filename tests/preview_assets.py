# renders the loaded CC0 models in a row (cars, characters, trees) into shots/assets_*.png, to check scale, facing and colours by eye
import subprocess, time, os, base64
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8897')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1100, 'height': 520}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
        pg.goto('http://127.0.0.1:8897/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(5000)
        sets = [('cars', [['car', n] for n in ['sedan', 'suv', 'truck', 'van', 'hatchback-sports', 'taxi', 'delivery']]), ('chars', [['char', i] for i in range(8)]), ('chars2', [['char', i] for i in range(8, 18)]), ('trees', [['geo', n] for n in ['tree_pineTallA', 'tree_pineDefaultA', 'tree_oak', 'tree_oak_dark', 'tree_detailed_dark', 'tree_fat', 'tree_thin', 'plant_bush', 'rock_largeA', 'log', 'stump_old']])]
        for tag, lst in sets:
            d = pg.evaluate("""async (list) => { const A = await import('/engine/assets.js'), g = window.__game, THREE = await import('three'); const grp = new THREE.Group(); g.scene.add(grp); const gp = new THREE.Mesh(new THREE.PlaneGeometry(400, 80).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x556b45 })); gp.position.set(30, -0.02, 0); grp.add(gp); let x = 0;
              for (const [k, v] of list) { let o = null; if (k === 'car') { o = A.car(v, 4.5); } else if (k === 'char') { const c = A.character(v, 1.8); if (c) { c.act.idle && c.act.idle.play(); c.mixer.update(0.1); o = c.group; } } else { const geo = A.geometry(v, v.includes('tree') ? 9 : 2, [1, 1, 1]); if (geo) o = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); }
                if (o) { o.position.set(x, 0, 0); grp.add(o); } x += k === 'car' ? 6 : k === 'char' ? 2.2 : 5; }
              g.scene.fog.density = 0.0003; g.hemi.intensity = 2.4; const c = g.camera; c.fov = 40; c.updateProjectionMatrix(); const mid = x / 2; c.position.set(mid, 5, 22); for (const q of g.world.roofs) q.roof.visible = true;
              grp.position.set(0, 300, 0); c.position.y += 300; c.lookAt(mid, 302.5, 0); g.renderer.render(g.scene, c); const url = g.renderer.domElement.toDataURL('image/png'); g.scene.remove(grp); return url; }""", lst)
            open(os.path.join(OUT, 'assets_%s.png' % tag), 'wb').write(base64.b64decode(d.split(',')[1]))
        print(errs[:5]); b.close()
finally: srv.terminate()
