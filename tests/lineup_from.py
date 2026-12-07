# Lineup of the whole FROM cast in their 2020s clothes (idle / talk). Look at shots/from_people_lineup.png
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
PORT = os.environ.get('SHOT_PORT', '8843')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1500, 'height': 520}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.route('**/lineup_test.html', lambda r: r.fulfill(path=os.path.join(ROOT, 'tests', 'lineup_from.html'), content_type='text/html'))
        pg.goto(f'http://127.0.0.1:{PORT}/lineup_test.html')
        for _ in range(60):
            if pg.evaluate('() => window.ready === true'): break
            pg.wait_for_timeout(1000)
        pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(ROOT, 'shots', 'from_people_lineup.png')); b.close()
finally: srv.terminate()
print('errors:', errs[:5])
