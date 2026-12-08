# Round 2 characters: hair styles, face expressions and gestures on the small stage (tests/polish_chars.html), close-up screenshots in shots/r2_chars2_*.png.
# Asserts: 16 hair styles build and attach to the head bone, each emotion switches the face overlay on, gestures move the arm bones, persona props exist, raincoat shows.
# Port SHOT_PORT (default 9343). Look at the screenshots.
import subprocess, time, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); SH = os.path.join(ROOT, 'shots'); os.makedirs(SH, exist_ok=True)
PORT = os.environ.get('SHOT_PORT', '9343')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
errs, fails = [], []

def check(name, ok, info=''):
    print((('PASS ' if ok else 'FAIL ') + name + (' ' + str(info)[:(300 if ok else 1500)] if info != '' else '')).encode('ascii', 'replace').decode())
    if not ok: fails.append(name)

SETUP = '''() => { const T = window.T, Ch = T.Ch, scene = T.scene, cam = T.cam;
  window.mk = (id, x, o = {}, look = { shirt: [0.3, 0.4, 0.5], pants: [0.2, 0.2, 0.3], hair: [0.35, 0.2, 0.1] }) => { const p = Ch.make(look, { id, canon: true, outfit: 'cardigan', ...o }); p.group.position.set(x, 0, 0); p.group.rotation.y = Math.PI; scene.add(p.group); T.people.push(p); return p; };
  window.view = (x, y, z, tx, ty, fov) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, 0); cam.fov = fov || 30; cam.updateProjectionMatrix(); };
  window.settle = async () => { T.step(8); await new Promise(r => setTimeout(r, 3500)); T.step(2); };
  window.clearAll = () => { T.people.forEach(p => { scene.remove(p.group); p.dispose && p.dispose(); }); T.people.length = 0; }; return true; }'''
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 1100, 'height': 460}); pg.set_default_timeout(170000)
        pg.on('pageerror', lambda e: errs.append(str(e)[:400])); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and 'Context' not in m.text else None)
        pg.route('**/polish_test.html', lambda r: r.fulfill(path=os.path.join(ROOT, 'tests', 'polish_chars.html'), content_type='text/html'))
        pg.goto(f'http://127.0.0.1:{PORT}/polish_test.html', wait_until='commit')
        pg.wait_for_function('() => window.ready === true', timeout=170000); pg.evaluate(SETUP)
        def shot(name): pg.evaluate('() => T.step(2)'); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(SH, f'r2_chars2_{name}.png'))

        # hair: 16 styles, two rows of eight
        r = pg.evaluate('''async () => { const F = await import('/engine/life2_face.js'); window.F = F; const n = F.HAIR_STYLES.length; let attached = 0;
          F.HAIR_STYLES.forEach((s, i) => { const female = ['bob', 'long', 'longbangs', 'pigtails', 'braid', 'topknot', 'curly', 'bowl'].includes(s); const col = [[0.3 - (i % 3) * 0.08, 0.18, 0.08 + (i % 2) * 0.1], [0.08, 0.06, 0.05], [0.55, 0.38, 0.15], [0.62, 0.3, 0.12]][i % 4]; const p = mk('h' + i, ((i % 8) - 3.5) * 0.62, { female }, { shirt: [0.3, 0.4, 0.5], hair: col }); p.row = i < 8 ? 0 : 1; F.dress(p, { id: 'x' + i, cast: { look: {} } }, { fx: { tier: 'high' } }); F.setHair(p, s, col); F.setPersona(p, null, 0); p._f2.persona = null; if (p._f2.hairMesh) attached++; });
          await settle(); T.people.forEach(p => { p.group.visible = p.row === 0; }); view(0, 1.62, 4.4, 0, 1.58, 18); T.step(3); return { n, attached }; }''')
        check('hair: 16 procedural styles built and attached to the head bone', r and r['n'] >= 16 and r['attached'] >= 16, r)
        shot('hair_a'); pg.evaluate('() => { T.people.forEach(p => { p.group.visible = p.row === 1; }); T.step(2); }'); shot('hair_b')
        pg.evaluate('() => clearAll()')

        # expressions: one person per emotion, face close-up
        r = pg.evaluate('''async () => { const F = window.F; const E = ['neutral', 'joy', 'fear', 'anger', 'sad', 'surprise'], out = {}; const ps = E.map((e, i) => { const p = mk('e' + i, (i - 2.5) * 0.5, { female: i % 2 === 1 }, { shirt: [0.4, 0.3, 0.3], hair: [0.3, 0.2, 0.1] }); F.dress(p, { id: 'e' + i, cast: { look: {} } }, { fx: { tier: 'high' } }); F.setPersona(p, null, 0); p._f2.persona = null; F.setEmotion(p, e); return p; });
          await settle(); for (let k = 0; k < 20; k++) { ps.forEach((p, i) => F.tickFace(p, 1 / 30, 2, i === 3 && false, 0)); T.step(1); }
          out.vis = ps.map(p => p._f2.face.wrap.visible); out.emo = ps.map(p => p._f2.face.emo); view(0, 1.66, 3.4, 0, 1.64, 11); T.step(2); return out; }''')
        check('faces: neutral keeps the textured face, every other emotion shows the overlay', r and not r['vis'][0] and all(r['vis'][1:]) and r['emo'][2] == 'fear' and r['emo'][3] == 'anger', r)
        shot('faces')
        pg.evaluate('''async () => { const F = window.F; T.people.forEach(p => { p.group.visible = true; }); view(0, 1.66, 2.2, 0, 1.64, 9); T.step(2); }'''); shot('faces_zoom')
        pg.evaluate('() => clearAll()')

        # gestures: arm bones move
        r = pg.evaluate('''async () => { const F = window.F, kinds = ['wave', 'nod', 'point', 'beckon', 'hug', 'cheer', 'pray', 'brush', 'wash', 'stir', 'shrug', 'bow'], out = {}; const ps = kinds.map((k, i) => { const p = mk('g' + i, (i - 5.5) * 0.7, { female: false }, { shirt: [0.3, 0.4, 0.5], hair: [0.2, 0.1, 0.05] }); F.dress(p, { id: 'g' + i, cast: { look: {} } }, { fx: { tier: 'high' } }); p._f2.persona = null; return p; });
          await settle(); const rest = ps.map(p => p.bones.upperarm_r.getWorldQuaternion(new T.THREE.Quaternion()).clone()); ps.forEach((p, i) => F.gesture(p, kinds[i], 2.5)); let moved = 0; for (let k = 0; k < 40; k++) T.step(1); T.step(1);
          out.moved = ps.map((p, i) => ['wave', 'point', 'beckon', 'hug', 'cheer', 'pray', 'brush', 'wash', 'stir'].includes(kinds[i]) ? p.bones.upperarm_r.getWorldQuaternion(new T.THREE.Quaternion()).angleTo(rest[i]) : 1).map(a => +a.toFixed(2)); out.gest = ps.map(p => !!p._f2.gest); view(-1.9, 1.3, 7.2, -1.9, 1.15, 24); T.step(2); return out; }''')
        check('gestures: wave, point, beckon, hug, cheer, pray, brush, wash, stir move the arm', r and all(a > 0.2 for a in r['moved']) and all(r['gest']), r)
        pg.evaluate('''() => { const F = window.F; T.people.forEach((p, i) => F.gesture(p, ['wave', 'nod', 'point', 'beckon', 'hug', 'cheer', 'pray', 'brush', 'wash', 'stir', 'shrug', 'bow'][i], 30)); view(-1.9, 1.2, 6.0, -1.9, 1.1, 24); T.step(8); }'''); shot('gestures_a')
        pg.evaluate('''() => { T.people.forEach((p, i) => F.gesture(p, ['wave', 'nod', 'point', 'beckon', 'hug', 'cheer', 'pray', 'brush', 'wash', 'stir', 'shrug', 'bow'][i], 30)); view(2.3, 1.2, 6.0, 2.3, 1.1, 24); T.step(8); }'''.replace('F.gesture', 'window.F.gesture')); shot('gestures_b')
        pg.evaluate('() => clearAll()')

        # wear + persona props + rain gear
        r = pg.evaluate('''async () => { const F = window.F, out = {}; const ids = ['boyd', 'donna', 'sara', 'fatima', 'victor', 'kristi'];
          const ps = ids.map((id, i) => { const p = mk(id, (i - 2.5) * 0.85, { female: ['donna', 'sara', 'fatima', 'kristi'].includes(id), canon: true, outfit: id === 'boyd' ? 'sheriff' : 'jacket', id }, { shirt: [0.3 + i * 0.07, 0.4, 0.5 - i * 0.05], hair: [0.2, 0.1, 0.05], small: id === 'victor' }); F.dress(p, { id, cast: { look: {} } }, { fx: { tier: 'high' } }); return p; });
          await settle(); out.props = ps.map(p => [p._f2.persona && p._f2.persona.props.length, p._f2.props ? Object.keys(p._f2.props).length : 0]); ps.forEach((p, i) => { const W = F.wearOf(p); if (i % 3 === 0) { W.dirt = 0.7; W.sweat = 0.6; F.addBlood(p, 0.7); W.nextPaint = 0; } if (i === 1) F.addTear(p); if (i === 2 || i === 4) { F.setRainGear(p, true, true); W.wet = 1; } F.wearTick(p, 0.5, { fx: { tier: 'high' } }, { speed: 0 }, { rain: i === 2 || i === 4 ? 1 : 0, outdoors: true }, 2); });
          for (let k = 0; k < 6; k++) T.step(1); out.coat = ps.map(p => !!(p._f2.rain && p._f2.rain.coat.visible)); view(0, 1.2, 8.2, 0, 1.0, 30); T.step(2); return out; }''')
        check('wear: dirt / blood marks, tears and rain gear on the stage; persona props built', r and r['coat'][2] and r['coat'][4] and r['props'][0][0] >= 2, r)
        shot('wear')
        # lying pose: both signs, side view
        pg.evaluate('() => clearAll()')
        r = pg.evaluate('''async () => { const F = window.F, out = {}; const mkp = (x, sign) => { const p = mk('l' + sign, x, {}, { shirt: [0.5, 0.3, 0.3], hair: [0.2, 0.1, 0.05] }); F.dress(p, { id: 'l' + sign, cast: { look: {} } }, { fx: { tier: 'high' } }); p._f2.persona = null; p.group.rotation.y = 0; p._off = { x: 0, y: 0.64, z: 0 }; F.lie(p, true); p._f2.lying = { x: sign * Math.PI / 2 }; return p; };
          const ps = [mkp(-1.2, -1), mkp(1.2, 1)]; const bed = new T.THREE.Mesh(new T.THREE.BoxGeometry(0.9, 0.5, 2.0), new T.THREE.MeshLambertMaterial({ color: 0xcccccc })); bed.position.set(-1.2, 0.25, 0.9); T.scene.add(bed); const bed2 = bed.clone(); bed2.position.x = 1.2; T.scene.add(bed2); window.__beds = [bed, bed2];
          await settle(); for (let k = 0; k < 10; k++) T.step(1); out.rot = ps.map(p => +p.inner.rotation.x.toFixed(2)); out.headY = ps.map(p => { const v = new T.THREE.Vector3(); p.bones.Head.getWorldPosition(v); return [+v.y.toFixed(2), +v.z.toFixed(2)]; }); view(7, 1.6, 4.0, 0, 0.6, 26); T.step(2); return out; }''')
        print('lying', r)
        shot('lying')
        check('no page errors', not errs, errs[:5])
        b.close()
finally:
    srv.terminate()
print('FAILS', fails)
sys.exit(1 if fails else 0)
