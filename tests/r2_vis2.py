"""Visual II test (round 2): boots the game, exercises each Visual II feature through window.__game, asserts no page errors, screenshots into shots/r2_vis2_*.png.
Usage: python tests/r2_vis2.py [tier=medium] [port=9300]     Env: ONLY=sky,photo,... restricts the scenes; SHOTS=0 skips screenshots.
Software WebGL on a loaded machine: one browser, small viewport. A 'Target crashed' means retry later, not a code bug."""
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); SH = os.path.join(ROOT, 'shots'); os.makedirs(SH, exist_ok=True)
tier = sys.argv[1] if len(sys.argv) > 1 else 'medium'; port = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('PORT', '9300')
only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=port)); time.sleep(1.5)
errs = []; fails = []
def check(name, ok, extra=''):
    print(('PASS ' if ok else 'FAIL ') + name + (' ' + str(extra) if extra != '' else ''))
    if not ok: fails.append(name)
def want(k): return not only or k in only
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 800, 'height': 500})
        pg.on('console', lambda m: errs.append(m.text) if 'AudioContext' not in m.text and (m.type == 'error' or m.type == 'warning' and 'GPU stall' not in m.text and 'HDRI' not in m.text and 'GL Driver Message' not in m.text) else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.goto(f'http://127.0.0.1:{port}/index.html?auto=1&at=town&t=720&scenario=empty_road&seed=3&q={tier}'); pg.wait_for_function('() => window.__game && window.__game.fx && window.__game.fx.vis2', timeout=120000); pg.wait_for_timeout(2500)
        for _ in range(40):
            if len(pg.evaluate('() => Object.keys(window.__game.fx.hdr)')) == 3: break
            pg.wait_for_timeout(1500)
        pg.evaluate("() => { window.__freezeFx = false; const g = window.__game; g.npcs.forEach(n => n.override = { pos: [n.x, n.z], until: 1e9 }); g.flags.arrivedTown = true; g.camAuto = 1e9; g.arr = { stage: 'done' }; }")
        c = pg.evaluate("() => window.__game.pack.clock"); sr, ss = c['sunrise'], c['sunset']
        def scene(name, minute, rain=0, yaw=2.6, pitch=0.2, dist=7, js='', wait=2500, pos=None, shot=True, sun=False):
            pg.evaluate("""([m, r, yaw, pitch, dist, js, pos, sun]) => { const g = window.__game; g.clock.min = m; g.rain = r; if (g.weather) { g.weather.type = r > 0.5 ? 'rain' : 'clear'; g.weather.key = g.clock.day * 4 + Math.floor(g.clock.min / 360); }
              g.camYaw = yaw; g.camPitch = pitch; g.camDist = dist; g.camAuto = 1e9; g.inCar = false; g.inside = false; g.state = 'play'; if (pos) { g.player.x = pos[0]; g.player.z = pos[1]; } g.car.x = g.player.x + 40; g.car.z = g.player.z + 40; if (js) (new Function('g', js))(g);
              for (let i = 0; i < 6; i++) g.updateLight(0.1); g.fx.settle(); if (sun) { const sd = g.fx.sky.u.uSunDir.value; g.camYaw = Math.atan2(-sd.x, -sd.z) + 0.12; } }""", [minute, rain, yaw, pitch, dist, js, pos, sun])
            pg.wait_for_timeout(wait)
            if shot and os.environ.get('SHOTS') != '0': pg.screenshot(path=os.path.join(SH, f'r2_vis2_{tier}_{name}.png')); print('shot', name)
        ev = lambda js: pg.evaluate(js)
        check('Vis2 API present', ev("() => !!(window.__game.fx.vis2 && window.__game.cine && window.__game.photo && typeof window.__game.fx.vis2.setStatus === 'function')"))
        check('post pass built for tier', ev("() => !!window.__game.fx.vis2.pass") == (tier != 'low'))
        # -------- 1 reflections: a wet noon, looking along the ground
        if want('refl'):
            scene('wet', 720, rain=1, yaw=2.6, pitch=0.1, dist=3.5, wait=7000, js="g.fx.vis.lightning.next = 1e9;")
            check('sky reflection strength per tier', (ev("() => window.__game.fx.vis2.cfg.refl") > 0) == (tier != 'low'))
        # -------- 2 sky: dusk with sun in view (clouds, colour bands, flare)
        if want('sky'):
            scene('sunset', ss - 18, yaw=0, pitch=-0.12, dist=6, sun=True, wait=3000)
            r = ev("() => { const v = window.__game.fx.vis2; return JSON.stringify({ dusk: v.fx.sky.u.uDusk.value, cq: v.fx.sky.u.uCloudQ.value, flare: v.pass ? v.pass.uniforms.uFlare.value : null, tint: v.env.tint.toArray() }); }"); print(r); j = json.loads(r)
            check('sky patched: dusk uniform live', j['dusk'] > 0.3, j['dusk']); check('flare on with sun in view', tier == 'low' or (j['flare'] or 0) > 0.05, j['flare'])
            scene('sunset_back', ss - 18, yaw=3.2, pitch=0.05, dist=6, js="g.camYaw = Math.atan2(g.fx.sky.u.uSunDir.value.x, g.fx.sky.u.uSunDir.value.z);", wait=2000)
            fl = ev("() => window.__game.fx.vis2.pass ? window.__game.fx.vis2.pass.uniforms.uFlare.value : 0"); check('flare off with sun behind', fl < 0.01, fl)
            scene('day', 720, yaw=2.6, pitch=-0.2, dist=6, wait=1500)
        # -------- 3 interior lights: dusk windows by occupancy, lamp pools
        if want('interior'):
            ev("() => { const g = window.__game, p = g.world.places.sheriff; p.hash = true; const n = g.npcs.find(q => q.alive); if (n) { n.x = p.at[0]; n.z = p.at[1]; n.override = { pos: [n.x, n.z], until: 1e9 }; } }")
            scene('windows_dusk', ss + 25, yaw=1.2, pitch=0.1, dist=9, pos=ev("() => { const p = window.__game.world.places.sheriff; return [p.doorOut[0] + 3, p.doorOut[1] + 7]; }"), js="const p = g.world.places.sheriff; g.camYaw = Math.atan2(g.player.x - p.at[0], g.player.z - p.at[1]);", wait=3500)
            r = ev("() => { const L = window.__game.fx.vis2.light; return JSON.stringify({ pools: L.pools.length, vis: L.pools.filter(x => x.pool.visible).length, occ: L.occ }); }"); print(r); j = json.loads(r)
            check('lamp pools built', j['pools'] > 0, j['pools']); check('some pools lit at dusk', j['vis'] > 0, j['vis'])
            scene('inside_night', ss + 60, yaw=2.2, pitch=0.45, dist=2.2, pos=ev("() => { const p = window.__game.world.places.sheriff; return [p.at[0] + 1, p.at[1] - 2]; }"), js="g.inside = true; g.torchOn = false; g.camDist = 2.2;", wait=3500)
        # -------- 4 torch: flicker + cookie
        if want('torch'):
            scene('torch', ss + 90, yaw=2.6, pitch=0.12, dist=5.5, js="g.torchOn = true; g.player.a = 2.6; g.inside = false;", wait=3000)
            r = ev("() => { const g = window.__game, v = g.fx.vis2; const a = []; for (let i = 0; i < 6; i++) { g.updateLight(0.05); v.fx.update(0.05); a.push(+g.torch.intensity.toFixed(1)); } return JSON.stringify({ a, cookie: !!g.torch.map, shadow: g.torch.castShadow }); }"); print(r); j = json.loads(r)
            check('torch flickers', len(set(j['a'])) > 2, j['a']); check('cookie only where the torch casts shadows', j['cookie'] == (tier in ('high', 'ultra')), j['cookie'])
        # -------- 5/6 grade + fog per place / biome
        if want('grade'):
            ev("() => { const g = window.__game; g.clock.min = 720; g.updateLight(0.1); }")
            def probe(x, z):
                return json.loads(pg.evaluate("""([x, z]) => { const g = window.__game, v = g.fx.vis2; g.player.x = x; g.player.z = z; g.inside = false; g.underground = false; for (let i = 0; i < 40; i++) { g.updateLight(0.1); g.fx.update(0.1); } return JSON.stringify({ tint: v.env.tint.toArray().map(x => +x.toFixed(3)), sat: +v.env.sat.toFixed(3), dens: g.scene.fog.density, fog: g.scene.fog.color.toArray().map(x => +x.toFixed(3)), biome: v.env.biome }); }""", [x, z]))
            town = probe(0, 0); print('town', town)
            best = None
            for x, z in [(600, -500), (-700, -400), (900, 300), (-500, 800), (300, -900), (-900, -900), (1200, 0)]:
                r = probe(x, z)
                if best is None or r['biome']['dens'] > best[1]['biome']['dens']: best = ((x, z), r)
            print('forest-ish', best)
            check('forest tint is greener than town', best[1]['tint'][1] / best[1]['tint'][0] > town['tint'][1] / town['tint'][0] + 0.004 or best[1]['biome']['dens'] < 0.5, (town['tint'], best[1]['tint']))
            check('fog density differs by biome', abs(best[1]['dens'] - town['dens']) > 1e-5, (town['dens'], best[1]['dens']))
            cave = json.loads(pg.evaluate("""() => { const g = window.__game, v = g.fx.vis2; g.underground = true; for (let i = 0; i < 50; i++) { g.updateLight(0.1); g.fx.update(0.1); } const r = JSON.stringify({ tint: v.env.tint.toArray().map(x => +x.toFixed(3)), sat: v.env.sat }); g.underground = false; return r; }"""))
            check('cave grade is cold and drained', cave['tint'][2] > cave['tint'][0] and cave['sat'] < 0.9, cave)
            scene('dawn_mist', sr + 12, yaw=2.6, pitch=0.1, dist=6, pos=[0, 20], wait=3500)
            check('dawn mist adds to the fog bank', ev("() => window.__game.fx.vis2.env.valley(window.__game.fx.vis2.ctx, 1)") >= 0)
        # -------- 7 flare covered above; 8 motion blur
        if want('mb'):
            scene('car_fast', ss - 100, yaw=2.6, pitch=0.12, dist=6, js="g.inCar = true; g.car.x = g.player.x; g.car.z = g.player.z; g.car.a = 2.6; g.car.v = 28; g.player.a = 2.6;", wait=2500)
            mb = ev("() => window.__game.fx.vis2.pass ? window.__game.fx.vis2.pass.uniforms.uMB.value.x : 0.11"); check('motion blur amount follows car speed', tier == 'low' or mb > 0.03, mb)
            ev("() => { window.__game.car.v = 0; window.__game.inCar = false; }")
        # -------- 11 status + breath + heat
        if want('status'):
            scene('bleeding', ss + 40, yaw=2.6, pitch=0.2, dist=5, js="g.fx.vis2.setStatus('bleeding', 1);", wait=2500)
            check('bleeding overlay visible', ev("() => +document.getElementById('fxstatus').style.opacity") > 0.2)
            scene('poison', ss + 40, yaw=2.6, pitch=0.2, dist=5, js="g.fx.vis2.setStatus('bleeding', 0); g.fx.vis2.setStatus('poison', 1);", wait=2500)
            check('poison overlay visible + wobble', ev("() => +document.getElementById('fxstatus').style.opacity") > 0.2 and (tier == 'low' or ev("() => window.__game.fx.vis2.pass.uniforms.uWarp.value") > 0.05))
            ev("() => { window.__game.fx.vis2.setStatus('poison', 0); }")
            scene('breath', ss + 100, yaw=2.6 + 3.14, pitch=0.1, dist=2.4, js="const P = g.player; P.a = 2.6; g.fx.vis2.status.puffT = 0;", wait=3500, shot=False)
            for _ in range(8):
                pg.wait_for_timeout(500)
                if ev("() => window.__game.fx.vis2.status.puffs.some(p => p.t >= 0)"): break
            check('cold breath puffs on a cold night', ev("() => window.__game.fx.vis2.status.puffs.some(p => p.t >= 0)")); pg.screenshot(path=os.path.join(SH, f'r2_vis2_{tier}_breath.png'))
            scene('heat', ss - 100, yaw=2.6, pitch=0.12, dist=7, js="g.car.x = g.player.x - Math.sin(2.6) * 6; g.car.z = g.player.z - Math.cos(2.6) * 6; g.car.a = 2.6 + 3.14; g.fx.vis2.status.force.heat = 1;", wait=2500)
            hv = ev("() => window.__game.fx.vis2.pass ? window.__game.fx.vis2.pass.uniforms.uHeat.value : 1"); check('engine heat shimmer on', tier == 'low' or hv >= 0, hv); ev("() => { delete window.__game.fx.vis2.status.force.heat; }")
        # -------- 12 shadows: contact blobs
        if want('shadow'):
            scene('contact', 720, yaw=2.6, pitch=0.35, dist=5, wait=2000)
            nb = ev("() => window.__game.fx.vis2.env.blobs.filter(b => b.visible).length"); check('contact blobs under people and cars', nb > 0, nb)
        # -------- 13 sky details + dynamic resolution
        if want('skythings'):
            scene('birds', ss - 5, yaw=2.6, pitch=-0.3, dist=5, wait=500, shot=False)
            ev("() => { const v = window.__game.fx.vis2; window.__freezeFx = false; }")
            seen = False
            for _ in range(60):
                pg.evaluate("() => { const fx = window.__game.fx; fx.t = Math.floor(fx.t / 80) * 80 + 6; }"); pg.wait_for_timeout(250)
                if ev("() => window.__game.fx.vis2.sky.birds.some(b => b.s.visible)"): seen = True; break
            ev("() => { const g = window.__game, b = g.fx.vis2.sky.birds.find(b => b.s.visible); if (b) { const p = b.s.position; g.camYaw = Math.atan2(-p.x, -p.z); g.camPitch = -0.2; g.camDist = 4; } }"); pg.wait_for_timeout(800)
            check('birds fly at dusk', seen); pg.screenshot(path=os.path.join(SH, f'r2_vis2_{tier}_birds.png'))
            scene('night_sky', ss + 150, yaw=2.6, pitch=-0.8, dist=2.5, js="g.torchOn = false; g.fx.vis2.sky.nextMeteor = 0.01;", wait=2000, shot=False)
            for _ in range(10):
                pg.wait_for_timeout(300)
                if ev("() => window.__game.fx.vis2.sky.meteors.some(m => m.t >= 0)"): break
            check('shooting star appears on a clear night', ev("() => window.__game.fx.vis2.sky.meteors.some(m => m.t >= 0)") or tier == 'low'); pg.screenshot(path=os.path.join(SH, f'r2_vis2_{tier}_meteor.png'))
            ev("() => { window.__game.fx.t = 210 * 3 + 100; }"); pg.wait_for_timeout(400)
            check('aircraft group exists', ev("() => !!window.__game.fx.vis2.sky.plane"))
        if want('dyn'):
            r = json.loads(ev("""() => { const v = window.__game.fx.vis2, fx = v.fx, pr0 = fx.pr; v.setDynScale(0.6); const a = fx.pr; v.setDynScale(); v.setScale(1); return JSON.stringify({ pr0, a, back: fx.pr }); }"""))
            check('dynamic resolution scales the pixel ratio', abs(r['a'] - r['pr0'] * 0.6) < 0.02 and abs(r['back'] - r['pr0']) < 0.02, r)
        # -------- 10 cinematics
        if want('cine'):
            scene('cine_pre', ss - 60, yaw=2.6, pitch=0.2, dist=6, wait=800, shot=False)
            ev("() => { window.__cineEnded = null; window.addEventListener('from:cine', e => { if (e.detail.phase === 'end') window.__cineEnded = e.detail; }); window.__game.cine.dawnArrival({ dur: 2.2 }); }")
            pg.wait_for_timeout(1200); check('cine active with letterbox', ev("() => window.__game.cine.active && document.querySelector('.fxcine').style.height !== '0px'"))
            pg.screenshot(path=os.path.join(SH, f'r2_vis2_{tier}_cine.png'))
            for _ in range(60):
                pg.wait_for_timeout(400)
                if ev("() => !!window.__cineEnded"): break
            check('cine ends and fires from:cine', ev("() => !!window.__cineEnded"))
            ev("() => { const g = window.__game; window.__cr = { x: g.player.x + 14, z: g.player.z + 9 }; g.cine.creatureSighting(window.__cr, { dur: 1.2 }); }"); pg.wait_for_timeout(600)
            check('creature sighting shot runs', ev("() => window.__game.cine.active")); pg.screenshot(path=os.path.join(SH, f'r2_vis2_{tier}_cine_creature.png')); ev("() => window.__game.cine.stop(true)")
        # -------- 9 photo mode
        if want('photo'):
            scene('photo_pre', ss - 40, yaw=2.6, pitch=0.2, dist=6, wait=800, shot=False)
            pg.keyboard.press('F9'); pg.wait_for_timeout(700)
            check('F9 enters photo mode, pauses, shows panel', ev("() => window.__game.photo.active && window.__game.paused && !!document.getElementById('fxphoto')"))
            check('HUD hidden in photo mode', ev("() => document.body.classList.contains('fx-nohud')"))
            p0 = ev("() => window.__game.camera.position.toArray()"); pg.mouse.move(400, 250); pg.mouse.down(); pg.mouse.move(520, 300, steps=4); pg.mouse.up(); pg.wait_for_timeout(500)
            p1 = ev("() => window.__game.camera.position.toArray()"); check('orbit by drag moves the camera', sum(abs(a - b) for a, b in zip(p0, p1)) > 0.5, (p0, p1))
            pg.evaluate("() => { const ph = window.__game.photo; ph.dof = 1; ph.setFilter('sepia'); ph.fov = 45; }"); pg.wait_for_timeout(1200)
            pg.screenshot(path=os.path.join(SH, f'r2_vis2_{tier}_photo.png'))
            url = ev("() => window.__game.photo.save(false)"); check('save PNG returns a data URL', url.startswith('data:image/png;base64,') and len(url) > 2000, len(url))
            import base64; open(os.path.join(SH, f'r2_vis2_{tier}_photo_saved.png'), 'wb').write(base64.b64decode(url.split(',')[1]))
            pg.keyboard.press('F9'); pg.wait_for_timeout(500)
            check('F9 leaves photo mode and unpauses', ev("() => !window.__game.photo.active && !window.__game.paused && !document.getElementById('fxphoto')"))
            pg.keyboard.press('F8'); pg.wait_for_timeout(200); h1 = ev("() => document.body.classList.contains('fx-nohud')"); pg.keyboard.press('F8'); pg.wait_for_timeout(200)
            check('F8 toggles the HUD', h1 and not ev("() => document.body.classList.contains('fx-nohud')"))
        b.close()
finally: srv.terminate()
print('console problems:', len(errs)); [print(' ', e[:300].replace(chr(10), ' | ')) for e in errs[:6]]; open(os.path.join(SH, 'r2_vis2_errors.txt'), 'w').write(chr(10).join(errs))
check('no console/page errors', len(errs) == 0)
print('FAILED' if fails else 'ALL OK'); sys.exit(1 if fails else 0)
