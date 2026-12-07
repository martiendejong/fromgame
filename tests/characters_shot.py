# People test: (1) lineup of animated people (idle/walk/run/talk/hammer/sit/pour) rendered in isolation + a walk-cycle strip,
# (2) numeric foot-slide check (stance foot speed vs the speed the game asks for), (3) the people inside the Paris street.
# Look at shots/people_*.png.
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
PORT = os.environ.get('SHOT_PORT', '8832')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
def wait(pg, js, n=60):
    for _ in range(n):
        if pg.evaluate(js): return True
        pg.wait_for_timeout(1000)
    return False
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1400, 'height': 560})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.route('**/lineup_test.html', lambda r: r.fulfill(path=os.path.join(ROOT, 'tests', 'lineup.html'), content_type='text/html'))   # the server only serves the game's own folders
        pg.goto(f'http://127.0.0.1:{PORT}/lineup_test.html'); assert wait(pg, "() => window.ready === true"), 'lineup did not load: %s' % errs[:3]; pg.wait_for_timeout(2000)
        pg.screenshot(path=os.path.join(ROOT, 'shots', 'people_lineup.png'))
        # walk-cycle strip: one walker, six frames 0.2 s apart (head height steady, feet alternate)
        pg.evaluate("() => { window.people.forEach((p, i) => { p.group.visible = i === 1; }); window.cam.position.set(window.people[1].x0, 1.0, -4.2); window.cam.lookAt(window.people[1].x0, 0.95, 0); window.cam.fov = 40; window.cam.updateProjectionMatrix(); }")
        for i in range(6):
            pg.wait_for_timeout(220); pg.screenshot(path=os.path.join(ROOT, 'shots', f'people_walk_{i}.png'), clip={'x': 500, 'y': 80, 'width': 400, 'height': 420})
        # foot slide: median stance-foot speed against the requested speed, walking and running
        res = pg.evaluate("""async () => { const out = {}; const T = THREE; window.P.fixedDt = 1 / 60; const run = async (idx, sp) => { const TH = 0.015; const p = window.people[idx]; p.mode = sp > 3 ? 'run' : sp ? 'walk' : 'idle'; const fl = p.bones.foot_l, fr = p.bones.foot_r, pel = p.bones.pelvis; const rec = [[], []]; let last = performance.now();
            for (let i = 0; i < 200; i++) { await new Promise(r => requestAnimationFrame(r)); const dt = 1 / 60; const base = pel.getWorldPosition(new T.Vector3()); [fl, fr].forEach((f, k) => { const w = f.getWorldPosition(new T.Vector3()); rec[k].push({ dt, z: w.z, y: w.y }); }); }
            const v = []; for (const r of rec) { const ymin = Math.min(...r.map(q => q.y)); for (let i = 1; i < r.length; i++) if (r[i].y < ymin + TH && r[i - 1].y < ymin + TH) { const q = (r[i].z - r[i - 1].z) / r[i].dt; if (q > 0) v.push(q); }; } v.sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : -1; };
          out.walk = await run(1, 1.35); out.run = await run(3, 4.2); window.P.fixedDt = 0; out.walk_asked = 1.35; out.run_asked = 4.2; return out; }""")
        print('foot speed (stance foot m/s vs asked):', json.dumps(res))
        b.close()
        # the people in the street
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&scenario=letter_for_marcel&seed=3'); pg.wait_for_timeout(6000)
        info = pg.evaluate("""() => { const g = window.__game; const near = g.npcs.filter(n => n.alive).map(n => ({ id: n.id, people: !!n.h.people, x: Math.round(n.x), z: Math.round(n.z), st: n.h.state })); return JSON.stringify({ n: near.length, people: near.filter(n => n.people).length, sample: near.slice(0, 6) }); }""")
        print('npcs:', info)
        for name, spec in [('people_street_talk', 'talk'), ('people_street_work', 'work'), ('people_street_walk', 'walk')]:
            pg.evaluate("""(mode) => { const g = window.__game; const n = g.npcs.find(n => n.id === 'charpentier') || g.npcs[0]; g.clock.min = 600; g.lastMinute = 600; n.x = 3.2; n.z = 36; n.wp = []; g.player.x = 3.2; g.player.z = 42; g.player.a = 0; g.camYaw = 0; g.camPitch = 0.12; g.camDist = 4.2; g.flags.arrivedTown = true;
               if (mode === 'talk') { g.talking = n; } else { g.talking = null; } if (mode === 'work') { n.job = { type: 'fix', x: n.x, z: n.z, ref: { integrity: 50, name: { en: 'x' } } }; } else n.job = null; if (mode === 'walk') n.override = { pos: [3.2, 20], until: g.clock.abs + 50 }; }""", spec)
            pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(ROOT, 'shots', name + '.png')); print('shot', name)
        print('stats', pg.evaluate("() => JSON.stringify(window.__people_stats || null)"))
        print('errors:', errs[:8]); b.close()
finally: srv.terminate()
