# Audio module test: boots headless with GM_MOCK=1, starts audio, triggers every sound, renders offline and checks the graph.
import subprocess, time, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); PORT = '9137'
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.2)
ok = True
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']); pg = b.new_page(viewport={'width': 900, 'height': 560}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=4'); pg.wait_for_timeout(3000)
        res = pg.evaluate("""async () => {
          const g = window.__game, A = g.audio, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1 / 30); };
          out.started = A.start(); out.hasCtx = !!A.ctx; step(30); const n0 = A.stats.nodes; out.nodesAfterBuild = n0;
          // every one-shot
          const P = g.player, at = [P.x + 12, P.z + 5, 1.2];
          for (const f of ['thump', 'noiseBurst', 'knock', 'radio', 'voice', 'bell', 'dawnBell', 'chime', 'crash', 'creak', 'doorShut', 'gun', 'punch', 'kick', 'growl', 'whisper', 'screech', 'grunt', 'death', 'heartbeat', 'breath', 'drip', 'dawnMotif', 'motif9', 'carDoor', 'squeal', 'thunder', 'mimic']) { try { A[f](); } catch (e) { out['ERR_' + f] = String(e); } }
          for (const f of ['growl', 'whisper', 'screech', 'drip', 'creak', 'doorShut', 'gun', 'death', 'punch', 'kick', 'crash']) { try { A[f](f === 'creak' || f === 'doorShut' || f === 'gun' ? at[0] : at, f === 'creak' || f === 'doorShut' || f === 'gun' ? at[1] : undefined); } catch (e) { out['ERR2_' + f] = String(e); } }
          for (const s of ['grass', 'gravel', 'asphalt', 'wood', 'stone', 'wet']) A.footstep(s, 0.7); for (const s of ['grass', 'wood']) A.footstep(s, 0.5, at);
          A.npcSpeak({ id: 'sara', x: at[0], z: at[1] }, 'Hello there, stay inside after dark.', 'en'); A.npcVoice('creature', at[0], at[1]); A.stinger('danger'); A.stinger('dawn'); A.stinger('dusk'); A.stinger('chime');
          window.dispatchEvent(new CustomEvent('from:thunder', { detail: { dist: 0.4 } }));
          // frame logic under several conditions
          g.keys = g.keys || {}; g.rain = 0.8; g.tension = 0.9; P.hp = 25; step(60);
          g.keys.KeyW = true; g.keys.ControlLeft = true; step(45); g.keys.ControlLeft = false; g.keys.KeyC = true; step(30); g.keys.KeyC = false;
          g.spawnCreature(1, P.x + 15, P.z + 10); step(90); const c = g.creatures[0]; if (c) { c.state = 'hunt'; step(150); c.hp -= 10; step(3); c.hp = 0; c.dead = true; step(3); }
          g.enterCar(); g.car.v = 14; g.keys.KeyD = true; step(60); g.car.v = 30; step(30); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU' })); step(5); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU' })); g.keys.KeyD = false; g.keys.KeyW = false; g.exitCar && (g.car.v = 0, g.exitCar()); g.inCar = false; step(10);
          g.underground = true; step(60); g.underground = false;
          g.clock.min = 1300; g.rain = 0; step(40); g.thunder = 0.3; step(3);
          g.hurtPlayer(5, null, 'test'); step(3); P.hp = 100; g.dead = false; g.tension = 0.1; step(20);
          window.__settings = { master: 0.5, music: 0.3, sfx: 0.9, voice: true }; step(20); out.settings = A.settings();
          window.dispatchEvent(new Event('blur')); out.mutedState = A.state.muted; window.dispatchEvent(new Event('focus')); out.unmuted = !A.state.muted; window.__settings = undefined;
          out.stats = { nodes: A.stats.nodes, voices: A.stats.voices, errors: A.stats.errors, lastError: A.stats.lastError, played: A.stats.played }; out.state = A.state;
          // offline render + RMS
          const mod = await import('/engine/audio.js'), off = new OfflineAudioContext(2, 22050 * 4, 22050), B = mod.makeAudio(g, { ctx: off }); B.start();
          B.footstep('grass', 0.8); B.gun(); B.growl([P.x + 8, P.z, 1]); B.thunder({ dist: 0.3 }); B.motif9({ soft: 0.8 }); B.bell(); B.heartbeat(); B.crash(); B.frame(0.05); B.frame(0.05);
          const buf = await off.startRendering(); let sum = 0, nan = 0, peak = 0; for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const v = d[i]; if (!isFinite(v)) nan++; sum += v * v; peak = Math.max(peak, Math.abs(v)); } }
          out.offline = { rms: Math.sqrt(sum / (buf.length * 2)), nan, peak, nodes: B.stats.nodes, errors: B.stats.errors, lastError: B.stats.lastError };
          // no AudioContext available: everything must be a harmless no-op
          const saveA = window.AudioContext, saveW = window.webkitAudioContext; window.AudioContext = undefined; window.webkitAudioContext = undefined; let nothrow = true;
          try { const N = mod.makeAudio(g); out.noCtxStart = N.start(); for (const f of ['thump', 'gun', 'knock', 'bell', 'footstep', 'thunder', 'growl', 'motif9', 'heartbeat', 'speak', 'npcSpeak', 'frame', 'update', 'horn', 'setMuted']) N[f](1, 2, 3); } catch (e) { nothrow = false; out.noCtxErr = String(e); } window.AudioContext = saveA; window.webkitAudioContext = saveW; out.noCtxNoThrow = nothrow;
          return out; }""")
        print(json.dumps(res, indent=1)); print('page errors:', errs[:5])
        s = res['stats']; o = res['offline']
        checks = {'ctx created': res['hasCtx'], 'graph built (>80 nodes)': res['nodesAfterBuild'] > 80, 'no audio errors': s['errors'] == 0, 'no ERR_ keys': not [k for k in res if k.startswith('ERR')],
                  'many voices': s['voices'] > 100, 'steps on all surfaces': all(('step_' + k) in s['played'] for k in ['grass', 'gravel', 'asphalt', 'wood', 'stone', 'wet']), 'thunder played': s['played'].get('thunder', 0) >= 1,
                  'horn': s['played'].get('horn', 0) >= 1, 'heartbeat': s['played'].get('heartbeat', 0) >= 2, 'growl from creature AI': s['played'].get('growl', 0) >= 2,
                  'offline rms>0 no NaN': o['rms'] > 1e-5 and o['nan'] == 0 and o['errors'] == 0, 'no ctx no throw': res['noCtxNoThrow'] and res['noCtxStart'] is False, 'mute on blur': res['mutedState'] is True and res['unmuted'], 'settings read': abs(res['settings']['master'] - 0.5) < 1e-6 and res['settings']['tts'] is True,
                  'no page errors': not errs}
        for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k); ok = ok and v
        b.close()
finally: srv.terminate()
print('RESULT', 'PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
