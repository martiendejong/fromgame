# Round 2 · creatures and AI II: exercises all 12 items through window.__game.ai2 and checks for page errors. Screenshots in shots/r2_ai2_*.png
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PORT = os.environ.get('PORT', '9360')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
SETUP = """() => { const g = window.__game; window.T = { g, W: g.world, step: n => { for (let i = 0; i < n; i++) g.update(1/30); }, err: [] };
  g.npcs.forEach(n => { n.override = { pos: [n.x + 400, n.z + 400], until: 1e9 }; n.x += 400; n.z += 400; n.cast = { ...n.cast, armed: null }; n.wp = []; }); g.creatures = []; g.flags.arrivedTown = true; g.player.hp = 1e9; g.state = 'play'; g.inCar = false; g.clock.min = 22 * 60; g.clock.day = 5; g.rain = 0;
  T.rs = () => { g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; g.dead = false; g.state = 'play'; g.player.hp = 1e9; g.inCar = false; g.talking = null; };
  return 'ok'; }"""
TESTS = {}
TESTS['nav'] = """() => { const {g, W, step, rs} = T; T.rs(); const P = g.player; P.x = 300; P.z = 300; const wall = W.addObb(300, 288, 10, 1.6, 0); g.spawnCreature(1, 300, 276); const c = g.creatures[0]; step(2); c.pers = 'aggressive'; c.tgt = null; c.alertT = 0;
  let minD = 1e9, maxDev = 0, t = 0; for (let i = 0; i < 800; i++) { c.alertT = 3; c.alertPos = [300, 300]; step(1); minD = Math.min(minD, Math.hypot(c.x - 300, c.z - 300)); maxDev = Math.max(maxDev, Math.abs(c.x - 300)); }
  wall.off = true; const s = g.ai2.nav.stats; return { reached: minD < 6, minD: +minD.toFixed(1), maxDev: +maxDev.toFixed(1), astar: s.astar, fail: s.fail, ms: +(s.ms / Math.max(1, s.astar)).toFixed(2) }; }"""
TESTS['scent'] = """() => { const {g, step} = T; T.rs(); const P = g.player, S = g.ai2.scent; S.pts = []; S.last = null; P.x = -700; P.z = -700; P.hp = 1e9; const dp = (rain, hp, sp) => { g.rain = rain; P.hp = hp; P.speed = sp; S.last = null; P.x += 3; S.drop(0); return S.pts[S.pts.length - 1].s; };
  const dry = dp(0, 100, 4.4), run = dp(0, 100, 6.5), rain = dp(1, 100, 4.4), wounded = dp(0, 30, 4.4), sneak = dp(0, 100, 1.5); g.rain = 0; P.hp = 1e9; for (let i = 0; i < 30; i++) { P.x += 2; P.speed = 4.4; S.last = null; S.drop(0); }
  g.spawnCreature(1, P.x - 20, P.z + 3); const c = g.creatures[0]; step(1); const f = S.follow(c);
  g.inCar = true; g.car.x = P.x; g.car.z = P.z; S.last = null; g.car.x += 20; S.drop(0); const car = S.pts[S.pts.length - 1]; g.inCar = false; const dbgc = JSON.stringify(car);
  // creature follows the trail: it must head along it (towards newer points) from a spot beside the trail
  S.pts.forEach(p => { p.s = 1; p.car = false; }); P.x -= 400; P.z -= 400; c.x = -660; c.z = -695; c.think = 0; c.state = 'watch'; c.tgt = null; c.alertT = 0; const x0 = c.x; for (let i = 0; i < 160; i++) { step(1); S.pts.forEach(p => { p.s = 1; }); }
  return { dry: +dry.toFixed(2), run: +run.toFixed(2), rain: +rain.toFixed(2), wounded: +wounded.toFixed(2), sneak: +sneak.toFixed(2), carWeak: car.car && +car.s.toFixed(2), followPoint: !!f, prints: S.mesh.count, creatureMovedAlongTrail: +(c.x - x0).toFixed(1), scented: c.scented || 0, dbgc }; }"""
