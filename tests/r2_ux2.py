# Round 2 UX / accessibility / localisation / performance test: boots the game and exercises every round 2 UX feature
# (minimap, key rebinding F2, help F1, stats F10, toasts, sound captions, NL, a11y modes, error handling, mobile, first-time flows, perf + leak test),
# writes screenshots to shots/r2ux_*.png and asserts there are no page errors.
# Usage: PORT=9420 python tests/r2_ux2.py [--leak 2000] [--only name,name]   (GM_MOCK server is started and killed by the test)
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '9420'); BASE = f'http://127.0.0.1:{PORT}/index.html'
LEAK = int(sys.argv[sys.argv.index('--leak') + 1]) if '--leak' in sys.argv else 2000
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
fails = []
def check(name, cond, extra=''):
    print(('ok   ' if cond else 'FAIL ') + name + (' ' + str(extra) if extra and not cond else ''))
    if not cond: fails.append(name)
want = lambda n: (ONLY is None and n != 'leak') or (ONLY is not None and n in ONLY)
MAIN = ONLY is None or bool(set(ONLY) & {'help', 'keys', 'stats', 'toasts', 'sound', 'nl', 'a11y', 'minimap', 'settings', 'perf', 'errors', 'flow'})
def W(pg, js, ms=20000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception: return False
ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']
def boot(b, url, vw=960, vh=540, **kw):
    ctx = b.new_context(viewport={'width': vw, 'height': vh}, **kw); ctx.set_default_timeout(150000); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'favicon' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.goto(url); pg.wait_for_function("() => window.__game && !document.getElementById('boot')", timeout=90000); pg.wait_for_timeout(1200)
    return ctx, pg, errs
if want('i18n'):
    r = subprocess.run([sys.executable, '-X', 'utf8', os.path.join(ROOT, 'tools', 'check_i18n.py')], capture_output=True, text=True, encoding='utf-8'); print('     ' + ' | '.join(r.stdout.strip().splitlines()))
    check('tools/check_i18n.py: STR/TIPS parity, L() pairs, every engine and story sentence has a Dutch rule', r.returncode == 0, r.stdout[-400:])
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS)
        # ------------------------------------------------------------------ main session (desktop)
        errs = []
        if MAIN:
            ctx, pg, errs = boot(b, BASE + '?auto&q=low&seed=5&at=town&t=600')
            shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'r2ux_{n}.png'))
            pg.wait_for_function("() => window.__game.state === 'play'", timeout=60000); pg.evaluate("() => { window.__game.paused = false; }"); pg.wait_for_timeout(600)
            check('ux2 installed + settings extended', pg.evaluate("() => !!window.__ux2 && typeof window.__settings.keys === 'object' && 'minimap' in window.__settings && window.__settings.toastCats.system === true"))
            check('version 1.0.0 in the UI', pg.evaluate("() => document.querySelector('#title #ver').textContent.includes('v1.0.0')"))

            if want('help'):
                pg.keyboard.press('F1'); pg.wait_for_timeout(300); shot('01_help_foot')
                check('F1 opens help with on foot controls', pg.evaluate("() => !!document.querySelector('#ux2-help') && /Walk/.test(document.querySelector('#ux2-help').textContent)"))
                pg.fill('#hq', 'map'); pg.wait_for_timeout(200); check('help search filters', pg.evaluate("() => { const t = document.querySelector('#ux2-help .ux2body').textContent; return /Map/.test(t) && !/Walk/.test(t); }"))
                pg.keyboard.press('Escape'); pg.wait_for_timeout(200); check('Esc closes help and resumes', pg.evaluate("() => !document.querySelector('#ux2-help') && !window.__game.paused"))
                pg.evaluate("() => { const g = window.__game; g.inCar = true; }"); pg.keyboard.press('F1'); pg.wait_for_timeout(250); shot('02_help_car')
                check('help is context sensitive (car)', pg.evaluate("() => /Handbrake|Horn/.test(document.querySelector('#ux2-help').textContent) && !/Strengthen the talisman/.test(document.querySelector('#ux2-help').textContent)"))
                pg.keyboard.press('F1'); pg.wait_for_timeout(200); check('F1 toggles help off', pg.evaluate("() => !document.querySelector('#ux2-help')"))
                pg.evaluate("() => { window.__game.inCar = false; }")

            if want('keys'):
                pg.keyboard.press('F2'); pg.wait_for_timeout(300); check('F2 opens key bindings', pg.evaluate("() => !!document.querySelector('#ux2-keys') && document.querySelectorAll('#ux2-keys .kb').length >= 30"))
                pg.click('#ux2-keys .kb[data-id=use]'); pg.keyboard.press('KeyJ'); pg.wait_for_timeout(200); shot('03_keys_conflict')
                check('conflict detected (J is headlights)', pg.evaluate("() => !!document.querySelector('#ux2-keys .ux2warn [data-swap]') && !window.__settings.keys.use"))
                pg.click('#ux2-keys .kb[data-id=use]'); pg.keyboard.press('Escape'); pg.wait_for_timeout(100); check('Esc cancels listening without closing the panel', pg.evaluate("() => !!document.querySelector('#ux2-keys') && !document.querySelector('#ux2-keys .kb.listen')"))
                pg.click('#ux2-keys .kb[data-id=use]'); pg.keyboard.press('Digit4'); pg.wait_for_timeout(200); shot('04_keys_rebound')
                check('rebind saved in __settings.keys', pg.evaluate("() => window.__settings.keys.use === 'Digit4' && JSON.parse(localStorage.getItem('from.settings')).keys.use === 'Digit4'"))
                check('reserved key refused', (lambda: (pg.click('#ux2-keys .kb[data-id=map]'), pg.keyboard.press('F8'), pg.wait_for_timeout(150), pg.evaluate("() => !window.__settings.keys.map && /reserved/.test(document.querySelector('#ux2-keys .ux2warn').textContent)"))[-1])())
                pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
                pg.evaluate("() => { const g = window.__game; window.__pf = 0; const o = g.pressF.bind(g); g.pressF = () => { window.__pf++; return o(); }; }")
                pg.keyboard.press('Digit4'); pg.wait_for_timeout(100); a = pg.evaluate("() => window.__pf"); pg.keyboard.press('KeyF'); pg.wait_for_timeout(100); c = pg.evaluate("() => window.__pf")
                check('rebound key triggers the action, the old key does not', a == 1 and c == 1, (a, c))
                pg.evaluate("() => { window.__settings.keys = {}; window.dispatchEvent(new CustomEvent('from:settings', { detail: window.__settings })); }")

            if want('stats'):
                pg.evaluate("() => { window.__game.items.push('Stone'); }")
                for _ in range(8): pg.evaluate("() => { window.__game.player.x += 4; }"); pg.wait_for_timeout(120)
                pg.wait_for_timeout(300)
                pg.keyboard.press('F10'); pg.wait_for_timeout(300); shot('05_stats')
                check('F10 stats screen', pg.evaluate("() => !!document.querySelector('#ux2-stats') && /Play time/.test(document.querySelector('#ux2-stats').textContent)"))
                check('stats count distance + items', pg.evaluate("() => { const s = window.__ux2.stats.ses; return s.dist >= 20 && s.items >= 1 && s.playSec > 0.3; }"), pg.evaluate("() => JSON.stringify(window.__ux2.stats.ses)"))
                pg.keyboard.press('Escape'); pg.wait_for_timeout(150)

            if want('toasts'):
                pg.evaluate("() => { const g = window.__game; g.say('system', '+ Bandages'); g.say('system', 'Achievement: First night - Survive a night.'); g.say('system', 'Game saved.'); g.say('system', 'Press F to get out.'); g.say('narrator', 'A story line stays in the log.'); }"); pg.wait_for_timeout(500); shot('06_toasts')
                check('stacked toasts with icons', pg.evaluate("() => document.querySelectorAll('#toasts .toast').length === 4 && document.querySelectorAll('#toasts .toast svg').length === 4"))
                check('system lines leave the log, story stays', pg.evaluate("() => { const t = Array.from(document.querySelectorAll('#log .l')).map(e => e.textContent).join('|'); return /story line/.test(t) && !/Bandages/.test(t); }"))
                pg.evaluate("() => { window.__settings.toastCats.item = false; document.querySelector('#toasts').innerHTML = ''; window.__game.say('system', '+ Planks'); }"); pg.wait_for_timeout(200)
                check('muted category shows nothing', pg.evaluate("() => document.querySelectorAll('#toasts .toast').length === 0 && !/Planks/.test(document.querySelector('#log').textContent)"))
                pg.evaluate("() => { window.__settings.toastCats.item = true; }")

            if want('sound'):
                pg.evaluate("() => { window.__settings.soundCaptions = true; const g = window.__game; g.camYaw = 0; g.state = 'play'; window.dispatchEvent(new CustomEvent('from:sound', { detail: { name: 'creature_growl', x: g.player.x - 20, z: g.player.z } })); }")
                t = pg.evaluate("() => document.querySelector('#ux2caps').textContent"); shot('07_captions'); check('sound caption with direction arrow', 'creature growl' in t and 'left' in t and ('←' in t or '↖' in t or '↙' in t), t)
                pg.wait_for_timeout(2800)
                pg.evaluate("() => { const g = window.__game; g.audio.creak(g.player.x + 10, g.player.z - 0.2); g.audio.doorShut(g.player.x, g.player.z + 15); }")
                t = pg.evaluate("() => document.querySelector('#ux2caps').textContent"); check('audio methods publish from:sound (door creak / slam)', 'door creaks' in t and 'door slams' in t, t)

            if want('nl'):
                pg.evaluate("() => { window.__settings.soundCaptions = false; const g = window.__game; g.lang = 'nl'; window.__settings.lang = 'nl'; window.dispatchEvent(new CustomEvent('from:settings', { detail: window.__settings })); g.say('narrator', 'You land hard.'); g.say('system', 'You find: Bandages.'); }"); pg.wait_for_timeout(300)
                check('live switch: hard coded English sentences read Dutch', pg.evaluate("() => /Je komt hard terecht/.test(document.querySelector('#log').textContent) && /Je vindt: Verband/.test(document.querySelector('#toasts').textContent)"))
                pg.keyboard.press('F1'); pg.wait_for_timeout(250); check('help panel in Dutch', pg.evaluate("() => /Lopen/.test(document.querySelector('#ux2-help').textContent)")); shot('08_help_nl')
                pg.evaluate("() => { const g = window.__game; g.lang = 'en'; window.__settings.lang = 'en'; window.dispatchEvent(new CustomEvent('from:settings', { detail: window.__settings })); }"); pg.wait_for_timeout(250)
                check('help re-renders live back to English', pg.evaluate("() => /Walk/.test(document.querySelector('#ux2-help').textContent)")); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)

            if want('a11y'):
                pg.evaluate("() => { const s = window.__settings; s.highContrast = true; s.largePrompt = true; s.dyslexia = true; s.outlines = true; s.screenReader = true; window.dispatchEvent(new CustomEvent('from:settings', { detail: s })); }"); pg.wait_for_timeout(200)
                check('a11y classes on <html>', pg.evaluate("() => ['hc', 'lp', 'dys', 'ol'].every(c => document.documentElement.classList.contains(c))"))
                # put an NPC right next to the player so a prompt + outline exist
                pg.evaluate("() => { const g = window.__game, n = g.npcs.find(n => n.alive); n.x = g.player.x + 1.4; n.z = g.player.z; n.level = 0; g.placeNpc(n); }"); W(pg, "() => window.__game.interact && window.__game.scene.children.some(o => o.type === 'BoxHelper' && o.visible)")
                n0 = pg.evaluate("() => window.__game.scene.children.filter(o => o.type === 'BoxHelper' || o.type === 'LineSegments').length")
                check('interactable outline (BoxHelper) appears with the prompt', pg.evaluate("() => !!window.__game.interact && window.__game.scene.children.some(o => o.type === 'BoxHelper' && o.visible)"), n0)
                shot('09_a11y_hc')
                pg.evaluate("() => { window.__game.say('narrator', 'Screen reader line.'); }")
                check('live region announces', W(pg, "() => document.getElementById('ux2live').textContent.includes('Screen reader line')"))
                pg.evaluate("() => { const s = window.__settings; s.highContrast = s.largePrompt = s.dyslexia = s.outlines = s.screenReader = false; window.dispatchEvent(new CustomEvent('from:settings', { detail: s })); }")

            if want('minimap'):
                pg.evaluate("() => { window.__settings.minimap = true; window.__game.camYaw = 0.8; }"); W(pg, "() => !document.getElementById('minimapx').hidden"); pg.wait_for_timeout(1500); shot('10_minimap_rot')
                check('minimap visible + drawn', pg.evaluate("() => { const c = document.getElementById('minimapx'); if (c.hidden) return false; const d = c.getContext('2d').getImageData(c.width / 2 | 0, c.height / 2 | 0, 1, 1).data; return d[3] > 0; }"))
                pg.evaluate("() => { window.__settings.minimapRotate = false; window.__settings.minimapSize = 'l'; }"); shot('11_minimap_north')
                check('minimap size setting', W(pg, "() => document.getElementById('minimapx').style.width === '212px'"))
                pg.evaluate("() => { window.__settings.minimap = false; window.__settings.minimapRotate = true; window.__settings.minimapSize = 'm'; }")

            if want('settings'):
                pg.keyboard.press('Escape'); pg.wait_for_timeout(300); pg.click('#pausex [data-a=set]'); pg.wait_for_timeout(300)
                check('settings panel has the round 2 rows', pg.evaluate("() => { const t = document.querySelector('#setp').textContent; return /Minimap/.test(t) && /Notifications/.test(t) && /Sound captions/.test(t) && /High contrast/.test(t) && /Interface scale/.test(t) && /Performance preset/.test(t); }"))
                pg.evaluate("() => document.querySelector('#setp .panel').scrollTop = 1400"); shot('12_settings'); pg.keyboard.press('Escape'); pg.wait_for_timeout(150); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
                pg.evaluate("() => { const g = window.__game; if (g.paused) g.paused = false; }")

            if want('perf'):
                pg.wait_for_timeout(1500); st = pg.evaluate("() => window.__ux2.X.perf.stats()"); print('     perf', json.dumps({k: (round(v, 1) if isinstance(v, float) else v) for k, v in st.items()}))
                check('frame stats available', st['frameMs'] > 0 and st['geometries'] > 0)
                check('dev overlay hook window.__devStats', pg.evaluate("() => Array.isArray(window.__devStats) && window.__devStats.length >= 1 && /frame/.test(String(window.__devStats[0]()))"))
                r = pg.evaluate("""async () => { const X = window.__ux2.X, g = window.__game, f = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); X.perf.cullScan(); X.perf.setCulling(false); await f(); const a = g.renderer.info.render.triangles, ca = g.renderer.info.render.calls; X.perf.setCulling(true); await f(); const b = g.renderer.info.render.triangles, cb = g.renderer.info.render.calls; return [a, b, ca, cb, X.perf.culledCount()]; }""")
                print('     culling tris/calls off -> on', r)
                check('frustum culling of forest chunks reduces drawn triangles', r[4] > 0 and r[1] < r[0], r)
                pg.evaluate("() => window.__ux2.X.perf.showHud(true)"); pg.wait_for_timeout(900); shot('13_perfhud'); pg.evaluate("() => window.__ux2.X.perf.showHud(false)")

            if want('errors'):
                # error overlay with a copyable report, secrets redacted
                pg.evaluate("() => { window.__ux2early.note('fetch failed token=abcdef0123456789abcdef0123456789 for https://example.com/a?b=c'); window.__ux2early.overlay('A problem occurred', 'test', false); }"); pg.wait_for_timeout(200); shot('14_error_overlay')
                rep = pg.evaluate("() => document.querySelector('#ux2err textarea').value")
                check('error report has version + browser, no secrets', 'FROM 1.0.0' in rep and 'browser:' in rep and 'abcdef0123456789' not in rep and 'cookie' not in rep.lower(), rep[:300])
                pg.evaluate("() => document.querySelector('#ux2err .row button').click()"); pg.evaluate("() => document.getElementById('ux2err').remove()")
                # WebGL context lost + restore
                pg.evaluate("() => { const gl = window.__game.renderer.getContext(); window.__lose = gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); }"); check('webgl context lost shows a banner and pauses', W(pg, "() => !document.getElementById('ux2gl').hidden && window.__game.paused === true", 15000)); shot('15_gl_lost')
                pg.evaluate("() => window.__lose.restoreContext()")
                check('webgl context restored: banner gone, game resumes', W(pg, "() => document.getElementById('ux2gl').hidden && window.__game.paused === false", 30000))
                # offline banner
                ctx.set_offline(True); pg.evaluate("async () => { await window.__ux2.X.pingServer(); await window.__ux2.X.pingServer(); }"); pg.wait_for_timeout(300); shot('16_offline')
                check('offline banner when the server is unreachable', pg.evaluate("() => !document.getElementById('ux2off').hidden"))
                ctx.set_offline(False); pg.evaluate("async () => { await window.__ux2.X.pingServer(); }"); pg.wait_for_timeout(300)
                check('offline banner hides again', pg.evaluate("() => document.getElementById('ux2off').hidden"))

            if want('flow'):
                r = pg.evaluate("async () => { const o = {}; for (const u of ['./engine/manifest.webmanifest', './engine/changelog.json', './engine/icons/icon-192.png', './engine/icons/icon-512.png', './engine/icon.svg']) { const r = await fetch(u); o[u] = r.status + ' ' + r.headers.get('content-type'); } return o; }")
                check('manifest, changelog and icons are served', all(v.startswith('200') for v in r.values()) and 'manifest' in r['./engine/manifest.webmanifest'], r)
                check('manifest linked from the page', pg.evaluate("() => !!document.querySelector('link[rel=manifest]') && !!document.querySelector('meta[name=theme-color]')"))
                pg.evaluate("() => { const g = window.__game; g.save(); }"); s = pg.evaluate("() => JSON.parse(localStorage.getItem('from.save'))"); check('save carries a summary (day, place, hp)', bool(s and s.get('ux2') and 'hp' in s['ux2'] and 'place' in s['ux2']), s and s.get('ux2'))
                nsave = pg.evaluate("() => localStorage.getItem('from.save')")
            ctx.close()

        # ------------------------------------------------------------------ title screen with a save: Continue summary + what's new (no ?auto)
        if want('flow'):
            ctx, pg, errs2 = boot(b, BASE + '?q=low')
            pg.evaluate("(s) => { localStorage.setItem('from.save', s); localStorage.setItem('from.onboarded', '1'); localStorage.setItem('from.seenVersion', '0.9.0'); }", nsave); pg.reload(timeout=180000); pg.wait_for_function("() => window.__game && !document.getElementById('boot')", timeout=90000); pg.wait_for_timeout(2200)
            shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'r2ux_{n}.png'))
            t = pg.evaluate("() => (document.querySelector('#bcont .csum') || {}).textContent || ''"); check('Continue shows the save summary', 'Day' in t and 'Health' in t, t)
            check("'What is new' card shown once for a returning player on a new version", pg.evaluate("() => !!document.querySelector('#ux2-whatsnew') && /v1\\.0\\.0/.test(document.querySelector('#ux2-whatsnew').textContent)")); shot('18_whatsnew')
            pg.keyboard.press('Escape'); pg.wait_for_timeout(300); shot('17_title_continue'); pg.reload(timeout=180000); pg.wait_for_function("() => window.__game && !document.getElementById('boot')", timeout=90000); pg.wait_for_timeout(2000)
            check("'What is new' not shown again on the same version", pg.evaluate("() => !document.querySelector('#ux2-whatsnew')"))
            pg.click('#bnew'); pg.wait_for_timeout(500); check('What is new reachable from the title', pg.evaluate("() => !!document.querySelector('#ux2-whatsnew')"))
            errs += errs2; ctx.close()

        # ------------------------------------------------------------------ unsupported browser message
        if want('errors'):
            ctx = b.new_context(viewport={'width': 800, 'height': 450}); pg = ctx.new_page(); pg.add_init_script("delete HTMLScriptElement.supports;")
            pg.goto(BASE + '?q=low'); pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(OUT, 'r2ux_19_unsupported.png'))
            check('unsupported browser message', pg.evaluate("() => !!document.getElementById('ux2err') && /cannot run the game/.test(document.getElementById('ux2err').textContent)")); ctx.close()
            # asset load failure: block the models, the game still boots and tells the player
            ctx = b.new_context(viewport={'width': 800, 'height': 450}); pg = ctx.new_page(); e3 = []; pg.on('pageerror', lambda e: e3.append(str(e)))
            pg.route('**/assets/models/**', lambda r: r.abort()); pg.goto(BASE + '?auto&q=low'); pg.wait_for_function("() => window.__game && !document.getElementById('boot')", timeout=90000); pg.wait_for_timeout(4500); pg.screenshot(path=os.path.join(OUT, 'r2ux_20_assets_blocked.png'))
            check('missing models: game still boots, player is told', pg.evaluate("() => window.__game.state === 'play' && (window.__ux2.X.assetFallback || []).length > 0") and not e3, e3); ctx.close()

        # ------------------------------------------------------------------ mobile
        if want('mobile'):
            ctx, pg, errs3 = boot(b, BASE + '?auto&q=low&seed=5&at=town&t=600', 740, 360, has_touch=True, is_mobile=True, device_scale_factor=2, user_agent='Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36')
            pg.add_init_script("window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true; };")
            pg.reload(timeout=180000); pg.wait_for_function("() => window.__game && !document.getElementById('boot')", timeout=90000); pg.wait_for_timeout(1500)
            pg.evaluate("() => { window.__game.paused = false; }"); pg.wait_for_timeout(800)
            check('touch controls visible, phone preset on', pg.evaluate("() => !document.getElementById('touch').hidden && document.documentElement.classList.contains('phone')"))
            pg.evaluate("() => { window.__game.hurtPlayer(12, null, 'test'); }"); check('vibrates on hit', pg.evaluate("() => window.__vib.length >= 1"))
            pg.evaluate("() => { const g = window.__game, n = g.npcs.find(n => n.alive); n.x = g.player.x + 1.4; n.z = g.player.z; n.level = 0; g.placeNpc(n); window.__pf = 0; const o = g.pressF.bind(g); g.pressF = () => { window.__pf++; return o(); }; }"); W(pg, "() => !document.getElementById('promptx').hidden", 90000); pg.wait_for_timeout(300)
            box = pg.evaluate("() => { const r = document.getElementById('promptx').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, document.getElementById('promptx').hidden]; }")
            if not box[2]: pg.touchscreen.tap(box[0], box[1]); pg.wait_for_timeout(300)
            check('tap the prompt = interact', pg.evaluate("() => window.__pf >= 1"), box)
            pg.evaluate("() => { window.__settings.minimap = true; window.__settings.uiScale = 1.2; window.dispatchEvent(new CustomEvent('from:settings', { detail: window.__settings })); }"); pg.wait_for_timeout(600); pg.screenshot(path=os.path.join(OUT, 'r2ux_21_mobile.png'))
            check('ui scale applied', pg.evaluate("() => getComputedStyle(document.documentElement).getPropertyValue('--us').trim() === '1.2'"))
            # pinch zoom on the map
            pg.evaluate("() => { const g = window.__game; g.toggleMap(); window.__span0 = g.mapSpan; }"); pg.wait_for_timeout(300)
            pg.evaluate("""() => { const cv = document.querySelector('#map canvas'), r = cv.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2; const ev = (t, id, x) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: cy, bubbles: true, pointerType: 'touch' }));
              ev('pointerdown', 1, cx - 40); ev('pointerdown', 2, cx + 40); for (let i = 1; i <= 8; i++) { ev('pointermove', 1, cx - 40 - i * 12); ev('pointermove', 2, cx + 40 + i * 12); } ev('pointerup', 1, 0); ev('pointerup', 2, 0); }""")
            check('pinch spreads fingers = map zooms in', pg.evaluate("() => window.__game.mapSpan < window.__span0"), pg.evaluate("() => [window.__span0, window.__game.mapSpan]"))
            pg.evaluate("() => window.__game.toggleMap()")
            ctx.close()
            ctx = b.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True); pg = ctx.new_page(); pg.goto(BASE + '?auto&q=low&seed=5&at=town'); pg.wait_for_function("() => window.__game && !document.getElementById('boot')", timeout=90000); pg.wait_for_timeout(2500)
            pg.evaluate("() => { window.__game.paused = false; }"); pg.wait_for_timeout(2200); pg.screenshot(path=os.path.join(OUT, 'r2ux_22_portrait.png'))
            check('portrait: rotate hint', pg.evaluate("() => !document.getElementById('ux2rot').hidden")); ctx.close()

        # ------------------------------------------------------------------ memory leak test: teleport for N frames, geometry + texture counts must not grow
        if want('leak'):
            ctx, pg, errs4 = boot(b, BASE + '?auto&q=low&seed=5&at=town&t=600', 320, 180)
            pg.evaluate("() => { window.__game.paused = false; }"); pg.wait_for_timeout(1500)
            r = pg.evaluate(f"() => window.__ux2.X.perf.leak({LEAK}, 40)", ) if False else pg.evaluate("(n) => window.__ux2.X.perf.leak(n, 40)", LEAK)
            print('     leak', json.dumps(r))
            s = r['samples']; base_geo, base_tex = s[0]['geo'], s[0]['tex']
            check(f'no geometry leak over {LEAK} frames of teleporting (uploaded geometries that nothing in the scene uses any more)', s[-1]['lost'] <= s[0]['lost'] + 10, [(x['lost'], x['top'][:2]) for x in s])
            check(f'settled geometry count stays bounded ({LEAK} frames)', s[-1]['geo'] <= base_geo * 1.3 + 20, [x['geo'] for x in s])
            check(f'no texture growth over {LEAK} frames of teleporting', s[-1]['tex'] <= base_tex + 6 and max(x['tex'] for x in s) <= base_tex + 12, [x['tex'] for x in s])
            check(f'no shader program growth over {LEAK} frames', s[-1]['prog'] <= s[0]['prog'] + 6, [x['prog'] for x in s])
            errs += errs4; ctx.close()
        errs += errs3 if 'errs3' in dir() else []
        try: b.close()
        except Exception: pass
    check('no page errors', not errs, errs[:6])
finally:
    srv.kill()
print('FAILED: ' + ', '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
