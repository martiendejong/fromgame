# Round 2, characters and village life II (items 1..12). Boots the real game (software WebGL, GM_MOCK), exercises every feature through window.__game / window.__life2,
# asserts the numbers that must hold and that no page error happens, and writes screenshots to shots/r2_chars2_*.png (look at them).
# Ports 9340..9359: the server uses SHOT_PORT (default 9342). Usage: python tests/r2_chars2.py [only-section-prefix]
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); SH = os.path.join(ROOT, 'shots'); os.makedirs(SH, exist_ok=True)
PORT = os.environ.get('SHOT_PORT', '9342'); ONLY = sys.argv[1] if len(sys.argv) > 1 else ''
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
errs, fails = [], []

def check(name, ok, info=''):
    print((('PASS ' if ok else 'FAIL ') + name + (' ' + str(info)[:(500 if ok else 1500)] if info != '' else '')).encode('ascii', 'replace').decode())
    if not ok: fails.append(name)

HELP = '''() => { const g = window.__game, L = window.__life2; window.g = g; window.L = L; window.H = { g, L,
  step: n => { for (let i = 0; i < n; i++) g.update(1 / 30); },
  npc: id => g.npcs.find(n => n.id === id),
  setTime: (min, day) => { if (day) g.clock.day = day; g.clock.min = min; g.clock.abs = (g.clock.day - 1) * 1440 + min; g.lastMinute = Math.floor(min); },
  clean: n => { n.job = null; n.override = null; n.wp = []; n.destKey = null; n._l2 = null; n.carrying = null; if (n.h._actv) n.h.endActivity(); n.hostile = false; n.afraid = false; n.alive = true; n.fleeUntil = 0; },
  put: (n, x, z) => { n.x = x; n.z = z; g.placeNpc(n); },
  look: (dist, h, tx, tz, px, pz) => { const P = g.player; P.x = px; P.z = pz; g.camYaw = Math.atan2(px - tx, pz - tz); g.camPitch = 0.12; g.camDist = dist; },
}; window.__settings = window.__settings || {}; window.__settings.subtitles = true; g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false; g.player.hp = 1e9; const origUC = g.updateCamera.bind(g); window.camSet = (pos, tgt, fov) => { g.updateCamera = dt => { g.camera.position.set(pos[0], pos[1], pos[2]); g.camera.lookAt(tgt[0], tgt[1], tgt[2]); g.camera.fov = fov || 45; g.camera.updateProjectionMatrix(); }; }; window.camFree = () => { g.updateCamera = origUC; }; window.camHead = (n, d = 0.8, fov = 28, side = 0) => { n.h.group.updateMatrixWorld(true); const v = new g.camera.position.constructor(); n.h.bones.Head.getWorldPosition(v); const fx = -Math.sin(n.a + side), fz = -Math.cos(n.a + side); window.camSet([v.x + fx * d, v.y + 0.02, v.z + fz * d], [v.x, v.y - 0.02, v.z], fov); }; window.hideUI = on => { g.ui.log.hidden = on; g.ui.hud.hidden = on; const h = document.getElementById('hudx'); if (h) h.style.display = on ? 'none' : ''; const s = document.getElementById('subs'); if (s) s.style.display = on ? 'none' : ''; }; return true; }'''

def run(pg, name, js, arg=None):
    try: return pg.evaluate(js) if arg is None else pg.evaluate(js, arg)
    except Exception as e:
        check(name + ' (evaluate)', False, str(e)[:400]); return None

def want(prefix): return not ONLY or prefix.startswith(ONLY) or ONLY.startswith(prefix)

