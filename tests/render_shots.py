"""Render-quality stills: day / dusk / night / rain at a chosen tier, plus console errors and a frame-time read-out.
Usage: python tests/render_shots.py [tier=high] [port=8833]   (swiftshader: slow, stills only)"""
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
tier = sys.argv[1] if len(sys.argv) > 1 else 'high'; port = sys.argv[2] if len(sys.argv) > 2 else '8833'
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=port)); time.sleep(1.5)
errs = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 1100, 'height': 620})
        pg.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html?auto=1&at=town&t=720&scenario=empty_road&seed=3&q={tier}'); pg.wait_for_timeout(6000)
        for _ in range(40):   # swiftshader: the HDRIs take a while to prefilter
            if len(pg.evaluate('() => Object.keys(window.__game.fx.hdr)')) == 3: break
            pg.wait_for_timeout(2000)
        def shot(name, minute, rain=0, yaw=2.6, pitch=0.2, dist=7, wait=2500):
            pg.evaluate("([m, r, yaw, pitch, dist]) => { const g = window.__game; g.clock.min = m; g.rain = r; if (g.weather) { g.weather.type = r > 0.5 ? 'rain' : 'clear'; g.weather.key = 1e9; } g.camYaw = yaw; g.camPitch = pitch; g.camDist = dist; for (let i = 0; i < 6; i++) g.updateLight(0.1); g.fx.settle(); }", [minute, rain, yaw, pitch, dist])
            pg.wait_for_timeout(wait); pg.screenshot(path=os.path.join(ROOT, 'shots', f'render_{tier}_{name}.png'))
        c = pg.evaluate("() => window.__game.pack.clock"); sr, ss = c['sunrise'], c['sunset']
        only = os.environ.get('SHOTS', 'day,dusk,night,rain,rain_night').split(',')
        S = {'day': ((sr + ss) // 2, 0), 'dusk': (ss - 15, 0), 'night': (ss + 140, 0), 'rain': ((sr + ss) // 2, 1), 'rain_night': (ss + 120, 1), 'sky': ((sr + ss) // 2, 0), 'sky_dusk': (ss - 10, 0), 'sky_rain': ((sr + ss) // 2, 1)}
        for k in only: shot(k, S[k][0], rain=S[k][1], wait=4000 if S[k][1] else 2500, pitch=-0.12 if k.startswith('sky') else 0.2, dist=2.5 if k.startswith('sky') else 7, yaw=3.1 if k.startswith('sky') else 2.6)
        print('tier', pg.evaluate("() => window.__game.fx.tier"), 'gpu', pg.evaluate("() => window.__game.fx.gpu"), 'ms/frame ema', pg.evaluate("() => window.__game.fx.frameEMA"))
        b.close()
finally: srv.terminate()
print('console problems:', len(errs)); [print(' ', e[:300]) for e in errs[:15]]
