# the series events: every new event fires without errors, variants differ between plays, the apparitions behave, and the player can sleepwalk
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8905')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
        pg.goto('http://127.0.0.1:8905/index.html?auto=1&at=town&t=1200&scenario=empty_road&seed=5'); pg.wait_for_timeout(3500)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, S = g.story, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false;
          const { SERIES } = await import('/worlds/from/events_series.js'); out.events = SERIES.length; out.cast = g.npcs.map(n => n.id).join(',');
          g.clock.day = 6; g.tension = 0.6; Object.assign(g.flags, { yellow_seen: 1, boy_seen: 1, saw_valley: true, radio_heard: true, looped: true, hunger: true, death_recent: true, burned_creature: true, built_greenhouse: true });
          const fired = {}, variants = {}; let failed = [];
          for (const e of SERIES) { for (let k = 0; k < 4; k++) { delete S.fired[e.id]; delete S.lastFired[e.id]; try { const slots = S.fillSlots(e.slots) || {}; S.fire(e, slots); fired[e.id] = (fired[e.id] || 0) + 1; } catch (er) { failed.push(e.id + ': ' + String(er).slice(0, 80)); } } }
          out.failed = failed; out.firedCount = Object.keys(fired).length; const vv = {}; for (const n of S.recent) if (n.kind === 'variant') { const [id, i] = n.text.split('#'); (vv[id] = vv[id] || new Set()).add(i); } out.variantsSeen = Object.fromEntries(Object.entries(vv).map(([k, v]) => [k, v.size]));
          // no immediate repeat of a variant
          const ev = SERIES.find(e => e.id === 'radio_voice'); const seq = []; for (let k = 0; k < 8; k++) { delete S.fired[ev.id]; S.fire(ev, {}); seq.push(S.lastVariant['radio_voice']); } out.repeatFree = seq.every((v, i) => i === 0 || v !== seq[i - 1]); out.seq = seq.join('');
          // apparitions
          g.extra.forEach(e => g.scene.remove(e.h.group)); g.extra = []; const modes = new Set(); for (let k = 0; k < 14; k++) { g.apparition('boy'); modes.add('boy:' + g.extra.find(e => e.id === 'boy').mode); g.apparitionYellow(null, ['road', 'door', 'follow', 'edge', 'colony'][k % 5]); modes.add('y:' + g.extra.find(e => e.id === 'yellowman').mode); } out.modes = [...modes].sort();
          const boy = g.extra.find(e => e.id === 'boy'); boy.mode = 'lead'; boy.leadTo = [g.player.x + 30, g.player.z]; boy.leadName = 'the test'; boy.x = g.player.x + 10; boy.z = g.player.z; const x0 = boy.x; step(90); out.boyMoved = Math.round(boy.x - x0);
          // sleepwalking
          g.clock.min = 60; g.lastMinute = 60; const sh = W.places.sheriff; g.player.x = sh.doorIn[0]; g.player.z = sh.doorIn[1]; g.sleeping = true; g.timeMult = 30; const p0 = [Math.round(g.player.x), Math.round(g.player.z)]; g.playerSleepwalk(); out.walked = Math.hypot(g.player.x - p0[0], g.player.z - p0[1]) > 30; out.awake = !g.sleeping; out.doorOpen = sh.door.target === 1; out.flag = g.flags.sleepwalked_player;
          return JSON.stringify(out, null, 1); }"""))
        print(errs[:4]); b.close()
finally: srv.terminate()
