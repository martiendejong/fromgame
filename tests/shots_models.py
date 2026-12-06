# gameplay screenshots with the CC0 models: the village street, and the forest road
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8899')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1100, 'height': 620}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.goto('http://127.0.0.1:8899/index.html?auto=1&at=town&t=720&scenario=boyd_kenny&seed=3'); pg.wait_for_timeout(4000)
        pg.evaluate("""() => { const g = window.__game; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false; const sh = g.world.places.sheriff; g.player.x = sh.doorOut[0] + 9; g.player.z = sh.doorOut[1] + 6; g.camYaw = 1.2; g.camPitch = 0.12; for (const n of g.npcs) if (n.alive) { n.override = { pos: [g.player.x + (Math.random() - 0.5) * 8, g.player.z - 4 - Math.random() * 6], until: 1e9 }; n.x = g.player.x + (Math.random() - 0.5) * 10; n.z = g.player.z - 6 - Math.random() * 8; n.wp = []; n.destKey = null; } for (let i = 0; i < 90; i++) g.update(1/30); }""")
        pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(OUT, 'models_village.png'))
        pg.evaluate("""() => { const g = window.__game, pts = g.world.roadPath; g.inCar = true; const a = pts[40], b = pts[41]; g.car.x = a[0]; g.car.z = a[1]; g.car.a = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) + Math.PI; g.car.v = 0; g.camYaw = g.car.a; g.world.updateForest(a[0], a[1], 420, 9999); for (let i = 0; i < 20; i++) g.update(1/30); }""")
        pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(OUT, 'models_forest.png')); print(errs[:4]); b.close()
finally: srv.terminate()
