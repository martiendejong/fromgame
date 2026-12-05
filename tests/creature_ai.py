import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8851')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8851/index.html?auto=1&at=town&t=1130&scenario=empty_road&seed=2'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x + 400, n.z + 400], until: 1e9 }; n.x += 400; n.z += 400; n.cast = { ...n.cast, armed: null }; n.wp = []; }); g.creatures = []; g.flags.arrivedTown = true; g.player.hp = 1e9;
          const sh = W.places.sheriff, rs = () => { g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; sh.door.target = 0; sh.door.open = 0; sh.talisman.taken = false; sh.talisman.hp = 100; g.dead = false; g.state = 'play'; g.player.hp = 1e9; };
          // 1. line of sight: a creature behind the station wall does not hunt the player inside; one in the open does
          rs(); g.player.x = sh.at[0]; g.player.z = sh.at[1]; step(2); g.spawnCreature(1, sh.at[0] + sh.size[0] / 2 + 6, sh.at[1]); let c = g.creatures[0]; c.rnd = 1; step(60); out.wallBlocksSight = c.state !== 'hunt';
          rs(); g.player.x = 60; g.player.z = 60; g.spawnCreature(1, 60, 80); c = g.creatures[0]; step(30); out.seesInOpen = c.state === 'hunt';
          // 2. memory: player vanishes behind a building, creature heads for the last known position
          g.player.x = 60; g.player.z = 60; step(20); const last = c.last && [Math.round(c.last[0]), Math.round(c.last[1])]; g.player.x = sh.at[0]; g.player.z = sh.at[1]; step(10); out.memory = { state: c.state, last: !!last };
          // 3. sneaking halves detection
          rs(); g.player.x = 100; g.player.z = 100; g.keys.KeyC = true; g.spawnCreature(1, 100, 100 + 60); c = g.creatures[0]; step(30); const sneak = c.state; g.keys.KeyC = false; step(30); out.sneak = [sneak, c.state];
          // 4. pack surround: several creatures approach from different sides
          rs(); g.player.x = 150; g.player.z = 150; g.spawnCreature(5, 150 + 40, 150 + 40); g.creatures.forEach((k, i) => { k.x = 190 + i; k.z = 190 + i; k.angleOff = i * 1.26; }); step(60); const angs = g.creatures.map(k => Math.atan2(k.z - 150, k.x - 150)); const spread = Math.max(...angs) - Math.min(...angs); out.packSpread = +spread.toFixed(2);
          // 5. lure: a creature at a house door mimics a missing villager, an occupant may open it
          rs(); const jade = g.npcs.find(n => n.id === 'jade'), kenny = g.npcs.find(n => n.id === 'kenny'); kenny.x = sh.at[0]; kenny.z = sh.at[1]; kenny.override = { pos: [kenny.x, kenny.z], until: 1e9 }; jade.x = 0; jade.z = 100; let lures = 0, opened = 0; const ok = g.knockAt.bind(g); g.knockAt = (...a) => { lures++; ok(...a); };
          for (let i = 0; i < 30; i++) { sh.door.target = 0; sh.door.open = 0; g.lure({ x: 0, z: 0 }, sh); if (sh.door.target) opened++; } out.lure = { lures, opened };
          // 6. talisman wears down with creatures at the door
          rs(); const sx = Math.sin(sh.a), sz = Math.cos(sh.a); g.spawnCreature(6, sh.doorOut[0] - sx * 1.4, sh.doorOut[1] - sz * 1.4); g.creatures.forEach(k => { k.speed = 0; k.think = 1e9; k.state = 'watch'; }); const hp0 = sh.talisman.hp; step(30 * 60); out.wear = [hp0, +sh.talisman.hp.toFixed(2)];
          // 7. dawn: creatures walk to the nearest cave exit and sleep in the nest instead of vanishing
          rs(); g.spawnCreature(3, -80, -120); g.clock.min = 7 * 60 + 5; g.lastMinute = -1; step(60 * 20); out.dawn = g.creatures.map(k => k.sleeping ? 'sleeping' : k.dead ? 'dead' : k.state);
          return JSON.stringify(out, null, 1); }"""))
        print(errs[:3]); b.close()
finally: srv.terminate()
