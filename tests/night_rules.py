import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8831')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 900, 'height': 560}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8831/index.html?auto=1&at=town&t=1130'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x, n.z], until: 1e9 }; n.cast = { ...n.cast, armed: null }; n.x += 400; n.z += 400; n.wp = []; }); g.creatures = [];
          const sh = W.places.sheriff, inside = [sh.doorIn[0], sh.doorIn[1]];
          const reset = () => { g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; sh.door.target = 0; sh.door.open = 0; sh.talisman.taken = false; sh.talisman.hp = 100; g.player.x = inside[0]; g.player.z = inside[1]; g.player.hp = 100; g.dead = false; g.state = 'play'; g.carried = null; };
          const creatureAtDoor = () => { const sx = Math.sin(sh.a), sz = Math.cos(sh.a); g.spawnCreature(1, sh.doorOut[0] - sx * 1.6, sh.doorOut[1] - sz * 1.6); const c = g.creatures[0]; c.rnd = 1; c.speed = 1.5; return c; };
          // 1. closed door + talisman: they stay out
          reset(); let c = creatureAtDoor(); step(300); out.closedWithTalisman = !!W.placeAt(c.x, c.z);
          // 2. open door: they come in even with talisman
          reset(); c = creatureAtDoor(); sh.door.target = 1; step(300); out.openDoorEnters = !!W.placeAt(c.x, c.z);
          // 3. no talisman, closed door: they open it themselves and come in
          reset(); sh.talisman.taken = true; sh.talisman.hp = 0; c = creatureAtDoor(); step(60 * 30 / 4); out.noTalismanDoorOpened = sh.door.target === 1; step(300); out.noTalismanEnters = !!W.placeAt(c.x, c.z);
          // 4. creature claws a villager outside
          reset(); const v = g.npcs.find(n => n.id === 'jade'); v.x = 60; v.z = 60; v.hp = 100; g.spawnCreature(1, 60, 58.8); const cc = g.creatures[0]; step(200); out.villager = { hp: Math.round(v.hp), alive: v.alive };
          // 5. talk from inside through the door
          reset(); sh.door.target = 0; c = creatureAtDoor(); c.x = sh.doorOut[0]; c.z = sh.doorOut[1]; step(2); out.insideLabel = g.interact && g.interact.label;
          // 6. shout alerts creatures
          reset(); g.creatures.forEach(x => g.scene.remove(x.h.group)); g.creatures = []; g.spawnCreature(1, g.player.x + 40, g.player.z + 30); await g.shout('Anybody out there?'); out.alert = g.creatures[0].alertT > 0;
          // 7. favor: kill two villagers, creatures stop attacking you
          reset(); g.creatures = []; g.favor = 0; for (const id of ['sara', 'jade']) { const n = g.npcs.find(x => x.id === id); n.x = 5; n.z = 5; g.player.x = 5; g.player.z = 6; g.hitNpc(n, 999); } out.favor = g.favor; g.player.x = 100; g.player.z = 100; g.spawnCreature(1, 100, 98.8); const cp = g.creatures[0]; const hp = g.player.hp; step(120); out.pleased = { hp: [hp, Math.round(g.player.hp)], said: !!cp.said4 };
          // 8. creature already INSIDE with the door closed: it kills the people inside (player and villager)
          reset(); g.favor = 0; sh.door.target = 0; sh.door.open = 0; const vi = g.npcs.find(n => n.id === 'jade'); vi.x = inside[0] + 1; vi.z = inside[1]; vi.hp = 100; g.spawnCreature(1, inside[0] + 1.2, inside[1] + 0.6); const ci = g.creatures[0]; ci.rnd = 1; const hp0 = g.player.hp; step(240); out.dbg = { cx: ci.x, cz: ci.z, state: ci.state, ins: !!(W.placeAt(ci.x, ci.z)), px: g.player.x, pz: g.player.z, tgt: !!ci.tgt, lvl: g.player.level, hpAlive: g.creatures.length }; out.insideKills = { closed: sh.door.open < 0.2, playerHp: [hp0, Math.round(g.player.hp)], villagerHp: Math.round(vi.hp) };
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
