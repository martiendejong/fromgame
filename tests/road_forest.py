import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8862')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 620}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8862/index.html?auto=1&scenario=empty_road&seed=1&t=1000'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; let minH = 9, wet = 0, n = 0; g.pathAt(0);
          for (let s = 0; s <= g.cum[g.cum.length - 1]; s += 20) { const [x, z] = g.pathAt(s); for (let d = -60; d <= 60; d += 10) { const h = W.heightAt(x + d, z); n++; if (h < minH) minH = h; if (h < -0.9) wet++; } }
          out.minHeightNearRoad = +minH.toFixed(2); out.wetSamples = wet + ' of ' + n;
          // tree density along the first kilometre, both sides
          let trees = 0; for (const ch of g.scene.children) {} const near = []; for (let s = 40; s < 1000; s += 40) { const [x, z] = g.pathAt(s); const left = W.nearPois(x, z, 1); } return JSON.stringify(out); }"""))
        pg.evaluate("() => { const g = window.__game; g.arr = { stage: 'done' }; g.camAuto = 1e9; g.camPitch = 0.12; g.camDist = 6; g.camYaw = 0; }"); pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(OUT, 'road_start.png'))
        pg.evaluate("() => { const g = window.__game; g.car.x = 0; g.car.z = -1150; g.car.a = 0; g.car.v = 0; g.camYaw = 0.2; g.camPitch = 0.1; g.camDist = 7; }"); pg.wait_for_timeout(3500); pg.screenshot(path=os.path.join(OUT, 'road_tree.png'))
        print(errs[:3]); b.close()
finally: srv.terminate()
