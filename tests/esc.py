import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8823')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8823/index.html?auto=1&at=town'); pg.wait_for_timeout(2500)
        r = pg.evaluate("() => { const g = window.__game; g.openDialog(g.npcs[0]); return !!g.talking }"); print('dialog open:', r)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200); print('after Esc:', pg.evaluate("() => ({talking: !!window.__game.talking, hidden: window.__game.ui.dlg.hidden, active: document.activeElement.tagName})"))
        pg.keyboard.press('Enter'); pg.wait_for_timeout(100); print('act focused:', pg.evaluate("() => document.activeElement.id")); pg.keyboard.press('Escape'); pg.wait_for_timeout(100); print('after Esc:', pg.evaluate("() => document.activeElement.tagName"))
        pg.evaluate("() => { const g = window.__game; g.openDialog(g.npcs[0]); document.querySelector('#dlgq button').focus(); }"); pg.keyboard.press('Escape'); pg.wait_for_timeout(100); print('with button focus:', pg.evaluate("() => !!window.__game.talking")); print(errs); b.close()
finally: srv.terminate()
