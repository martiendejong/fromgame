import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8865')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 620}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8865/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=2'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x + 500, n.z + 500], until: 1e9 }; n.x += 500; n.z += 500; n.cast = { ...n.cast, armed: null }; n.wp = []; }); g.flags.arrivedTown = true;
          const col = W.places.colony; out.levels = col.levels; out.height = +col.levelY(3).toFixed(1);
          const up = W.interactables.filter(i => i.place === 'colony' && i.kind === 'level'); out.stairLinks = up.length;
          g.player.x = up[0].x; g.player.z = up[0].z; g.player.level = 0; step(2); out.label0 = g.interact && g.interact.label; const y0 = g.player.y; g.pressF(); step(2); out.afterClimb = { level: g.player.level, rise: +(g.player.y - y0).toFixed(1) };
          out.label1 = g.interact && g.interact.label; const ledger = W.interactables.find(i => i.id === 'colony:ledger1'); g.player.x = ledger.x; g.player.z = ledger.z; step(2); out.ledger = g.interact && g.interact.label;
          out.arrivedAt = g.interact && g.interact.label; const stairUp = W.interactables.find(i => i.id === 'colony:up2'); g.player.x = stairUp.x; g.player.z = stairUp.z; step(2); out.upLabel = g.interact && g.interact.label; g.pressF(); step(2); out.attic = g.player.level; const tr = W.interactables.find(i => i.id === 'colony:trunk2'); g.player.x = tr.x; g.player.z = tr.z; step(2); out.trunk = g.interact && g.interact.label;
          // creatures on the ground cannot reach someone upstairs, even with the door open
          g.player.level = 1; const up1 = W.interactables.find(i => i.id === 'colony:wardrobe1'); g.player.x = up1.x; g.player.z = up1.z; g.player.hp = 100; g.clock.min = 1130; g.lastMinute = -1; col.door.target = 1; step(40); g.creatures = []; g.spawnCreature(1, g.player.x, g.player.z + 1.2); step(30 * 6); out.upstairsSafe = Math.round(g.player.hp);
          // leaving the house resets the level; door alert and warning
          g.player.level = 0; const sh = W.places.sheriff; g.player.x = sh.at[0]; g.player.z = sh.at[1]; sh.door.target = 1; sh.door.open = 1; g.creatures = []; g.doorWarn = 0; g.npcs.forEach(n => n.x += 0); g.checkDoors(1100); out.alert = g.doorAlertText().slice(0, 30);
          // dying through an open door gives the right message
          g.creatures = []; const sx = Math.sin(sh.a), sz = Math.cos(sh.a); g.spawnCreature(1, sh.doorOut[0] - sx * 1.4, sh.doorOut[1] - sz * 1.4); g.player.hp = 30; g.player.x = sh.doorIn[0]; g.player.z = sh.doorIn[1]; step(30 * 12); out.deathText = g.dead ? g.ui.death.querySelector('#why').textContent : 'alive ' + Math.round(g.player.hp);
          return JSON.stringify(out, null, 1); }"""))
        pg.evaluate("() => { const g = window.__game; g.dead = false; g.state = 'play'; g.ui.death.hidden = true; g.player.hp = 100; g.creatures = []; g.clock.min = 700; const c = g.world.places.colony; g.player.level = 0; g.player.x = c.doorOut[0]; g.player.z = c.doorOut[1] + 8; g.camYaw = Math.atan2(0, 1) + c.a; g.camPitch = 0.25; g.camDist = 12; g.camAuto = 1e9; }"); pg.wait_for_timeout(3500); pg.screenshot(path=os.path.join(OUT, 'colony.png'))
        pg.evaluate("() => { const g = window.__game, W = g.world, c = W.places.colony, up = W.interactables.find(i => i.id === 'colony:up1'); g.player.x = up.x; g.player.z = up.z; g.player.level = 1; g.camYaw = 0.6; g.camPitch = 0.35; g.camDist = 5; }"); pg.wait_for_timeout(3000); pg.screenshot(path=os.path.join(OUT, 'colony_floor1.png'))
        print(errs[:3]); b.close()
finally: srv.terminate()
