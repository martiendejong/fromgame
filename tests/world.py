import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8835')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 620}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8835/index.html?auto=1&at=town&t=960'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          // walk 1.5 km straight into the forest (east): no teleport, chunks stream
          g.inCar = false; g.player.x = 150; g.player.z = 60; g.npcs.forEach(n => n.override = { pos: [n.x, n.z], until: 1e9 }); const t0 = performance.now(); let maxDt = 0, tp = 0, lastx = g.player.x;
          for (let i = 0; i < 4200; i++) { const a = performance.now(); g.keys.KeyW = true; g.camYaw = -Math.PI / 2; g.update(1/30); const dt = performance.now() - a; if (dt > maxDt) maxDt = dt; if (Math.abs(g.player.x - lastx) > 40) tp++; lastx = g.player.x; }
          out.walk = { x: Math.round(g.player.x), z: Math.round(g.player.z), teleports: tp, maxFrameMs: Math.round(maxDt), totalMs: Math.round(performance.now() - t0) };
          out.height = [Math.round(W.heightAt(g.player.x, g.player.z)), Math.round(W.heightAt(g.player.x + 200, g.player.z + 200))];
          out.pois = W.allPois().length; out.nearPois = W.nearPois(g.player.x, g.player.z, 400).map(p => p.name.en + ' ' + Math.round(Math.hypot(p.x - g.player.x, p.z - g.player.z)));
          g.keys.KeyW = false; g.toggleMap(); out.map = !g.ui.map.hidden; g.ui.map.hidden = true;
          // water count in the explored region
          let water = 0, n = 0; for (let x = -3000; x <= 3000; x += 60) for (let z = -3000; z <= 3000; z += 60) { n++; if (W.heightAt(x, z) < -0.9) water++; } out.waterPct = +(100 * water / n).toFixed(1);
          return JSON.stringify(out); }"""))
        pg.evaluate("() => { const g = window.__game; g.camYaw = -Math.PI/2; g.camPitch = 0.25; g.camDist = 6; }"); pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(OUT, 'forest_deep.png'))
        pg.evaluate("() => { const g = window.__game; g.toggleMap(); }"); pg.wait_for_timeout(800); pg.screenshot(path=os.path.join(OUT, 'map.png'))
        print(errs); b.close()
finally: srv.terminate()
