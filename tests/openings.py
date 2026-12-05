import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8861')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8861/index.html?auto=1&at=town&t=700'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""async () => { const g = window.__game, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          const ids = ['thomas_alone','boyd_patrol','boyd_kenny','kenny_alone','boyd_finds_thomas','jade_tabitha','victor_tree','donna_crew','townsfolk_truck','local_and_visitor','visitor_family','two_strangers','hitchhiker','convoy','thomas_child','thomas_spouse','empty_road'];
          out.openings = {};
          for (const id of ids) { g.forceScenario = id; g.forceSeed = 9; g.newGame(); g.arr.t = 1000; step(10); if (g.van) { g.van.state = 'parked'; g.van.x = g.van.g.position.x; g.van.z = g.van.g.position.z; } if (g.arr.stage !== 'people' && g.story.scenario.people.length) { g.arr.t = 1000; step(60); if (g.van) { g.van.state = 'parked'; g.van.x = g.van.g.position.x; g.van.z = g.van.g.position.z; g.spawnScenarioPeople(g.van); g.arr.stage = 'people'; } }
            const spawned = g.story.peopleNpcs().map(n => n.name + (n.cast.veteran ? '*' : '')); const dupBoyd = g.npcs.filter(n => n.id === 'boyd').length; g.resolveArrival(); out.openings[id] = { people: spawned.join(', '), dupBoyd, followed: !!g.flags.followed_to_town, locals: g.story.locals.length, npcs: g.npcs.length }; }
          // locals live in town from the start
          g.forceScenario = 'thomas_alone'; g.forceSeed = 12; g.newGame(); out.localsInTown = g.npcs.filter(n => n.cast.spawn === 'local').map(n => n.name + ' (' + n.cast.role + ')');
          // veterans do not shoot at creatures: Boyd inside with a creature at the door
          const sh = g.world.places.sheriff, sx = Math.sin(sh.a), sz = Math.cos(sh.a); g.clock.min = 1130; g.lastMinute = -1; g.creatures = []; g.spawnCreature(1, sh.doorOut[0] - sx * 1.5, sh.doorOut[1] - sz * 1.5); const boyd = g.npcs.find(n => n.id === 'boyd'); boyd.x = sh.at[0]; boyd.z = sh.at[1]; boyd.override = { pos: [boyd.x, boyd.z], until: 1e9 }; let shots = 0; const f = g.fire.bind(g); g.fire = (...a) => { shots++; f(...a); }; step(30 * 20); out.boydShotsAtCreature = shots;
          // map knowledge + tracks + nav
          const C = 60; out.colonyKnown = g.discovered.has(Math.floor(150 / C) * 100003 + Math.floor(-135 / C)); out.tracks = g.world.streets.map(s => s.id).filter(id => ['colony', 'lighthouse', 'radio', 'bottles'].includes(id)); g.navTarget = 'colony'; g.updateHud(1); out.compass = g.ui.hud.querySelector('#compass').textContent;
          return JSON.stringify(out, null, 1); }"""))
        print(errs[:3]); b.close()
finally: srv.terminate()
