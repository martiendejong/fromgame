import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8863')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8863/index.html?auto=1&at=town&t=1130&scenario=empty_road&seed=2'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x + 500, n.z + 500], until: 1e9 }; n.x += 500; n.z += 500; n.cast = { ...n.cast, armed: null }; n.wp = []; }); g.flags.arrivedTown = true;
          const sh = W.places.sheriff, fp = sh.fp, w2 = (lx, lz) => [fp.cx + lx * fp.c + lz * fp.s, fp.cz - lx * fp.s + lz * fp.c]; const reset = () => { g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; sh.door.target = 0; sh.door.open = 0; sh.talisman.hp = 100; sh.talisman.taken = false; g.player.hp = 100; g.dead = false; g.state = 'play'; };
          // 1. player stands against a side wall, a creature presses against the outside of it
          reset(); let [px, pz] = w2(fp.hx - 0.7, 0); g.player.x = px; g.player.z = pz; let [cx, cz] = w2(fp.hx + 0.85, 0); g.spawnCreature(1, cx, cz); g.creatures[0].speed = 0; g.creatures[0].angered = false; step(30 * 8); out.sideWall = Math.round(g.player.hp);
          // 2. player at the closed front door, creature right outside it
          reset(); [px, pz] = w2(0, fp.hz - 0.7); g.player.x = px; g.player.z = pz; const sx = Math.sin(sh.a), sz = Math.cos(sh.a); g.spawnCreature(1, sh.doorOut[0] - sx * 1.5, sh.doorOut[1] - sz * 1.5); g.creatures[0].speed = 0; step(30 * 8); out.frontDoor = Math.round(g.player.hp);
          // 3. the door was left open
          reset(); sh.door.target = 1; step(30); g.spawnCreature(1, sh.doorOut[0] - sx * 1.5, sh.doorOut[1] - sz * 1.5); step(30 * 10); out.openDoor = Math.round(g.player.hp);
          return JSON.stringify(out); }"""))
        print(errs[:3]); b.close()
finally: srv.terminate()
