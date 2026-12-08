# Polished UI test: opens every screen (title, difficulty, onboarding, HUD, dialogue + history, journal tabs, map with markers, dawn card,
# pause, settings, slots, controls, credits, touch layout, gamepad), writes screenshots to shots/ui_*.png and asserts no page errors.
# Usage: PORT=9051 python tests/polish_ui.py
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '9051'); URL = f'http://127.0.0.1:{PORT}/index.html'
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
fails = []
def check(name, cond, extra=''):
    print(('ok   ' if cond else 'FAIL ') + name + (' ' + str(extra) if extra and not cond else '')); 
    if not cond: fails.append(name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = b.new_context(viewport={'width': 1024, 'height': 576}); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'favicon' not in m.text else None)
        shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'ui_{n}.png'))
        pg.goto(URL); pg.wait_for_function("() => window.__game && !document.getElementById('boot')", timeout=60000); pg.wait_for_timeout(2500)
        shot('01_title'); check('title visible', pg.evaluate("() => !window.__game.ui.title.hidden && !!document.querySelector('#title .tmenu')"))
        pg.click('#bset'); pg.wait_for_timeout(300); shot('02_settings'); check('settings panel', pg.evaluate("() => !!document.querySelector('#setp') && !!window.__settings"))
        pg.evaluate("() => { const r = document.querySelector('#setp input[type=range]'); r.value = 80; r.dispatchEvent(new Event('input', {bubbles:true})); }")
        check('fov setting applied', pg.evaluate("() => window.__settings.fov === 80 && JSON.parse(localStorage.getItem('from.settings')).fov === 80"))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200); check('Esc closes settings', pg.evaluate("() => !document.querySelector('#setp')"))
        pg.click('#bctl'); pg.wait_for_timeout(200); shot('03_controls'); pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
        pg.click('#bcred'); pg.wait_for_timeout(200); shot('04_credits'); pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
        pg.click('#bstart'); pg.wait_for_timeout(300); shot('05_difficulty'); check('difficulty picker', pg.evaluate("() => document.querySelectorAll('.diff').length === 4"))
        pg.click('.diff[data-k=hard]'); pg.click('[data-x=go]'); pg.wait_for_function("() => window.__game.state === 'play'", timeout=60000); pg.wait_for_timeout(1500)
        shot('06_onboarding'); check('onboarding shown + pauses', pg.evaluate("() => !!document.querySelector('#onb') && window.__game.paused === true"))
        pg.keyboard.press('Enter'); pg.wait_for_timeout(300); check('onboarding dismissed + remembered', pg.evaluate("() => !document.querySelector('#onb') && !window.__game.paused && localStorage.getItem('from.onboarded') === '1'"))
        check('difficulty stored', pg.evaluate("() => window.__settings.difficulty === 'hard'"))
        pg.wait_for_timeout(3000); shot('07_hud_day')
        # HUD content
        h = pg.evaluate("() => ({hp: document.querySelector('.hp .x').textContent, clock: document.querySelector('#hudx .tm').textContent, compass: document.getElementById('compassx').width > 0})"); check('HUD populated', h['compass'] and h['hp'] == '100', h)
        # interaction prompt + damage indicator + night
        pg.evaluate("() => { const g = window.__game; g.clock.min = 1100; g.lastMinute = 1100; g.flags.arrivedTown = true; g.inCar = false; g.player.x = 0; g.player.z = 12; g.hurtPlayer(10, { x: g.player.x + 5, z: g.player.z }, 'beaten'); g.items.push('Bandages'); g.say('npc', 'Get inside. Now.', 'boyd'); window.__wedge = document.querySelectorAll('#hurtx .w').length; window.__sub = document.querySelectorAll('#subs .s').length; }")
        pg.wait_for_timeout(500); shot('08_hud_hurt'); check('hurt wedge', pg.evaluate("() => window.__wedge >= 1"))
        check('subtitle shown', pg.evaluate("() => window.__sub >= 1"))
        pg.evaluate("() => { const g = window.__game; g.clock.min = 1000; g.carried = null; const n = (g.npcs.find(n => n.id === 'boyd') || g.npcs[0]); n.override = { pos: [n.x, n.z], until: 1e9 }; g.player.x = n.x + 1.2; g.player.z = n.z + 1.2; g.update(0.2); g.update(0.2); g.updateHud(1); }")
        pg.wait_for_timeout(400); shot('09_prompt'); print('prompt:', pg.evaluate("() => document.getElementById('promptx').textContent"))
        # dialogue
        pg.evaluate("() => { const g = window.__game; const n = (g.npcs.find(n => n.id === 'boyd') || g.npcs[0]); g.openDialog(n); }"); pg.wait_for_timeout(300)
        pg.evaluate("() => window.__game.talk('Where can I sleep tonight?')"); pg.wait_for_timeout(1800); shot('10_dialogue')
        full = pg.evaluate("() => ({tx: document.getElementById('dlgtxt').textContent, tw: document.getElementById('dlgtw').textContent, port: !!document.querySelector('#dlg .portrait svg')})"); check('dialogue: portrait + typewriter text', full['port'] and len(full['tw']) > 0 and full['tx'].startswith(full['tw'][:5]), full)
        pg.evaluate("() => window.__uiplus.toggleHistory()"); pg.wait_for_timeout(250); shot('11_history'); check('history log', pg.evaluate("() => document.querySelectorAll('#histx .hl').length >= 2"))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(150); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        check('esc closes history then dialogue', pg.evaluate("() => !document.querySelector('#histx') && !window.__game.talking && !window.__game.paused"))
        # journal tabs
        pg.keyboard.press('Tab'); pg.wait_for_timeout(300); shot('12_journal_log')
        pg.click('.tabs button[data-t=board]'); pg.wait_for_timeout(300); shot('13_journal_board'); check('board graph', pg.evaluate("() => !!document.getElementById('board') && document.querySelectorAll('.person').length > 3"))
        pg.click('.tabs button[data-t=notes]'); pg.wait_for_timeout(200); shot('14_journal_notes'); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
        # map with markers
        pg.keyboard.press('KeyM'); pg.wait_for_timeout(500); pg.click('#map canvas', position={'x': 400, 'y': 300}); pg.click('.mtools button[data-k=danger]'); pg.click('#map canvas', position={'x': 250, 'y': 400}); pg.wait_for_timeout(300); shot('15_map')
        check('markers placed', pg.evaluate("() => (window.__game.flags.markers || []).length === 2"))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
        # dawn card
        pg.evaluate("() => { const g = window.__game; g.clock.min = 6 * 60 + 39; g.lastMinute = -1; g.flags['dawn' + g.clock.day] = false; for (let i = 0; i < 80; i++) g.update(1/30); }"); pg.wait_for_function("() => !window.__game.ui.sum.hidden", timeout=20000); pg.wait_for_timeout(300); shot('16_dawn'); check('dawn card', pg.evaluate("() => !window.__game.ui.sum.hidden && !!document.querySelector('#summary .dawn')"))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
        # pause
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300); shot('17_pause'); check('Esc opens pause', pg.evaluate("() => window.__game.paused === true && !!document.querySelector('#pausex')"))
        t0 = pg.evaluate("() => window.__game.clock.min"); pg.wait_for_timeout(800); check('time frozen while paused', pg.evaluate("(t) => window.__game.clock.min === t", t0))
        pg.click('#pausex [data-a=save]'); pg.wait_for_timeout(200); pg.click('.slot:nth-child(2) button'); pg.wait_for_timeout(200); shot('18_slots'); check('slot saved', pg.evaluate("() => !!JSON.parse(localStorage.getItem('from.slots') || '{}')[1]"))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(100); pg.click('#pausex [data-a=set]'); pg.wait_for_timeout(200)
        pg.evaluate("() => { const sel = document.querySelector('#setp select'); sel.value = 'low'; sel.dispatchEvent(new Event('change', {bubbles:true})); document.querySelectorAll('#setp .sw input').forEach(i => { if (i.checked === false) { i.click(); } }); }"); pg.wait_for_timeout(600); shot('19_settings_ingame')
        s = pg.evaluate("() => window.__settings"); check('settings: quality applied', s['quality'] == 'low' and pg.evaluate("() => window.__game.fx.setting") == 'low', s)
        check('settings: accessibility classes', pg.evaluate("() => document.documentElement.classList.contains('cb') && document.documentElement.classList.contains('rm')"))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(100); pg.keyboard.press('Escape'); pg.wait_for_timeout(200); check('resume via Esc', pg.evaluate("() => window.__game.paused === false && !document.querySelector('.modal')"))
        pg.wait_for_timeout(1200); shot('20_hud_cb')
        # text scale
        pg.evaluate("() => { window.__settings.textScale = 1.3; document.documentElement.style.setProperty('--ts', 1.3); }"); pg.wait_for_timeout(200); shot('21_large_text'); pg.evaluate("() => { window.__settings.textScale = 1; document.documentElement.style.setProperty('--ts', 1); window.__settings.colorblind = false; document.documentElement.classList.remove('cb'); }")
        # gamepad: mock a pad, hold stick forward and press A near an interactable
        pg.evaluate("""() => { window.__pad = { connected: true, id: 'mock', axes: [0, -1, 0.5, 0], buttons: Array.from({length: 17}, () => ({ pressed: false })) }; navigator.getGamepads = () => [window.__pad]; }""")
        z0 = pg.evaluate("() => window.__game.player.z"); pg.wait_for_timeout(700); check('gamepad stick moves the player', pg.evaluate("(z) => Math.abs(window.__game.player.z - z) > 0.3 || window.__game.keys.KeyW === true", z0))
        pg.evaluate("() => { window.__pad.axes = [0, 0, 0, 0]; }"); pg.wait_for_timeout(200)
        pg.evaluate("() => { window.__pad.buttons[9].pressed = true; }"); pg.wait_for_timeout(250); pg.evaluate("() => { window.__pad.buttons[9].pressed = false; }"); pg.wait_for_timeout(150); check('gamepad Start opens pause', pg.evaluate("() => window.__game.paused === true"))
        pg.evaluate("() => { window.__pad.buttons[9].pressed = true; }"); pg.wait_for_timeout(250); pg.evaluate("() => { window.__pad.buttons[9].pressed = false; }"); pg.wait_for_timeout(150); check('gamepad Start resumes', pg.evaluate("() => window.__game.paused === false"))
        pg.evaluate("() => { navigator.getGamepads = () => []; }")
        check('no page errors (desktop)', not errs, errs[:4]); errs.clear()
        # ---- touch / phone layout
        pg.close(); ctx.close()
        tctx = b.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, device_scale_factor=1); tp = tctx.new_page(); terrs = []
        tp.on('pageerror', lambda e: terrs.append(str(e)))
        tp.goto(URL + '?q=low&auto=1&at=town'); tp.wait_for_function("() => window.__game && window.__game.state === 'play'", timeout=60000); tp.wait_for_timeout(2500)
        tp.screenshot(path=os.path.join(OUT, 'ui_22_touch.png'), timeout=120000); check('touch controls visible on phone', tp.evaluate("() => !document.getElementById('touch').hidden && document.querySelectorAll('#touch .tb').length >= 8"))
        yaw0 = tp.evaluate("() => window.__game.camYaw")
        tp.evaluate("""() => { const lp = document.querySelector('#touch .look'); const mk = (t, x, y) => lp.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true })); lp.setPointerCapture = () => {}; mk('pointerdown', 600, 200); mk('pointermove', 660, 200); }""")
        check('touch look pad turns the camera', tp.evaluate("(y) => Math.abs(window.__game.camYaw - y) > 0.05", yaw0))
        tp.evaluate("() => { const st = document.querySelector('#touch .stick'); st.setPointerCapture = () => {}; const r = st.getBoundingClientRect(); st.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, clientX: r.left + 66, clientY: r.top + 5, bubbles: true })); }"); tp.wait_for_timeout(300)
        check('touch stick sets W', tp.evaluate("() => window.__game.keys.KeyW === true")); tp.screenshot(path=os.path.join(OUT, 'ui_23_touch_move.png'), timeout=120000)
        check('no page errors (touch)', not terrs, terrs[:4])
        b.close()
finally:
    srv.terminate()
print('FAILED: ' + ', '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
