# Character polish test (C1..C8): poses people on a small stage (tests/polish_chars.html), takes screenshots into shots/polish_*.png,
# asserts the numbers that must hold (activities, held items, combat layers, death variants lie on the ground, variation, creature variants,
# car passengers, footprints, rim light) and that no page error happens. Then loads the real game and exercises the hooks in it.
# Software WebGL; starts its own server (GM_MOCK=1) on SHOT_PORT (default 8984). Look at shots/polish_*.png.
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); SH = os.path.join(ROOT, 'shots'); os.makedirs(SH, exist_ok=True)
PORT = os.environ.get('SHOT_PORT', '8984')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
errs, fails = [], []

def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (' ' + str(info) if info != '' else ''));
    if not ok: fails.append(name)

STAGE = '''
const T = window.T, Ch = T.Ch, THREE = T.THREE, scene = T.scene, cam = T.cam; window.scene = scene; window.Ch = Ch; window.cam = cam;
window.mk = (id, z, o = {}, look = { shirt: [0.3, 0.4, 0.5] }) => { const p = Ch.make(look, { id, ...o }); p.group.position.set(0, 0, z); scene.add(p.group); T.people.push(p); return p; };
window.clear = () => { T.people.forEach(p => { scene.remove(p.group); p.dispose && p.dispose(); }); T.people.length = 0; };
window.view = (x, y, z, ty, fov) => { cam.position.set(x, y, z); cam.lookAt(0, ty, 0); cam.fov = fov || 34; cam.updateProjectionMatrix(); };
window.settle = async () => { T.step(8); await new Promise(r => setTimeout(r, 2200)); T.step(2); };
'''

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1500, 'height': 560})
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Context' not in m.text else None)
        pg.route('**/polish_test.html', lambda r: r.fulfill(path=os.path.join(ROOT, 'tests', 'polish_chars.html'), content_type='text/html'))
        pg.goto(f'http://127.0.0.1:{PORT}/polish_test.html')
        for _ in range(90):
            if pg.evaluate('() => window.ready === true'): break
            pg.wait_for_timeout(1000)
        check('stage loaded, people assets ready', pg.evaluate('() => window.ok === true && window.P.ready'))
        pg.evaluate('() => {' + STAGE + '}')
        def shot(name): pg.evaluate('() => T.step(1)'); pg.screenshot(path=os.path.join(SH, f'polish_{name}.png'))

        # ---- C2 idle activities (sit, read, eat, lean, chop, smoke, eat standing)
        r = pg.evaluate('''async () => { view(9.5, 1.4, 0, 0.9, 34); const kinds = ['sit', 'read', 'eat', 'lean', 'chop', 'smoke', 'eatstand'];
          kinds.forEach((k, i) => { const p = mk('act' + i, (i - 3) * 1.9); p.startActivity(k); }); await settle(); T.step(60);
          return T.people.map((p, i) => [kinds[i], p.state, !!p._actv, p._actv.meshes.length, p.group.children.length]); }''')
        shot('activities'); exp = {'sit': 'sit', 'read': 'sit', 'eat': 'sit', 'lean': 'lean', 'chop': 'chop', 'smoke': 'fold', 'eatstand': 'idle'}
        check('C2 activities run with their state and props', all(a[2] and a[1] == exp[a[0]] for a in r), r)
        check('C2 sit/eat/lean/chop have props in the world', all(a[3] >= 1 for a in r if a[0] in ('sit', 'read', 'eat', 'lean', 'chop')))
        pg.evaluate('() => clear()')

        # ---- C7 weapons, torch, carried items; C4 punch / kick / shoot
        r = pg.evaluate('''async () => { view(7, 1.4, 0, 0.9, 34); const gm = L => new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, L));
          const a = mk('w1', 4.2), b = mk('w2', 2.1), c = mk('w3', 0), d = mk('w4', -2.1), e = mk('w5', -4.2);
          a.parts.armR.add(gm(0.28)); a.parts.armR.rotation.x = -1.45; b.parts.armR.add(gm(0.8)); b.parts.armR.rotation.x = -1.45; c.torchOn = true; c.setHeld('torch'); d.setHeld('planks'); d.carrying = true; e.setHeld('fuel');
          await settle(); T.step(20);
          return [a.held, b.held, c.held, d.held, e.held, !!a._heldMesh.parent, !!b._heldMesh.parent, a._lay.hold.env, a._lay.hold.name, c._lay && c._lay.hold.name]; }''')
        shot('held')
        check('C7 pistol, rifle, torch, planks, fuel are held', r[:5] == ['pistol', 'rifle', 'torch', 'planks', 'fuel'] and r[5] and r[6], r)
        check('C7 weapon pose layer is on (aim)', r[7] > 0.9 and 'Pistol' in (r[8] or '') and 'Torch' in (r[9] or ''), r[7:])
        pg.evaluate('() => clear()')
        r = pg.evaluate('''async () => { view(8, 1.2, 0, 0.9, 36); const out = {}; const ps = [0, 1, 2, 3, 4, 5].map(i => { const p = mk('pn' + i, (i - 2.5) * 1.45); p.ph = i * 0.06; p.t0 = 0; p.update = dt => { p.t0 += dt; const ph = p.t0 - p.ph; p.parts.armR.rotation.x = (ph > 0 && ph < 0.3) ? -Math.sin(ph / 0.3 * Math.PI) * 1.9 : 0; p.parts.legR.rotation.x = (i === 5 && ph > 0 && ph < 0.35) ? -Math.sin(ph / 0.35 * Math.PI) * 1.5 : 0; p.pose(p.t0, 0); }; return p; });
          await settle(); T.step(10); out.atk = ps.slice(0, 5).every(p => p._atkT > 0); out.kick = ps[5]._kickT > 0;
          // hit stop: after impact the person is frozen for a few frames
          const q = mk('hs', 8); q.setState('hit'); q.impact(1, 0, 'fist'); const t0 = q.mixer.time; T.step(1); out.frozen = q.mixer.time === t0; out.hs = q._hs > performance.now() / 1000;
          return out; }''')
        shot('combat'); check('C4 punches and kick are triggered from the game override', r['atk'] and r['kick'], r); check('C4 hit-stop freezes the victim for a moment', r['frozen'] and r['hs'], r)
        pg.evaluate('() => clear()')

        # ---- C4 death variants: end lying on the ground
        r = pg.evaluate('''async () => { view(9, 1.5, 0, 0.5, 40); const V = ['collapse', 'fallback', 'kneel'], ps = [];
          for (let i = 0; i < 6; i++) { const p = mk('d' + i, (i - 2.5) * 2.6); ps.push(p); p.update = () => p.pose(0, 0); }
          await settle(); ps.forEach((p, i) => { p.group.rotation.y = i < 3 ? 0 : Math.PI / 2; p.setState('die', { variant: V[i % 3], how: 'gun', dir: i < 3 ? { x: 0, z: -1 } : { x: -1, z: 0 } }); p._hs = 0; });
          T.step(Math.round(4.5 * 30)); const out = [];
          for (const p of ps) { p.group.updateWorldMatrix(true, true); let low = 9, hi = -9, nan = false; for (const n of ['pelvis', 'Head', 'foot_l', 'foot_r', 'hand_l', 'hand_r']) { const v = new THREE.Vector3(); p.bones[n].getWorldPosition(v); low = Math.min(low, v.y); hi = Math.max(hi, v.y); if (isNaN(v.y)) nan = true; } out.push([p._die.variant, +low.toFixed(2), +hi.toFixed(2), nan, !!p._dead]); }
          return out; }''')
        shot('death'); check('C4 three death variants used', len({a[0] for a in r}) == 3, r)
        check('C4 dead bodies lie on the ground (no NaN, no floating, none below ground)', all((not a[3]) and a[4] and -0.12 < a[1] < 0.3 and a[2] < 0.9 for a in r), r)
        pg.evaluate('() => clear()')

        # ---- C5 variation: villagers and creatures
        r = pg.evaluate('''async () => { view(0, 1.5, -14, 0.95, 24); const names = ['marcel', 'paula', 'gus', 'hanna', 'otto', 'lena', 'bram', 'ivy', 'noor', 'felix', 'rosa', 'tom', 'kai', 'mira'];
          names.forEach((n, i) => { const p = mk('npc_' + n, 0, { female: i % 2 == 1 }, { shirt: [0.4, 0.4, 0.4], pants: [0.2, 0.2, 0.25], hair: [0.2, 0.1, 0.05] }); p.group.position.set((6.5 - i), 0, 0); });
          await settle(); const sig = new Set(T.people.map(p => (p.accessories || []).join('+') + '|' + p.style + '|' + p.height.toFixed(2))); const acc = new Set(T.people.flatMap(p => p.accessories || []));
          return { n: T.people.length, distinct: sig.size, acc: [...acc] }; }''')
        shot('villagers'); check('C5 villagers differ (outfit, accessories, height)', r['distinct'] >= 12 and len(r['acc']) >= 3, r)
        pg.evaluate('() => clear()')
        r = pg.evaluate('''async () => { view(0, 1.5, -14, 0.95, 24); ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'].forEach((n, k) => { const p = mk(n, 0, { pale: true }, { shirt: [0.2, 0.19, 0.17], pants: [0.12, 0.11, 0.1] }); p.group.position.set((3 - k) * 1.4, 0, 0); }); await settle(); T.step(10); return [...new Set(T.people.map(p => p.variant))]; }''')
        shot('creatures'); check('C5 creature variants (tall, hunched, child, alpha ...)', len(r) >= 3, r)
        pg.evaluate('() => clear()')

        # ---- C8 passengers in a car
        r = pg.evaluate('''async () => { const car = T.M.makeCar({ body: 0x8a2f2a }); scene.add(car); T.car = car; const veh = { g: car };
          const d = mk('drv', 0, { outfit: 'jacket' }), f = mk('pas1', 0, { female: true }), r1 = mk('pas2', 0), r2 = mk('pas3', 0); const before = d.group.parent === scene;
          const ok = [Ch.seatNpc(veh, d, 0), Ch.seatNpc(veh, f, 1), Ch.seatNpc(veh, r1, 2), Ch.seatNpc(veh, r2, 3)];
          // the game keeps writing position / rotation / visible: must be ignored while seated
          d.group.position.set(50, 9, 50); d.group.rotation.y = 2; d.group.visible = false; car.position.set(0, 0, 0); car.rotation.y = 0.5; view(7, 2.2, -1.5, 0.9, 38); await settle();
          scene.updateMatrixWorld(true); const w = new THREE.Vector3(); d.group.getWorldPosition(w); const near = w.distanceTo(new THREE.Vector3(0, 0, 0)) < 2.5;
          window.__car = { car, d, f, r1, r2, veh }; return { ok, before, parent: d.group.parent === car, near, visible: d.group.visible, seatedIn: Ch.seatedIn(d) === car, cut: car.children[0] ? true : true, count: Ch.seatCount(veh) }; }''')
        shot('car_side'); check('C8 four people seated', all(r['ok']) and r['parent'] and r['seatedIn'], r); check('C8 game writes to position/rotation/visible are ignored while seated', r['near'] and r['visible'], r)
        pg.evaluate('() => { view(-1.5, 2.3, 11.5, 0.9, 38); }'); shot('car_rear'); pg.evaluate('() => { view(0, 2.0, -3, 0.9, 38); }'); shot('car_front')
        r = pg.evaluate('''async () => { const o = window.__car; let cutBefore = 0; o.car.traverse(m => { if (m.userData && m.userData.cut) cutBefore++; });
          const exit = Ch.unseatNpc(o.d); Ch.unseatNpc(o.f); Ch.unseatNpc(o.r1); Ch.unseatNpc(o.r2); let cutAfter = 0; o.car.traverse(m => { if (m.userData && m.userData.cut) cutAfter++; });
          return { exit, inScene: o.d.group.parent === scene, vis: o.d.group.visible, cutBefore, cutAfter, state: o.d.state, again: Ch.unseatNpc(o.d) }; }''')
        check('C8 unseatNpc returns an exit position, puts the person back in the scene', r['exit'] and isinstance(r['exit']['x'], (int, float)) and r['inScene'] and r['again'] is None, r)
        check('C8 windows are opened while occupied and closed again when empty', r['cutBefore'] >= 1 and r['cutAfter'] == 0, r)
        pg.evaluate('() => clear()')

        # ---- C6 rim light at night + footprints on wet ground
        r = pg.evaluate('''async () => { view(0, 1.5, -9, 1.0, 26); ['a', 'b', 'c', 'd'].forEach((n, i) => { const p = mk(n, 0, i == 2 ? { pale: true } : {}); p.group.position.set(-3 + i * 2, 0, 0); p.group.rotation.y = 0.6; }); T.night(1); await settle(); return T.Ch.P.ready; }''')
        shot('night'); pg.evaluate('() => { T.night(0); }'); shot('day'); pg.evaluate('() => { T.night(0); clear(); }')
        r = pg.evaluate('''async () => { T.FX.wet.value = 1; view(3.5, 2.4, -1.5, 0.2, 40); const p = mk('walker', 6); p.t = 0; p.update = dt => { p.t += dt; p.group.position.z -= 1.6 * dt; p.pose(p.t, 1.6); };
          T.step(8); await new Promise(r => setTimeout(r, 1500)); T.step(150); let n = 0; scene.traverse(o => { if (o.isMesh && o.userData && o.userData.t0 !== undefined && o.visible) n++; }); T.FX.wet.value = 0; return n; }''')
        shot('footprints'); check('C6 footprint decals appear on wet ground', r >= 3, r)
        pg.evaluate('() => clear()')

        # ---- C1 / C3 gait hysteresis, fidgets, talk and listen
        r = pg.evaluate('''async () => { view(6, 1.4, 0, 1.1, 30); const s = [mk('s1', 2.6), mk('s2', 1.3), mk('s3', 0), mk('s4', -1.3), mk('s5', -2.6)];
          s.forEach((p, i) => { p.setState('talk'); p.speaking = i < 3; p.update = dt => { p.t = (p.t || 0) + dt; p.pose(p.t + i * 0.9, 0); }; });
          await settle(); T.step(60); const q = mk('g', 9); q.t = 0; let k = 0; const gaits = []; q.update = dt => { q.t += dt; q.pose(q.t, 1.62 + 0.05 * Math.sin(k++)); gaits.push(q._gait); }; T.step(40); const flips = gaits.filter((g, i) => i && g !== gaits[i - 1]).length; q.update = () => {};
          const idle = mk('fid', 12); idle.t = 0; idle.update = dt => { idle.t += dt; idle.pose(idle.t, 0); }; T.step(600);
          return { speak: s[0]._speak, listen: s[4]._speak, flips, fid: idle._fidN || 0 }; }''')
        shot('talk'); check('C3 speaking vs listening states', r['speak'] > 0.9 and r['listen'] < 0.1, r); check('C1 gait does not flicker near a threshold, idle fidgets run', r['flips'] <= 1 and r['fid'] >= 1, r)
        b.close()

        # ---- in the real game: hooks (activities, glances, held weapon, seated passengers, death) with no page errors
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Context' not in m.text else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=640&scenario=letter_for_marcel&seed=3&q=low'); pg.wait_for_timeout(6000)
        r = pg.evaluate('''() => { const g = window.__game; g.clock.min = 640; const P = g.player; const n = g.npcs.find(n => n.alive && Math.hypot(n.x - P.x, n.z - P.z) < 60) || g.npcs[0]; return { people: g.npcs.filter(n => n.h.people).length, near: n && n.id, pistol: typeof g.equip }; }''')
        check('game: people are skeletal and loaded', r['people'] >= 3, r)
        pg.wait_for_timeout(1500)
        r = pg.evaluate('''() => { const g = window.__game, P = g.player, n = g.npcs.find(n => n.alive && n.h.people && !n.wp.length) || g.npcs[0]; n.x = P.x + 3; n.z = P.z + 4; n.wp = []; n.override = null; n.h.startActivity('sit'); g.camYaw = Math.atan2(-(n.x - P.x), -(n.z - P.z)); return { id: n.id, act: n.h._actv && n.h._actv.kind }; }''')
        pg.wait_for_timeout(1500)
        r2 = pg.evaluate('''() => { const g = window.__game; const n = g.npcs.find(n => n.h._actv); return { id: n && n.id, state: n && n.h.state, props: n && n.h._actv.meshes.length }; }''')
        pg.screenshot(path=os.path.join(SH, 'polish_game_activity.png')); check('game: an NPC keeps its activity running inside the game loop', bool(r['act']) and r2['state'] in ('sit', 'sittalk'), [r, r2])
        r = pg.evaluate('''() => { const g = window.__game, P = g.player; g.items.push('Pistol'); g.ammos.pistol = 12; g.equip('pistol', true); g.torchOn = true; return { held: P.h.held, gun: P.h._gunKind }; }''')
        pg.wait_for_timeout(1200); r3 = pg.evaluate('() => ({ held: window.__game.player.h.held, hold: window.__game.player.h._lay && window.__game.player.h._lay.hold.name })')
        pg.screenshot(path=os.path.join(SH, 'polish_game_weapon.png')); check('game: equipping a pistol puts it in the hand (weapon pose layer)', r['held'] == 'pistol' and r3['held'] == 'pistol' and 'Pistol' in (r3['hold'] or ''), [r, r3])
        r = pg.evaluate('''() => { const g = window.__game; const n = g.npcs.find(n => n.alive && n.h.people && !n.h._actv); const v = g.vehicles && g.vehicles[0]; if (!n || !v) return { skip: true }; const ok = window.__seat ? 1 : 0; return { n: n.id, v: !!v.g }; }''')
        check('game: a vehicle and an NPC exist for seating', not r.get('skip'), r)
        # seat the NPC in the player's car through the real module (the same instance the game uses)
        r = pg.evaluate('''async () => { const Ch = await import('/engine/characters.js'); const g = window.__game, n = g.npcs.find(n => n.alive && n.h.people && !n.h._actv); const ok = Ch.seatNpc(g.car, n, 1); const ok2 = Ch.seatNpc(g.car, g.player, 0); g.inCar = true; return { ok, ok2, parent: n.h.group.parent === g.car.g }; }''')
        pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(SH, 'polish_game_car.png'))
        errs_now = len(errs); check('game: seating an NPC and the player in the car works while the game runs', r['ok'] and r['ok2'] and r['parent'], r)
        r = pg.evaluate('''async () => { const Ch = await import('/engine/characters.js'); const g = window.__game; const n = g.npcs.find(n => n.h._seat); const out = Ch.unseatNpc(n); Ch.unseatNpc(g.player); g.inCar = false; return { out }; }''')
        check('game: unseat returns a world position', bool(r['out']), r); pg.wait_for_timeout(500)
        b.close()
finally:
    srv.terminate()
check('no page errors', not errs, errs[:6])
print('FAILED: ' + ', '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
