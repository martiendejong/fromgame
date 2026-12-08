# Round 2 story test II: runs each of the 30 new events once (and every variant) and asserts it applies, boots each of the 10 new openings, runs the four world
# events (storm, outbreak, fire, power) with warning and aftermath, the control room sequence and the endings (+ new game+ hook), GM whitelisting, and
# the offline topic answers (second server without a game master). Ports 9381 (mock GM) and 9382 (offline).
import subprocess, time, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
P1, P2 = os.environ.get('R2_PORT1', '9381'), os.environ.get('R2_PORT2', '9382')
env1 = dict(os.environ, GM_MOCK='1', PORT=P1); env2 = {k: v for k, v in os.environ.items() if k not in ('OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GM_MOCK')}; env2['PORT'] = P2
srvs = [subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=e, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) for e in (env1, env2)]; time.sleep(1.5)
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (' ' + str(info)[:300] if info and not ok else ''))
    if not ok: fails.append(name)
try:
    # server-side validation of the new GM-facing actions (no browser needed)
    js = "import('./server/gm.js').then(m=>{const r=m.sanitize({memory:'Day 3. '+'x'.repeat(900),events:[{type:'world_event',kind:'storm'},{type:'world_event',kind:'nuke'},{type:'clue',key:'a b!',text:'y'.repeat(900)},{type:'topic',key:'melody'},{type:'topic'},{type:'clue',key:'k'}]},{});console.log(JSON.stringify(r))})"
    r = json.loads(subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True).stdout.strip().splitlines()[-1])
    kinds = [e['type'] + ':' + str(e.get('kind') or e.get('key') or '') for e in r['events']]
    check('gm sanitize: world_event whitelist', 'world_event:storm' in kinds and not any('nuke' in k for k in kinds) and kinds.count('world_event:storm') == 1)
    check('gm sanitize: clue/topic limits', all(len(e.get('text', '')) <= 400 for e in r['events']) and 'topic:melody' in kinds and all(e.get('key', '') == '' or ' ' not in e['key'] for e in r['events']) and len(r.get('memory', '')) <= 480 and len(r['events']) == 3, kinds)
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 640, 'height': 400}); errs = []; warns = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: warns.append(m.text) if m.type in ('warning', 'error') and ('r2' in m.text or 'story op' in m.text or 'perk' in m.text) else None)
        pg.goto(f'http://127.0.0.1:{P1}/index.html?auto=1&at=town&t=700&seed=5&scenario=thomas_alone'); pg.wait_for_timeout(3500)
        # ---------------- 30 events
        pg.evaluate("window.__warn = []; const w0 = console.warn; console.warn = (...a) => { window.__warn.push(a.map(String).join(' ')); w0(...a); };")
        ev = json.loads(pg.evaluate("""async () => { const g = window.__game, R = window.__r2, S = g.story, out = { rows: [], variants: 0 }; g.player.hp = 1e9; g.arr = { stage: 'done' }; g.flags.arrivedTown = true; g.inCar = false;
          const mod = await import('/worlds/from/events_r2.js'); out.count = mod.EVENTS_R2.length; out.scen = mod.SCENARIOS_R2.length; const alive = g.npcs.filter(n => n.alive && n.cast);
          const sig = () => JSON.stringify([g.dir.log.length, g.flags, g.items.length, Math.round(g.tension * 1000), Object.keys(S.r2.clues).length, Object.keys(S.r2.topics).length, S.library.length, JSON.stringify(S.relN), alive.map(n => n.trust + '/' + n.alive + n.mood), g.npcs.length, S.r2.mem.lines.length, S.r2.heard]);
          for (const e of mod.EVENTS_R2) { let slots = S.fillSlots(e.slots); if (!slots) { slots = {}; for (const k in e.slots || {}) { slots[k] = e.slots[k].house ? { place: S.houses()[0] || g.world.places.diner } : { npc: alive.filter(n => n.id !== 'creature')[Object.keys(slots).length] }; } }
            g.tension = 0.3; const before = sig(), f0 = S.fired[e.id] || 0, errsBefore = window.__warn.length; S.fire(e, slots); const row = { id: e.id, fired: (S.fired[e.id] || 0) - f0, changed: sig() !== before, warn: window.__warn.length - errsBefore, variants: (e.variants || []).length }; out.rows.push(row);
            for (const v of e.variants || []) { const w0 = window.__warn.length, s0 = sig(); S.run((e.fx || []).concat(v.fx || []), slots); out.variants++; if (window.__warn.length > w0) row.warn++; } }
          out.phases = {}; for (const e of mod.EVENTS_R2) out.phases[e.phase] = (out.phases[e.phase] || 0) + 1; out.reqKnown = mod.EVENTS_R2.every(e => !e.req || Object.keys(e.req).every(k => ['minDay','maxDay','minMin','maxMin','flags','alive','dead','minAlive','rel','favorMin','tensionMin','tensionMax','hasItem','playerPlace','chance','aliveRef','room'].includes(k)));
          return JSON.stringify(out); }"""))
        print('events:', ev['count'], 'variants run:', ev['variants'], 'phases:', ev['phases'])
        check('30 new events', ev['count'] == 30); check('10 new openings', ev['scen'] == 10); check('every event fires once and applies', all(r['fired'] == 1 and r['changed'] for r in ev['rows']), [r for r in ev['rows'] if not (r['fired'] == 1 and r['changed'])])
        check('no op failures in events or variants', all(r['warn'] == 0 for r in ev['rows']), [r for r in ev['rows'] if r['warn']]); check('events have variants', sum(1 for r in ev['rows'] if r['variants']) >= 15); check('requirement keys valid', ev['reqKnown'])
        # ---------------- 10 openings
        op = json.loads(pg.evaluate("""async () => { const g = window.__game, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); }; const mod = await import('/worlds/from/events_r2.js');
          for (const sc of mod.SCENARIOS_R2) { g.forceScenario = sc.id; g.forceSeed = 9; g.newGame(); g.arr.t = 1000; step(10); if (g.van) { g.van.state = 'parked'; g.van.x = g.van.g.position.x; g.van.z = g.van.g.position.z; }
            if (g.arr.stage !== 'people' && sc.people.length) { g.arr.t = 1000; step(60); if (g.van) { g.van.state = 'parked'; g.van.x = g.van.g.position.x; g.van.z = g.van.g.position.z; g.spawnScenarioPeople(g.van); g.arr.stage = 'people'; } }
            const named = g.story.people.map(p => p.entry.id); const dup = named.filter(id => !id.startsWith('g') && g.npcs.filter(n => n.id === id).length > 1);
            out[sc.id] = { scenario: g.story.scenario.id, people: g.story.people.length, want: sc.people.length, intro: sc.intro.length > 40, dup: dup.length, npcs: g.npcs.length }; }
          return JSON.stringify(out); }"""))
        check('openings boot', all(v['scenario'] == k and v['people'] == v['want'] and v['intro'] and v['dup'] == 0 for k, v in op.items()), op)
        # ---------------- world events
        we = json.loads(pg.evaluate("""async () => { const g = window.__game, R = window.__r2, S = g.story, out = {}; g.forceScenario = 'thomas_alone'; g.forceSeed = 5; g.newGame(); g.inCar = false; g.arr = { stage: 'done' }; g.flags.arrivedTown = true; g.player.hp = 1e9;
          const pw = []; window.addEventListener('from:power', e => pw.push(e.detail.on)); const ph = []; window.addEventListener('from:r2', e => { if (e.detail.kind === 'worldEvent') ph.push(e.detail.event + ':' + e.detail.phase); });
          g.player.x = 0; g.player.z = 0; g.away = false; g.clock.min = 700; const tick = n => { for (let i = 0; i < n; i++) { g.clock.abs += 1; g.clock.min = (g.clock.min + 1) % 1440; R.wev.onMinute(Math.floor(g.clock.min)); R.wev.tick(1); } };
          for (const kind of ['storm', 'outbreak', 'fire', 'power']) { const logs = g.dir.log.length; const ok = R.wev.start(kind, { by: 'test' }); const dup = R.wev.start('storm'); tick(10); const warned = R.s.wev.phase === 'warn' || R.s.wev.phase === 'active'; let n = 0; while (R.s.wev.kind && n < 6000) { if (kind === 'outbreak' && n % 1440 === 1439) { R.s.clinic.stock = 1; } tick(1); n++; } out[kind] = { ok, dupRefused: !dup, warned, minutes: n, ended: !R.s.wev.kind, logs: g.dir.log.length - logs, phases: ph.filter(p => p.startsWith(kind + ':')) };
            for (const x of g.npcs) { x.sick = 0; x.mood = undefined; } if (kind === 'fire') { for (const id in g.world.places) g.world.places[id].burning = 0; } }
          out.power = Object.assign(out.power, { events: pw.slice() }); out.clues = ['storm_aftermath', 'outbreak_source', 'fire_cause', 'power_cause'].filter(c => S.r2.clues[c]); out.log = S.r2.wev.log.length;
          out.season = R.wev.season().id; out.snapWev = g.dir.snapshot().season; return JSON.stringify(out); }"""))
        for k in ('storm', 'outbreak', 'fire', 'power'): check('world event ' + k, we[k]['ok'] and we[k]['dupRefused'] and we[k]['warned'] and we[k]['ended'] and any(p.endswith(':warn') for p in we[k]['phases']) and any(p.endswith(':after') for p in we[k]['phases']), we[k])
        check('power events (from:power on/off)', False in we['power']['events'] and we['power']['events'][-1] is True, we['power']['events']); check('aftermath clues', len(we['clues']) == 4, we['clues']); check('log of events kept', we['log'] == 4)
        # ---------------- control room + endings + new game plus
        en = json.loads(pg.evaluate("""async () => { const g = window.__game, R = window.__r2, S = g.story, out = {}; const click = t => { const b = [...document.querySelectorAll('.r2panel .btn')].find(x => x.textContent.includes(t) && !x.disabled); if (b) b.click(); return !!b; };
          g.forceScenario = 'thomas_alone'; g.forceSeed = 6; g.newGame(); g.inCar = false; g.arr = { stage: 'done' }; g.flags.arrivedTown = true; g.player.hp = 1e9; localStorage.removeItem('from.ngplus');
          R.puzzle.enterControl(); out.locked = !click('Switch: ACCESS'); click('OBSERVER'); click('Back'); click('CARETAKER'); click('Back'); out.archLocked = click('ARCHITECT'); click('Who built'); click('Why am I'); click('Back');
          out.noToken = !click('Switch: ACCESS'); g.items.push('Talisman'); R.cur.draw(); out.tokenOk = click('Switch: ACCESS'); out.confirm = !!document.querySelector('.r2panel') && document.querySelector('.r2panel').textContent.includes('no second switch'); click('Throw the switch');
          out.endShown = !!document.querySelector('.r2end'); out.endId = S.r2.end && S.r2.end.id; out.paused = g.paused; out.title = (document.querySelector('.r2end h1') || {}).textContent; out.ng = JSON.parse(localStorage.getItem('from.ngplus') || '{}');
          out.terminalClues = ['control_observer', 'control_caretaker', 'control_architect'].filter(c => S.r2.clues[c]).length;
          [...document.querySelectorAll('.r2end .btn')].find(b => b.textContent.includes('New game+')).click(); out.afterNg = { paused: g.paused, ngFlag: !!g.flags.ng_plus, perkClue: !!S.r2.clues.hatch_hint, endCleared: !S.r2.end, panelGone: !document.querySelector('.r2end'), consumed: !JSON.parse(localStorage.getItem('from.ngplus')).next };
          // the other endings through the same hook
          out.ends = {}; for (const id of ['observation', 'reset', 'stay', 'join', 'deal']) { S.r2.end = null; document.querySelectorAll('.r2end').forEach(e => e.close()); out.ends[id] = R.puzzle.end(id) && !!document.querySelector('.r2end'); } document.querySelectorAll('.r2end').forEach(e => e.close()); g.paused = false; out.endingsSeen = Object.keys(JSON.parse(localStorage.getItem('from.ngplus')).endings).length;
          return JSON.stringify(out); }"""))
        check('control room gating', en['locked'] and not en['archLocked'] is False and en['noToken'] and en['tokenOk'] and en['confirm'], en); check('ending shown + saved', en['endShown'] and en['endId'] == 'access' and en['paused'] and en['ng']['endings'].get('access') == 1 and en['terminalClues'] == 3, en)
        check('new game plus applies perks', en['afterNg']['paused'] is False and all(v for k, v in en['afterNg'].items() if k != 'paused'), en['afterNg']); check('six endings reachable', all(en['ends'].values()) and en['endingsSeen'] == 6, [en['ends'], en['endingsSeen']])
        # ---------------- GM events through the director
        gm = json.loads(pg.evaluate("""async () => { const g = window.__game, R = window.__r2, S = g.story, out = {}; R.s.wev.kind = null; R.s.wev.gmAt = -9999; g.dir.run({ type: 'clue', key: 'gm_x1', text: 'The GM says the well is deeper than it looks.' }); g.dir.run({ type: 'topic', key: 'yellow' }); g.dir.run({ type: 'world_event', kind: 'power' }); const first = R.s.wev.kind; R.wev.stop(); g.dir.run({ type: 'world_event', kind: 'storm' });
          out.clue = !!S.r2.clues.gm_gm_x1; out.topic = R.topics.state('yellow'); out.first = first; out.limited = R.s.wev.kind === null; R.wev.stop(); const ids = S.library.length; S.addEvents([{ id: 'x2', phase: 'night', fx: [{ op: 'clue', id: 'zz', text: 'hello' }, { op: 'worldEvent', kind: 'fire' }, { op: 'drop', x: 1 }] }]); out.libOps = S.library.length - ids; return JSON.stringify(out); }"""))
        check('GM events: clue, topic, world_event (rate limited)', gm['clue'] and gm['topic'] == 'open' and gm['first'] == 'power' and gm['limited'], gm); check('GM library accepts r2 ops', gm['libOps'] == 1, gm)
        print('page errors:', errs[:5]); print('r2 warnings:', warns[:5]); check('no page errors (mock GM page)', not errs); check('no r2 warnings (mock GM page)', not warns)
        # ---------------- offline topic answers (no game master at all)
        pg.close(); pg2 = b.new_page(viewport={'width': 640, 'height': 400}); errs2 = []; pg2.on('pageerror', lambda e: errs2.append(str(e)))
        pg2.goto(f'http://127.0.0.1:{P2}/index.html?auto=1&at=town&t=700&seed=5&scenario=thomas_alone'); pg2.wait_for_timeout(3500)
        of = json.loads(pg2.evaluate("""async () => { const g = window.__game, R = window.__r2, out = {}; g.arr = { stage: 'done' }; g.flags.arrivedTown = true; g.inCar = false; const v = g.npcs.find(n => n.id === 'victor'), j = g.npcs.find(n => n.id === 'jade'); v.trust = 3; j.trust = 3;
          const a = await g.dir.ask('talk', 'what is the talisman made of?', 'jade'); out.viaAsk = !!(a && a.say && a.say[0] && /stones keep them out/.test(a.say[0].text)); out.online = g.dir.online;
          g.talking = v; await g.talk('tell me about the melody'); out.melody = R.topics.state('melody'); out.open = R.topics.state('ninth'); await g.talk('what about the ninth note?'); out.ninth = R.topics.state('ninth'); await g.talk('where is the hatch under the inverted tree?'); out.hatch = R.topics.state('hatch');
          out.log = g.dir.log.filter(l => l.kind === 'npc').map(l => l.text).slice(-3); g.talking = null; const sn = g.dir.snapshot(); out.snapTopics = sn.topics; out.snapMemory = !!sn.memory;
          const gate = R.topics.ask(g.npcs.find(n => n.id === 'boyd'), 'what is behind the steel door with nine dials'); out.gate = gate && gate.learned === false; return JSON.stringify(out); }"""))
        check('offline topic reply (no GM)', of['viaAsk'] and of['online'] is False, of); check('topic chain melody > ninth > hatch', of['melody'] == 'learned' and of['open'] == 'open' and of['ninth'] == 'learned' and of['hatch'] == 'learned', of)
        check('snapshot exposes topics and memory', 'melody' in of['snapTopics']['learned'] and of['snapMemory']); check('topic gated by parent', of['gate'], of); check('no page errors (offline page)', not errs2, errs2[:3])
        b.close()
finally:
    for s in srvs: s.terminate()
print('FAILED: ' + ', '.join(fails) if fails else 'ALL PASSED'); sys.exit(1 if fails else 0)
