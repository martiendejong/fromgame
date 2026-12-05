# every building must be enterable: walk from the porch through the door to the middle of the room, with the door open
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8841')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 700, 'height': 420})
        pg.goto('http://127.0.0.1:8841/index.html?auto=1&at=town'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; for (const id in W.places) { const p = W.places[id]; if (!p.size) continue; p.door.target = 1; p.door.open = 1; p.door.obb.off = true;
            const path = [p.doorOut, p.doorIn, [p.at[0], p.at[1]]]; let x = p.doorOut[0] + (p.doorOut[0] - p.doorIn[0]) * 0.5, z = p.doorOut[1] + (p.doorOut[1] - p.doorIn[1]) * 0.5, ok = true;
            for (const [tx, tz] of path) { for (let i = 0; i < 400; i++) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz); if (d < 0.5) break; const r = W.collide(x + dx / d * 0.1, z + dz / d * 0.1, 0.38); x = r[0]; z = r[1]; } if (Math.hypot(tx - x, tz - z) > 1.2) ok = false; }
            out[id] = ok && p.inside(x, z); } return JSON.stringify(out); }"""))
        b.close()
finally: srv.terminate()
