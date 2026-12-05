# exploring: long drives and walks must never teleport or go black; only the far edge of the terrain wraps (with a white fog fade).
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8871')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 900, 'height': 560}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8871/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x + 500, n.z + 500], until: 1e9 }; n.x += 500; n.z += 500; n.wp = []; }); g.flags.arrivedTown = true; g.arr = { stage: 'done' };
          // drive each exit road with a simple autopilot from 150 m outwards for ~1.2 km: no teleport, car stays on the road
          for (const id of ['east', 'west', 'south']) { const st = W.streets.find(s => s.id === id), pts = st.pts; g.inCar = true; const start = pts.findIndex(q => Math.hypot(q[0], q[1]) > 150); g.car.x = pts[start][0]; g.car.z = pts[start][1]; g.car.v = 0; g.car.a = Math.atan2(-(pts[start + 3][0] - pts[start][0]), -(pts[start + 3][1] - pts[start][1])); g.player.x = g.car.x; g.player.z = g.car.z; let tp = 0, off = 0, lastx = g.car.x, lastz = g.car.z, idx = start;
            for (let i = 0; i < 1500; i++) { while (idx < pts.length - 4 && Math.hypot(pts[idx][0] - g.car.x, pts[idx][1] - g.car.z) < 18) idx++; const tg = pts[Math.min(pts.length - 1, idx + 2)], want = Math.atan2(-(tg[0] - g.car.x), -(tg[1] - g.car.z)); let diff = want - g.car.a; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI; g.keys.KeyA = diff > 0.04; g.keys.KeyD = diff < -0.04; g.keys.KeyW = true; g.update(1/30); if (Math.hypot(g.car.x - lastx, g.car.z - lastz) > 12) tp++; lastx = g.car.x; lastz = g.car.z; if (W.roadDist(g.car.x, g.car.z) > 8) off++; }
            g.keys.KeyA = g.keys.KeyD = g.keys.KeyW = false; out[id] = { dist: Math.round(Math.hypot(g.car.x, g.car.z)), teleports: tp, offRoadFrames: off, looping: g.looping, black: g.ui.fade.style.opacity }; }
          // walk on foot 600 m straight into the forest: no teleport
          g.inCar = false; g.player.x = 400; g.player.z = 300; let tp2 = 0, lx = g.player.x; g.keys.KeyW = true; g.camYaw = -Math.PI / 2; for (let i = 0; i < 4000; i++) { g.update(1/30); if (Math.abs(g.player.x - lx) > 15) tp2++; lx = g.player.x; } g.keys.KeyW = false; out.foot = { x: Math.round(g.player.x), teleports: tp2 };
          // the edge: crossing 5200 m fades to fog-white (not black) and returns you to the road into town
          g.player.x = 5120; g.player.z = 200; g.player.y = W.heightAt(5120, 200); g.player.grounded = true; g.player.lx = 5120; g.player.lz = 200; g.keys.KeyW = true; g.camYaw = -Math.PI / 2; let sawFade = null, sawWarn = false; for (let i = 0; i < 700; i++) { g.update(1/30); if (g.looping && !sawFade) sawFade = g.fadeColor; } g.keys.KeyW = false;
          out.edgeEntered = sawFade; out.edgeFog = +(g.edge || 0).toFixed(2);
          return JSON.stringify(out, null, 1); }"""))
        pg.wait_for_timeout(2600); print(pg.evaluate("() => JSON.stringify({ after: [Math.round(window.__game.player.x), Math.round(window.__game.player.z)], looping: window.__game.looping, fadeColor: window.__game.fadeColor })")); print(errs[:3]); b.close()
finally: srv.terminate()
