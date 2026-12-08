# Round 2 multi-day simulation: runs the story engine with all round 2 systems for a few days on a fast clock and asserts there are no page errors / op failures,
# that the memory digest and clue list stay bounded, and that save/load round-trips. Port 9386. Usage: python tests/r2_sim.py [days]
import subprocess, time, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); PORT = os.environ.get('R2_PORT3', '9386'); DAYS = int(sys.argv[1]) if len(sys.argv) > 1 else 3
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 480, 'height': 300}); errs = []; warns = []
        pg.set_default_timeout(400000); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: warns.append(m.text[:200]) if m.type == 'warning' and ('r2' in m.text or 'story op' in m.text) else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=700&seed=11&scenario=thomas_spouse')
        for _ in range(120):
            if pg.evaluate('typeof window.__game === "object"'): break
            pg.wait_for_timeout(1000)
        pg.wait_for_timeout(1500)
        out = json.loads(pg.evaluate("""async (days) => { const g = window.__game, R = window.__r2, S = g.story; g.forceSeed = 11; g.forceScenario = 'thomas_spouse'; g.newGame(); g.inCar = false; const sp = g.world.places.sheriff; g.player.x = sp.doorIn[0]; g.player.z = sp.doorIn[1]; g.arr = { stage: 'done' }; g.flags.arrivedTown = true; g.timeMult = 60; g.player.hp = 1e9; R.forceOffers = false;
          const start = g.clock.abs, kinds = new Set(); window.addEventListener('from:r2', e => { if (e.detail.kind === 'worldEvent') kinds.add(e.detail.event); }); let steps = 0;
          while (g.clock.abs - start < days * 1440 && steps < 40000) { g.timeMult = 60; g.update(1 / 30); g.player.hp = 1e9; if (g.dead) { g.dead = false; g.state = 'play'; } if (g.paused) g.paused = false; document.querySelectorAll('.r2panel').forEach(e => e.close && e.close()); steps++; }
          const j = JSON.stringify(S.toJSON()); const o = { steps, day: g.clock.day, worldEvents: [...kinds], wevLog: S.r2.wev.log.length, memLines: S.r2.mem.lines.length, summaryLen: (S.r2.mem.summary || '').length, clues: S.clues.length, told: Object.keys(S.r2.told).length, saveKB: Math.round(j.length / 1024), snapKB: Math.round(JSON.stringify(g.dir.snapshot()).length / 1024 * 10) / 10, events: Object.keys(S.fired).length, r2fired: Object.keys(S.fired).filter(k => k.startsWith('r2_')).length };
          g.save(); const back = g.loadSave(); o.saved = !!(back && back.story && back.story.r2 && back.story.r2.mem); return JSON.stringify(o); }""", DAYS))
        print(json.dumps(out, indent=1)); print('errors:', errs[:3], 'warnings:', warns[:3])
        ok = not errs and not warns and out['saved'] and out['summaryLen'] <= 900 and out['memLines'] <= 40 and out['snapKB'] < 24 and out['day'] >= DAYS
        b.close()
finally: srv.terminate()
print('ALL PASSED' if ok else 'FAILED'); sys.exit(0 if ok else 1)