TESTS['pack'] = """() => { const {g, step} = T; T.rs(); const P = g.player; P.x = 500; P.z = 500; g.spawnCreature(5, 530, 520); g.creatures.forEach((k, i) => { k.x = 520 + i * 3; k.z = 525 + i; }); step(100);
  const roles = g.creatures.map(c => c.role); const alpha = g.creatures.find(c => c.role === 'alpha'); if (alpha) { alpha.hp = 5; } step(60); const fleeing = g.creatures.filter(c => c.fleeing).length;
  return { roles, pers: g.creatures.map(c => c.pers), fleeing, states: g.creatures.map(c => c.state) }; }"""
TESTS['senses'] = """() => { const {g, step} = T; T.rs(); const P = g.player; P.x = 600; P.z = 600; g.spawnCreature(1, 600, 618); const c = g.creatures[0]; step(2); c.alertT = 0; g.items.push('Bandages'); g.useBandage(); const a1 = c.alertT > 0;
  c.alertT = 0; g.ai2.cr.onSound('music', P.x, P.z, 40); const a2 = c.alertT > 0; c.alertT = 0; g.act('I sing quietly'); const a3 = c.alertT > 0; const fear = g.ai2.fearSys.singT > 0;
  c.pers = 'shy'; g.inCar = true; g.car.x = P.x; g.car.z = P.z; g.ai2.cr.onHorn(); const scared = c.scare > g.time; g.inCar = false;
  const f0 = P.hp; P.hp = 30; c.alertT = 0; c.sleeping = false; c.x = 600; c.z = 608; c.think = 99; g.ai2.cr.senseT = 0; step(40); const a4 = c.alertT > 0; P.hp = 1e9;
  return { bandage: a1, music: a2, act: a3, singCalm: fear, hornScare: scared, bleed: a4 }; }"""
TESTS['person'] = """() => { const {g, step} = T; T.rs(); const P = g.player; P.x = 700; P.z = 700; g.spawnCreature(1, 700, 706); const c = g.creatures[0]; step(2); c.pers = 'shy'; c.role = 'alpha'; c.tgt = null;
  let md = 99; for (let i = 0; i < 150; i++) { step(1); md = Math.min(md, i > 60 ? Math.hypot(c.x - P.x, c.z - P.z) : 99); } const shyD = Math.hypot(c.x - P.x, c.z - P.z);
  g.drops.push({ name: 'Cloth', x: 720, z: 720, g: new (g.scene.constructor.prototype.constructor.name ? g.world.group.constructor : Object)(), t: g.time - 20, by: 'player' });
  T.rs(); g.spawnCreature(1, 720, 721); const d = g.creatures[0]; step(2); d.pers = 'curious'; d.mem.drag = 0; g.ai2.cr.senseT = 0; step(3); const took = !!d.loot;
  return { shyDist: +shyD.toFixed(1), shyMin: +md.toFixed(1), tookLoot: took, memHits: d.mem.hits }; }"""
TESTS['vault'] = """() => { const {g, W, step} = T; T.rs(); const P = g.player; P.x = 800; P.z = 830; g.ai2.nav.budget = 0; const wall = W.addObb(800, 815, 12, 0.5, 0); g.spawnCreature(1, 800, 804); const c = g.creatures[0]; step(2); c.pers = 'aggressive'; const v0 = g.ai2.cr.vaults;
  let crossed = false; for (let i = 0; i < 400; i++) { c.alertT = 3; c.alertPos = [800, 830]; step(1); if (c.z > 817) { crossed = true; break; } } wall.off = true; g.ai2.nav.budget = 3;
  // window break: weak talisman, occupant inside
  T.rs(); const di = W.places.diner; const occ = g.npcs[0]; occ.x = di.at[0]; occ.z = di.at[1]; occ.override = { pos: [occ.x, occ.z], until: 1e9 }; di.talisman.hp = 5; P.x = di.at[0]; P.z = di.at[1] + 60;
  g.spawnCreature(1, di.doorOut[0] + 4, di.doorOut[1] + 4); const k = g.creatures[0]; step(2); k.spotPlace = di; k.spot = [k.x, k.z]; k.state = 'watch'; k.speed = 0; let broke = false; for (let i = 0; i < 400; i++) { k.think = 5; k.state = 'watch'; const fp = di.fp; k.x = fp.cx + (fp.hx + 1.2) * fp.c; k.z = fp.cz - (fp.hx + 1.2) * fp.s; step(1); if (di.ai2win) { broke = true; break; } }
  di.talisman.hp = 100; di.ai2win = false; di.hash = undefined; return { vaulted: g.ai2.cr.vaults > v0, crossed, windowBroke: broke, breaks: g.ai2.cr.breaks, occ: g.story.occupants(di).length, inside: di.inside(k.x, k.z, 2.6) }; }"""
