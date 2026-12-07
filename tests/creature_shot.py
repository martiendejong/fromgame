# A creature close to the player at dusk and at night (skeletal model, glowing eyes). Look at shots/from_creature_*.png
import subprocess, time, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
PORT = os.environ.get('SHOT_PORT', '8845'); Q = sys.argv[1] if len(sys.argv) > 1 else 'low'
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5); errs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1100, 'height': 620})
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=1100&scenario=empty_road&seed=3&q={Q}'); pg.wait_for_timeout(6000)
        for name, minute in (('dusk', 1100), ('night', 1260), ('close', 1120)):
            pg.evaluate("""(m) => { const g = window.__game; g.clock.min = m; const P = g.player; const [c] = g.spawnCreature(1, P.x + 1.2, P.z - (m === 1120 ? 3.2 : 4.5)); c.mode = 'watch'; c.a = 0; g.camYaw = 0; g.camPitch = 0.12; g.camDist = m === 1120 ? 1.8 : 4.5; g.torchOn = m !== 1120; g.camAuto = 0; g.creatures.forEach(q => { q.sleeping = false; }); for (let i = 0; i < 6; i++) g.updateLight(0.1); if (g.fx) g.fx.settle(); }""", minute)
            pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(ROOT, 'shots', f'from_creature_{name}.png'))
        b.close()
finally: srv.terminate()
print('errors:', errs[:6])
