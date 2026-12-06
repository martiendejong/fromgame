# the lighthouse can be entered and climbed, the telescope reveals the valley, and every cave entrance leads down and back up
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8904')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        pg.goto('http://127.0.0.1:8904/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false;
          const lh = W.places.lighthouse; out.levels = lh.levels; out.hasPlan = !!lh.plan; const tw = (lx, lz) => [lh.at[0] + lx * lh.fp.c + lz * lh.fp.s, lh.at[1] - lx * lh.fp.s + lz * lh.fp.c];
          const top = lh.levels.length - 1, [tx, tz] = tw(1.0, 1.1); g.player.x = tx; g.player.z = tz; g.player.y = lh.group.position.y + lh.levelY(top) + 0.11; g.player.grounded = true; g.player.lx = tx; g.player.lz = tz; step(4); out.level = g.player.level;
          out.label = g.interact && g.interact.label; const known0 = g.discovered.size; g.pressF(); out.revealed = g.discovered.size > known0; out.flag = !!g.flags.saw_valley;
          // entrances
          out.entrances = Object.keys(W.tunnels.entrances); const res = {};
          for (const id of out.entrances) { g.underground = false; const e = W.tunnels.entrances[id]; g.player.x = e.surface[0]; g.player.z = e.surface[1]; g.player.y = W.heightAt(e.surface[0], e.surface[1]); g.enterTunnels(id, true); step(3); const inside = g.player.x > 39000; g.leaveTunnels(id, true); step(3); res[id] = { in: inside, back: g.player.x < 39000 && Math.hypot(g.player.x - e.surface[0], g.player.z - e.surface[1]) < 12 }; }
          out.trips = res; return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
