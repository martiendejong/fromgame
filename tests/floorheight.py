# people must stand ON the floor inside every building (not sink into it) and be able to climb the stairs without jumping
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8894')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8894/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}, step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false; g.npcs.forEach(n => { n.override = { pos: [n.x + 500, n.z + 500], until: 1e9 }; n.x += 500; n.z += 500; n.wp = []; });
          const bad = [], tw = (p, lx, lz) => [p.at[0] + lx * p.fp.c + lz * p.fp.s, p.at[1] - lx * p.fp.s + lz * p.fp.c];
          for (const id in W.places) { const p = W.places[id]; if (!p.size) continue; const [x, z] = tw(p, 0, p.size[1] / 2 - 2.5); g.player.x = x; g.player.z = z; g.player.y = W.heightAt(x, z); g.player.grounded = true; g.player.lx = x; g.player.lz = z; step(40);
            const floor = p.group.position.y + 0.09; if (Math.abs(g.player.y - floor) > 0.06) bad.push([id, +(g.player.y - floor).toFixed(2)]); }
          out.sunk = bad;
          // walk up the first flight in a house with stairs without jumping
          const h = W.places.house_a, st = h.stairs, [sx, sz] = tw(h, st.sx0, st.sz1 + 1.4); g.player.x = sx; g.player.z = sz; g.player.y = h.group.position.y + 0.09; g.player.grounded = true; g.player.lx = sx; g.player.lz = sz; step(5);
          const [tx, tz] = tw(h, st.sx0, st.sz0 + 0.5); g.keys.KeyW = true; for (let i = 0; i < 400; i++) { g.camYaw = Math.atan2(-(tx - g.player.x), -(tz - g.player.z)); g.update(1/30); if (Math.hypot(tx - g.player.x, tz - g.player.z) < 0.4) break; } g.keys.KeyW = false;
          out.climbed = +(g.player.y - h.group.position.y).toFixed(2); out.level = g.player.level;
          // villagers placed in a house stand on its floor
          const n = g.npcs.find(q => q.id === 'matthews' || q.id === 'tabitha'); const m = W.places.matthews, [mx, mz] = tw(m, 0, 2); n.x = mx; n.z = mz; n.override = null; n.gy = undefined; g.placeNpc(n); out.npcDy = +(n.h.group.position.y - (m.group.position.y + 0.09)).toFixed(2);
          return JSON.stringify(out); }"""))
        print(errs); b.close()
finally: srv.terminate()
