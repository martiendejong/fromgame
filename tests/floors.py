# walk up the stairs of the Colony House to the attic (no teleports), jump, fall back down, and make sure a long-distance exploration never teleports
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8870')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1000, 'height': 620}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8870/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=2'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x + 500, n.z + 500], until: 1e9 }; n.x += 500; n.z += 500; n.cast = { ...n.cast, armed: null }; n.wp = []; }); g.flags.arrivedTown = true; g.inCar = false;
          const col = W.places.colony, st = col.stairs, tw = (lx, lz) => { const fp = col.fp; return [col.at[0] + lx * fp.c + lz * fp.s, col.at[1] - lx * fp.s + lz * fp.c]; };
          // walk to a local point using only movement keys (W) and camera yaw, like a player
          const walkTo = (lx, lz, maxSteps = 600) => { const [tx, tz] = tw(lx, lz); let steps = 0; g.keys.KeyW = true; while (steps++ < maxSteps) { const dx = tx - g.player.x, dz = tz - g.player.z; if (Math.hypot(dx, dz) < 0.35) break; g.camYaw = Math.atan2(-dx, -dz); g.update(1/30); } g.keys.KeyW = false; return Math.hypot(tx - g.player.x, tz - g.player.z) < 0.7; };
          out.levels = col.levels; g.player.level = 0; const [sx, sz] = tw(st.sx0, st.sz1 + 1.4); g.player.x = sx; g.player.z = sz; g.player.y = W.heightAt(sx, sz); g.player.grounded = true; g.player.lx = sx; g.player.lz = sz; step(3); out.start = { y: +g.player.y.toFixed(2), level: g.player.level };
          // flight 1: from the bottom walk straight up (local -z)
          out.flight1 = walkTo(st.sx0, st.sz0 + 0.5); out.afterFlight1 = { y: +(g.player.y - col.group.position.y).toFixed(2), level: g.player.level };
          // step off onto the first floor, go round the stairwell and climb flight 2
          out.round = walkTo(st.sx0 + 1.5, st.sz0 + 0.8) && walkTo(st.sx0 + 1.5, st.sz1 + 0.9) && walkTo(st.sx0, st.sz1 + 0.9); out.floor1 = { y: +(g.player.y - col.group.position.y).toFixed(2), level: g.player.level };
          out.flight2 = walkTo(st.sx0, st.sz0 + 0.5); out.afterFlight2 = { y: +(g.player.y - col.group.position.y).toFixed(2), level: g.player.level, expectAttic: +(col.levelY(2)).toFixed(2) };
          out.trunk = (() => { const it = W.interactables.find(i => i.id === 'colony:trunk2'); g.player.x = it.x; g.player.z = it.z; g.player.y = col.group.position.y + col.levelY(2) + 0.11; g.player.grounded = true; g.player.lx = it.x; g.player.lz = it.z; step(3); return g.interact && g.interact.label; })();
          // walk back down the same way: flight 2 downwards, round the stairwell, flight 1 downwards
          out.d2 = walkTo(st.sx0 + 1.5, st.sz1 + 0.9) && walkTo(st.sx0 + 1.5, st.sz0 + 0.8) && walkTo(st.sx0, st.sz0 + 0.7) && walkTo(st.sx0, st.sz1 + 0.9); out.onFloor1 = { y: +(g.player.y - col.group.position.y).toFixed(2), level: g.player.level };
          out.d1 = walkTo(st.sx0 + 1.5, st.sz1 + 0.9) && walkTo(st.sx0 + 1.5, st.sz0 + 0.8) && walkTo(st.sx0, st.sz0 + 0.7) && walkTo(st.sx0, st.sz1 + 1.6); out.afterDown = { y: +(g.player.y - col.group.position.y).toFixed(2), level: g.player.level };
          // jump on flat ground
          g.player.x = 5; g.player.z = 40; g.player.y = W.heightAt(5, 40); g.player.grounded = true; g.player.lx = 5; g.player.lz = 40; step(3); const y0 = g.player.y; g.jump(); let peak = 0, air = 0; for (let i = 0; i < 80; i++) { g.update(1/30); peak = Math.max(peak, g.player.y - y0); if (!g.player.grounded) air++; } out.jump = { peak: +peak.toFixed(2), airFrames: air, landed: g.player.grounded && Math.abs(g.player.y - y0) < 0.05 };
          // fall from the attic window height: drop through the stairwell hole on level 2 lands on the stairs below, not through the floor
          const [hx, hz] = tw(st.sx0, (st.sz0 + st.sz1) / 2 + 0.3); g.player.x = hx; g.player.z = hz; g.player.y = col.group.position.y + col.levelY(2) + 0.2; g.player.grounded = false; g.player.vy = 0; g.player.lx = hx; g.player.lz = hz; step(120); out.fellTo = { y: +(g.player.y - col.group.position.y).toFixed(2), level: g.player.level, hp: Math.round(g.player.hp) };
          return JSON.stringify(out, null, 1); }"""))
        print(errs[:3]); b.close()
finally: srv.terminate()
