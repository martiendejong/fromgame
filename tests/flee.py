# villagers run from creatures into a protected house; creatures head for the caves before dawn and burn up in the sun if they are caught outside
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8895')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8895/index.html?auto=1&at=town&t=1130&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false; g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; g.favor = 0;
          g.npcs.forEach(n => { if (n.id !== 'sara') { n.override = { pos: [n.x + 500, n.z + 500], until: 1e9 }; n.x += 500; n.z += 500; n.wp = []; } });
          const sara = g.npcs.find(n => n.id === 'sara'); sara.override = null; sara.x = 4; sara.z = 30; sara.wp = []; sara.destKey = null; sara.hostile = false; g.player.x = 200; g.player.z = 200;
          g.spawnCreature(1, 4, 55); const c = g.creatures[0]; c.rnd = 1; const d0 = Math.hypot(sara.x - c.x, sara.z - c.z); let inside = false, hp0 = sara.hp;
          for (let i = 0; i < 900; i++) { g.update(1/30); const pl = W.placeAt(sara.x, sara.z); if (pl && pl.protected) { inside = true; out.shelter = pl.id; break; } }
          out.sara = { startDist: Math.round(d0), insideProtected: inside, hpLoss: Math.round(hp0 - sara.hp), alive: sara.alive };
          // dawn: a creature out in the open turns for the cave, one that stays out burns up
          g.creatures = []; g.spawnCreature(1, 120, 150); const c2 = g.creatures[0]; g.clock.min = g.pack.clock.sunrise - 60; g.lastMinute = Math.floor(g.clock.min); step(30); out.predawnState = c2.state;
          g.clock.min = g.pack.clock.sunrise + 5; c2.exitId = null; c2.x = 500; c2.z = 500; step(200); const far = !g.creatures.includes(c2) || c2.dead; out.farCreatureGone = far; out.sun = c2.sun && +c2.sun.toFixed(1);
          return JSON.stringify(out); }"""))
        print(errs); b.close()
finally: srv.terminate()
