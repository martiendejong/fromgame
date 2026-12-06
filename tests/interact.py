import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8827')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 600}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8827/index.html?auto=1&at=town&t=1000'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x, n.z], until: 1e9 }; });
          const sh = W.places.sheriff; const standAt = (x, z) => { g.inCar = false; g.player.x = x; g.player.z = z; step(2); };
          // 1. door: closed door blocks, open lets the player through
          const outside = [sh.door.wx + (sh.doorOut[0] - sh.door.wx) * 0.55, sh.door.wz + (sh.doorOut[1] - sh.door.wz) * 0.55], inside = sh.doorIn; standAt(outside[0], outside[1]); out.doorLabel = g.interact && g.interact.label;
          let blocked = true; const dir = [inside[0]-outside[0], inside[1]-outside[1]], L = Math.hypot(...dir); g.keys.KeyW = false;
          const walk = () => { for (let i = 0; i < 90; i++) { const r = W.collide(g.player.x + dir[0]/L*0.12, g.player.z + dir[1]/L*0.12, 0.38); g.player.x = r[0]; g.player.z = r[1]; } return !!W.placeAt(g.player.x, g.player.z); };
          out.enteredClosed = walk(); standAt(outside[0], outside[1]); g.interact.kind === 'door' && g.pressF(); step(40); out.doorOpen = +sh.door.open.toFixed(2); out.enteredOpen = walk();
          // 2. talisman take / put back
          const t = sh.talisman; standAt(t.wx, t.wz); out.takeLabel = g.interact && g.interact.label; g.interact.kind === 'take' && g.pressF(); out.carried = !!g.carried; out.protectedAfterTake = !sh.barrier.off === false;
          g.placeTalisman(); out.placedBack = !g.carried && !t.taken && sh.barrier.off === false;
          g.pressF(); standAt(t.wx, t.wz); g.interact.kind === 'take' && g.pressF(); g.player.x += 12; g.placeTalisman(); out.wardCount = g.wards.length;
          // 3. creature talk
          g.clock.min = 1130; g.lastMinute = 1130; g.creatures = []; g.spawnCreature(1, g.player.x + 3, g.player.z); const c = g.creatures[0]; step(2); out.creatureLabel = g.interact && g.interact.label;
          g.openDialog(c); out.talkingCreature = g.talking === c; await g.talk('Who are you?'); out.creatureReply = g.ui.dlg.querySelector('#dlgtxt').textContent; const x0 = c.x; step(60); out.creatureFrozen = Math.abs(c.x - x0) < 0.01; g.closeDialog(); out.calm = c.calm;
          // 4. punch a creature (needs to be close, in front)
          g.creatures = []; g.spawnCreature(1, g.player.x, g.player.z - 1.2); g.player.a = 0; const c2 = g.creatures[0]; const hp0 = c2.hp; g.punch(); out.creatureHp = [hp0, c2.hp];
          // 5. punch Kenny: hostile, armed, shoots
          g.wards = []; g.clock.min = 1000; const k = g.npcs.find(n => n.id === 'kenny'); k.override = null; k.x = 0; k.z = 0; g.player.x = 0; g.player.z = 1.4; g.player.a = 0; g.punchCd = 0; g.hitNpc(k, 12); g.hitNpc(k, 12);
          out.kennyHostile = k.hostile; step(1); const hp1 = g.player.hp; step(200); out.playerHp = [hp1, g.player.hp]; out.dead = !!g.dead; out.boydHostile = g.npcs.find(n => n.id === 'boyd').hostile;
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
