"""World polish stills (wildlife, fireflies, wind/clouds, ground cover, village, road, landmarks, terrain) + a no-page-errors check.
Usage: python tests/polish_world.py [tier=medium] [port=8881] [shots=comma list]   (software GL: slow, stills only)"""
import subprocess, time, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
tier = sys.argv[1] if len(sys.argv) > 1 else 'medium'; port = sys.argv[2] if len(sys.argv) > 2 else '8881'; only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=port)); time.sleep(1.5)
errs = []
SET = "const g=window.__game; g.inCar=false; g.camAuto=1e9; g.arr={stage:'done'}; g.npcs.forEach(n=>n.override={pos:[n.x,n.z],until:1e9});"
LAND = "const land=(x,z)=>{for(let r=0;r<400;r+=6)for(let a=0;a<6.3;a+=0.5){const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;if(g.world.heightAt(px,pz)>0.8&&g.world.roadDist(px,pz)>8)return [px,pz];}return [x,z];};"
def at(x, z, a, pitch=0.16, dist=6.5, extra='', dry=False):
    if dry: return SET + LAND + f"const [X,Z]=land({x},{z}); g.player.x=X; g.player.z=Z; g.player.a={a}; g.camYaw={a}+Math.PI; g.camPitch={pitch}; g.camDist={dist}; g.player.y=g.world.heightAt(X,Z);" + extra
    return SET + f"g.player.x={x}; g.player.z={z}; g.player.a={a}; g.camYaw={a}+Math.PI; g.camPitch={pitch}; g.camDist={dist}; g.player.y=g.world.heightAt({x},{z});" + extra
WL = "const W=g.world.ambient.wildlife, D=W._debug, P=g.player;"
S = {
  'wind_clouds': (800, at(-12, -420, 0.0, 0.2, 7)),
  'deer': (800, at(120, -520, 0.6, 0.12, 5, WL + "for(const d of D.deer.splice(0)) d.g.parent.remove(d.g); const a=D.makeDeer(P.x+Math.sin(P.a)*-16,P.z+Math.cos(P.a)*-16,true); a.ry=0.5; a.st='graze'; a.t=99; D.deer.push(a); const b=D.makeDeer(a.x+3,a.z+1.5,false); b.st='graze'; b.t=99; b.ry=1.2; D.deer.push(b); const r=D.makeRabbit(P.x+Math.sin(P.a)*-7,P.z+Math.cos(P.a)*-7); r.st='sit'; r.t=99; D.rabbits.push(r);", dry=True)),
  'deer_bolt': (800, at(120, -520, 0.6, 0.12, 5, WL + "for(const d of D.deer.splice(0)) d.g.parent.remove(d.g); const a=D.makeDeer(P.x+Math.sin(P.a)*-10,P.z+Math.cos(P.a)*-10,true); a.st='bolt'; a.t=99; a.v=9; a.ry=P.a+Math.PI; D.deer.push(a);", dry=True)),
  'birds': (800, at(150, -500, 0.6, 0.5, 5, WL + "D.flocks.splice(0); D.spawnFlock(P.x, P.z, g, {}); const f=D.flocks[0]; if (f) { f.cx=P.x+Math.sin(P.a)*-9; f.cz=P.z+Math.cos(P.a)*-9; f.birds.forEach(b=>{b.x=f.cx+(b.x%2);b.z=f.cz+(b.z%2);}); }", dry=True)),
  'birds_flying': (800, at(150, -500, 0.6, 0.6, 5, WL + "D.flocks.splice(0); D.spawnFlock(P.x, P.z, g, {}); const f=D.flocks[0]; if (f) { f.birds.forEach(b=>{b.x=P.x+Math.sin(P.a)*-20+(Math.random()-.5)*8;b.z=P.z+Math.cos(P.a)*-20+(Math.random()-.5)*8;b.y=g.world.heightAt(b.x,b.z)+14+Math.random()*3;}); f.st='fly'; f.t=3; f.life=60; f.hd=0; f.birds.forEach(b=>{b.vx=3;b.vz=1;b.vy=0.3;}); }", dry=True)),
  'fireflies': (1030, at(-300, 200, 1.0, 0.1, 5, dry=True)),
  'fireflies_night': (1090, at(-300, 200, 1.0, 0.1, 5, dry=True)),
  'cover_meadow': (800, at(200, -640, 0.4, 0.2, 4, dry=True)),
  'cover_forest': (800, at(-60, -700, 2.2, 0.25, 3.5, dry=True)),
  'cover_shore': (800, at(-296, 320, 0.2, 0.2, 4)),
  'village': (800, at(19, 26, 3.14, 0.18, 9)),
  'village_dusk': (1015, at(19, 26, 3.14, 0.18, 7)),
  'village_smoke': (1030, at(40, 60, 0.0, 0.3, 14)),
  'road_skid': (800, at(0, -1130, 3.14159, 0.18, 6)),
  'road_sign': (800, at(-12, -420, 0.0, 0.15, 6)),
  'road_haze': (800, at(-12, -420, 0.0, 0.08, 4)),
  'road_puddles': (800, at(-12, -420, 0.0, 0.2, 5, "g.rain=1; g.weather.type='rain'; window.__game.world.ambient; window.__wet=1;")),
  'lighthouse_beam': (1130, "const g=window.__game, p=g.world.places['lighthouse']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]+60; g.player.z=p.at[1]+10; g.player.a=1.6; g.camYaw=1.6+Math.PI; g.camPitch=0.35; g.camDist=6;"),
  'radio_night': (1130, "const g=window.__game, p=g.world.places['radiotower']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]-30; g.player.z=p.at[1]+30; g.player.a=2.356; g.camYaw=2.356+Math.PI; g.camPitch=0.5; g.camDist=6;"),
  'bottle_glint': (800, "const g=window.__game, p=g.world.places['bottletree']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]+7; g.player.z=p.at[1]+7; g.player.a=-2.356; g.camYaw=0.785; g.camPitch=0.2; g.camDist=4;"),
  'watertower_dusk': (1010, "const g=window.__game, p=g.world.places['watertower']; g.inCar=false; g.camAuto=1e9; g.player.x=p.at[0]-45; g.player.z=p.at[1]+45; g.player.a=2.356; g.camYaw=2.356+Math.PI; g.camPitch=0.3; g.camDist=6;"),
  'terrain_slope': (800, at(-296, 320, 2.5, 0.5, 20)),
}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 960, 'height': 540})
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'GPU stall' not in m.text else None)
        pg.goto(f'http://127.0.0.1:{port}/index.html?auto=1&at=town&t=800&q={tier}'); pg.wait_for_function("() => window.__game && window.__game.world", timeout=90000); pg.wait_for_timeout(4000)
        for name, (t, js) in S.items():
            if only and name not in only: continue
            pg.evaluate(f"() => {{ const g0 = window.__game; g0.clock.min = {t}; g0.lastMinute = {t}; g0.weather.type='clear'; g0.rain=0; {js} }}")
            pg.evaluate("() => { const g = window.__game; g.world.updateForest(g.player.x, g.player.z, 420, 400); }")
            pg.wait_for_timeout(3500 if name not in ('fireflies', 'village_smoke', 'fireflies_night') else 9000)
            pg.screenshot(path=os.path.join(OUT, f'pw_{tier}_{name}.png')); print('shot', name)
        print('wildlife', pg.evaluate("() => JSON.stringify(window.__game.world.ambient.wildlife.counts())"))
        bad = [e for e in errs if 'PAGEERROR' in e or 'Error' in e]
        print('errors:', bad[:6]); assert not bad, 'page errors'
        b.close()
finally: srv.terminate()
