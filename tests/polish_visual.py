"""Visual polish test (V1..V8): loads the game, forces each effect, screenshots into shots/polish_*.png, fails on page errors / console errors.
Usage: python tests/polish_visual.py [tier=medium] [port=8861]   (software WebGL: slow, stills only. PORT env also works.)
Env: ONLY=rays,water,... restricts the scenes."""
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); SH = os.path.join(ROOT, 'shots'); os.makedirs(SH, exist_ok=True)
tier = sys.argv[1] if len(sys.argv) > 1 else 'medium'; port = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('PORT', '8861')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=port)); time.sleep(1.5)
errs = []; fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 1000, 'height': 580})
        pg.on('console', lambda m: errs.append(m.text) if 'AudioContext' not in m.text and (m.type == 'error' or m.type == 'warning' and 'GPU stall' not in m.text and 'HDRI' not in m.text) else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html?auto=1&at=town&t=720&scenario=empty_road&seed=3&q={tier}'); pg.wait_for_function('() => window.__game && window.__game.fx', timeout=120000); pg.wait_for_timeout(3000)
        for _ in range(60):
            if len(pg.evaluate('() => Object.keys(window.__game.fx.hdr)')) == 3: break
            pg.wait_for_timeout(2000)
        pg.evaluate("() => { window.__freezeFx = false; const g = window.__game; g.npcs.forEach(n => n.override = { pos: [n.x, n.z], until: 1e9 }); g.flags.arrivedTown = true; g.camAuto = 1e9; }")
        c = pg.evaluate("() => window.__game.pack.clock"); sr, ss = c['sunrise'], c['sunset']
        def scene(name, minute, rain=0, yaw=2.6, pitch=0.2, dist=7, force=None, js='', wait=3500, pos=None, weather=None):
            pg.evaluate("""([m, r, yaw, pitch, dist, force, js, pos]) => { const g = window.__game; g.clock.min = m; g.rain = r; if (g.weather) { g.weather.type = r > 0.5 ? 'rain' : 'clear'; g.weather.key = g.clock.day * 4 + Math.floor(g.clock.min / 360); }
              g.camYaw = yaw; g.camPitch = pitch; g.camDist = dist; g.camAuto = 1e9; g.inCar = false; if (pos) { g.player.x = pos[0]; g.player.z = pos[1]; } g.car.x = g.player.x + 40; g.car.z = g.player.z + 40; g.fx.vis.force = force || {}; if (js) (new Function('g', js))(g); for (let i = 0; i < 6; i++) g.updateLight(0.1); g.fx.settle(); }""", [minute, rain, yaw, pitch, dist, force, js, pos])
            pg.wait_for_timeout(wait); pg.screenshot(path=os.path.join(SH, f'polish_{tier}_{name}.png')); print('shot', name)
        only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
        S = {
          'rays':    dict(minute=ss - 25, yaw=1.55, pitch=0.12, dist=4.5, force={}),
          'rays_off': dict(minute=ss - 25, yaw=1.55, pitch=0.12, dist=4.5, force={'ray': 0}),
          'dof':     dict(minute=720, yaw=2.6, pitch=0.12, dist=5, force={'dof': 1}),
          'lens':    dict(minute=ss - 25, yaw=1.55, pitch=0.1, dist=4.5, force={'aberr': 0.012, 'hurt': 0.3}),
          'lowhp':   dict(minute=ss + 30, yaw=2.6, force={'low': 1, 'hurt': 0.6}, js="g.fx.vis.heartPh = 0.02;"),
          'beams':   dict(minute=ss + 90, yaw=2.6, pitch=0.12, dist=5.5, js="g.torchOn = true; g.player.a = 2.6; g.tension = 0.4;"),
          'beams_fog': dict(minute=ss + 90, yaw=2.6, pitch=0.12, dist=5.5, js="g.torchOn = true; g.player.a = 2.6; g.weather.type='fog'; g.weather.key=g.clock.day*4+Math.floor(g.clock.min/360); g.scene.fog.density *= 2;"),
          'car':     dict(minute=ss + 90, yaw=2.6, pitch=0.1, dist=7, js="g.inCar = true; g.car.x = g.player.x; g.car.z = g.player.z; g.car.a = 2.6; g.player.a = 2.6;"),
          'stars':   dict(minute=ss + 150, yaw=2.6, pitch=-0.75, dist=2.5, js="g.torchOn = false;"),
          'night':   dict(minute=ss + 120, yaw=2.6, pitch=0.9, dist=3, js="g.torchOn = false;"),
          'night2':  dict(minute=ss + 120, yaw=2.6, pitch=0.2, dist=7, js="g.torchOn = false;"),
          'rain':    dict(minute=ss + 60, rain=1, yaw=2.6, pitch=0.25, dist=4, wait=5000, js="g.fx.vis.lightning.next = 1e9;"),
          'splash':  dict(minute=ss + 25, rain=1, yaw=2.6, pitch=0.35, dist=2.5, wait=6000, js="g.fx.vis.lightning.next = 1e9;"),
          'lightning': dict(minute=ss + 60, rain=1, yaw=2.6, pitch=0.25, dist=7, wait=0, js="g.fx.vis.lightning.next = 1e9; g.fx.vis.lightning.strike(g.camera.position, 1, 900, g.camYaw + 3.14 + 0.0);"),
          'fog':     dict(minute=sr + 25, yaw=2.6, pitch=0.12, dist=6, js="g.weather.type='fog'; g.weather.key=g.clock.day*4+Math.floor(g.clock.min/360);"),
        }
        errs0 = len(errs)
        for k, v in S.items():
            if only and k not in only: continue
            scene(k, **v)
            if k == 'lightning': pass
        # water: stand at the lake shore
        if not only or 'water' in only:
            info = pg.evaluate("""() => { const g = window.__game, W = g.world, L = g.pack.lake; for (const a of [0, 3.14, 1.57, 4.71]) for (let r = L.r * 0.95; r < L.r * 1.3; r += 2) { const x = L.at[0] + Math.cos(a) * r, z = L.at[1] + Math.sin(a) * r; if (W.heightAt(x, z) > -0.45) return [x, z, a]; } return null; }""")
            check('found a shore', bool(info))
            if info:
                x, z, a = info
                scene('water', 720, yaw=1.5708 - a, pitch=0.18, dist=3, pos=[x, z], wait=9000, js="g.player.a = Math.atan2(0,1);")
                scene('water_dusk', ss - 10, yaw=1.5708 - a, pitch=0.12, dist=3, pos=[x, z], wait=5000)
        # events + uniforms sanity
        r = pg.evaluate("""async () => { const fx = window.__game.fx, v = fx.vis; let got = null; window.addEventListener('from:thunder', e => got = e.detail); v.lightning.strike(window.__game.camera.position, 1, 686, 1); await new Promise(r => setTimeout(r, 50));
          const tiers = {}; for (const t of ['low', 'medium']) { fx.setQuality(t); tiers[t] = { pass: !!fx.visPass, depth: !!(fx.visPass && fx.composer) }; } fx.setQuality('auto'); return JSON.stringify({ got, tiers, tier: fx.tier, hasSetTier: typeof fx.setTier }); }""")
        print(r); j = json.loads(r)
        check('thunder event fired with delay ~2s', bool(j['got']) and abs(j['got']['delay'] - 2.0) < 0.1)
        check('setTier exposed', j['hasSetTier'] == 'function')
        b.close()
finally: srv.terminate()
print('console problems:', len(errs)); [print(' ', e[:300].replace(chr(10), ' | ')) for e in errs[:3]]; open(os.path.join(SH, 'polish_errors.txt'), 'w').write(chr(10).join(errs))
check('no console/page errors', len(errs) == 0)
print('FAILED' if fails else 'ALL OK'); sys.exit(1 if fails else 0)
