# Story engine test: scenario variety across seeds, deterministic per seed, generated people, nightly shelter plans differ, events fire and
# set flags, early choices change what follows, and a multi-day simulation runs without errors.
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8840')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8840/index.html?auto=1&at=town&t=1000'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""async () => { const g = window.__game, S = g.story, out = {};
          // 1. variety + determinism
          const counts = {}, sig = {}; for (let seed = 1; seed <= 60; seed++) { S.startRun(seed); counts[S.scenario.id] = (counts[S.scenario.id] || 0) + 1; sig[seed] = S.scenario.id + ':' + S.people.map(p => p.entry.name).join('+'); }
          out.scenarios = counts; S.startRun(7); const a = S.scenario.id + ':' + S.people.map(p => p.entry.name).join('+'); S.startRun(7); out.deterministic = a === S.scenario.id + ':' + S.people.map(p => p.entry.name).join('+'); out.distinctOpenings = new Set(Object.values(sig)).size;
          // 2. a multi-day run with a fast clock; the player sleeps safely in the sheriff station
          const run = (seed, scenario, days, hook) => { g.forceSeed = seed; g.forceScenario = scenario; g.newGame(); g.inCar = false; g.npcs.forEach(n => { n.trust = n.trust || 0; }); const sp = g.world.places.sheriff; g.player.x = sp.doorIn[0]; g.player.z = sp.doorIn[1]; g.arr = { stage: 'done' }; g.flags.arrivedTown = true; g.timeMult = 60; g.player.hp = 1e9;
            const start = g.clock.abs; let steps = 0; while (g.clock.abs - start < days * 1440 && steps < 60000) { g.timeMult = 60; g.update(1/30); g.player.hp = 1e9; if (g.dead) { g.dead = false; g.state = 'play'; } steps++; if (hook) hook(steps); } return steps; };
          const fired = []; const orig = S.fire.bind(S); S.fire = (e, sl) => { fired.push(e.id); orig(e, sl); };
          run(11, 'thomas_spouse', 5); out.run1 = { events: fired.slice(), day: g.clock.day, shelterDays: Object.keys(S.shelter).length, alive: g.npcs.filter(n => n.alive).length, people: g.npcs.length };
          const plans = Object.values(S.shelter).map(p => JSON.stringify(p)); out.nightlyPlansDistinct = new Set(plans).size + ' of ' + plans.length;
          // 3. same seed, different early choice: leave the road people behind vs. take them
          fired.length = 0; run(21, 'thomas_alone', 4, st => { if (st === 5) { g.story.follow = false; g.arr = { stage: 'people', ox: 0, oz: -1000 }; g.story.people.forEach(p => { const n = g.npcs.find(x => x.id === p.entry.id) || g.makeNpc(p.entry, 0, -1100); n.inScenario = true; }); g.flags.arrivedTown = true; } });
          out.leftBehind = { flags: Object.keys(g.flags).filter(k => /stray|stragg|crate|stayed|dead/.test(k)), events: fired.filter(e => /strag|crate/.test(e)) };
          fired.length = 0; run(21, 'thomas_alone', 4, st => { if (st === 5) { g.story.follow = true; g.arr = { stage: 'people', ox: 0, oz: -1000 }; g.story.people.forEach(p => { const n = g.npcs.find(x => x.id === p.entry.id) || g.makeNpc(p.entry, 0, -1100); n.inScenario = true; }); g.flags.arrivedTown = true; } });
          out.tookThem = { flags: Object.keys(g.flags).filter(k => /strag|crate|followed|stayed/.test(k)), events: fired.filter(e => /strag|crate/.test(e)) };
          // 4. GM library additions are validated
          const before = S.library.length; S.addEvents([{ id: 'x1', phase: 'night', fx: [{ op: 'narrate', text: 'ok' }, { op: 'drop_database', x: 1 }], req: { minDay: 2, evil: 1 } }, { id: 'bad', phase: 'nope', fx: [] }]); out.libraryAdded = S.library.length - before; out.libraryEvent = JSON.stringify(S.library[S.library.length - 1]);
          out.persist = (() => { const j = JSON.stringify(S.toJSON()); const s2 = JSON.parse(j); return s2.seed === S.seed && Array.isArray(s2.library) && j.length; })();
          return JSON.stringify(out, null, 1); }"""))
        print(errs[:5]); b.close()
finally: srv.terminate()
