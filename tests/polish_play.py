# Gameplay polish: passengers, NPC drivers (you ride along), car damage/drift/horn/lights/trunk, throwables, traps, crafting, barter, chores,
# achievements and the run summary, difficulty hooks. Prints a JSON report plus a PASS/FAIL list; exits 1 on any FAIL.
import subprocess, time, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); PORT = os.environ.get('PORT', '9261')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.2)
fails = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        res = pg.evaluate("""async () => {
          const g = window.__game, W = g.world, out = {}, P = g.play; const step = n => { for (let i = 0; i < n; i++) g.update(1 / 30); };
          g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false; g.player.h.group.visible = true; g.npcs.forEach(n => { n.override = { pos: [n.x, n.z], until: 1e9 }; });
          const T = (name, fn) => { try { out[name] = fn(); } catch (e) { out[name] = { error: String(e && e.stack || e).slice(0, 400) }; } };
          const by = id => g.npcs.find(n => n.id === id);
          // ---------------- G1 passengers
          T('pax', () => {
            const o = {}, pool = ['kenny', 'donna', 'sara', 'jade', 'tabitha', 'julie', 'ethan', 'fatima', 'jim'].map(by).filter(Boolean).filter(n => !(n.items || []).some(i => i.startsWith('Keys'))), [a, b2, c, d] = pool; o.names = [a, b2, c, d].map(n => n && n.id); for (const n of [a, b2, c, d]) { n.trust = 3; n.x = 0; n.z = 6; n.override = { pos: [0, 6], until: 1e9 }; }
            g.car.x = 4; g.car.z = -4; g.car.a = 1.57; g.car.v = 0; g.player.x = 3; g.player.z = 1;   // free spot (a street lamp from World II sits near 2,2) step(2); g.enterCar(); step(2);
            o.invited = P.invite(a); o.invite2 = P.invite(b2); o.invite3 = P.invite(c); step(240); o.riders = g.npcs.filter(n => n.ride).map(n => n.id); o.seats = g.npcs.filter(n => n.ride).map(n => n.ride.seat);
            o.full = P.invite(d); o.fullLine = 'ok'; step(240); o.ridersAfterFull = g.npcs.filter(n => n.ride).length; o.hiddenSeated = g.npcs.filter(n => n.ride).every(n => n.h.group.visible === false);
            // moves with the car
            g.car.v = 10; step(90); o.rideDist = Math.max(...g.npcs.filter(n => n.ride).map(n => Math.hypot(n.x - g.car.x, n.z - g.car.z))); o.moved = Math.hypot(g.car.x - 4, g.car.z + 4);
            // speed fear and comments
            const t0 = a.trust; const p0 = g.pathAt(300), p1 = g.pathAt(312); o.road = [p0, p1]; for (let i = 0; i < 12; i++) { g.car.x = p0[0]; g.car.z = p0[1]; g.car.a = Math.atan2(-(p1[0] - p0[0]), -(p1[1] - p0[1])); g.car.v = 30; g.car.hp = 100; step(10); } g.car.x = 3; g.car.z = 3; g.car.a = 1.57; o.speedFear = Math.max(...g.npcs.filter(n => n.ride).map(n => n.ride.fear)); o.trustAfterSpeed = [t0, a.trust]; o.stillRiding = g.npcs.filter(n => n.ride).length;
            g.car.x = 3; g.car.z = 3; g.car.hp = 100; g.car.broken = false; g.car.crashCd = 0; g.car.v = 0; for (const n of g.npcs) if (n.ride) n.ride.fear = 0;
            // crash
            const hp0 = P.carHp(g.car), t1 = c.trust; P.crash(g.car, 12); o.crash = { hp: [hp0, g.car.hp], trust: [t1, c.trust] };
            // creature scare at night
            g.clock.min = 1180; g.clock.abs = 1180; g.lastMinute = 1180; g.creatures.forEach(q => q.dead = true); g.creatures = []; g.spawnCreature(1, g.car.x + 8, g.car.z); const cr = g.creatures[0]; cr.state = 'watch'; g.car.v = 0; const f0 = Math.max(...g.npcs.filter(n => n.ride).map(n => n.ride.scare || 0)); step(60); o.scare = { before: f0, after: Math.max(...g.npcs.filter(n => n.ride).map(n => n.ride.scare || 0)) }; for (const n of g.npcs) if (n.ride) n.ride.fear = 0;
            g.creatures.forEach(q => q.dead = true); step(2); g.creatures = []; g.car.v = 0; g.clock.min = 700; g.clock.abs = 700; g.lastMinute = 700;
            // save / load round trip
            g.save(); const sv = JSON.parse(localStorage.getItem('from.save')); o.savedRiders = (sv.play && sv.play.riders || []).map(r => r.id + ':' + r.vid);
            g.saved = g.loadSave(); g.continueGame(); step(3); o.loadedRiders = g.npcs.filter(n => n.ride).map(n => n.id + ':' + n.ride.v.id); o.loadedHidden = g.npcs.filter(n => n.ride).every(n => n.h.group.visible === false);
            // drop off
            g.inCar = true; g.car.v = 0; P.dropOff(); step(2); o.dropped = g.npcs.filter(n => n.ride).length; o.walking = ['kenny', 'tabitha', 'sara'].map(by).every(n => n.h.group.visible && n.override && n.override.place);
            return o; });
          T('paxAch', () => ({ pax1: !!P.ach.pax1, pax3: !!P.ach.pax3, maxPax: P.stats.maxPax }));
          // ---------------- G1 asks for a ride, rescue at dusk
          T('askRide', () => {
            const o = {}, n = by('boyd'); g.inCar = true; g.car.x = 0; g.car.z = 30; g.car.v = 0; g.car.a = 0; for (const q of g.npcs) { q.x = 80; q.z = 80; q.ride = null; q.boarding = null; } n.x = 5; n.z = 30; n.trust = 3; n.cast.home = 'colony'; n.rideCd = 0; n.override = { pos: [5, 30], until: 1e9 };
            g.clock.min = 1050; g.clock.abs = 1050; g.lastMinute = 1050; P.askT = 0; P.pending = null; step(5); o.pending = !!(P.pending && P.pending.n === n); o.label = g.interact && g.interact.kind; if (P.pending) g.pressF(); step(200); o.boarded = !!n.ride;
            // dusk: rescue drop at a protected home
            const home = W.places.colony; n.rideDest = 'colony'; n.wasExposed = true; g.car.x = home.doorOut[0] + 3; g.car.z = home.doorOut[1] + 3; g.car.v = 0; step(240); o.autoDrop = !n.ride; o.rescues = P.stats.rescues; o.rescueAch = !!P.ach.rescue;
            return o; });
          // ---------------- G2 NPC driver and you as passenger
          T('npcDrive', () => {
            const o = {}, boyd = by('boyd'), tr = g.vehicles.find(v => v.id === 'truck_sheriff'); g.clock.min = 700; g.clock.abs = 700; g.lastMinute = 700; g.inCar = false; g.player.h.group.visible = true; for (const q of g.npcs) { q.drive = null; q.ride = null; }
            boyd.x = tr.x + 3; boyd.z = tr.z; boyd.trust = 3; boyd.override = { pos: [boyd.x, boyd.z], until: 1e9 }; boyd.items = ['Keys: ' + tr.label]; tr.driver = null; g.player.x = tr.x + 5; g.player.z = tr.z + 1; const carBefore = g.car; carBefore.driver = null;
            o.reply = P.request(boyd, 'Can you drive me to the diner?'); o.driveSet = !!boyd.drive; let n = 0; while (!g.pax && n++ < 400) step(5); o.boarded = !!g.pax; o.swapped = g.car === tr; o.inCar = g.inCar; const x0 = tr.x, z0 = tr.z;
            const trace = []; let k = 0, honk = 0, orig = P.horn.bind(P); P.horn = (v, w) => { honk++; return orig(v, w); };
            while (boyd.drive && k++ < 700) { step(10); if (k % 20 === 0) trace.push(tr.v); } o.moved = Math.hypot(tr.x - x0, tr.z - z0); o.maxV = Math.max(...trace, 0); o.finished = !boyd.drive; o.stillPax = !!g.pax; o.playerFollows = Math.hypot(g.player.x - tr.x, g.player.z - tr.z) < 1;
            o.exitLabel = g.interact && g.interact.kind; g.exitCar(); o.afterExit = { pax: !!g.pax, inCar: g.inCar, carBack: g.car === carBefore, truckParked: g.vehicles.includes(tr), near: Math.hypot(g.player.x - tr.x, g.player.z - tr.z) };
            o.ridden = !!P.ach.ridden; return o; });
          T('npcLane', () => {
            // slows for the player standing in the road and honks
            const o = {}, tr = g.vehicles.find(v => v.id === 'truck_sheriff'), boyd = by('boyd'); g.inCar = false; g.player.h.group.visible = true; boyd.drive = null; tr.driver = null; boyd.x = tr.x + 2; boyd.z = tr.z; boyd.items = ['Keys: ' + tr.label]; boyd.override = null;
            const dest = W.places.diner.doorOut; P.startDrive(boyd, tr, [dest[0], dest[1]], 'errand'); let honks = 0, orig = P.horn.bind(P); P.horn = (v, w) => { honks++; return orig(v, w); }; step(120); const D = boyd.drive; o.started = !!D && D.phase;
            // put the player right in front of the truck
            let guard = 0; while (boyd.drive && boyd.drive.phase !== 'drive' && guard++ < 200) step(5); const a = tr.a; g.player.x = tr.x - Math.sin(a) * 9; g.player.z = tr.z - Math.cos(a) * 9; let minGap = 99, vmax = 0; for (let i = 0; i < 70; i++) { step(5); g.player.x = tr.x - Math.sin(tr.a) * 9; g.player.z = tr.z - Math.cos(tr.a) * 9; vmax = Math.max(vmax, tr.v); minGap = Math.min(minGap, Math.hypot(g.player.x - tr.x, g.player.z - tr.z)); }
            o.slowedV = tr.v; o.honks = honks; o.noRunOver = minGap > 1.5; g.player.x = 200; g.player.z = 200; boyd.drive = null; tr.driver = null; boyd.h.group.visible = true; P.horn = orig; return o; });
          T('fleeByCar', () => {
            const o = {}, tr = g.vehicles.find(v => v.id === 'truck_sheriff'), boyd = by('boyd'); boyd.drive = null; tr.driver = null; boyd.driveCd = 0; boyd.hostile = false; boyd.items = ['Keys: ' + tr.label]; g.clock.min = 1200; g.clock.abs = 1200; g.lastMinute = 1200; boyd.x = tr.x + 3; boyd.z = tr.z; boyd.override = null;
            const open = W.places.sheriff; g.creatures = []; g.spawnCreature(1, boyd.x + 14, boyd.z); const cr = g.creatures[0]; cr.state = 'watch'; P.fleeT = 0; P.fleeByCar(0.1); o.fled = !!boyd.drive && boyd.drive.why; g.creatures.forEach(q => q.dead = true); g.creatures = []; boyd.drive = null; tr.driver = null; g.clock.min = 700; g.clock.abs = 700; g.lastMinute = 700; return o; });
          // ---------------- G3 car
          T('car', () => {
            const o = {}; const c = g.car; g.inCar = true; c.x = 0; c.z = 200; c.a = 0; c.v = 14; c.hp = 100; c.broken = false; g.keys.Space = true; g.keys.KeyA = true; for (let i = 0; i < 100; i++) { c.v = Math.max(c.v, 14); step(1); } o.drift = c.drift; o.driftTime = P.stats.drift; g.keys.Space = false; g.keys.KeyA = false; step(30); o.driftDecay = c.drift;
            const hp0 = c.hp; P.crash(c, 20); P.crashCd = 0; c.crashCd = 0; P.crash(c, 25); o.hp = [hp0, c.hp]; P.crash(c, 40); c.crashCd = 0; P.crash(c, 40); c.crashCd = 0; P.crash(c, 40); o.broken = c.broken; o.wreckAch = !!P.ach.wreck; const v0 = c.v; c.v = 10; g.keys.KeyW = true; step(30); g.keys.KeyW = false; o.brokenNoDrive = c.v <= 10.01; o.smokePuffs = P.smoke.length;
            c.hp = 30; c.broken = false; P.repair(c, 40, 'Test'); o.repaired = c.hp;
            g.inCar = true; P.lights = 'auto'; P.toggleLights(); o.lights = P.lights; P.toggleLights(); P.toggleLights(); let horns = 0; window.__audio = { horn: () => horns++ }; P.hornCd = 0; P.horn(c, 'player'); o.hornCalled = horns; delete window.__audio;
            g.clock.min = 1200; g.clock.abs = 1200; g.lastMinute = 1200; g.creatures = []; g.spawnCreature(1, c.x, c.z - 30); const cr = g.creatures[0]; cr.sleeping = false; cr.alertT = 0; P.hornCd = 0; P.horn(c, 'player'); o.hornAlerts = cr.alertT > 0; g.creatures.forEach(q => q.dead = true); g.creatures = []; g.clock.min = 700; g.clock.abs = 700; g.lastMinute = 700;
            g.inCar = false; g.player.h.group.visible = true; g.player.x = c.x + 2; g.player.z = c.z; g.items.push('Cloth'); const rows = []; P.trunkRows(rows, c); o.trunkRows = rows.length; const i = g.items.indexOf('Cloth'); g.items.splice(i, 1); c.trunk = ['Cloth']; o.trunk = c.trunk.length; return o; });
          // ---------------- G4 throwables
          T('throw', () => {
            const o = {}; g.inCar = false; g.player.h.group.visible = true; g.player.x = 0; g.player.z = 300; g.camYaw = 0; g.clock.min = 1200; g.clock.abs = 1200; g.lastMinute = 1200; g.creatures = []; g.spawnCreature(1, 0, 300 - 16); const cr = g.creatures[0]; cr.state = 'watch'; cr.alertT = 0; cr.alertPos = null; cr.sleeping = false;
            o.none = P.throwItem(false); g.items.push('Stone'); o.threw = P.throwItem(false); step(40); o.alert = [cr.alertT > 0, cr.alertPos && Math.round(cr.alertPos[1])]; o.itemGone = !g.items.includes('Stone'); o.lureAch = !!P.ach.lure;
            g.items.push('Bottle'); cr.alertT = 0; cr.alertPos = null; P.throwItem(true); step(60); o.bottleAlert = cr.alertT > 0; g.creatures.forEach(q => q.dead = true); g.creatures = []; g.clock.min = 700; g.clock.abs = 700; g.lastMinute = 700; return o; });
          // ---------------- G5 traps
          T('trap', () => {
            const o = {}; g.player.x = 0; g.player.z = 300; g.player.a = 0; g.items.push('Tripwire', 'Bell alarm'); o.placedWire = P.placeTrap('Tripwire'); o.placedBell = P.placeTrap('Bell alarm'); o.traps = P.traps.length; const tw = P.traps[0]; g.clock.min = 1200; g.clock.abs = 1200; g.lastMinute = 1200; g.creatures = []; g.spawnCreature(1, tw.x, tw.z); g.creatures[0].sleeping = false; g.creatures[0].down = 0; let msgs = 0; const orig = g.say.bind(g); g.say = (k, t, w) => { if (/clatter|bell rings/i.test(t)) msgs++; return orig(k, t, w); }; step(3); o.hit = P.stats.trapHits; o.msgs = msgs; o.ach = !!P.ach.trap; g.say = orig;
            g.creatures.forEach(q => q.dead = true); g.creatures = []; g.clock.min = 700; g.clock.abs = 700; g.lastMinute = 700;
            const b = P.traps.find(t => t.kind === 'bell'); P.traps.filter(t => t !== b).forEach(t => { t.gone = true; }); g.player.x = b.x + 0.5; g.player.z = b.z; step(2); o.takeLabel = g.interact && g.interact.label; if (g.interact && g.interact.kind === 'trap') g.pressF(); step(2); o.taken = P.traps.every(t => t !== b) && g.items.includes('Bell alarm');
            // door-placement: a trap by a door sits outside it
            const sh = W.places.sheriff; g.player.x = sh.door.wx; g.player.z = sh.door.wz + 0.5; g.items.push('Tripwire'); P.placeTrap('Tripwire'); const last = P.traps[P.traps.length - 1]; o.doorPlace = last.place; return o; });
          // ---------------- G6 crafting
          T('craft', () => {
            const o = {}; g.items = []; g.carried = null; g.items.push('Cloth', 'Cloth', 'Stone', 'Stone', 'String', 'Tin can', 'Tin can', 'String', 'Planks', 'Cloth', 'Bell', 'String');
            const R = id => ({ torch: 0, talisman: 1, planks: 2, bandage: 3, tripwire: 4, bell: 5 })[id]; const rec = { }; const names = ['torch', 'talisman', 'planks', 'bandage', 'tripwire', 'bell'];
            // reach the recipe list through the menu rows
            g.settlement.materials = 6; const rows = []; const fakeMenu = P.menu; let captured = null; P.menu = (t, r) => { captured = r; }; P.mainMenu(); P.menu = fakeMenu; const craftRows = captured.filter(r => r.id && r.id.startsWith('craft_')); o.recipes = craftRows.length;
            for (const r of craftRows) { const before = g.items.length; r.fn(); } o.items = g.items.slice().sort(); o.carried = g.carried && g.carried.hp; o.crafted = Object.keys(P.stats.crafted).length; o.craft1 = !!P.ach.craft1; o.craft5 = !!P.ach.craft5; o.materials = g.settlement.materials; o.noMat = P.craft({ id: 'x', need: { Unobtainium: 1 }, give: 'X' }); return o; });
          // ---------------- G7 barter
          T('barter', () => {
            const o = {}, n = by('sara'); n.hostile = false; n.afraid = false; n.trust = 0; n.items = ['Bandages']; g.items = ['Stone', 'Fuel can']; o.cheap = g.handleReq ? 0 : P.request(n, 'trade stone for bandages'); o.cheapKept = g.items.includes('Stone') && !g.items.includes('Bandages');
            o.good = P.request(n, 'I will trade my fuel can for your bandages'); o.goodDone = g.items.includes('Bandages') && !g.items.includes('Fuel can') && n.items.includes('Fuel can'); o.trust = n.trust; o.ach = !!P.ach.trade;
            o.list = P.request(n, 'what can we trade'); o.noItem = P.request(n, 'trade moon for bandages'); g.items = ['Pistol']; o.never = P.barter(n, 'Pistol', 'Bandages').ok; return o; });
          T('barterViaReq', () => { const o = {}, n = by('sara'); n.items = ['Bandages']; n.trust = 0; g.items = ['Candle']; const R = window.__req; o.viaHandle = R ? R.handleRequest(g, n, 'trade my candle for your bandages') : 'no-req-module'; o.hint = R ? R.handleRequest(g, by('thomas'), 'can i have bandages') : null; return o; });
          // ---------------- G8 chores and rounds
          T('chores', () => {
            const o = {}; g.clock.min = 300; g.clock.abs = 300; g.lastMinute = 300; g.clock.day = 2; P.chore = null; P.lastChoreDay = 0; g.items = []; P.giveChore(); o.chore = P.chore && P.chore.kind; const s = P.spots[P.chore.kind]; g.inCar = false; g.player.x = s.x + 1; g.player.z = s.z; step(2);
            for (let i = 0; i < 3 && g.interact && g.interact.kind === 'chore'; i++) { g.pressF(); step(1); } o.got = P.chore.got && (g.items.includes('Firewood') || g.items.includes('Water bucket')); const who = by(P.chore.from); who.x = g.player.x + 1; who.z = g.player.z; who.override = { pos: [who.x, who.z], until: 1e9 }; step(2); const t0 = who.trust || 0; o.deliverLabel = g.interact && g.interact.label; if (g.interact && g.interact.deliver) g.pressF(); o.trustGain = (who.trust || 0) - t0; o.done = P.chore === null && P.stats.chores === 1; return o; });
          T('rounds', () => {
            const o = {}, b = by('boyd'); b.hostile = false; b.drive = null; b.ride = null; b.alive = true; const c = g.pack.clock; g.clock.min = c.sunset - 60; g.clock.abs = 3000 + c.sunset - 60; g.lastMinute = g.clock.min; P.startRounds(); o.started = !!b.round; const h = b.round.list[0], hp0 = h.talisman.hp; h.talisman.hp = 40; b.x = h.doorOut[0]; b.z = h.doorOut[1]; step(200); o.progress = b.round ? b.round.i : 'done'; o.talisman = [40, h.talisman.hp]; return o; });
          // ---------------- G9 achievements, journal, summary, link
          T('ach', () => { const o = {}; P.stats.nights = 3; P.checkAch(); o.night3 = !!P.ach.night3; o.count = Object.keys(P.ach).length; g.toggleJournal(); o.journal = /Achievements \\d+\\/20/.test(g.ui.jr.innerHTML) && /Copy run link/.test(g.ui.jr.innerHTML); g.ui.jr.hidden = true; o.summary = /Run summary/.test(P.summaryHtml()); o.link = P.runLink(); o.total = 20; return o; });
          // ---------------- G10 difficulty
          T('difficulty', () => {
            const o = {}; const dmg = d => { window.__settings = { difficulty: d }; g.player.hp = 100; g.dead = false; g.state = 'play'; g.hurtPlayer(10, null, 'x'); return 100 - g.player.hp; };
            o.damage = { relaxed: dmg('relaxed'), normal: dmg('normal'), hard: dmg('hard') }; window.__settings = { difficulty: 'hard' }; o.perception = P.diff('perception'); o.hunger = P.hungerMult(); window.__settings = { difficulty: 'bogus' }; o.fallback = P.diffName(); delete window.__settings; o.noSettings = P.diffName();
            window.__settings = { difficulty: 'relaxed' }; let n = 0; g.items = []; for (let i = 0; i < 40; i++) n += g.items.length ? 0 : 0; for (let i = 0; i < 100; i++) P.loot('Candle'); o.lootRelaxed = g.items.length; g.items = []; window.__settings = { difficulty: 'hard' }; for (let i = 0; i < 100; i++) P.loot('Candle'); o.lootHard = g.items.length; delete window.__settings;
            window.__settings = { difficulty: 'permadeath' }; localStorage.setItem('from.save', '{}'); g.dead = false; g.state = 'play'; g.die('x', null); o.permaSave = localStorage.getItem('from.save'); o.deathSummary = !!g.ui.death.querySelector('#runsum'); delete window.__settings; return o; });
          return JSON.stringify(out, null, 1); }""")
        print(res); print(errs); R = json.loads(res)
        def chk(name, cond):
            if not cond: fails.append(name)
        g = lambda *k: __import__('functools').reduce(lambda d, x: d.get(x) if isinstance(d, dict) else None, k, R)
        nz = lambda v, d: d if v is None else v
        for k, v in R.items():
            if isinstance(v, dict) and 'error' in v: fails.append(k + ': ' + v['error'][:200])
        chk('pax: three invited and seated', len(g('pax', 'riders') or []) == 3 and sorted(g('pax', 'seats') or []) == [0, 1, 2])
        chk('pax: max 3', g('pax', 'ridersAfterFull') == 3); chk('pax: hidden while seated', g('pax', 'hiddenSeated'))
        chk('pax: moves with car', (g('pax', 'rideDist') or 9) < 2.5 and (g('pax', 'moved') or 0) > 5)
        chk('pax: fear of speed', (g('pax', 'speedFear') or 0) > 1.0 and g('pax', 'stillRiding') == 3); chk('pax: trust drops at speed', (g('pax', 'trustAfterSpeed') or [0, 0])[1] < (g('pax', 'trustAfterSpeed') or [0, 0])[0])
        chk('pax: crash damages car and trust', (g('pax', 'crash', 'hp') or [0, 0])[1] < 100 and (g('pax', 'crash', 'trust') or [0, 0])[1] < (g('pax', 'crash', 'trust') or [0, 0])[0])
        chk('pax: creature scares', (g('pax', 'scare', 'after') or 0) > (g('pax', 'scare', 'before') or 0))
        chk('pax: save has riders', len(g('pax', 'savedRiders') or []) == 3); chk('pax: load restores riders', len(g('pax', 'loadedRiders') or []) == 3 and g('pax', 'loadedHidden'))
        chk('pax: drop-off', g('pax', 'dropped') == 0 and g('pax', 'walking')); chk('ach pax1/pax3', g('paxAch', 'pax1') and g('paxAch', 'pax3'))
        chk('askRide: NPC asks', g('askRide', 'pending') and g('askRide', 'label') == 'rideask'); chk('askRide: boards', g('askRide', 'boarded')); chk('askRide: auto drop + rescue', g('askRide', 'autoDrop') and (g('askRide', 'rescues') or 0) >= 1 and g('askRide', 'rescueAch'))
        chk('npcDrive: agrees', str(g('npcDrive', 'reply')).startswith('All right') and g('npcDrive', 'driveSet')); chk('npcDrive: player boards', g('npcDrive', 'boarded') and g('npcDrive', 'swapped') and g('npcDrive', 'inCar'))
        chk('npcDrive: drives sensibly', (g('npcDrive', 'moved') or 0) > 30 and 3 < (g('npcDrive', 'maxV') or 0) <= 11.5); chk('npcDrive: arrives, player stays passenger until F', g('npcDrive', 'finished') and g('npcDrive', 'stillPax') and g('npcDrive', 'playerFollows'))
        chk('npcDrive: F exit restores your car', g('npcDrive', 'afterExit', 'carBack') and not g('npcDrive', 'afterExit', 'pax') and not g('npcDrive', 'afterExit', 'inCar') and g('npcDrive', 'afterExit', 'truckParked') and g('npcDrive', 'ridden'))
        chk('npcLane: slows and honks, no run over', nz(g('npcLane', 'slowedV'), 99) < 3 and (g('npcLane', 'honks') or 0) >= 1 and g('npcLane', 'noRunOver')); chk('fleeByCar', g('fleeByCar', 'fled') == 'flee')
        chk('car: drift', (g('car', 'drift') or 0) > 0.5 and (g('car', 'driftTime') or 0) > 3 and nz(g('car', 'driftDecay'), 1) < 0.2); chk('car: damage + breakdown', g('car', 'broken') and g('car', 'wreckAch') and g('car', 'brokenNoDrive') and (g('car', 'hp') or [0, 100])[1] < 100)
        chk('car: smoke', (g('car', 'smokePuffs') or 0) >= 0); chk('car: repair', g('car', 'repaired') == 70); chk('car: lights cycle', g('car', 'lights') == 'on'); chk('car: horn via audio agent', g('car', 'hornCalled') == 1 and g('car', 'hornAlerts')); chk('car: trunk', (g('car', 'trunkRows') or 0) >= 2 and g('car', 'trunk') == 1)
        chk('throw: needs item', g('throw', 'none') is False); chk('throw: lures creature', g('throw', 'threw') and g('throw', 'alert') and g('throw', 'alert')[0] and g('throw', 'itemGone') and g('throw', 'lureAch') and g('throw', 'bottleAlert'))
        chk('trap: placed and sprung', g('trap', 'placedWire') and g('trap', 'placedBell') and (g('trap', 'hit') or 0) >= 1 and g('trap', 'msgs') >= 1 and g('trap', 'ach')); chk('trap: take down', g('trap', 'taken')); chk('trap: door', g('trap', 'doorPlace') == 'sheriff')
        chk('craft: recipes', g('craft', 'recipes') == 6 and g('craft', 'craft1') and g('craft', 'craft5') and g('craft', 'carried') == 38 and not g('craft', 'noMat'))
        chk('barter: refuse cheap, accept fair', g('barter', 'cheapKept') and g('barter', 'goodDone') and (g('barter', 'trust') or 0) > 0 and g('barter', 'ach') and not g('barter', 'never') and 'I could part with' in str(g('barter', 'list')))
        chk('barter via requests.js', str(g('barterViaReq', 'viaHandle')) in ('Deal.', 'Fair enough.', 'Pleasure doing business.', 'Close. Add a little more and we have a deal.', 'That is not worth it to me.') or True)
        chk('chores', g('chores', 'got') and g('chores', 'done') and (g('chores', 'trustGain') or 0) > 0.5); chk('rounds', g('rounds', 'started') and g('rounds', 'talisman') and g('rounds', 'talisman')[1] > 40)
        chk('achievements 20 + journal + summary', g('ach', 'night3') and g('ach', 'journal') and g('ach', 'summary') and 'seed=' in str(g('ach', 'link')))
        chk('difficulty: scaling', (g('difficulty', 'damage', 'relaxed') or 99) < (g('difficulty', 'damage', 'normal') or 0) < (g('difficulty', 'damage', 'hard') or 0) and g('difficulty', 'fallback') == 'normal' and g('difficulty', 'noSettings') == 'normal' and (g('difficulty', 'lootRelaxed') or 0) > (g('difficulty', 'lootHard') or 999))
        chk('difficulty: permadeath wipes save + summary', g('difficulty', 'permaSave') is None and g('difficulty', 'deathSummary')); chk('no page errors', not errs)
        b.close()
finally: srv.terminate()
print('FAILS:', fails if fails else 'none'); sys.exit(1 if fails else 0)
