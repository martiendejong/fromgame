import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8826')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8826/index.html?auto=1&at=town&t=1130'); pg.wait_for_timeout(2500)
        print(pg.evaluate("() => { const g = window.__game; return g.lang + ' | ' + g.ui.hud.querySelector('#clock').textContent }"))
        pg.evaluate("() => { const g = window.__game; g.player.x = -5; g.player.z = 15; g.spawnCreature(1, -5, 11.5); g.torchOn = true; }")
        pg.evaluate("() => { const g = window.__game; g.creatures[0].speed = 0; g.die('test'); }")
        for i, tt in enumerate([0.4, 1.2, 2.0, 3.0]):
            pg.evaluate("(tt) => { const g = window.__game; while (g.deathT < tt) g.update(1/30); }", tt); pg.wait_for_timeout(500); print(i, pg.evaluate("() => +window.__game.deathT.toFixed(2)")); pg.screenshot(path=os.path.join(OUT, f'death{i}.png'))
        pg.evaluate("() => { const g = window.__game; while (g.deathT < 4) g.update(1/30); }")
        pg.wait_for_timeout(5000); pg.screenshot(path=os.path.join(OUT, 'death_end.png')); print(pg.evaluate("() => ({shown: !window.__game.ui.death.hidden, text: document.querySelector('#death').innerText})")); print(errs); b.close()
finally: srv.terminate()
