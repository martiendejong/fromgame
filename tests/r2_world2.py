"""Round 2 WORLD II test: boots the game, exercises every World II feature through window.__game.world2 and asserts there are no page errors.
Screenshots go to shots/r2w2_<name>.png.  Usage: python tests/r2_world2.py [tier=medium] [port=9320] [shots=comma list or 'none']"""
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
tier = sys.argv[1] if len(sys.argv) > 1 else 'medium'; port = sys.argv[2] if len(sys.argv) > 2 else '9320'; only = (sys.argv[3].split(',') if len(sys.argv) > 3 else None)
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=port)); time.sleep(1.5)
errs = []
SET = "const g=window.__game; g.inCar=false; g.camAuto=1e9; g.arr={stage:'done'}; g.npcs.forEach(n=>n.override={pos:[n.x,n.z],until:1e9}); g.weather.type='clear'; g.rain=0;"
def cam(x, z, a, pitch=0.16, dist=7, t=800, extra=''):
    return SET + f"g.clock.min={t}; g.lastMinute={t}; g.player.x={x}; g.player.z={z}; g.player.a={a}; g.camYaw={a}+Math.PI; g.camPitch={pitch}; g.camDist={dist}; g.player.y=g.world.heightAt({x},{z});" + extra
import math
def face(dx, dz):   # player angle so that the camera looks towards (dx, dz): view bearing = 180 deg - a
    return math.pi - math.atan2(dx, -dz)
