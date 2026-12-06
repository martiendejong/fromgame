# keys, drops, pick-ups, talisman duty and NPC drivers
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8888')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8888/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}, SK = 'Keys: ' + "Sheriff" + String.fromCharCode(39) + 's truck'; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false;
          out.vehicles = g.vehicles.map(v => v.label); out.keys = { boyd: g.npcs.find(n => n.id === 'boyd').items, player: g.items.filter(i => i.startsWith('Keys')) };
          // locked vs unlocked
          const tr = g.vehicles.find(v => v.id === 'truck_sheriff'); g.player.x = tr.x + 3; g.player.z = tr.z; step(2); out.lockedLabel = g.interact && g.interact.label;
          g.items.push(SK); step(2); out.unlockedLabel = g.interact && g.interact.label; g.pressF(); out.driving = g.inCar && g.car.id; out.oldCarParked = g.vehicles.some(v => v.id === 'car_player');
          g.exitCar(); g.car.v = 0; g.inCar = false; g.player.h.group.visible = true;
          // drop and pick up
          g.player.x += 5; step(2); g.dropItem(SK); out.dropped = g.drops.length; step(2); out.pickLabel = g.interact && g.interact.label; g.pressF(); out.pickedBack = g.items.includes(SK) && g.drops.length === 0;
          // somebody else picks up a dropped talisman and hangs it back
          const sh = W.places.sheriff, t = sh.talisman; g.takeTalisman(t); out.taken = t.taken; g.player.x = sh.doorOut[0] + 9; g.player.z = sh.doorOut[1] + 1; g.placeTalisman(); out.wards = g.wards.length;
          const kenny = g.npcs.find(n => n.id === 'kenny'); kenny.override = { pos: [g.player.x + 6, g.player.z + 2], until: 1e9 }; kenny.x = g.player.x + 6; kenny.z = g.player.z + 2; kenny.hostile = false; g.clock.min = 700;
          for (let i = 0; i < 1800 && t.taken; i++) { g.update(1/30); for (const n of g.npcs) if (n.hostile) { n.hostile = false; } } out.reattached = !t.taken; out.reattachedHp = Math.round(t.hp); out.wardsLeft = g.wards.length;
          // an NPC with keys drives (Donna: colony -> diner)
          const donna = g.npcs.find(n => n.id === 'donna'), pk = g.vehicles.find(v => v.id === 'pickup_colony'), co = W.places.colony; donna.override = null; donna.x = pk.x + 2; donna.z = pk.z; donna.wp = []; donna.destKey = 'x'; g.clock.min = 700; donna.cast = { ...donna.cast, day: [['diner', 0]] };
          const start = [Math.round(pk.x), Math.round(pk.z)]; let drove = false, maxV = 0; for (let i = 0; i < 4500; i++) { g.update(1/30); if (donna.drive) drove = true; maxV = Math.max(maxV, pk.v); if (drove && !donna.drive) break; }
          out.donna = { drove, maxV: +maxV.toFixed(1), start, end: [Math.round(pk.x), Math.round(pk.z)], visibleAfter: donna.h.group.visible, driverCleared: !pk.driver, near: Math.round(Math.hypot(donna.x - W.places.diner.doorOut[0], donna.z - W.places.diner.doorOut[1])) };
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