TESTS['takedown'] = """() => { const {g, step} = T; T.rs(); const H = g.ai2.human, P = g.player; P.x = 200; P.z = -300; P.hp = 1e9; g.inCar = false; g.clock.min = 12 * 60; const r = H.spawnRaid(2); const m = r.members[0]; m.x = 205; m.z = -300; m.a = Math.PI / 2 * 3; m.override = { pos: [m.x, m.z], until: 1e9 }; g.placeNpc(m); r.members[1].x = 400; r.members[1].z = -400;
  P.x = m.x - Math.sin(m.a) * 1.4; P.z = m.z - Math.cos(m.a) * 1.4; P.x = m.x + Math.sin(m.a) * 1.4; P.z = m.z + Math.cos(m.a) * 1.4; const heat = g.heat; g.computeInteract(); const it = g.interact; const had = it && it.kind === 'ai2takedown'; const lab = it && it.label; g.pressF();
  return { prompt: had, label: lab, stunned: m.stunT > 0, heatSame: g.heat === heat, takedowns: H.takedowns }; }"""
TESTS['raid'] = """() => { const {g, step} = T; T.rs(); const H = g.ai2.human, P = g.player; H.endRaid('test'); P.x = 0; P.z = 20; g.clock.min = 12 * 60; g.items = ['Cloth', 'Food', 'Planks', 'Bandages'].concat(); const r = H.spawnRaid(3); r.members.forEach((m, i) => { m.x = 12 + i; m.z = 20 + i; m.override = { pos: [m.x, m.z], until: 1e9 }; g.placeNpc(m); }); H.alertRaid('t');
  let ph = []; for (let i = 0; i < 700; i++) { step(1); if (ph[ph.length - 1] !== r.phase) ph.push(r.phase); if (r.phase === 'flee') break; }
  const kept = g.items.length; H.endRaid('test2'); // pay path
  P.x = 0; P.z = 20; g.items = ['Cloth', 'Food', 'Planks']; const r2 = H.spawnRaid(3); r2.members.forEach((m, i) => { m.x = 8 + i; m.z = 20; m.override = { pos: [m.x, m.z], until: 1e9 }; g.placeNpc(m); }); H.alertRaid('t'); for (let i = 0; i < 200; i++) { step(1); if (r2.phase === 'demand' && Math.hypot(r2.members[0].x - P.x, r2.members[0].z - P.z) < 3.5) break; } g.computeInteract(); const toll = g.interact && g.interact.kind === 'ai2toll'; g.pressF(); const phase = r2.phase;
  // killing a raider does not count as murder
  const heat0 = g.heat; const m = r2.members[0]; g.killNpc(m, true); const raiderKillNoHeat = g.heat <= heat0 && !g.flags.rampage;
  return { phases: ph, itemsAfterRob: kept, toll, afterPay: phase, raiderKillNoHeat, heat: g.heat }; }"""
TESTS['siege'] = """() => { const {g, step} = T; T.rs(); const S = g.ai2.siege; g.clock.min = 17 * 60 + 30; g.clock.day = 6; const ev = []; for (const k of ['warning', 'wave', 'report']) {} window.addEventListener('from:siege', e => ev.push(e.detail.phase + (e.detail.wave ? e.detail.wave : '')));
  const pl = g.world.places.colony || g.world.places.diner; g.player.x = pl.at[0] + 12; g.player.z = pl.at[1] + 12; const s = S.start(pl, { fast: true }); const barr = !!pl.barricade; g.clock.min = 21 * 60; step(5); g.clock.abs += 1; let waves = 0; for (let i = 0; i < 1500 && s.wave < s.waves; i++) { g.clock.abs += 0.05; step(1); }
  const spawned = s.spawned.length; const n = g.creatures.length; g.clock.min = g.pack.clock.sunrise + 6; step(5); const rep = S.history.length;
  return { barricade: barr, waves: s.wave, spawned, creatures: n, events: ev, reports: rep, last: S.history[S.history.length - 1] }; }"""