def ok(name, cond, info=''):
    print(('PASS ' if cond else 'FAIL ') + name, info); 
    if not cond: errs.append('ASSERT ' + name + ' ' + str(info))
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 800, 'height': 500})
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e))); pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'GPU stall' not in m.text else None)
        pg.goto(f'http://127.0.0.1:{port}/index.html?auto=1&at=town&t=800&q={tier}&scenario=empty_road&seed=3', timeout=180000, wait_until='commit'); pg.wait_for_function("() => window.__game && window.__game.world2", timeout=120000); pg.wait_for_timeout(2500)
        ev = lambda js: pg.evaluate("() => { " + js + " }")
        def shot(name, setup, wait=2500, flush=True):
            if only and 'none' in only: return
            if only and name not in only: return
            ev(setup)
            if flush: ev("const g=window.__game; g.world.updateForest(g.player.x,g.player.z,420,400); g.world2.flush();")
            pg.wait_for_timeout(wait); pg.screenshot(path=os.path.join(OUT, f'r2w2_{name}.png')); print('shot', name)
        # ---- 0. basics
        st = ev("return JSON.stringify(window.__game.world2.stats())"); print('stats0', st)
        ok('world2 exists', bool(st))
        # ---- 1. seasons
        for s in ['summer', 'autumn', 'winter', 'spring']:
            shot('season_' + s, cam(14, 40, 3.14, 0.14, 9, extra=f"g.world2.season.setSeason('{s}', true);"), 3000)
        ok('season api', ev("const s=window.__game.world2.season; s.setSeason('spring', true); return s.name") == 'spring')
        # ---- 7/8 power, fuel, water, power event
        ok('power on at start', ev("return window.__game.world2.utils.powerOn()"))
        ev("window.dispatchEvent(new CustomEvent('from:power',{detail:{on:false}}));"); ok('power event off', ev("return !window.__game.world2.utils.powerOn()"))
        ev("window.dispatchEvent(new CustomEvent('from:power',{detail:{on:true}}));"); ok('power event on', ev("return window.__game.world2.utils.powerOn()"))
        shot('lamps_night', cam(8, 20, 0.0, 0.2, 10, t=1180, extra="g.world2.season.setSeason('summer', true);"), 3000)
        shot('fuel_station', cam(8, 255, 3.5, 0.18, 12, t=800, extra="g.world2.season.setSeason('summer', true);"), 3000)
        r = ev("""const g=window.__game, U=g.world2.utils, P=U.fuel.pumps[0]; g.car.x=P.x-6; g.car.z=P.z; g.car.fuel=0.1; g.player.x=P.x+1.2; g.player.z=P.z; const s0=P.stock; U.useFuelPump(P); return JSON.stringify({fuel:g.car.fuel, stock:[s0,P.stock]})""")
        d = json.loads(r); ok('refuel raises car.fuel', d['fuel'] > 0.3, r); ok('pump stock drops', d['stock'][1] == d['stock'][0] - 1)
        r = ev("""const g=window.__game, U=g.world2.utils; const P=U.fuel.pumps[2]; g.car.fuel=0.1; const f0=g.car.fuel; U.useFuelPump(P); return g.car.fuel===f0""")
        ok('dry pump gives nothing', r)
        r = ev("""const g=window.__game, W=g.world, its=W.interactables.filter(i=>i.id&&i.id.startsWith('w2:')); const labels=its.slice(0,400).map(i=>i.label).filter(Boolean); return its.length+':'+labels.length""")
        print('w2 interactables', r)
        # ---- 9 village + 10 cemetery
        shot('village_street', cam(-3, 8, 0.0, 0.2, 9, t=800, extra="g.world2.season.setSeason('summer', true);"), 3000)
        shot('bus_notice', cam(-4, 78, 1.57, 0.2, 7, t=800, extra="g.world2.season.setSeason('summer', true); g.world2.town.drawBoard();"), 3000)
        shot('playground', cam(-30, -112, 2.3, 0.3, 8, t=800), 3000)
        shot('cemetery_night', cam(-110, -90, 3.14, 0.2, 9, t=1200), 3500)
        # ---- 5/6 farm, sites
        shot('farm', cam(180, -12, face(29, -22), 0.3, 12, t=800, extra="g.world2.season.setSeason('summer', true);"), 3500)
        for nm, (x, z) in {'camp': (-250, -150), 'wreck': (270, 225), 'victim': (-205, -215), 'carved': (170, -252), 'plane': (300, 118)}.items():
            shot('site_' + nm, cam(x, z + 9, 3.14, 0.22, 9, t=800, extra="g.world2.season.setSeason('summer', true);"), 2500)
        # ---- 2/3 trails, bridges, boat
        shot('trail', cam(60, 330, 1.2, 0.2, 8, t=800), 2500)
        r = ev("return JSON.stringify(window.__game.world2.land.stats())"); print('land', r)
        # boat
        r = ev("""const g=window.__game, B=g.world2.boat; if(!B.ok) return 'noboat'; g.player.x=B.x+3; g.player.z=B.z; B.board(); g.keys.KeyW=true; return 'boarded'""")
        pg.wait_for_timeout(3000)
        r2 = ev("""const g=window.__game, B=g.world2.boat; g.keys.KeyW=false; return JSON.stringify({aboard:B.aboard, x:B.x, z:B.z, v:B.v, py:g.player.y, h:g.world.heightAt(B.x,B.z)})""")
        print('boat', r, r2); d = json.loads(r2); ok('boat is rowable', d['aboard'] and d['h'] < -0.5, r2)
        shot('boat', "const g=window.__game; const B=g.world2.boat; g.camYaw=B.h; g.camPitch=0.3; g.camDist=7; g.clock.min=800;", 2000, flush=False)
        ev("window.__game.world2.boat.aboard = false")
        # ---- 12 terrain features: find the nearest feature of each type
        r = ev("""const g=window.__game; return JSON.stringify(g.world2.land.stats())""")
        # ---- 12 features + crossings: find the nearest ones and look at them
        found = json.loads(pg.evaluate("""async () => { const m = await import('/engine/w2_terrain.js'), out = {}; for (let R = 0; R < 14; R++) for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { if (Math.max(Math.abs(cx), Math.abs(cz)) !== R) continue; const f = m.featureAt(cx, cz); if (f && !out[f.type] && Math.abs(f.z) < 3000) out[f.type] = f; } const L = window.__game.world2.land; out.crossings = L.crossings.map(c => ({ x: c.x, z: c.z, a: c.a, ford: c.ford, id: c.id })); return JSON.stringify(out); }"""))
        print('features', {k: (v if k == 'crossings' else [round(v['x']), round(v['z']), round(v['r'])]) for k, v in found.items()})
        ok('feature types found', all(k in found for k in ['pond', 'hill', 'mesa', 'falls']), list(found))
        for k in ['pond', 'hill', 'mesa', 'falls']:
            f = found.get(k)
            if not f: continue
            th = f['a'] if k in ('mesa', 'falls') else 1.0; dist = 30 + f['r'] * 0.6
            shot('feat_' + k, cam(f['x'] + dist * math.cos(th), f['z'] + dist * math.sin(th), face(-math.cos(th), -math.sin(th)), 0.2, 7, t=800, extra="g.world2.season.setSeason('summer', true);"), 3000)
        for i, c in enumerate(found.get('crossings', [])[:2]):
            shot('cross_%d_%s' % (i, 'ford' if c['ford'] else 'bridge'), cam(c['x'] - math.sin(c['a']) * 14, c['z'] - math.cos(c['a']) * 14, face(math.sin(c['a']), math.cos(c['a'])), 0.25, 8, t=800, extra="g.world2.season.setSeason('summer', true);"), 3000)
            if i == 0:
                r = ev("const g=window.__game, W=g.world; return JSON.stringify({y: W.bridgeY(%f, %f), h: W.heightAt(%f, %f)})" % (c['x'], c['z'], c['x'], c['z'])) if not only or 'none' not in only else '{}'
                print('bridgeY', r)
        # ---- 4 caves
        r = ev("""const g=window.__game, T=g.world.tunnels; return JSON.stringify({rooms:T.rooms.map(r=>r.id), ent:Object.keys(T.entrances)})"""); print('tunnels', r)
        ok('new caves exist', all(k in r for k in ['lhcellar', 'grotto', 'cove', 'sinkhole']))
        for nm, ex in [('lighthouse', 'lhcellar'), ('sinkhole', 'sinkhole'), ('cove', 'cove')]:
            ev("const g=window.__game; if (g.underground) g.leaveTunnels(Object.keys(g.world.tunnels.entrances)[0], true);")
            room = {'lighthouse': 'lhcellar', 'sinkhole': 'sinkhole', 'cove': 'cove'}[nm]
            shot('cave_' + nm, "const g=window.__game; g.leaveTunnels('%s', true); g.enterTunnels('%s', true); setTimeout(()=>{ const T=g.world.tunnels, r=T.rooms.find(q=>q.id=='%s'); g.player.x=T.nodes['%s'][0]-3; g.player.z=T.nodes['%s'][1]; g.player.a=-1.57; g.camYaw=g.player.a+Math.PI; g.camPitch=0.25; g.camDist=6; }, 900); g.clock.min=800;" % (nm, nm, room, room, room), 3500, flush=False)
        ev("const g=window.__game; g.leaveTunnels('lighthouse', true);")
        pg.wait_for_timeout(800)
        # ---- 11/13 far scenery and anim
        shot('far_mountains', cam(0, 12, 3.14, 0.02, 3, t=840, extra="g.world2.season.setSeason('summer', true);"), 3500)
        # ---- 13 performance: cost of the World II tick and of its draw calls / triangles (group hidden vs visible)
        if not only or 'perf' in only or 'none' in only:
            ev(cam(0, 40, 3.14, 0.14, 9)); ev("const g=window.__game; g.world.updateForest(g.player.x,g.player.z,420,400); g.world2.flush();"); pg.wait_for_timeout(1500)
            pf = ev("""const g=window.__game, W2=g.world2; for(let i=0;i<80;i++){W2.tick(0.016);W2.postLight(0.016);} const t0=performance.now(); for(let i=0;i<120;i++){W2.tick(0.016);W2.postLight(0.016);} const dt=(performance.now()-t0)/120; const grp=W2.X.group, info=g.renderer.info; info.reset(); g.renderer.render(g.scene,g.camera); const a={calls:info.render.calls,tris:info.render.triangles}; grp.visible=false; info.reset(); g.renderer.render(g.scene,g.camera); const b={calls:info.render.calls,tris:info.render.triangles}; grp.visible=true; return JSON.stringify({tickMs:+dt.toFixed(3), withW2:a, without:b})"""); print('perf', pf)
            pd = json.loads(pf); ok('world2 tick under 1.5 ms', pd['tickMs'] < 1.5, pf)
        ok('no page errors', not [e for e in errs if 'PAGEERROR' in e or 'CONSOLE' in e], [e for e in errs][:5])
        ft = ev("return JSON.stringify({ms: performance.now()})")
        b.close()
finally: srv.terminate()
bad = [e for e in errs]; print('errors:', bad[:8]); sys.exit(1 if bad else 0)
