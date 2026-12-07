"""Combined stills (clear weather forced; scenery_shot.py with weatherUpdate disabled). Scenery stills: day road, village, forest edge, house interior, night, cave, landmarks.
Usage: SHOTS=road,town python tests/scenery_shot.py [tier=high] [port=8851] [tag=]   (swiftshader: slow, stills only)"""
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
tier = sys.argv[1] if len(sys.argv) > 1 else 'high'; port = sys.argv[2] if len(sys.argv) > 2 else '8851'; tag = sys.argv[3] if len(sys.argv) > 3 else 'sc'
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=port)); time.sleep(1.5)
errs = []
# name: (clock minute, js run after load)  -- player placed with camera orbit
SET = "const g=window.__game; g.inCar=false; g.camAuto=1e9; g.npcs.forEach(n=>n.override={pos:[n.x,n.z],until:1e9});"
def at(x, z, a, pitch=0.16, dist=6.5, extra=''):
    return SET + f"g.player.x={x}; g.player.z={z}; g.player.a={a}; g.camYaw={a}+Math.PI; g.camPitch={pitch}; g.camDist={dist}; g.player.y=g.world.heightAt({x},{z});" + extra
S = {
  'road': (780, at(-12, -420, 0.0, 0.14, 6.5)),
  'road2': (800, at(-12, -900, 3.14, 0.12, 7)),
  'forest': (780, at(30, -600, 1.2, 0.2, 5)),
  'town': (780, at(0, 40, 0.0, 0.18, 8)),
  'town2': (790, at(-20, 60, 2.2, 0.22, 9)),
  'topdown': (780, at(0, 30, 0.0, 1.25, 120)),
  'house': (780, "const g=window.__game, sh=g.world.places['sheriff']; g.inCar=false; g.camAuto=1e9; g.camYaw=sh.a; g.camPitch=0.2; g.camDist=8; g.player.x=sh.doorOut[0]+Math.sin(sh.a)*2; g.player.z=sh.doorOut[1]+Math.cos(sh.a)*2; g.player.a=sh.a+Math.PI; sh.door.target=1;"),
  'diner': (780, "const g=window.__game, sh=g.world.places['diner']; g.inCar=false; g.camAuto=1e9; g.camYaw=sh.a; g.camPitch=0.2; g.camDist=9; g.player.x=sh.doorOut[0]+Math.sin(sh.a)*2; g.player.z=sh.doorOut[1]+Math.cos(sh.a)*2; g.player.a=sh.a+Math.PI;"),
  'inside': (780, "const g=window.__game, sh=g.world.places['colony']||g.world.places['sheriff']; g.inCar=false; g.camAuto=1e9; sh.door.target=1; g.player.x=sh.doorIn[0]; g.player.z=sh.doorIn[1]; g.player.a=sh.a+Math.PI; g.camYaw=sh.a; g.camPitch=0.35; g.camDist=4.5;"),
  'night': (1150, at(0, 40, 0.0, 0.18, 8)),
  'night_road': (1150, at(-12, -420, 0.0, 0.14, 6.5)),
  'dusk': (1010, at(-12, -420, 0.0, 0.14, 6.5)),
  'bottle': (780, "const g=window.__game, p=g.world.places['bottletree']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]+9; g.player.z=p.at[1]+9; g.player.a=-2.356; g.camYaw=0.785; g.camPitch=0.12; g.camDist=5;"),
  'lighthouse': (780, "const g=window.__game, p=g.world.places['lighthouse']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]+30; g.player.z=p.at[1]+30; g.player.a=-2.356; g.camYaw=0.785; g.camPitch=0.1; g.camDist=5;"),
  'cave': (700, "const g=window.__game; g.inCar=false; g.camAuto=1e9; g.npcs.forEach(n=>n.override={pos:[n.x,n.z],until:1e9}); g.enterTunnels('cave', true); g.player.x += 9; g.camYaw = 1.0;"),
  'colony': (780, "const g=window.__game, sh=g.world.places['colony']; g.inCar=false; g.camAuto=1e9; g.camYaw=sh.a; g.camPitch=0.16; g.camDist=9; g.player.x=sh.doorOut[0]+Math.sin(sh.a)*14; g.player.z=sh.doorOut[1]+Math.cos(sh.a)*14; g.player.a=sh.a+Math.PI;"),
  'fallen': (780, at(0, -1158, 3.14159, 0.16, 7)),
  'radio': (780, "const g=window.__game, p=g.world.places['radiotower']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]-24; g.player.z=p.at[1]+24; g.player.a=2.356; g.camYaw=2.356+Math.PI; g.camPitch=0.1; g.camDist=5;"),
  'cavemouth': (780, "const g=window.__game, p=g.world.places['cave']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]+7; g.player.z=p.at[1]+10; g.player.a=-2.53; g.camYaw=-2.53+Math.PI; g.camPitch=0.12; g.camDist=5;"),
  'dread': (1120, "const g=window.__game, p=g.world.places['invertedtree']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]+16; g.player.z=p.at[1]+16; g.player.a=-2.356; g.camYaw=-2.356+Math.PI; g.camPitch=0.14; g.camDist=5;"),
  'golden': (1062, at(-12, -420, 0.0, 0.14, 6.5)),
  'golden_town': (1066, at(0, 40, 0.0, 0.18, 8)),
  'creature_area': (1150, at(-60, -700, 0.5, 0.18, 6)),
}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 960, 'height': 540})
        pg.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html?auto=1&at=town&t=780&q={tier}'); pg.wait_for_timeout(6000)
        for _ in range(40):
            try:
                if len(pg.evaluate('() => Object.keys(window.__game.fx.hdr)')) == 3: break
            except Exception: break
            pg.wait_for_timeout(2000)
        for k in os.environ.get('SHOTS', 'road,town,forest,house,night,cave').split(','):
            m, js = S[k]
            pg.evaluate("(m) => { const g = window.__game; g.clock.min = m; g.weatherUpdate = () => {}; g.rain = 0; if (g.weather) { g.weather.type = 'clear'; } for (const id of ['ui', 'fxq']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } for (let i = 0; i < 6; i++) g.updateLight(0.1); }", m)
            if k != 'cave': pg.evaluate("() => { const g = window.__game; g.world.updateForest(g.player.x, g.player.z, 420, 400); }")
            pg.evaluate("() => {" + js + "}")
            if k != 'cave': pg.evaluate("() => { const g = window.__game; g.world.updateForest(g.player.x, g.player.z, 420, 400); }")
            pg.wait_for_timeout(4500); pg.screenshot(path=os.path.join(OUT, f"{tag}_{tier}_{k}.png"), timeout=240000); print('shot', k, flush=True)
        b.close()
finally: srv.terminate()
print('console problems:', len(errs)); [print(' ', e[:300]) for e in errs[:15]]