TESTS['fear'] = """() => { const {g, step} = T; T.rs(); const F = g.ai2.fearSys; const ev = []; window.addEventListener('from:fear', e => ev.push(+e.detail.level.toFixed(2))); F.v = 0; g.clock.min = 23 * 60; g.player.x = 900; g.player.z = 900; g.torchOn = false; step(300); const night = F.v;
  g.spawnCreature(2, 905, 905); step(120); const withC = F.v; T.rs(); F.calm(0); g.act('I sing a lullaby'); step(30); const after = F.v; g.clock.min = 10 * 60; step(300); const day = F.v;
  return { night: +night.toFixed(1), withCreatures: +withC.toFixed(1), afterSing: +after.toFixed(1), day: +day.toFixed(1), events: ev.length, maxLevel: Math.max(...ev, 0), stage: F.stage }; }"""
TESTS['rescue'] = """() => { const {g, step} = T; T.rs(); const H = g.ai2.human, P = g.player; g.clock.min = 18 * 60 + 50; g.npcs.forEach(n => { n.override = null; }); H.stranded = null; H.captive = null; H.strand(); const s = H.stranded; if (!s) return { err: 'no stranded' };
  const n = s.n; P.x = n.x + 2; P.z = n.z + 2; step(2); g.updateHud(0.03); const compass = g.ui.hud.querySelector('#compass').textContent; g.computeInteract(); const prompt = g.interact && g.interact.kind; g.pressF(); const following = s.following;
  const sh = g.world.places.sheriff; P.x = sh.doorOut[0]; P.z = sh.doorOut[1]; n.x = sh.at[0]; n.z = sh.at[1]; step(5); const done = H.rescued;
  // nest captive
  const m = g.npcs[3]; H.capture(m); const cap = H.captive; P.x = m.x - 1; P.z = m.z; g.underground = true; g.computeInteract(); const fp = g.interact && g.interact.kind; g.pressF(); g.underground = false;
  return { stranded: n.id, compassHelp: /HELP/.test(compass), prompt, following, rescuedAfter: done, capturePrompt: fp, freed: cap && cap.freed }; }"""
TESTS['perf'] = """() => { const {g, step} = T; T.rs(); const P = g.player; P.x = 0; P.z = 0; g.npcs.forEach(n => { n.x = (Math.random() - 0.5) * 400; n.z = (Math.random() - 0.5) * 400; n.override = null; }); g.spawnCreature(30, 80, 80); g.creatures.forEach((c, i) => { c.x = (Math.random() - 0.5) * 500; c.z = (Math.random() - 0.5) * 500; });
  g.clock.min = 23 * 60; const t0 = performance.now(); step(90); const ms = (performance.now() - t0) / 90; const A = g.ai2; return { frameMsAll: +ms.toFixed(1), aiMs: +A.aiMs.toFixed(2), creatures: g.creatures.length, npcs: g.npcs.length, astar: A.nav.stats.astar, hits: A.nav.stats.hits }; }"""
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=1200&scenario=empty_road&seed=2', timeout=120000); pg.wait_for_timeout(3500)
        print(pg.evaluate(SETUP))
        only = sys.argv[1:] or list(TESTS)
        for k in only:
            try: print(k, json.dumps(pg.evaluate(TESTS[k])))
            except Exception as e: print(k, 'EXC', str(e)[:300])
        print('ai2err', pg.evaluate("() => window.__ai2err || null"))
        # debug overlay + shots
        pg.evaluate("() => { const {g} = T; T.rs(); g.clock.min = 23*60; g.npcs.forEach(n => { n.x += 5000; }); g.player.x = 0; g.player.z = 60; g.camYaw = 0; const fx = -Math.sin(g.camYaw), fz = -Math.cos(g.camYaw); g.spawnCreature(4, 30, 90); g.creatures.forEach((c, i) => { c.x = fx * (16 + i * 4) + (i - 1.5) * 5; c.z = 60 + fz * (16 + i * 4); }); g.ai2.cr.setup(g.creatures[0]); T.step(40); }")
        pg.keyboard.press('Backquote'); pg.wait_for_timeout(600); pg.evaluate("() => T.step(10)"); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(ROOT, 'shots', 'r2_ai2_debug.png'))
        print('overlay', pg.evaluate("() => ({ on: __game.ai2.dbg.on, panel: __game.ai2.dbg.panel && __game.ai2.dbg.panel.textContent.slice(0, 160) })"))
        print('errors', errs[:6]); b.close()
finally: srv.terminate()
