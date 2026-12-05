# Headless logic test: runs the game's update() in fast simulation (no waiting for real frames) and checks the story spine.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8822')); time.sleep(1.2)
res = {}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        page = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto('http://127.0.0.1:8822/index.html?auto=1&scenario=thomas_alone&seed=5'); page.wait_for_timeout(2500)
        res = page.evaluate("""async () => {
          const g = window.__game, out = {}; const step = (n, dt = 1/30) => { for (let i = 0; i < n; i++) g.update(dt); };
          out.start = { day: g.clock.day, min: Math.round(g.clock.min), inCar: g.inCar };
          step(30); g.keys.KeyW = true; step(240); out.afterDrive = { x: Math.round(g.car.x), z: Math.round(g.car.z), v: Math.round(g.car.v) };
          step(60); g.keys.KeyW = false; step(1100); out.vanAfterStop = !!g.van && g.van.state; out.thomas = !!g.npcs.find(n => n.id === 'thomas'); out.scenario = g.story.scenario.id;
          // turn around: set car heading south and drive
          g.car.a = Math.PI; g.car.v = 10; g.keys.KeyW = true; step(120); out.turned = !!g.flags.turned;
          // teleport near town, check arrival + Boyd override
          g.pathAt(0); const rp = g.pathAt(g.cum[g.cum.length - 1] - 150); g.car.x = rp[0]; g.car.z = rp[1]; g.car.a = Math.PI; g.car.v = 15; { const L = g.cum[g.cum.length - 1]; for (let i = 0; i < 900 && !g.flags.arrivedTown; i++) { let bs = 0, bd = 1e9; for (let t = 0; t <= L; t += 8) { const q = g.pathAt(t); const d = Math.hypot(q[0] - g.car.x, q[1] - g.car.z); if (d < bd) { bd = d; bs = t; } } const tg = g.pathAt(Math.min(L, bs + 22)), want = Math.atan2(-(tg[0] - g.car.x), -(tg[1] - g.car.z)); let diff = want - g.car.a; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI; g.keys.KeyA = diff > 0.05; g.keys.KeyD = diff < -0.05; g.update(1/30); } g.keys.KeyA = g.keys.KeyD = false; } out.arrivedTown = !!g.flags.arrivedTown; out.carPos = [Math.round(g.car.x), Math.round(g.car.z)];
          // jump to sunset-1 and run through the night
          g.keys.KeyW = false; g.car.v = 0; g.inCar = false; const sp = g.world.places.sheriff; g.player.x = sp.doorIn[0]; g.player.z = sp.doorIn[1]; g.clock.min = 18*60+5; g.lastMinute = -1; step(200);
          out.creatures = g.creatures.length; out.night = g.isNight(); out.insideSheriff = !!(g.world.placeAt(g.player.x, g.player.z));
          g.trySleep(true); out.sleeping = g.sleeping; let n = 0; while (g.sleeping && n < 20000 && !g.dead) { g.update(1/30); n++; if (g.state==='dead') break; }
          out.afterSleep = { min: Math.round(g.clock.min), day: g.clock.day, sleeping: g.sleeping, dead: !!g.dead, hp: g.player.hp, steps: n };
          step(300); out.creaturesAtDawn = g.creatures.length;
          out.talk = await (async () => { const n = g.npcs.find(n => n.id === 'boyd'); g.talking = n; await g.talk('Who are you?'); const r = g.ui.dlg.querySelector('#dlgtxt').textContent; g.talking = null; return r; })();
          out.act = await (async () => { await g.act('ik kijk rond'); return g.ui.log.lastChild && g.ui.log.lastChild.textContent; })();
          out.gm = g.dir.online;
          return out; }""")
        res['pageerrors'] = errs; b.close()
finally:
    srv.terminate()
print(json.dumps(res, indent=1, ensure_ascii=False))
