# Systems II (round 2) test: interaction wheel, needs, stamina/jump/vault/ladder, fire, radio + phone, durability + loot, colony, secrets, quick use, wounds, skills, save v2.
# Run: PORT=9400 python tests/r2_sys2.py   (starts its own GM_MOCK server, one browser, kills both). The page script lives in tests/r2_sys2.js.
# Prints a JSON report plus PASS/FAIL lines; exits 1 on a FAIL.
import subprocess, time, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); PORT = os.environ.get('PORT', '9400'); OUT = os.path.join(ROOT, 'shots'); os.makedirs(OUT, exist_ok=True)
JS = open(os.path.join(ROOT, 'tests', 'r2_sys2.js'), encoding='utf8').read()
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.2)
fails = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (' ' + json.dumps(extra)[:700] if extra and not cond else ''))
    if not cond: fails.append(name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3', timeout=120000, wait_until='commit'); [pg.wait_for_timeout(1000) for _ in range(90) if not pg.evaluate("() => !!(window.__game && window.__game.state === 'play')")]; pg.wait_for_timeout(1500)
        r = pg.evaluate(JS)
        if os.environ.get('VERBOSE'): print(json.dumps(r, indent=1)[:8000])
        def g(*path):
            x = r
            for k in path:
                x = x.get(k) if isinstance(x, dict) else None
                if x is None: return None
            return x
        n = g('needs') or {}; m = g('move') or {}; f = g('fire') or {}; me = g('media') or {}; it = g('items') or {}; c = g('colony') or {}; s = g('secrets') or {}; h = g('hotbar') or {}; wd = g('wounds') or {}; k = g('skills') or {}; sv = g('save') or {}
        check('boot ok', g('boot', 'errors') == 0 and (g('boot', 'things') or 0) > 20, g('boot'))
        check('wheel opens on an NPC', g('wheel', 'open') and g('wheel', 'type') == 'npc' and g('wheel', 'visible'), g('wheel'))
        check('wheel has talk/trade/give/steal/invite', all(a in (g('wheel', 'ids') or []) for a in ['talk', 'trade', 'give', 'steal', 'invite', 'inspect_npc', 'self']), g('wheel', 'ids'))
        check('wheel activates and closes, self wheel, custom action', g('wheel', 'closedAfter') and g('wheel', 'selfType') == 'self' and 's_eat' in (g('wheel', 'selfIds') or []) and g('wheel', 'custom') and g('wheel', 'customRan'), g('wheel'))
        check('steal gives an item and trains sneaking', (g('wheel', 'stole') or 0) >= 1 and (g('wheel', 'sneakXp') or 0) > 0, g('wheel'))
        check('food and water restore needs', n.get('hungerUp') and n.get('thirstUp') and n.get('emptyBottle'), n)
        check('needs decay over time and scale with difficulty', (n.get('decay') or 0) > 3 and n.get('diffScale', [0, 0, 0])[0] < 1 < n.get('diffScale', [0, 0, 0])[2], n)
        check('food spoils over days', n.get('rotted'), n)
        check('cooking at a stove and boiling water', n.get('hasStove') and n.get('cooked') and n.get('boiled') and (n.get('cookXp') or 0) > 0, n)
        check('starving hurts, needs can be switched off', n.get('starveHurt') and n.get('offStable'), n)
        check('sprint drains stamina and winded stops it', m.get('staminaAfter', 100) < 60 and m.get('exhausted') and m.get('speedWhenWinded', 9) < m.get('sprintSpeed', 0) and m.get('recovered', 0) > 50, m)
        check('jump works, fracture blocks it', (m.get('jumpVy') or 0) > 3 and m.get('landed') and m.get('fractureNoJump'), m)
        check('vault over a low fence', m.get('vaulting') and m.get('vaulted'), m)
        check('ladder up and down', m.get('hasLookout') and m.get('climbing') and m.get('onDeck') and m.get('down') and 'ladder' in (m.get('ladderLabel') or '').lower(), m)
        check('campfire placed, lights, repels creatures', f.get('placed') and f.get('lightOn') and (f.get('creatureRepelled') or 0) > 1, f)
        check('fuel burns, burns out, relights', (f.get('fuelBurnt') or 0) > 50 and f.get('burnedOut') and f.get('relit'), f)
        check('lantern burns with fuel and wears', f.get('held') and (f.get('lanternBurns') or 0) > 20 and f.get('putOut'), f)
        check('building fire damages and spreads from a campfire', f.get('burning') and (f.get('burnDamage') or 0) > 3 and f.get('cleared') and f.get('spread'), f)
        check('radio talks on its channels', me.get('on') and (me.get('radioLines') or 0) >= 2 and me.get('off'), me)
        check('phone photo: subject, event, album, journal', me.get('photo') and me.get('event') and (me.get('albumLen') or 0) >= 1 and me.get('journal') and 'person' in (me.get('subject') or ''), me)
        check('weapons wear and break, repair restores', (it.get('worn') or 0) > 0.5 and it.get('brokenBlocks') and it.get('fix') and it.get('fixedTo') == 50, it)
        check('loot table by location and rarity', it.get('clinicHasMed') and it.get('dinerFood') and it.get('rarity') == [0, 2, 2] and it.get('invDecor') and it.get('carFixed'), it)
        check('projects start and grow visibly', c.get('started') and c.get('visibleGrow') and (c.get('worked') or 0) > 5, c)
        check('well, tower with ladder, garden plot, walls', c.get('wellThing') and c.get('towerLadder') and c.get('towerPlatform') and c.get('gardenPlot') == 1 and c.get('walls'), c)
        check('colony survives save and load', c.get('afterLoad') == c.get('kinds0') and c.get('afterLoadPlatform') and c.get('wellAfter'), c)
        check('secret kinds and searchables exist', len(s.get('kinds') or []) >= 2 and (s.get('searchables') or 0) > 5, s)
        check('bookcase secret door opens with a search bar and gives a stash', s.get('bar') and s.get('open') == 'open' and s.get('hingeTurned') and (s.get('stash') or 0) >= 2 and s.get('looted') == 'looted', s)
        check('searchable furniture, loose plank, cancel', (s.get('searchedLabel') or '').startswith('Already') and s.get('plankNoticed') and s.get('cancelled'), s)
        check('hotbar cycles and E uses', h.get('sixMax') and h.get('cycled') and h.get('back') and h.get('eUsed') and h.get('bar'), h)
        check('bleeding, fracture, bandage, splint', wd.get('bleed') and wd.get('fracture') and (wd.get('bleedHurts') or 0) > 0.5 and wd.get('bandaged') and wd.get('splinted') and wd.get('splintShorter'), wd)
        check('infection grows, antibiotics help, medic cures', wd.get('infected') and (wd.get('infGrows') or 0) > 20 and (wd.get('abxHelps') or 0) > 30 and wd.get('medic'), wd)
        check('wound chance scales with difficulty', (wd.get('wscale') or [1, 1])[0] < 1 < (wd.get('wscale') or [1, 1])[1], wd)
        check('skills level by practice and give perks', k.get('shape') == 'cooking,driving,firstaid,foraging,repair,sneaking' and k.get('lv') == 1 and k.get('driving') == 2 and k.get('html') and k.get('perk'), k)
        check('save v2 versioned, sealed, with sys2 and backup', sv.get('v') == 2 and sv.get('chk') and sv.get('sys2') and sv.get('bak2'), sv)
        check('old v1 saves still load and run', sv.get('oldLoads') and sv.get('oldRuns'), sv)
        check('corrupt save falls back to backup, tampering rejected', sv.get('corruptFallback') and sv.get('tamperRejected') and sv.get('noSave'), sv)
        check('export and import', sv.get('exportOk') and sv.get('badImport') and sv.get('goodImport') and sv.get('rejectsRandomJson') and sv.get('importState') == 'play' and sv.get('dialog'), sv)
        check('autosave on leaving a building, dormancy decay', sv.get('autosaved') and (sv.get('dormancyDecay') or 0) > 5, sv)
        check('no sys2 internal errors', not r.get('errors'), r.get('errors'))
        check('no page errors', not errs, errs[:3])
        pg.evaluate("""() => { const g = window.__game, S = g.sys2; S.body.fromJSON(null); g.items.push('Radio', 'Lantern', 'Bandages'); S.fire.held = { kind: 'lantern', fuel: 300, on: true }; S.wheel.close(); const n = g.npcs.find(q => q.alive); n.x = g.player.x + 1.5; n.z = g.player.z; g.update(0.03); g.computeInteract(); S.wheel.toggle(); }""")
        pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(OUT, 'r2_sys2_wheel.png'))
        pg.evaluate("() => { const S = window.__game.sys2; S.wheel.close(); window.__game.play.mainMenu(); }"); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(OUT, 'r2_sys2_menu.png'))
        b.close()
finally:
    srv.kill()
print('FAILS:', fails)
sys.exit(1 if fails else 0)
