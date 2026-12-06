# entering the cave with the real (fading) entry must leave you inside the cave, not teleport you back to the road
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8896')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto('http://127.0.0.1:8896/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false;
          const e = 'cave', surf = W.tunnels.entrances[e].surface; g.player.x = surf[0]; g.player.z = surf[1]; g.enterTunnels(e, false);
          for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 60)); g.update(1/30); } for (let i = 0; i < 300; i++) g.update(1/30);
          out.pos = [Math.round(g.player.x), Math.round(g.player.z)]; out.underground = g.underground; out.inCave = g.player.x > 39000; return JSON.stringify(out); }"""))
        print(errs); b.close()
finally: srv.terminate()
