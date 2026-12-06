# renders a top-down picture of the inside of every building (roof removed) into shots/plan_<id>_<level>.png, for checking layouts by eye
import subprocess, time, os, base64, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
ids = sys.argv[1:] or ['house_a', 'sheriff', 'diner', 'clinic', 'church', 'colony']
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8877')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 700}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8877/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3500)
        for pid in ids:
            n = pg.evaluate("(id) => window.__game.world.places[id].levels ? window.__game.world.places[id].levels.length : 1", pid)
            for lv in range(n):
                d = pg.evaluate("""([id, lv]) => { const g = window.__game, W = g.world, pl = W.places[id], c = g.camera; W.updateForest(pl.at[0], pl.at[1], 200, 9999); g.state = 'play'; g.scene.fog.density = 0.0005; g.sun && (g.sun.intensity = 3); g.hemi.intensity = 2.2;
                  for (const q of W.roofs) q.roof.visible = false; (pl.levelGroups || []).forEach((lg, k) => { if (lg) lg.visible = k <= lv; });
                  const [sx, sz] = [pl.size[0], pl.size[1]], H = Math.max(sx, sz) * 0.95 + 4, y0 = pl.group.position.y + (lv ? pl.levelY(lv) : 0);
                  c.fov = 50; c.updateProjectionMatrix(); c.position.set(pl.at[0], y0 + H, pl.at[1] + 0.001); c.up.set(Math.sin(pl.a + Math.PI), 0, Math.cos(pl.a + Math.PI)); c.lookAt(pl.at[0], y0, pl.at[1]);
                  g.renderer.render(g.scene, c); return g.renderer.domElement.toDataURL('image/png'); }""", [pid, lv])
                open(os.path.join(OUT, 'plan_%s_%d.png' % (pid, lv)), 'wb').write(base64.b64decode(d.split(',')[1]))
        print(errs); b.close()
finally: srv.terminate()
