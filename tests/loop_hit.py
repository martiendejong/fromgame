import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8824')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8824/index.html?auto=1&at=town'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""async () => { const g = window.__game, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          // 1. hit test: creature on the main street, drive at it
          g.inCar = true; g.car.x = -80; g.car.z = 0; g.car.a = -Math.PI/2; g.car.v = 0; g.spawnCreature(1, -40, 0); g.creatures[0].speed = 0; g.creatures[0].think = 1e9; g.creatures[0].spot = [-40, 0]; g.keys.KeyW = true; step(300);
          out.hit = { carX: Math.round(g.car.x), creatureX: Math.round(g.creatures[0].x), v: +g.car.v.toFixed(1) };
          // 2. loop test on each exit road
          for (const [name, x, z, a] of [['east', 330, -6, -Math.PI/2], ['west', -150, -2, Math.PI/2], ['south', 3, 120, Math.PI]]) { g.looping = false; g.creatures = []; g.car.x = x; g.car.z = z; g.car.a = a; g.car.v = 18; g.keys.KeyW = true; let t = 0; while (!g.looping && t < 1500) { g.update(1/30); t++; } out['loop_' + name] = { triggered: g.looping, steps: t, at: [Math.round(g.car.x), Math.round(g.car.z)], dist: Math.round(Math.hypot(g.car.x, g.car.z)) }; }
          return JSON.stringify(out); }"""))
        print(errs); b.close()
finally: srv.terminate()
