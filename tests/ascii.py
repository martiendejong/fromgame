import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8836')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page()
        pg.goto('http://127.0.0.1:8836/index.html?auto=1&at=town'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""() => { const W = window.__game.world; let s = ''; for (let z = -2400; z <= 2400; z += 100) { for (let x = -2400; x <= 2400; x += 50) { const h = W.heightAt(x, z); s += (x === 0 && z === 0) ? 'T' : h < -2.4 ? '#' : h < -0.9 ? '~' : h > 18 ? '^' : h > 8 ? 'n' : '.'; } s += '|'; } return s; }"""))
        b.close()
finally: srv.terminate()
