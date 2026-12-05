import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8844')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 620}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8844/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, T = W.tunnels, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x, n.z], until: 1e9 }; });
          // surface: standing at the cave mouth offers the entrance
          const c = T.entrances.cave; g.player.x = c.surface[0]; g.player.z = c.surface[1]; g.inCar = false; step(3); out.label = g.interact && g.interact.label;
          g.enterTunnels('cave', true); step(2); out.underground = g.underground; out.room = g.tunnelRoom; out.where = g.dir.snapshot().player.where;
          // walls: walk east, then try to walk through the north wall
          g.keys.KeyW = false; const walk = (dx, dz, n) => { for (let i = 0; i < n; i++) { const r = W.collide(g.player.x + dx * 0.1, g.player.z + dz * 0.1, 0.38); g.player.x = r[0]; g.player.z = r[1]; } };
          const x0 = g.player.x; walk(1, 0, 400); out.walkedEastToNest = Math.round(g.player.x - x0); out.roomAfter = (T.roomAt(g.player.x, g.player.z) || {}).id; const z0 = g.player.z; walk(0, -1, 400); out.stoppedByWall = Math.abs(g.player.z - z0) < 25 && T.isFloor(g.player.x, g.player.z);
          // sleeping creatures in the nest by day
          out.sleepers = g.creatures.filter(c => c.sleeping).length; step(200); out.stillSleeping = g.creatures.filter(c => c.sleeping).length;
          // exploring rooms triggers cave events; teleport through rooms
          const seen = []; for (const id of ['nest', 'altar', 'cache', 'lake', 'bones', 'bunker', 'ruin', 'junction']) { const n = T.nodes[id]; g.player.x = n[0]; g.player.z = n[1]; step(2); seen.push(id + ':' + g.tunnelRoom); } out.rooms = seen; out.flags = Object.keys(g.flags).filter(k => /tunnel|saw_nest|learned|diary|compass|boy_in|clue_|cave_/.test(k));
          // interactions: crate, remains, bench, gate, look
          const find = id => W.interactables.find(i => i.id === id); const near = it => { g.player.x = it.x; g.player.z = it.z + 1.2; step(2); return g.interact && g.interact.label; };
          out.crate = near(find('ug:crate0')); const n0 = g.items.length; g.pressF(); out.crateItem = g.items.length - n0; out.bench = near(find('ug:bench')); g.pressF(); out.carried = !!g.carried;
          const gate = find('ug:gate'); out.gateLabel = near(gate); g.pressF(); step(60); out.gateOpen = +T.gate.open.toFixed(2); out.look = near(find('ug:lake')); out.remains = near(find('ug:remains1'));
          // noise wakes the nest, sunset: the rest leave through the exits and emerge on the surface
          const nest = T.nodes.nest; g.player.x = nest[0] - 12; g.player.z = nest[1]; step(2); g.shout('Anybody home?'); step(5); out.wokeByShout = g.creatures.filter(c => c.ug && !c.sleeping).length;
          g.leaveTunnels('cave', true); g.clock.min = 1086; g.lastMinute = -1; g.creatures = g.creatures.filter(c => !c.dead); g.spawnNest(); step(40 * 3); const before = g.creatures.filter(c => c.ug && c.leaveExit).length; step(900); out.leaving = before; out.emerged = g.creatures.filter(c => !c.ug && !c.sleeping && Math.hypot(c.x + 96, c.z + 138) < 60).length; out.totalCreatures = g.creatures.length;
          out.surface = !g.underground;
          return JSON.stringify(out, null, 1); }"""))
        pg.evaluate("() => { const g = window.__game, T = g.world.tunnels; g.clock.min = 700; g.lastMinute = 700; g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; g.spawnNest(); g.enterTunnels('cave', true); g.player.x += 10; g.camYaw = 1.2; }"); pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(OUT, 'cave1.png'))
        pg.evaluate("() => { const g = window.__game, T = g.world.tunnels, n = T.nodes.nest; g.player.x = n[0] - 14; g.player.z = n[1] + 1; g.player.a = -Math.PI / 2; g.camYaw = Math.PI / 2; g.camPitch = 0.3; }"); pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(OUT, 'cave2.png'))
        print(errs[:5]); b.close()
finally: srv.terminate()
