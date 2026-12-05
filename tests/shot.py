# Screenshot + smoke test with Playwright (software WebGL). Usage: python tests/shot.py [scenario...]
# Starts the Node server with GM_MOCK=1 on port 8821.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
env = dict(os.environ, GM_MOCK='1', PORT='8821')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=env)
time.sleep(1.2)
errs = []
def run(page, name, url, js=None, wait=2500):
    page.goto('http://127.0.0.1:8821/' + url); page.wait_for_timeout(wait)
    if js: page.evaluate(js); page.wait_for_timeout(1500)
    page.screenshot(path=os.path.join(OUT, name + '.png')); print('shot', name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        page = b.new_page(viewport={'width': 1100, 'height': 650})
        page.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None)
        page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        which = sys.argv[1:] or ['title', 'road', 'town', 'night']
        if 'title' in which: run(page, 'title', 'index.html', wait=3500)
        if 'road' in which: run(page, 'road', 'index.html?auto=1', wait=3500)
        if 'town' in which: run(page, 'town', 'index.html?auto=1&at=town&t=1000', wait=3500)
        if 'night' in which: run(page, 'night', 'index.html?auto=1&at=town&t=1130', js='window.__game.spawnCreature(8, 14, 20); window.__game.player.x=-20; window.__game.player.z=14;', wait=3500)
        if 'creature' in which: run(page, 'creature', 'index.html?auto=1&at=town&t=1130', js='const g=window.__game; g.camYaw=0; g.player.x=-5; g.player.z=15; g.spawnCreature(1,-5,6); g.spawnCreature(1,-2,0); g.spawnCreature(1,-9,2);', wait=3000)
        if 'top' in which: run(page, 'top', 'index.html?auto=1&at=town&t=1000', js='const g=window.__game; g.camPitch=1.2; g.camDist=95; g.camAuto=1e9;', wait=3500)
        if 'house' in which:
            run(page, 'house', 'index.html?auto=1&at=town&t=1090', js="const g=window.__game, sh=g.world.places[window.__pid||'sheriff']; g.inCar=false; g.camAuto=1e9; g.camYaw=sh.a; g.camPitch=0.18; g.camDist=7; g.player.x=sh.doorOut[0]+Math.sin(sh.a)*1.5; g.player.z=sh.doorOut[1]+Math.cos(sh.a)*1.5; g.player.a=sh.a+Math.PI; sh.door.target=1;", wait=3500)
        if 'cave' in which:
            run(page, 'cave1', 'index.html?auto=1&at=town&t=700&scenario=empty_road', js="const g=window.__game; g.npcs.forEach(n=>n.override={pos:[n.x,n.z],until:1e9}); g.enterTunnels('cave', true); g.player.x += 9; g.camYaw = 1.0; g.camAuto=1e9;", wait=3500)
            page.evaluate("() => { const g = window.__game, n = g.world.tunnels.nodes.nest; g.player.x = n[0] - 15; g.player.z = n[1] + 2; g.player.a = -Math.PI / 2; g.camYaw = Math.PI / 2; g.camPitch = 0.28; g.camDist = 4.5; }"); page.wait_for_timeout(2500); page.screenshot(path=os.path.join(OUT, 'cave2.png'))
            page.evaluate("() => { const g = window.__game, n = g.world.tunnels.nodes.altar; g.player.x = n[0] - 8; g.player.z = n[1]; g.player.a = -Math.PI / 2; g.camYaw = Math.PI / 2; }"); page.wait_for_timeout(2500); page.screenshot(path=os.path.join(OUT, 'cave3.png'))
        b.close()
finally:
    srv.terminate()
print('ERRORS:', json.dumps(errs[:20], indent=1))
