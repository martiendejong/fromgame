import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8828')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 900, 'height': 560}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8828/index.html?auto=1&at=town&t=1000&scenario=thomas_alone&seed=5'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""async () => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          const freeze = () => g.npcs.forEach(n => { n.override = { pos: [n.x, n.z], until: 1e9 }; });
          // A. van is solid
          g.arr.t = 1000; step(2); g.van.state = 'parked'; g.van.x = g.van.g.position.x; g.van.z = g.van.g.position.z; g.spawnScenarioPeople(g.van); g.story.follow = true; g.resolveArrival(); const v = g.van; out.vanBlocks = (() => { g.inCar = true; g.car.x = v.g.position.x + 9; g.car.z = v.g.position.z; g.car.a = Math.PI/2 * 1; g.car.v = 0; g.car.a = Math.PI / 2 * 1; g.car.a = 1.5708; g.car.a = Math.PI/2; /* facing -x */ g.keys.KeyW = true; step(150); g.keys.KeyW = false; return Math.round(g.car.x - v.g.position.x); })();
          // B. ram Thomas with the car: damage + hostile
          g.keys.KeyW = false; g.inCar = true; const th = g.npcs.find(n => n.id === 'thomas'); th.override = { pos: [th.x, th.z], until: 1e9 }; th.x = -60; th.z = 0; g.car.x = -40; g.car.z = 0; g.car.a = Math.PI / 2; g.car.v = 14; g.keys.KeyW = true; const hp0 = th.hp; step(60); out.thomas = { hp: [hp0, Math.round(th.hp)], alive: th.alive, hostile: !!th.hostile, anger: th.anger }; g.keys.KeyW = false; g.car.v = 0;
          // C. on foot: punch Jade until she fights back; she hits me
          g.inCar = false; const jd = g.npcs.find(n => n.id === 'jade'); jd.override = null; jd.x = 40; jd.z = 20; jd.hp = 100; jd.anger = 0; jd.hostile = false; g.player.x = 40; g.player.z = 18.6; g.player.a = Math.PI; g.player.hp = 100; g.hitNpc(jd, 12); g.hitNpc(jd, 12); out.jadeHostile = jd.hostile; const ph = g.player.hp; step(150); out.playerHpAfterJade = [ph, Math.round(g.player.hp)];
          // D. witnesses: Boyd/Kenny turned hostile and Victor flees
          out.boyd = g.npcs.find(n => n.id === 'boyd').hostile; out.victorFleeing = !!(g.npcs.find(n => n.id === 'victor').fleeUntil > g.clock.abs);
          // E. kill Boyd (hp) and loot the pistol, then shoot Kenny
          g.player.hp = 100; const bd = g.npcs.find(n => n.id === 'boyd'); bd.x = 30; bd.z = 20; g.player.x = 30; g.player.z = 21; g.hitNpc(bd, 200); out.boydDead = !bd.alive; g.interact = null; step(1); out.lootLabel = g.interact && g.interact.label; if (g.interact && g.interact.kind === 'loot') g.pressF(); out.items = g.items.filter(i => /Pistol|Rifle/.test(i)); out.ammo = g.ammo;
          // F. monster in the car: demand to get out, then damage
          g.npcs.forEach(n => n.hostile = false); g.clock.min = 1130; g.lastMinute = 1130; g.creatures = []; g.inCar = true; g.car.x = 0; g.car.z = 60; g.car.v = 0; g.car.a = 0; step(2); g.spawnCreature(1, 0, 54); const c = g.creatures[0]; const lines = []; const orig = g.npcSpeak.bind(g); g.npcSpeak = (n, t) => { lines.push(t); orig(n, t); }; const php = g.player.hp; step(30 * 14); out.carDemand = lines.slice(0, 3); out.carHp = [php, Math.round(g.player.hp)];
          // G. on foot: creature claws (not instant death), punch staggers it
          g.inCar = false; g.player.hp = 100; g.player.x = 10; g.player.z = 10; g.creatures = []; g.spawnCreature(1, 10, 8.8); const c2 = g.creatures[0]; step(3); out.claw = { hp: Math.round(g.player.hp), dead: !!g.dead };
          return JSON.stringify(out, null, 1); }"""))
        print(errs); b.close()
finally: srv.terminate()
