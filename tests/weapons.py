import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8829')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 900, 'height': 560}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8829/index.html?auto=1&at=town&t=1000'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""async () => { const g = window.__game, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; g.npcs.forEach(n => n.override = { pos: [n.x, n.z], until: 1e9 });
          // car is solid on foot: walk straight at it from the side
          g.inCar = false; g.car.x = 50; g.car.z = 30; g.car.a = 0; g.car.v = 0; g.player.x = 46; g.player.z = 30; g.keys.KeyW = true; g.camYaw = -Math.PI / 2; step(120); g.keys.KeyW = false; out.carSolid = { playerX: +g.player.x.toFixed(2), carX: g.car.x, passed: g.player.x > g.car.x };
          // weapons: kill Kenny, loot, equip, switch, fire
          const k = g.npcs.find(n => n.id === 'kenny'); k.x = 20; k.z = 20; g.player.x = 20; g.player.z = 21; g.hitNpc(k, 500); g.interact = null; step(1); g.interact && g.interact.kind === 'loot' && g.pressF(); out.weapon = g.weapon; out.items = g.items.filter(i => /Rifle|Pistol/.test(i)); out.ammos = { ...g.ammos };
          g.equip('pistol', true); out.pistolWithoutOne = g.weapon; g.equip('fists', true); out.fists = g.weapon; g.keyEvent = 0; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' })); out.afterKey3 = g.weapon;
          const j = g.npcs.find(n => n.id === 'jade'); j.x = 20; j.z = 12; j.hp = 100; g.player.x = 20; g.player.z = 20; g.player.a = 0; g.punchCd = 0; g.attack(); out.shotJade = { hp: Math.round(j.hp), ammo: g.ammos.rifle, hostile: j.hostile };
          // kick
          const t = g.npcs.find(n => n.id === 'donna'); t.x = 30; t.z = 20; t.hp = 100; g.player.x = 30; g.player.z = 21.5; g.player.a = 0; g.equip('fists', true); g.punchCd = 0; g.kick(); out.kickDonna = { hp: Math.round(t.hp), moved: +(20 - t.z).toFixed(1) };
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
