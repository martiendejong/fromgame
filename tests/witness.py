import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, PORT='8830')); time.sleep(1.2)   # no GM key: offline replies
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 900, 'height': 560}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8830/index.html?auto=1&at=town&t=1000'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""async () => { const g = window.__game, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          const T = id => g.npcs.find(n => n.id === id); const tab = T('tabitha'); tab.x = 40; tab.z = 25; const b = T('boyd'), k = T('kenny'); b.x = 36; b.z = 20; k.x = 38; k.z = 21; g.player.x = 37; g.player.z = 23;
          g.hitNpc(b, 500); g.hitNpc(k, 500); step(2);
          out.tabitha = { hostile: tab.hostile, afraid: tab.afraid, mood: tab.mood, saw: tab.saw };
          out.snapshotMood = g.dir.snapshot().npcs.find(n => n.id === 'tabitha');
          g.player.x = tab.x - 4; g.player.z = tab.z; const x0 = Math.hypot(tab.x - g.player.x, tab.z - g.player.z); g.interact = null; step(90); out.distance = [Math.round(x0), Math.round(Math.hypot(tab.x - g.player.x, tab.z - g.player.z))];
          g.talking = tab; await g.talk('Hi Tabitha, can you help me?'); out.reply = g.ui.dlg.querySelector('#dlgtxt').textContent; g.talking = null;
          const jade = T('jade'); out.jade = { hostile: jade.hostile, mood: jade.mood };
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