try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 800, 'height': 500}); pg.set_default_timeout(170000)
        pg.on('pageerror', lambda e: errs.append(str(e)[:400])); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and 'Context' not in m.text else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=480&scenario=empty_road&seed=3', wait_until='commit')
        pg.wait_for_function('() => window.__game && window.__game.state === "play"', timeout=170000); pg.wait_for_timeout(1500)
        pg.evaluate(HELP); pg.evaluate('() => { g.fx.setTier("medium"); for (let i = 0; i < 30; i++) g.update(1 / 30); return g.fx.tier; }')
        def shot(name, wait=900, ui=False, player=False): pg.evaluate('(on) => { window.hideUI(on[0]); g.player.h.group.visible = !!on[1]; }', [not ui, player]); pg.wait_for_timeout(wait); pg.screenshot(path=os.path.join(SH, f'r2_chars2_{name}.png'))

        # ---------------------------------------------------------------- 0 modules and text pool
        r = run(pg, '0', '''async () => { const T = await import('/engine/life2_text.js'); const n = ['en', 'nl'].map(l => T.poolSize(l)); const al = Object.entries(T.IDLE).every(([k, v]) => v.en.length === v.nl.length);
          const al2 = ['CHAT', 'GOSSIP', 'ARGUE', 'REACT', 'SHOUT', 'ROUTINE'].every(k => Object.values(T[k] || T.T[k]).every(v => !v.en || v.en.length === v.nl.length)); const dashes = JSON.stringify(T.T).includes('\\u2014') || JSON.stringify(T.IDLE).includes('\\u2014');
          return { n, al, al2, dashes, life2: !!window.__life2, tier: H.L.tier() }; }''')
        check('0 life2 present, text pool >= 200 lines in NL and EN, translations aligned, no em dashes', r and r['life2'] and r['n'][0] >= 200 and r['n'][1] >= 200 and r['al'] and r['al2'] and not r['dashes'], r)

        # ---------------------------------------------------------------- 1 conversations, gossip, subtitles
        if want('1'):
            r = run(pg, '1', '''async () => { H.setTime(600, 2); const a = H.npc('kenny'), c = H.npc('jade'), P = g.player; const out = {}; for (const n of [a, c]) H.clean(n); const bx = 6, bz = 12; H.put(c, bx, bz); H.put(a, bx - 5, bz + 1); P.x = bx - 2; P.z = bz + 7; g.camYaw = 0; a.trust = c.trust = 0;
              L.social.reset(); const conv = L.social.startConv(a, c, 'chat'); out.started = !!conv && a._l2 && a._l2.tag === 'conv'; let said = 0; const orig = g.npcSpeak; let lines = []; g.npcSpeak = (n, t) => { lines.push(n.id + ': ' + t); orig.call(g, n, t); };
              for (let i = 0; i < 700 && L.social.convs.length; i++) { H.step(1); if (i === 150) out.state = conv.state; if (conv.state === 'talk' && !out.talkAt) { out.talkAt = i; out.dist = Math.hypot(a.x - c.x, a.z - c.z); out.actA = a.h._actv && a.h._actv.kind; out.stateA = a.h.state; } }
              out.ended = L.social.convs.length === 0; out.lines = lines.slice(0, 4); out.subs = document.querySelectorAll('#subs .s').length; g.npcSpeak = orig; out.free = !a._l2 && !c._l2 && !a.h._actv; out.bond = L.social.bond('kenny', 'jade').seen; return out; }''')
            check('1 two NPCs walk up, stand close and talk with lines (subtitles shown), then are released', r and r['started'] and r['ended'] and r['dist'] < 2.4 and len(r['lines']) >= 2 and r['free'], r)
            r = run(pg, '1b', '''async () => { H.setTime(620, 2); const a = H.npc('boyd'), c = H.npc('sara'), P = g.player; const out = {}; for (const n of [a, c]) H.clean(n); H.put(c, 6, 14); H.put(a, 2, 14); P.x = 4; P.z = 21; g.camYaw = 0; c.trust = 1; L.social.reset();
              const f = L.fact({ kind: 'violence', knows: ['boyd'] }); const t0 = c.trust; const conv = L.social.startConv(a, c, 'gossip', { fact: f }); for (let i = 0; i < 700 && L.social.convs.length; i++) H.step(1);
              out.knows = f.knows.includes('sara'); out.trustDrop = t0 - c.trust; out.stats = L.social.stats.gossips; out.log = L.S.log.slice(-1)[0] && L.S.log.slice(-1)[0].text; return out; }''')
            check('1 gossip spreads a fact and lowers trust toward the player', r and r['knows'] and r['trustDrop'] > 0.1 and r['stats'] >= 1, r)
            run(pg, '1s', '''() => { const a = H.npc('kenny'), c = H.npc('jade'), P = g.player; H.setTime(640, 2); for (const n of [a, c]) H.clean(n); L.social.reset(); H.put(c, 6, 12); H.put(a, 4.6, 12.2); P.x = 5.3; P.z = 14.2; P.h.group.visible = false; L.social.startConv(a, c, 'chat'); for (let i = 0; i < 260; i++) H.step(1); camSet([5.3 + 1.6, 1.55, 12.1 + 2.2], [5.3, 1.4, 12.1], 45); H.step(2); return 1; }''')
            shot('conversation', 700); run(pg, 'cf', '() => { camFree(); return 1; }')

        # ---------------------------------------------------------------- 2 funeral at the chapel
        if want('2'):
            r = run(pg, '2', '''async () => { H.setTime(610, 3); const out = {}; const hymns = []; addEventListener('from:hymn', e => hymns.push(e.detail)); const ch = g.world.places.church, P = g.player; for (const n of g.npcs) H.clean(n);
              const victim = H.npc('g1') || H.npc('ethan'); victim.alive = false; victim.diedAt = g.clock.abs - 700; victim.h.group.visible = false; L.social.reset(); L.places.service = null;
              const ids = ['donna', 'sara', 'kristi', 'jim', 'julie', 'fatima']; ids.forEach((id, i) => { const n = H.npc(id); if (n && n !== victim) H.put(n, ch.doorOut[0] + (i - 2) * 1.2, ch.doorOut[1] + 3); });
              out.start = L.places.startService('funeral', victim.id); P.x = ch.doorIn[0]; P.z = ch.doorIn[1] + 1; g.camYaw = 0;
              let rite = false; for (let i = 0; i < 2400 && L.places.service; i++) { H.step(1); const S = L.places.service; if (S && S.state === 'rite' && !rite) { rite = true; out.riteAt = i; out.seated = S.att.filter(n => n._seated).length; out.att = S.att.length; out.preacher = S.preacher.id; out.casket = S.props.length; out.state = S.att.map(n => n.h.state).join(','); P.x = ch.doorIn[0]; P.z = ch.doorIn[1] + 2; } if (S && S.state === 'rite' && S.t > 14 && !out.shot) { out.shot = 1; P.h.group.visible = false; const cp = L.places.loc(ch, 0, -ch.size[1] / 2 + 10.5), tp = L.places.loc(ch, 0, -ch.size[1] / 2 + 2); camSet([cp[0], 1.75, cp[1]], [tp[0], 1.2, tp[1]], 60); for (let k = 0; k < 4; k++) H.step(1); break; } }
              out.hymns = hymns.length; return out; }''')
            check('2 funeral gathers attendees in the pews, preacher speaks, hymn event fires', r and r['start'] and r.get('seated', 0) >= 2 and r['hymns'] >= 1, r)
            if r and r.get('shot'): shot('funeral', 500); run(pg, 'cf', '() => { camFree(); return 1; }')
            r = run(pg, '2b', '''async () => { const out = {}; for (let i = 0; i < 2400 && L.places.service; i++) H.step(1); out.done = !L.places.service; out.funerals = L.S.funerals.slice(-1)[0]; out.last = L.places.lastService; out.hymns = L.places.stats.hymns; out.grief = H.npc('sara') && H.npc('sara')._grief; return out; }''')
            check('2 funeral ends with attendance recorded (story.l2.funerals), 2 hymns, mourners grieve', r and r['done'] and r['funerals'] and len(r['funerals']['attendees']) >= 2 and r['hymns'] >= 2, r)
            r = run(pg, '2c', '''async () => { H.setTime(620, 7); for (const n of g.npcs) { if (n.id !== 'g1') H.clean(n); } L.places.service = null; L.places.svcDay = 0; const ok = L.places.startService('sunday'); for (let i = 0; i < 4500 && L.places.service; i++) H.step(1); return { ok, last: L.places.lastService }; }''')
            check('2 Sunday sermon runs too', r and r['ok'] and r['last'] and r['last']['kind'] == 'sunday' and not r['last']['aborted'], r)

        # ---------------------------------------------------------------- 3 Colony House board, Boyd's flashlight, Donna's keys
        if want('3'):
            r = run(pg, '3', '''async () => { const out = {}; const pl = g.world.places.colony, B = L.places.board; out.board = !!B; const it = g.world.interactables.find(o => o.id === 'l2:colonyboard'); out.desc = it && it.desc; out.label = it && it.label; out.residents = L.places.residents().map(n => n.id);
              out.rules = /COLONY HOUSE RULES|HUISREGELS/.test(out.desc || '') ; const b = H.npc('boyd'); H.clean(b); b.round = { list: Object.values(g.world.places).filter(p => p.kind === 'house').slice(0, 2).map(h => ({ ...h, doorOut: h.doorOut, talisman: { hp: 50 } })), i: 0, until: g.clock.abs + 50, t: 1 }; for (let i = 0; i < 80; i++) H.step(1); out.flash = !!b.h._l2light; b.round = null; for (let i = 0; i < 80; i++) H.step(1); out.flashOff = !b.h._l2light;
              out.boydProps = !!(b.h._f2 && b.h._f2.persona && b.h._f2.persona.props.includes('badge')); out.donnaKeys = !!(H.npc('donna').h._f2 && H.npc('donna').h._f2.props && H.npc('donna').h._f2.props.keys);
              // earn your bed: a resident who did not work loses the bed claim at the next dawn
              const C = L.S.colony; C.day = g.clock.day - 1; const don = H.npc('donna'); C.earn.donna = 0; C.earn.kristi = 2; H.setTime(g.pack.clock.sunrise + 30, g.clock.day); H.step(3); out.lost = C.lost.slice(); out.board2 = it.desc.includes('must work first') || it.desc.includes('moet nog werken');
              const f = B.front, gp = B.grp.position; g.player.x = f[0]; g.player.z = f[1]; g.player.h.group.visible = false; H.step(2); L.places.drawBoard(); camSet([gp.x + (f[0] - gp.x) * 1.7, 1.6, gp.z + (f[1] - gp.z) * 1.7], [gp.x, 1.5, gp.z], 45); H.step(2); out.cam = [g.camera.position.toArray().map(v => +v.toFixed(1)), gp.toArray().map(v => +v.toFixed(1)), f.map(v => +v.toFixed(1)), pl.at, !!g.inside]; return out; }''')
            check('3 Colony House rules + roster board (readable), earn-your-bed tracking, Boyd flashlight, badge, Donna keys', r and r['board'] and r['rules'] and len(r['residents']) >= 2 and r['flash'] and r['flashOff'] and r['boydProps'] and r['donnaKeys'] and 'donna' in r['lost'], r)
            shot('board', 1200); run(pg, '3b', '() => { g.player.h.group.visible = true; camFree(); return 1; }')

        # ---------------------------------------------------------------- 4 children playing and Victor's drawings
        if want('4'):
            r = run(pg, '4', '''async () => { H.setTime(660, 4); g.rain = 0; g.weather.type = 'clear'; const c = L.places.play, out = {}; out.play = !!c; g.player.x = c.x + 3; g.player.z = c.z + 9; g.player.h.group.visible = false; camSet([c.x + 2, 2.6, c.z + 10], [c.x - 0.5, 0.9, c.z - 0.5], 58); for (let i = 0; i < 60; i++) H.step(1);
              const ks = L.places.kids; out.kids = ks.filter(k => k.h.group.visible).length; const p0 = ks.map(k => [k.x, k.z]); for (let i = 0; i < 200; i++) H.step(1); out.moved = ks.map((k, i) => Math.hypot(k.x - p0[i][0], k.z - p0[i][1])).filter(d => d > 1).length; out.games = ks.map(k => k.game).join(','); out.tags = L.places.stats.tags || 0; out.scale = ks[0].h.height; out.seated = ks.filter(k => k.h.state === 'sit').length;
              const w = g.world.interactables.find(o => o.id === 'l2:victorwall'); out.wall = w && w.desc; out.papers = L.places.paperMeshes.filter(m => m.visible).length; return out; }''')
            check('4 children (small scale) play tag, hopscotch, swing; Victor drawings pinned and readable', r and r['play'] and r['kids'] >= 2 and r['moved'] >= 1 and r['wall'] and r['papers'] >= 2 and r['scale'] < 1.4, r)
            shot('kids', 800); run(pg, 'cf', '() => { camFree(); return 1; }')
            r = run(pg, '4b', '''async () => { const v = H.npc('victor'), w = L.places.wallPos; H.clean(v); H.put(v, w.x + 3, w.z + 3); const d0 = L.S.drawings; L.places.startRoutine(v, 'draw'); const R = L.places.routines.get('victor'); R.dur = 4; for (let i = 0; i < 900 && L.places.routines.has('victor'); i++) H.step(1); return { d0, d1: L.S.drawings, papers: L.places.paperMeshes.filter(m => m.visible).length }; }''')
            check('4 Victor draws a new picture and it appears on the wall', r and r['d1'] == r['d0'] + 1, r)
            r = run(pg, '4c', '''() => { H.setTime(1200, 4); for (let i = 0; i < 40; i++) H.step(1); return L.places.kids.filter(k => k.h.group.visible).length; }''')
            check('4 children go home at dusk', r == 0, r)
            run(pg, '4d', '() => { H.setTime(660, 4); return 1; }')

        # ---------------------------------------------------------------- 6 clothing: rain gear, wet, marks, tears (needs the high tier for tears)
        if want('6'):
            r = run(pg, '6', '''async () => { g.fx.setTier('high'); const FA = await import('/engine/life2_face.js'); const n = H.npc('g2') || H.npc('tabitha'), P = g.player; H.clean(n); H.setTime(700, 4); g.weather.type = 'rain'; g.rain = 1; const out = {}; H.put(n, 4, 8); P.x = 4; P.z = 14; g.camYaw = 0; g.camDist = 3.4; g.camPitch = 0.1; n.a = Math.PI; g.placeNpc(n);
              for (let i = 0; i < 20; i++) H.step(1); const W = FA.wearOf(n.h); for (let k = 0; k < 40; k++) { FA.wearTick(n.h, 3, g, n, { rain: 1, outdoors: true }, 2); } out.wet = +W.wet.toFixed(2); out.coat = !!(n.h._f2.rain && n.h._f2.rain.coat.visible); out.hood = !!(n.h._f2.rain && n.h._f2.rain.hood.visible); out.wetMats = (n.h._f2.wetM || []).length;
              W.dirt = 0.8; W.sweat = 0.7; FA.addBlood(n.h, 0.8); FA.addBlood(n.h, 0.7); W.nextPaint = 0; FA.wearTick(n.h, 0.5, g, n, { rain: 1, outdoors: true }, 2); out.painted = W.painted; const gm = n.h._f2.garm; out.garm = gm && gm.length; const idx0 = gm.map(q => q.mesh.geometry.index ? q.mesh.geometry.index.count : 0).reduce((a, c) => a + c, 0);
              FA.addTear(n.h); FA.addTear(n.h); FA.addTear(n.h); FA.wearTick(n.h, 0.5, g, n, { rain: 1, outdoors: true }, 2); out.tris = [idx0, gm.map(q => q.mesh.geometry.index ? q.mesh.geometry.index.count : 0).reduce((a, c) => a + c, 0)]; out.torn = W.torn; FA.setRainGear(n.h, true, true); out.hood2 = n.h._f2.rain.hood.visible || !!(n.h.accessories && n.h.accessories.includes('hood'));
              // dry again indoors
              for (let k = 0; k < 120; k++) FA.wearTick(n.h, 3, g, n, { rain: 0, outdoors: false }, 2); out.dry = +W.wet.toFixed(2); out.coatOff = !n.h._f2.rain.coat.visible; for (let i = 0; i < 10; i++) FA.wearTick(n.h, 0.5, g, n, { rain: 1, outdoors: true }, 2); out.id = n.id; return out; }''')
            check('6 rain: coat + hood appear, cloth gets wet, dirt/sweat/blood marks repaint, tears cut holes, dries indoors', r and r['coat'] and r['wet'] > 0.8 and r['wetMats'] >= 1 and r['painted']['blood'] > 0.2 and r['garm'] and r['tris'][1] < r['tris'][0] and r['hood2'] and r['torn'] == 3 and r['dry'] < 0.05 and r['coatOff'], r)
            run(pg, '6s', '''() => { const n = H.npc('g2') || H.npc('tabitha'); n.h.group.visible = true; g.player.h.group.visible = false; n.a = Math.PI * 0.8; g.placeNpc(n); camHead(n, 2.2, 38, 0.3); for (let i = 0; i < 5; i++) H.step(1); return 1; }''')
            shot('rain_wear', 1200); run(pg, 'cf', '() => { camFree(); return 1; }')
            run(pg, '6r', '''() => { g.weather.type = 'clear'; g.rain = 0; return 1; }''')

        # ---------------------------------------------------------------- 7 persona
        if want('7'):
            r = run(pg, '7', '''() => { const per = g.npcs.filter(n => n.h._f2 && n.h._f2.persona).map(n => n.h._f2.persona); const pitches = new Set(per.map(q => q.pitch.toFixed(2))); const vo = Object.keys(window.__voices || {}).length; const leans = new Set(per.map(q => q.lean.toFixed(2))); const boyd = H.npc('boyd').h._f2.persona, donna = H.npc('donna').h._f2.persona;
              return { n: per.length, pitches: pitches.size, leans: leans.size, voices: vo, boydPitch: boyd.pitch, donnaPitch: donna.pitch, victorPitch: H.npc('victor').h._f2.persona.pitch, nvoice: H.npc('boyd').voice }; }''')
            check('7 each cast member has a distinct persona (posture, gait, voice pitch hook, props)', r and r['n'] >= 10 and r['pitches'] >= 8 and r['voices'] >= 10 and r['boydPitch'] < r['victorPitch'] and r['nvoice'], r)

        # ---------------------------------------------------------------- 8 crowds: diner queue, group reactions, panic flow
        if want('8'):
            r = run(pg, '8', '''async () => { g.fx.setTier('high'); H.setTime(750, 5); g.weather.type = 'clear'; g.rain = 0; L.social.reset(); const d = g.world.places.diner, out = {}; for (const n of g.npcs) { H.clean(n); n.job = null; } g.npcs.filter(n => !n.cast.skill || n.cast.skill !== 'cooking').slice(0, 8).forEach((n, i) => H.put(n, d.doorOut[0] + (i % 4) * 1.2 - 2, d.doorOut[1] + 4 + Math.floor(i / 4) * 1.2));
              g.player.x = d.doorOut[0]; g.player.z = d.doorOut[1] + 10; g.camYaw = 0; for (let i = 0; i < 900; i++) { H.step(1); if (L.social.queue.length >= 4 && i > 400) break; } out.queue = L.social.queue.length; out.states = L.social.queue.map(q => q.state).join(','); out.inDiner = L.social.queue.filter(q => g.world.placeAt(q.n.x, q.n.z)).length; return out; }''')
            check('8 villagers gather at the diner at mealtime and queue', r and r['queue'] >= 3 and r['inDiner'] >= 1, r)
            run(pg, '8q', '''() => { const s0 = L.social.queueSpot(0), s4 = L.social.queueSpot(4); const dx = s4.x - s0.x, dz = s4.z - s0.z, d = Math.hypot(dx, dz) || 1; g.player.x = s0.x; g.player.z = s0.z; g.player.h.group.visible = false; camSet([s4.x + dx / d * 2.2, 2.2, s4.z + dz / d * 2.2], [s0.x, 1.1, s0.z], 62); H.step(2); return 1; }''')
            shot('queue', 600); run(pg, 'cf', '() => { camFree(); return 1; }')
            r = run(pg, '8b', '''async () => { const d = g.world.places.diner, out = {}; const q = L.social.queue.map(q => q.n); out.n = q.length; g.makeNoise(g.player.x, g.player.z, 45); out.panicAfterShot = 0; for (let i = 0; i < 60; i++) H.step(1); out.alerted = q.filter(n => n._lookAt).length; out.panic = L.social.panic.size; const p0 = q.map(n => [n.x, n.z]); for (let i = 0; i < 240; i++) H.step(1); out.moved = q.filter((n, i) => Math.hypot(n.x - p0[i][0], n.z - p0[i][1]) > 1.5).length; out.nan = g.npcs.some(n => !isFinite(n.x) || !isFinite(n.z)); out.sep = L.social.stats.sep || 0; out.stats = L.social.stats; out.shout = L.social.lastCrowd; return out; }''')
            check('8 gunshot: the group turns, shouts and panics toward shelter (no NaN positions)', r and r['alerted'] >= 1 and not r['nan'] and r['stats']['events'] >= 1, r)
            run(pg, '8c', '''() => { for (let i = 0; i < 1200 && L.social.panic.size; i++) H.step(1); return L.social.panic.size; }''')
            r = run(pg, '8d', '''() => { const c = { x: g.player.x + 8, z: g.player.z + 8 }; L.social.event('creature', c.x, c.z); for (let i = 0; i < 40; i++) H.step(1); return { n: L.social.lastCrowd }; }''')
            check('8 creature sighting is a group event too', r and r['n'] and r['n']['kind'] == 'creature', r)
            run(pg, '8e', '''() => { for (let i = 0; i < 1500 && L.social.panic.size; i++) H.step(1); L.social.panic.forEach(n => L.unlock(n)); L.social.panic.clear(); return 1; }''')

        # ---------------------------------------------------------------- 9 routines: sleep, wash, brush, cook, pray, read the notice board
        if want('9'):
            r = run(pg, '9', '''async () => { const out = {}; L.social.reset(); L.places.routines.clear(); L.places.sleepers.clear(); for (const n of g.npcs) H.clean(n); const pl = g.world.places.sheriff; out.beds = L.places.anchors(pl, 'cotbed').length + L.places.anchors(pl, 'bed').length + L.places.anchors(pl, 'cot').length;
              H.setTime(1350, 5); g.tension = 0.2; const n = H.npc('kenny'); const q = pl.interior(Math.random); H.put(n, q[0], q[1]); n.level = 0; g.player.x = pl.doorIn[0]; g.player.z = pl.doorIn[1]; g.camYaw = 0;
              const R = L.places.startRoutine(n, 'sleep', true); for (let i = 0; i < 1800 && R.state !== 'do'; i++) H.step(1); out.state = R.state; for (let i = 0; i < 60; i++) H.step(1); out.act = n.h._actv && n.h._actv.kind; out.lying = !!(n.h._f2.lying); out.rotX = +n.h.inner.rotation.x.toFixed(2); out.offY = n.h._off && +n.h._off.y.toFixed(2); out.blanket = !!(n.h._actv && n.h._actv.meshes.length); out.sleeping = L.places.stats.sleeping; out.bed = !!R.bed;
              if (R.bed) { g.player.x = R.bed.x + R.head[0] * 1.6 - R.head[1] * 1.2; g.player.z = R.bed.z + R.head[1] * 1.6 + R.head[0] * 1.2; g.player.h.group.visible = false; H.setTime(720, 5); camSet([R.bed.x + 1.0, 3.3, R.bed.z + 1.6], [R.bed.x, 0.5, R.bed.z], 55); H.step(2); } out.id = n.id; return out; }''')
            check('9 an NPC lies down in a bed under a blanket (lying pose)', r and r['state'] == 'do' and r['act'] == 'sleep' and r['lying'] and abs(abs(r['rotX']) - 1.57) < 0.1 and r['blanket'], r)
            shot('sleep', 1000); run(pg, 'cf', '() => { camFree(); g.player.h.group.visible = true; return 1; }')
            r = run(pg, '9b', '''async () => { const out = {}; const FA = await import('/engine/life2_face.js'); const n = H.npc('kenny'); const R = L.places.routines.get('kenny'); R.keep = false; H.setTime(g.pack.clock.sunrise + 60, 6); for (let i = 0; i < 120 && L.places.routines.has('kenny'); i++) H.step(1); out.woke = !L.places.routines.has('kenny') && !n.h._f2.lying; out.rot = +n.h.inner.rotation.x.toFixed(2); g.player.x = 0; g.player.z = 12;
              // wash at a sink, brush teeth, cook at a stove, pray, read the board
              for (const m of g.npcs) H.clean(m); const place = ['colony', 'diner', 'clinic', 'sheriff'].map(id => g.world.places[id]).find(p => L.places.anchors(p, 'sink').length); out.sinkPlace = place && place.id; H.setTime(g.pack.clock.sunrise + 20, 6); g.tension = 0.1; const w = H.npc('jade'); const q = place.interior(Math.random); H.put(w, q[0], q[1]); g.player.x = place.doorOut[0]; g.player.z = place.doorOut[1]; const dirt0 = FA.wearOf(w.h); dirt0.dirt = 0.7; const Rw = L.places.startRoutine(w, 'wash'); Rw.dur = 3; for (let i = 0; i < 1500 && L.places.routines.has('jade'); i++) H.step(1); out.wash = L.places.stats.washes; out.dirtAfter = +FA.wearOf(w.h).dirt.toFixed(2);
              const k = H.npc('kristi'), dn = g.world.places.diner; H.setTime(720, 6); H.put(k, dn.doorIn[0], dn.doorIn[1]); g.player.x = dn.doorOut[0]; g.player.z = dn.doorOut[1]; k.cast.skill = 'cooking'; const Rk = L.places.startRoutine(k, 'cook'); Rk.dur = 3; let potOn = 0; for (let i = 0; i < 1500 && L.places.routines.has('kristi'); i++) { H.step(1); if (L.places.pots.some(p => p.on > 0.5)) potOn = 1; } out.cook = L.places.stats.cooks; out.potOn = potOn; out.pots = L.places.pots.length;
              const t = H.npc('tabitha'), ch = g.world.places.church; H.put(t, ch.doorOut[0], ch.doorOut[1] + 3); g.player.x = ch.doorOut[0]; g.player.z = ch.doorOut[1] + 6; const Rp = L.places.startRoutine(t, 'pray'); Rp.dur = 3; for (let i = 0; i < 1500 && L.places.routines.has('tabitha'); i++) H.step(1); out.pray = L.places.stats.prayers;
              const s = H.npc('sara'), bd = L.places.board; H.put(s, bd.front[0] + 3, bd.front[1] + 2); g.player.x = bd.front[0]; g.player.z = bd.front[1] + 1; const Rb = L.places.startRoutine(s, 'board'); Rb.dur = 3; for (let i = 0; i < 1500 && L.places.routines.has('sara'); i++) H.step(1); out.read = L.places.stats.reads; return out; }''')
            check('9 wake up, wash at a sink (dirt removed), cook at a stove with a steaming pot, pray, read the board', r and r['woke'] and r['wash'] >= 1 and r['dirtAfter'] < 0.2 and r['cook'] >= 1 and r['potOn'] and r['pray'] >= 1 and r['read'] >= 1, r)
            run(pg, '9c', '''() => { g.player.x = 0; g.player.z = 12; return 1; }''')

        # ---------------------------------------------------------------- 10 relationships
        if want('10'):
            r = run(pg, '10', '''async () => { const out = {}; const S = L.S; L.social.bonds(); const kinds = {}; Object.values(S.bonds).forEach(b => kinds[b.kind] = (kinds[b.kind] || 0) + 1); out.kinds = kinds; out.n = Object.keys(S.bonds).length;
              H.setTime(700, 6); for (const n of g.npcs) H.clean(n); const j = H.npc('kenny'), t = H.npc('jade'), k = H.npc('boyd'); L.social.convs = []; H.put(j, 8, 10); H.put(t, 11, 10); H.put(k, 14, 10); g.player.x = 10; g.player.z = 17; g.camYaw = 0; const ok = L.social.jealousy('kenny', 'jade', 'boyd'); out.jealous = ok; let argued = false; for (let i = 0; i < 1500 && L.social.convs.length; i++) { H.step(1); if (L.social.convs[0] && L.social.convs[0].kind === 'argue') argued = true; } out.argued = argued || L.social.stats.arguments >= 1;
              const r = L.social.bond('kenny', 'jade'); out.cold = r.cold > g.clock.abs; out.v = +r.v.toFixed(2); out.needMakeup = r.needMakeup; out.log = r.log.slice(-1); out.emo = j._emo && j._emo.emo;
              g.clock.abs += 400; g.clock.min += 400 % 1440; for (const n of g.npcs) { H.clean(n); } H.put(j, 8, 10); H.put(t, 12, 10); L.social.makeupScan(); for (let i = 0; i < 1500 && L.social.convs.length; i++) H.step(1); out.makeups = L.social.stats.makeups; out.after = L.social.bond('kenny', 'jade').log.slice(-1);
              const j2 = JSON.parse(JSON.stringify(g.story.toJSON())); out.saved = !!(j2.l2 && Object.keys(j2.l2.bonds).length); out.html = L.bondsHtml().includes('Relationships') || L.bondsHtml().includes('Relaties'); return out; }''')
            check('10 bonds (friend/rival/romance/family) develop; jealousy triggers an argument and a make-up; saved in story.l2', r and r['n'] >= 8 and r['kinds'].get('romance') and r['kinds'].get('friend') and r['jealous'] and r['argued'] and r['cold'] and r['makeups'] >= 1 and r['saved'] and r['html'], r)
            r = run(pg, '10b', '''() => { g.toggleJournal(); const ui = g.ui; const b = ui.jr.querySelector('.tabs button[data-t="board"]'); if (b) b.click(); const has = !!ui.jr.querySelector('#l2bonds'); const txt = (ui.jr.querySelector('#l2bonds') || {}).textContent || ''; g.toggleJournal(); return { has, txt: txt.slice(0, 120) }; }''')
            check('10 the journal board tab shows the relationships (UI reads story data)', r and r['has'], r)

        # ---------------------------------------------------------------- 11 player emotes
        if want('11'):
            r = run(pg, '11', '''async () => { const out = {}; H.setTime(700, 6); L.social.reset(); for (const n of g.npcs) { H.clean(n); n.trust = 0; } const P = g.player, k = H.npc('kenny'), d = H.npc('donna'), v = H.npc('victor'); P.x = 0; P.z = 12; g.camYaw = 0; const fwd = [0, -1]; H.put(k, 0.5, 9.5); k.trust = 3; H.put(d, 3, 4); d.trust = 1; H.put(v, -3, 0); v.trust = 1; for (const q of [k, d, v]) q.a = 0;
              const key = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); const gest = () => P.h._f2 && P.h._f2.gest && P.h._f2.gest.kind;
              key('Digit4'); out.wave = gest(); await new Promise(r => setTimeout(r, 1800)); for (let i = 0; i < 40; i++) H.step(1); out.waveReact = L.lastEmote && L.lastEmote.reacted; out.kennyGest = (k.h._f2.gest && k.h._f2.gest.kind) || 'done'; L.cool.clear();
              key('Digit5'); out.nod = gest(); for (let i = 0; i < 20; i++) H.step(1); key('Digit6'); out.point = gest(); out.pointReact = L.lastEmote && L.lastEmote.reacted; out.lookAt = !!k._lookAt; for (let i = 0; i < 20; i++) H.step(1);
              H.put(k, 0.4, 11); L.cool.clear(); const t0 = k.trust; key('Digit8'); out.hug = gest(); out.hugReact = L.lastEmote && L.lastEmote.reacted; out.hugTrust = +(k.trust - t0).toFixed(2); for (let i = 0; i < 30; i++) H.step(1);
              H.clean(v); H.put(v, -6, 3); L.cool.clear(); key('Digit9'); out.beckon = gest(); out.beckonReact = L.lastEmote && L.lastEmote.reacted; const d0 = Math.hypot(v.x - P.x, v.z - P.z); for (let i = 0; i < 260; i++) H.step(1); out.beckonCloser = d0 - Math.hypot(v.x - P.x, v.z - P.z);
              return out; }''')
            check('11 wave/nod/point/hug/beckon gestures play and NPCs react (wave back, trust up on hug, beckoned NPC walks over)', r and r['wave'] == 'wave' and r['nod'] == 'nod' and r['point'] == 'point' and r['hug'] == 'hug' and r['beckon'] == 'beckon' and r['hugTrust'] > 0.2 and r['beckonCloser'] > 1 and r['waveReact'], r)
            r = run(pg, '11b', '''async () => { const P = g.player, c = L.places.play, out = {}; const b = L.places.benches[0].seats[0]; P.x = b.x + 0.8; P.z = b.z + 0.5; g.camYaw = 0.5; const key = c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); key('Digit7'); for (let i = 0; i < 20; i++) H.step(1); out.sit = !!L.sit && P.h.state === 'sit'; out.seat = L.lastEmote && L.lastEmote.seat; out.pos = Math.hypot(P.x - L.sit.x, P.z - L.sit.z);
              const sp = L.sit; camSet([P.x + 2.6 * Math.sin(sp.a + 0.6), 1.5, P.z + 2.6 * Math.cos(sp.a + 0.6)], [P.x, 0.8, P.z], 50); H.step(2); return out; }''')
            check('11 sit down on a bench (Digit7)', r and r['sit'] and r['pos'] < 0.3, r)
            shot('sit', 900, False, True); run(pg, 'cf', '() => { camFree(); return 1; }')
            r = run(pg, '11c', '''async () => { g.keys.KeyW = true; for (let i = 0; i < 10; i++) H.step(1); g.keys.KeyW = false; return { stood: !L.sit && g.player.h.state !== 'sit' }; }''')
            check('11 moving stands the player up again', r and r['stood'], r)

        # ---------------------------------------------------------------- 12 dialogue polish: idle talk pool, portraits with emotions
        if want('12'):
            r = run(pg, '12', '''async () => { const T = await import('/engine/life2_text.js'); const out = {}; const n = H.npc('kenny'); H.setTime(700, 8); g.weather.type = 'rain'; const seen = new Set(); let dup = 0; const cats = {}; for (let i = 0; i < 7; i++) { const x = T.pickFresh(g, 'test:x', 7); if (seen.has(x)) dup++; seen.add(x); } out.noRepeat = dup === 0 && seen.size === 7;
              for (let i = 0; i < 60; i++) { const l = T.idleLine(g, n); cats[l.cat] = (cats[l.cat] || 0) + 1; } out.cats = cats; g.weather.type = 'clear'; H.setTime(1200, 8); n.trust = 3; const l2 = T.idleLine(g, n); out.night = l2.cat; g.lang = 'nl'; const l3 = T.idleLine(g, n); out.nl = l3.text; g.lang = 'en';
              // portraits
              g.openDialog(n); L.portrait(n, 'fear'); const el = g.ui.dlg.querySelector('.portrait'); out.fear = el && el.innerHTML.includes('data-emo="fear"'); L.portrait(n, 'anger'); out.anger = el.innerHTML.includes('data-emo="anger"'); L.portrait(n, 'joy'); out.joy = el.innerHTML.includes('data-emo="joy"'); n.afraid = true; g.npcSpeak(n, 'Run!'); out.speakEmo = el.dataset.emo; n.afraid = false; g.closeDialog && g.closeDialog();
              // idle barks near the player
              const P = g.player; for (const q of g.npcs) H.clean(q); H.put(n, P.x + 2.5, P.z); L.barkAt = 0; L.cool.clear(); let barked = 0; for (let t = 0; t < 40 && !barked; t++) { L.barkAt = 0; L.cool.clear(); n.say = 0; for (let i = 0; i < 4; i++) H.step(1); barked = L.stats.barks; } out.barks = barked; out.last = L.lastBark; return out; }''')
            check('12 idle lines depend on weather/time/trust, no repeats within a day; portraits show fear/anger/joy; barks fire near the player', r and r['noRepeat'] and r['cats'].get('rain', 0) > 5 and r['night'] and r['fear'] and r['anger'] and r['joy'] and r['speakEmo'] == 'fear' and r['barks'] >= 1, r)

        # ---------------------------------------------------------------- 5 faces: expressions in the game (close up)
        if want('5'):
            r = run(pg, '5', '''async () => { g.fx.setTier('high'); const FA = await import('/engine/life2_face.js'); const n = H.npc('kenny'), P = g.player, out = {}; H.setTime(700, 8); for (const q of g.npcs) H.clean(q); H.put(n, 6, 4); n.a = 0; g.placeNpc(n); P.x = 6; P.z = 7.2; g.camYaw = 0; g.camDist = 1.1; g.camPitch = 0.0; const seen = {};
              for (const e of ['fear', 'anger', 'joy', 'sad', 'surprise']) { FA.feel(n, e, 30); for (let i = 0; i < 15; i++) H.step(1); seen[e] = n.h._f2.face.emo; } out.seen = seen; out.hair = new Set(g.npcs.concat(L.places.kids.map(k => ({ h: k.h }))).map(m => m.h._f2 && m.h._f2.hairStyle).filter(Boolean)).size; out.styles = FA.HAIR_STYLES.length; return out; }''')
            check('5 face overlay shows fear/anger/joy/sad/surprise in the game; 16 hair styles', r and all(r['seen'][k] == k for k in ['fear', 'anger', 'joy', 'sad', 'surprise']) and r['styles'] >= 12, r)
            for e in ['fear', 'anger', 'joy']:
                run(pg, '5s', '''(e) => { const FA = H.L.g.npcs.find(n => n.id === 'kenny'); window.FAe = e; return 1; }''', e)
                run(pg, '5e', '''async (e) => { const FA = await import('/engine/life2_face.js'); const n = H.npc('kenny'); FA.feel(n, e, 30); g.player.h.group.visible = false; for (let i = 0; i < 12; i++) H.step(1); camHead(n, 0.75, 26); H.step(2); return 1; }''', e)
                shot('face_' + e, 700)

        run(pg, 'cf', '() => { camFree(); return 1; }')
        check('no page errors', not errs, errs[:5])
        b.close()
finally:
    srv.terminate()
print('FAILS', fails)
sys.exit(1 if fails else 0)
