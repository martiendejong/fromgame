# Cars are solid for each other: the player's car cannot be driven through an NPC-driven car or the arriving van, and invitations (H in the car) seat people.
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8875')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 640, 'height': 400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8875/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(5000)
        r = pg.evaluate("""async () => { const g = window.__game, out = {}; g.state = 'play'; g.flags.arrivedTown = true; g.arr = { stage: 'done' };
          // 1. an NPC-driven vehicle (moving) in the way of the player's car
          const v = g.vehicles[0]; const road = g.pack.road.points; g.inCar = true; g.car.x = 40; g.car.z = 80; g.car.a = 0; g.car.v = 0; g.player.x = 40; g.player.z = 80;
          v.x = 40; v.z = 40; v.a = Math.PI; v.v = 0; v.g.position.set(v.x, 0, v.z); g.car.a = 0; g.keys.KeyW = true; let minD = 1e9;
          for (let i = 0; i < 160; i++) { v.x += 0; v.z += 0.02; g.stepCar(0.05); minD = Math.min(minD, Math.hypot(g.car.x - v.x, g.car.z - v.z)); } g.keys.KeyW = false; out.minDistToVehicle = +minD.toFixed(2);
          // 2. the arriving van
          g.van = { g: new g.car.g.constructor(), s: 0, v: 0, state: 'parked', x: 80, z: 80 }; g.van.g.position.set(80, 0, 80); g.van.g.rotation.y = 0; g.scene.add(g.van.g);
          g.car.x = 80; g.car.z = 110; g.car.a = 0; g.car.v = 14; g.keys.KeyW = true; let minV = 1e9; for (let i = 0; i < 60; i++) { g.stepCar(0.05); g.van.x = 80; g.van.z = 80; minV = Math.min(minV, Math.hypot(g.car.x - 80, g.car.z - 80)); } g.keys.KeyW = false; out.minDistToVan = +minV.toFixed(2);
          // 3. invite
          g.van = null; g.car.v = 0; g.car.x = 0; g.car.z = 20; const n = g.npcs.find(o => o.alive) ; n.x = 3; n.z = 20; n.trust = 5; n.hostile = false; n.afraid = false; g.inCar = true; g.play.inviteNearby(); out.boarding = !!n.boarding || !!n.ride; return JSON.stringify(out); }""")
        print(r); print(errs); b.close()
finally: srv.terminate()
