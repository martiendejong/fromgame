# The opening vehicle must be seen driving to town: it parks, turns round, leads the way and arrives at the sheriff's station with its people.
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8886')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8886/index.html?auto=1&scenario=boyd_kenny&seed=3'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""() => { const g = window.__game, out = { states: [] }; let last = ''; const sh = g.world.places.sheriff;
          for (let i = 0; i < 16000; i++) { g.update(1/30); const v = g.van; const st = v ? v.state : (g.arr && g.arr.stage); if (st !== last) { last = st; out.states.push([i, st, v ? [Math.round(v.x), Math.round(v.z)] : null]); } if (v && v.state === 'arrived') break; }
          const v = g.van; out.van = v && { state: v.state, x: Math.round(v.x), z: Math.round(v.z), s: Math.round(v.s) }; out.sheriffDoor = [Math.round(sh.doorOut[0]), Math.round(sh.doorOut[1])];
          out.people = g.story.peopleNpcs().map(n => ({ id: n.id, alive: n.alive, visible: n.h.group.visible, inVan: !!n.inVan, x: Math.round(n.x), z: Math.round(n.z) })); out.stage = g.arr.stage; out.followed = !!g.flags.followed_to_town; out.playerAt = [Math.round(g.car.x), Math.round(g.car.z)];
          return JSON.stringify(out); }"""))
        print(errs); b.close()
finally: srv.terminate()
