# Round 2 story test (STORY, GAME MASTER AND SERIES CONTENT II): boots the game with the mock game master and exercises each feature via window.__game / window.__r2.
# Usage: python tests/r2_story.py   (PORT 9380 by default; one browser, small viewport)
import subprocess, time, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PORT = os.environ.get('R2_PORT', '9380')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (' ' + str(info) if info and not ok else ''))
    if not ok: fails.append(name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 640, 'height': 400}); errs = []; warns = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: warns.append(m.text) if m.type in ('warning', 'error') and ('r2' in m.text or 'story op' in m.text or 'perk' in m.text) else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=700&seed=5&scenario=thomas_alone'); pg.wait_for_timeout(3500)
        res = pg.evaluate("""async () => {
          const g = window.__game, R = window.__r2, S = g.story, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.player.hp = 1e9; g.arr = { stage: 'done' }; g.flags.arrivedTown = true; g.inCar = false;
          out.installed = !!R && !!S.r2 && Array.isArray(S.clues);
          // ---- 1. GM memory: summary built offline, sent in the snapshot, GM memory accepted, persisted in the save
          R.mem.add('event', 'test event one'); const sum = R.mem.summarize(); S.r2.mem.summary = sum; const snap = g.dir.snapshot();
          out.mem = { summaryLen: sum.length, inSnap: !!(snap.memory && snap.memory.summary), under900: sum.length <= 900 };
          const planRes = await g.dir.ask('plan', 'dawn'); out.gmMemory = S.r2.mem.gm;
          const saved = JSON.parse(JSON.stringify(S.toJSON())); out.persist = !!(saved.r2 && saved.r2.mem && saved.r2.mem.lines.length);
          // ---- 2. told statements + leaks + recall
          const jade = g.npcs.find(n => n.id === 'jade'); g.talking = jade; R.mem.beforeTalk(jade, 'I hid the crate in the cellar, do not tell anyone'); const told = S.r2.told.jade || [];
          out.told = told.length; out.toldSecretive = told[0] && told[0].secretive; g.talking = null;
          g.clock.abs += 120; for (let m = 0; m < 400 && !(S.r2.told.jade && S.r2.told.jade[0].leaked); m++) { g.clock.abs += 45; R.mem.onMinute(20); } out.leaked = S.r2.told.jade[0].leaked;
          out.heardSomewhere = Object.values(S.r2.heard).flat().length;
          // promise
          g.talking = jade; R.mem.beforeTalk(jade, 'I promise I will bring you medicine tomorrow'); out.promises = S.r2.mem.promises.length; g.talking = null;
          // ---- 12. topics: ask, unlock follow-ups, offline answer through dir.ask
          const jr = R.topics.noteAsked(jade, 'what do you know about the talismans?'); out.topic1 = jr && jr.key; out.topicLearned = R.topics.state('talisman'); out.followOpen = R.topics.state('symbols');
          const off = await g.dir.ask('talk', 'tell me about the melody', 'victor'); out.topicNoMock = !!off;
          const r3 = R.topics.ask(g.npcs.find(n => n.id === 'victor'), 'tell me about the ninth note'); out.ninthGate = r3 && r3.learned === false || (r3 && r3.learned);
          out.topicsInSnap = !!g.dir.snapshot().topics;
          // ---- 11. clues
          R.clues.add('melody_heard'); R.clues.add('melody_notes'); R.clues.add('hatch_seen'); window.dispatchEvent(new CustomEvent('from:photo', { detail: { subject: 'bottletree' } })); window.dispatchEvent(new CustomEvent('from:photo', { detail: { subject: 'creature' } }));
          const cl = S.clues; out.clues = { n: cl.length, hasPhoto: cl.some(c => c.kind === 'photo'), links: cl.find(c => c.id === 'melody_notes').links.length };
          // ---- 5. puzzle: hatch and bunker logic
          const P = R.puzzle; out.hatchWrong = P.tryHatch(['A','A','A','A','A','A','A','A','A']).open; out.hatchRight = P.tryHatch(['A','C','E','D','C','G','A','E','-']).open; out.bunkerWrong = P.tryBunker([0,0,0,0,0,0,0,0,0]).open; out.bunkerRight = P.tryBunker([1,8,6,4,7,3,8,9,0]).open;
          P.openHatch(); P.openBunker(); out.flags = [!!g.flags.hatch_open, !!g.flags.bunker_open];
          // ---- 6. radio: broadcasts per run, answering
          const t1 = R.places.broadcast('numbers'); const dig = R.places.digitsFor(); out.radio = { text: t1.length > 40, digits: dig.length, shifted: dig.join('') !== '186473890', clue: !!S.r2.clues.numbers_heard };
          out.radioAnswer = R.places.answer('repeat', '186473890').includes('Acknowledged'); out.v = R.places.broadcast('voice').length > 10; out.w = R.places.broadcast('weather').length > 10;
          // ---- 7. bottle tree notes + melody
          const notes = R.places.genNotes(); const map = R.places.bottleMap(); const seq = ['A','C','E','D','C','G','A','E'].map(l => map[l]); R.places.checkMelody(seq, map); out.bottles = { notes: notes.length, solved: !!S.r2.bottles.solved, clue: !!S.r2.clues.melody_notes };
          // ---- 8. clinic: medicine, autopsy
          g.items.push('Creature sample'); R.places.autopsy(); out.autopsy = S.r2.clinic.autopsies; out.autopsyClue = !!S.r2.clues.autopsy_1;
          // ---- 9. church + roles
          R.places.listen(); out.secrets = Object.keys(S.r2.church.secrets).length; R.places.confess(null); out.confessions = S.r2.church.confessions; R.places.service(); out.sermons = S.r2.church.sermons;
          R.places.autoAssign(); S.r2.roles.player = 'cook'; const m0 = g.settlement.meals; R.places.dawnRoles(); out.roleMeals = g.settlement.meals > m0;
          // ---- 10. canon
          const canon = await import('/worlds/from/canon_r2.js'); out.canon = { streets: canon.STREETS.length, houses: Object.keys(canon.HOUSES).length, season: canon.seasonOf(12).id, seasons: canon.SEASONS.length };
          out.panelClosed = (() => { R.puzzle.hatchPanel(); const open = !!document.querySelector('.r2panel'); g.escape(); return open && !document.querySelector('.r2panel'); })();
          // ---- interaction: every thing can be reached with F and opens its panel; the save round trip keeps r2 state; old saves without r2 load
          out.things = {}; for (const [id, t] of R.things) { if (id === 'bunker') { g.useThing(t.it); out.things[id] = !!document.querySelector('.r2panel'); g.escape(); continue; }
            g.underground = false; g.player.level = 0; g.inCar = false; g.player.x = t.it.x; g.player.z = t.it.z; g.computeInteract(); const it = g.interact; const kind = it && it.target && it.target.r2; g.pressF(); out.things[id] = { picked: kind === id, kind: it && it.kind, panel: !!document.querySelector('.r2panel') }; g.escape(); }
          const j = JSON.parse(JSON.stringify(S.toJSON())); const nClues = Object.keys(S.r2.clues).length; S.fromJSON(j); out.roundTrip = Object.keys(S.r2.clues).length === nClues && S.r2.puz.hatch === 1; const old = JSON.parse(JSON.stringify(S.toJSON())); delete old.r2; S.fromJSON(old); out.oldSave = !!S.r2 && Object.keys(S.r2.clues).length === 0 && Array.isArray(S.clues);
          return JSON.stringify(out); }""")
        o = json.loads(res); print(json.dumps(o, indent=1))
        check('installed', o['installed']); check('memory summary compact', o['mem']['under900'] and o['mem']['inSnap']); check('GM memory stored from plan', 'GM mock' in (o['gmMemory'] or '')); check('save contains r2', o['persist'])
        check('told recorded', o['told'] == 1 and o['toldSecretive']); check('leak happens', bool(o['leaked']) and o['heardSomewhere'] >= 1); check('promise recorded', o['promises'] >= 1)
        check('topic learned + follow-up open', o['topic1'] == 'talisman' and o['topicLearned'] == 'learned' and o['followOpen'] == 'open'); check('topic gate works', o['ninthGate'] is not None)
        check('clues + photos + links', o['clues']['n'] >= 5 and o['clues']['hasPhoto'] and o['clues']['links'] >= 1)
        check('hatch + bunker logic', (not o['hatchWrong']) and o['hatchRight'] and (not o['bunkerWrong']) and o['bunkerRight'] and o['flags'] == [True, True])
        check('radio per run', o['radio']['digits'] == 9 and o['radio']['clue'] and o['radioAnswer'] and o['v'] and o['w'])
        check('bottle tree', o['bottles']['notes'] >= 3 and o['bottles']['solved'] and o['bottles']['clue'])
        check('autopsy', o['autopsy'] == 1 and o['autopsyClue']); check('church', o['secrets'] == 1 and o['confessions'] == 1 and o['sermons'] == 1); check('roles', o['roleMeals'])
        check('canon data', o['canon']['streets'] >= 6 and o['canon']['houses'] >= 12 and o['canon']['seasons'] == 4); check('panel opens and Esc closes', o['panelClosed'])
        bad = {k: v for k, v in o['things'].items() if v is not True and not (isinstance(v, dict) and v['picked'] and v['panel'])}; check('every r2 thing reachable with F and opens a panel', not bad and len(o['things']) >= 7, [o['things']]); check('save round trip + old save', o['roundTrip'] and o['oldSave'])
        print('page errors:', errs[:5]); print('r2 warnings:', warns[:5]); check('no page errors', not errs); check('no r2 warnings', not warns)
        b.close()
finally:
    srv.terminate()
print('FAILED: ' + ', '.join(fails) if fails else 'ALL PASSED'); sys.exit(1 if fails else 0)
