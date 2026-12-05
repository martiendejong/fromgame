import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8853')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 620}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8853/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=4'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x, n.z], until: 1e9 }; }); g.flags.arrivedTown = true; g.player.hp = 60;
          // inventory use
          g.items.push('Sandwich', 'Bandages', 'Planks', 'Fuel can'); g.toggleInv(); out.invOpen = !g.ui.inv.hidden; g.useItem('Sandwich', 'eat'); out.hpAfterEat = Math.round(g.player.hp); g.toggleInv();
          g.car.x = g.player.x + 2; g.car.z = g.player.z; g.car.fuel = 0.1; g.useItem('Fuel can', 'fuel'); out.fuel = +g.car.fuel.toFixed(2);
          // compass text
          g.updateHud(1); out.compass = g.ui.hud.querySelector('#compass').textContent;
          // wreck search
          const wk = W.interactables.find(i => i.id === 'wreck:0'); g.player.x = wk.x; g.player.z = wk.z + 1.5; step(2); out.wreck = g.interact && g.interact.label; const n0 = g.items.length; g.pressF(); out.wreckItem = g.items.length - n0;
          // barricade: planks on a door, a creature at night must break it
          g.npcs.forEach(n => { n.cast = { ...n.cast, armed: null }; }); const sh = W.places.sheriff; g.player.x = sh.door.wx; g.player.z = sh.door.wz + 1.4; step(2); g.items.push('Planks'); out.barLabelSeen = g.interact && /Barricade|door/.test(g.interact.label); g.barricade(sh); out.barricaded = !!sh.barricade;
          sh.talisman.hp = 0; g.clock.min = 1130; g.lastMinute = -1; g.creatures = []; const sx = Math.sin(sh.a), sz = Math.cos(sh.a); g.spawnCreature(1, sh.doorOut[0] - sx * 1.5, sh.doorOut[1] - sz * 1.5); { const cc = g.creatures[0]; cc.spot = [sh.doorOut[0] - sx * 1.5, sh.doorOut[1] - sz * 1.5]; cc.spotAge = -1e9; cc.speed = 0.01; } g.player.x = sh.at[0]; g.player.z = sh.at[1]; step(30 * 6); out.barricadeStillUp = !!sh.barricade; step(30 * 30); out.barricadeBroken = !sh.barricade;
          g.creatures = []; sh.talisman.hp = 100; sh.door.target = 0; sh.door.open = 0; g.clock.min = 700;
          // burial
          const th = g.npcs.find(n => n.id === 'sara'); th.x = 5; th.z = 5; g.killNpc(th, false); g.player.x = 5; g.player.z = 6.5; g.interact = null; step(2); out.buryLabel = g.interact && g.interact.label; if (g.interact && g.interact.kind === 'bury') g.pressF(); out.graves = g.graves.map(x => x.name);
          // heat, arrest instead of shooting, jail
          g.heat = 0; const bo = g.npcs.find(n => n.id === 'boyd'); bo.override = null; bo.x = 20; bo.z = 20; bo.alive = true; bo.h.group.visible = true; bo.h.group.rotation.x = 0; bo.cast = { ...bo.cast, armed: 'pistol' }; bo.hostile = true; bo.arrestFail = false; bo.arrestT = 0; g.player.x = 20; g.player.z = 28; g.player.hp = 100; g.lastAttackAt = -99; g.items.push('Pistol'); g.dead = false; g.state = 'play'; g.heat = 1.5; step(30 * 12); await new Promise(r => setTimeout(r, 1200)); out.arrest = { jailed: g.sleeping || g.timeMult > 1, hp: Math.round(g.player.hp), hasGun: g.items.includes('Pistol'), heat: g.heat };
          step(60); g.sleeping = false; g.timeMult = 1;
          // weather: force rain, check particles + noise masking
          g.weather.type = 'rain'; g.weather.key = g.clock.day * 4 + Math.floor(g.clock.min / 360); step(300); out.rain = +g.rain.toFixed(2); out.rainVisible = !!(g.rainMesh && g.rainMesh.visible); g.weather.type = 'clear'; g.weather.key = g.clock.day * 4 + Math.floor(g.clock.min / 360); step(600); out.rainGone = g.rain < 0.3;
          // the Man in Yellow can be talked to
          g.apparitionYellow('sheriff'); const y = g.extra.find(e => e.id === 'yellowman'); g.talking = y; await g.talk('Who are you?'); out.yellow = g.ui.dlg.querySelector('#dlgtxt').textContent.slice(0, 70); g.talking = null;
          // dawn summary appears
          g.clock.min = 6 * 60 + 39; g.lastMinute = -1; g.flags['dawn' + g.clock.day] = false; step(80); out.summary = !g.ui.sum.hidden && g.ui.sum.textContent.slice(0, 60);
          return JSON.stringify(out, null, 1); }"""))
        print(errs[:3]); pg.evaluate("() => { const g = window.__game; g.toggleInv(); }"); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(OUT, 'inventory.png')); b.close()
finally: srv.terminate()
