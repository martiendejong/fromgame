# The village is dormant while you are far away; coming back, the elapsed time is resolved and reported.
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8885')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8885/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false; step(5); out.awayAtStart = !!g.away; out.visibleNpcs = g.npcs.filter(n => n.h.group.visible).length;
          // short trip: stays awake
          g.player.x = 400; g.player.z = 200; step(3); out.awayAt450 = !!g.away;
          // long trip: the village falls asleep
          g.player.x = 0; g.player.z = 1500; g.player.y = W.heightAt(0, 1500); g.player.lx = 0; g.player.lz = 1500; step(3); out.awayFar = !!g.away; out.visibleNpcsFar = g.npcs.filter(n => n.h.group.visible).length; const before = g.npcs.map(n => [n.id, Math.round(n.x), Math.round(n.z)]);
          step(60); out.npcsFrozen = JSON.stringify(g.npcs.map(n => [n.id, Math.round(n.x), Math.round(n.z)])) === JSON.stringify(before);
          // three days pass (we were driving around, or lost)
          const tal0 = Object.values(W.talismans).map(t => Math.round(t.hp)).join(','); const days0 = g.clock.day; g.clock.abs += 3 * 1440; g.clock.day += 3; g.log = []; const logLen = g.ui.log.children.length;
          g.player.x = 0; g.player.z = 400; g.player.y = W.heightAt(0, 400); g.player.lx = 0; g.player.lz = 400; step(3);
          out.awayAfter = !!g.away; out.daysAway = g.clock.day - days0; out.report = Array.from(g.ui.log.children).slice(logLen).map(e => e.textContent).filter(t => /away|Word|faces|worn|Everybody/.test(t)).slice(0, 5);
          out.talismansBefore = tal0; out.talismansAfter = Object.values(W.talismans).map(t => Math.round(t.hp)).join(',');
          out.visibleNpcsBack = g.npcs.filter(n => n.h.group.visible).length; out.alive = g.npcs.filter(n => n.alive).length; out.npcsInPlace = g.npcs.filter(n => n.alive).every(n => Math.hypot(n.x, n.z - 30) < 300);
          out.fired = g.story.recent.slice(-6).map(e => e.kind + ':' + e.text.slice(0, 40));
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
