# the living village: skills, jobs, damage and repair, building projects, harvest, and requests for keys / food / repairs
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8903')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.goto('http://127.0.0.1:8903/index.html?auto=1&at=town&t=480&scenario=empty_road&seed=3'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, S = g.settlement, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false;
          out.skills = g.npcs.filter(n => n.cast.skill).map(n => n.id + ':' + n.cast.skill); out.plots = S.plots.length;
          // damage + repair by a carpenter
          const jim = g.npcs.find(n => n.id === 'sara'); jim.cast.skill = 'repair'; S.materials = 20; S.damage('diner', 50); out.integrity0 = Math.round(W.places.diner.integrity);
          g.clock.min = 600; g.lastMinute = 600; for (let m = 0; m < 240; m++) { g.clock.min = 600 + m; g.clock.abs += 1; S.tick(Math.floor(g.clock.min)); if (m % 30 === 0) for (const n of g.npcs) if (n.job) { n.x = n.job.x; n.z = n.job.z; } }
          out.integrity1 = Math.round(W.places.diner.integrity);
          // harvest
          const plot = S.plots[0]; const f0 = S.food; plot.growth = 100; const pl = { x: plot.x, z: plot.z }; g.player.x = pl.x; g.player.z = pl.z + 2; step(2); out.plotLabel = g.interact && g.interact.label; g.pressF(); out.foodGain = Math.round(S.food - f0);
          // project
          S.materials = 30; const pr = S.startProject('greenhouse'); out.project = !!pr; for (let i = 0; i < 700; i++) { pr.progress += 0.2; } S.paintProject(pr); S.finishProject(pr, null); out.plotsAfter = S.plots.length; out.built = S.done.slice();
          // requests
          const boyd = g.npcs.find(n => n.id === 'boyd'), donna = g.npcs.find(n => n.id === 'donna'); const { handleRequest } = window.__req; boyd.trust = 0; out.keysLowTrust = handleRequest(g, boyd, 'can you give me the keys of the sheriff truck?'); out.boydStillHas = boyd.items.length; boyd.trust = 3; out.keysHighTrust = handleRequest(g, boyd, 'can you give me the keys of the sheriff truck?'); out.playerHasKeys = g.items.includes("Keys: Sheriff's truck");
          const tr = g.vehicles.find(v => v.id === 'truck_sheriff'); g.player.x = tr.x + 3; g.player.z = tr.z; step(2); out.driveLabel = g.interact && g.interact.label;
          const nurse = g.npcs.find(n => n.cast.skill === 'medicine') || donna; nurse.cast.skill = 'medicine'; nurse.trust = 2; S.stock.Bandages = 3; out.bandage = handleRequest(g, nurse, 'could i get some bandages?'); out.bandagesInInv = g.items.filter(i => i === 'Bandages').length;
          out.summary = Object.keys(S.summary());
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
