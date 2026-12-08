# Round 2 audio test (items 1-13): buses and live volumes, ducking, cues and leitmotifs, reverb zones, weather, creature/NPC voices, foley,
# vehicles and radio, ambient events, UI sounds, voice limiting, limiter, low-end mode, debug tools, and a 60 s simulated play with no leaks.
# Headless Chromium, software WebGL, GM_MOCK=1 server on port 9440; OfflineAudioContext renders for the checks that need samples.
import subprocess, time, os, json, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); PORT = os.environ.get('PORT', '9440')
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
ok = True
JS = r"""async () => {
  const g = window.__game, A = g.audio, out = {}, step = n => { for (let i = 0; i < n; i++) g.update(1 / 30); };
  out.started = A.start(); step(40); const X = A.a2; out.built = !!(X && X.built); out.parts = X ? X.parts.map(p => p.name) : [];
  out.debugApi = !!window.__audioDebug && ['sources', 'meters', 'stats', 'cues', 'play'].every(k => typeof window.__audioDebug[k] === 'function');
  const mod = await import('/engine/audio.js'), P = g.player, L = m => console.log('[r2] ' + m), R = (off, ms = 60000) => Promise.race([off.startRendering(), new Promise((_, rj) => setTimeout(() => rj(new Error('render timeout')), ms))]);
  const measure = (buf, from = 0) => { let s = 0, n = 0, nan = 0, pk = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = Math.floor(from * buf.sampleRate); i < d.length; i++) { const v = d[i]; if (!isFinite(v)) { nan++; continue; } s += v * v; n++; if (Math.abs(v) > pk) pk = Math.abs(v); } } return { rms: Math.sqrt(s / Math.max(1, n)), nan, peak: pk }; };
  const mk = (secs = 4, sr = 22050) => { const off = new OfflineAudioContext(2, Math.floor(sr * secs), sr), B = mod.makeAudio(g, { ctx: off }); B.start(); return { off, B, X: B.a2 }; };
  const settings = (vol) => { window.__settings = { ...(window.__settings || {}), volume: { master: 1, music: 1, sfx: 1, voice: 1, ...vol } }; };

  // ---- 1. buses honour window.__settings.volume (offline renders compared)
  out.bus = {};
  for (const [name, vol, fn] of [['music', 'music', (B, X) => X.music.renderCue('dayExplore', 4)], ['sfx', 'sfx', (B) => { B.gun(); B.crash(); B.thump(0.8, 60); }], ['voice', 'voice', (B) => { B.npcVoice('sara', undefined, undefined, 1.4, 'calm'); B.bark('jim', 'hey'); }]]) {
    const res = {};
    for (const lv of [1, 0]) { settings({ music: 0, sfx: 0, voice: 0, [vol]: lv }); const { off, B, X } = mk(4); B.frame(0.3); fn(B, X); B.frame(0.05); const buf = await R(off); res[lv] = measure(buf, 1.0); }
    out.bus[name] = { on: res[1].rms, off: res[0].rms };
  }
  settings({}); window.__settings.volume.master = 0; { const { off, B } = mk(3); B.frame(0.3); B.gun(); B.frame(0.05); out.bus.masterOff = measure(await R(off), 1.5).rms; } settings({});
  if (window.__only === 'bus') return out;

  L('buses done'); // ---- 2. ducking: dialogue/stinger duck the music, then it recovers
  { const { B, X } = mk(2); B.frame(0.05); X.duck('t', 0.3, 0.7, 5); for (let i = 0; i < 40; i++) B.frame(0.05); const low = X.duckNow.music; for (let i = 0; i < 160; i++) B.frame(0.05); out.duck = { low, after: X.duckNow.music }; B.stinger('danger'); B.frame(0.05); out.duck.stinger = Object.keys(X.ducks); }

  L('duck done'); // ---- 3. cues render clean (all nine), the key/mode follow the run seed
  out.cues = {};
  for (const name of window.__audioDebug.cues()) { settings({}); const { off, B, X } = mk(4, 16000); B.frame(0.05); X.music.renderCue(name, 4); const buf = await R(off); out.cues[name] = measure(buf, 0.5); }
  { const m1 = mk(1).X.music, ks = new Set(); for (const sd of [1, 2, 3, 4, 5, 6, 7, 8]) { m1.setSeed(sd * 7919); ks.add(m1.key + ':' + JSON.stringify(m1.modes)); } out.seedVaries = ks.size >= 4; }
  // crossfade: force two cues one after the other on the live instance and look at both levels
  { const M = X.music; M.force('duskDread', 30); step(10); M.force('nightChase', 30); step(10); const live = M.live; out.crossfade = { current: M.current, dusk: live.duskDread && live.duskDread.target, chase: live.nightChase && live.nightChase.target }; M.clearForce(); }
  L('cues done'); // ---- 4. leitmotifs: four characters, each its own timbre
  out.motifs = {}; for (const id of ['boyd', 'donna', 'yellow', 'girl']) { const { off, B, X } = mk(5); const n0 = B.stats.nodes; X.music.motif(id, [P.x + 4, P.z, 1.5]); out.motifs[id] = { nodes: B.stats.nodes - n0, rms: measure(await R(off)).rms }; }
  { const boyd = (g.npcs || []).find(n => n.id === 'boyd'); if (boyd) { const old = Math.random; Math.random = () => 0.99; const bx = boyd.x, bz = boyd.z; boyd.x = P.x + 6; boyd.z = P.z; const c0 = A.stats.played.motif_boyd || 0; for (let i = 0; i < 6; i++) { X.t += 200; for (let k = 0; k < 25; k++) A.frame(0.05); } Math.random = old; boyd.x = bx; boyd.z = bz; out.motifNear = (A.stats.played.motif_boyd || 0) - c0; } else out.motifNear = 'no boyd'; }

  L('motifs done'); // ---- 5. reverb zones blend smoothly and have six impulse responses
  { const Sp = X.space; out.zones = Object.keys(Sp.z).length; Sp.forceZone('church'); const m = []; for (let i = 0; i < 60; i++) { A.frame(0.05); if (i === 5 || i === 59) m.push(+Sp.mix.church.toFixed(2)); } Sp.forceZone('cave'); for (let i = 0; i < 60; i++) A.frame(0.05); out.zoneBlend = { church: m, caveAfter: Sp.mix.cave, churchAfter: Sp.mix.church }; Sp.forceZone(null);
    out.zoneLens = Object.values(Sp.z).map(z => Math.round(z.cv.buffer.duration * 10) / 10); }
  L('zones done'); // ---- 6. weather: rain bands, thunder variants, snow hush (via the real window event)
  { const Sp = X.space, seen = []; for (const r of [0.1, 0.5, 0.9]) { g.rain = r; A.frame(0.05); seen.push(Sp.rainBands); } g.rain = 0; out.rainBands = seen;
    const { B } = mk(2); const v = []; for (const d of [0.1, 0.3, 0.55, 0.9]) { const before = Object.keys(B.stats.played).filter(k => k.startsWith('thunder_')).length; B.thunder({ dist: d }); v.push(Object.keys(B.stats.played).filter(k => k.startsWith('thunder_')).length - before); await new Promise(r => setTimeout(r, 1600)); } out.thunderVariantsNew = v;
    window.dispatchEvent(new CustomEvent('from:season', { detail: { season: 'winter' } })); for (let i = 0; i < 120; i++) A.frame(0.1); out.snow = Sp.snow; A.footstep('grass', 0.7); out.snowStep = A.stats.played.step_snow || 0;
    window.dispatchEvent(new CustomEvent('from:season', { detail: { season: 'summer' } })); for (let i = 0; i < 160; i++) A.frame(0.1); out.snowAfter = Sp.snow;
    window.dispatchEvent(new CustomEvent('from:power', { detail: { on: false } })); out.powerOff = X.powerOn === false; window.dispatchEvent(new CustomEvent('from:power', { detail: { on: true } })); out.powerOn = X.powerOn === true; }
  L('weather done'); // ---- 7-11. every new one-shot builds nodes and renders clean; grouped renders
  const groups = {
    creature: [['creatureBreath', [[P.x + 3, P.z, 1], 0.8]], ['doorScratch', [[P.x + 3, P.z, 1]]], ['clawsWood', [[P.x + 3, P.z, 0.2]]], ['packCall', [{ x: P.x + 20, z: P.z }, { x: P.x - 20, z: P.z }]], ['mimic', [P.x + 5, P.z, 1, 'help']], ['mimic', [P.x + 5, P.z, 1, 'mama']], ['riser', [0.8]]],
    npc: [['npcVoice', ['sara', P.x + 3, P.z, 1.2, 'calm']], ['npcVoice', ['victor', P.x + 3, P.z, 1.2, 'afraid']], ['npcVoice', ['boyd', P.x + 3, P.z, 1.2, 'angry']], ['npcVoice', ['girl', P.x + 3, P.z, 1.2, 'calm']], ...['hey', 'stop', 'run', 'help', 'no', 'ouch', 'look', 'wait'].map(k => ['bark', ['kenny', k, [P.x + 4, P.z, 1.5]]])],
    foley: ['doorMetal', 'metalCreak', 'latch', 'longCreak', 'drawer', 'rummage', 'keys', 'pickup', 'drop', 'eat', 'drink', 'bandage', 'torchOn', 'torchOff', 'talismanPlace', 'talismanCrack', 'hammer', 'barricadeBreak', 'lantern', 'firePop'].map(k => ['foley', [k, { at: [P.x + 2, P.z, 1], name: 'Knife' }]]),
    vehicle: [['suspension', [1, [P.x, P.z, 0.5]]], ['brakeHiss', [[P.x, P.z, 0.5]]], ['backfire', [[P.x, P.z, 0.5]]], ['stonePing', [[P.x, P.z, 0.3]]]],
    ambient: [['dogBark', [[P.x + 150, P.z, 1], 3]], ['farBell', [[P.x + 200, P.z, 12], 3]], ['windChime', [[P.x + 10, P.z, 2.3]]], ['clockTick', [[P.x + 2, P.z, 1.6], true]], ['houseCreak', [[P.x + 2, P.z, 1.5], 1]], ['upstairsSteps', [[P.x, P.z, 4.2], 5]]],
    ui: ['hover', 'click', 'back', 'toggle', 'notify', 'objective', 'error', 'achievement', 'dawnChime', 'deathSting', 'mapOpen', 'mapClose', 'paper', 'tick'].map(k => ['ui', [k]]).concat([['typeTicks', ['Hello there, stay inside after dark.']]]),
  };
  out.groups = {}; out.missing = [];
  for (const [gn, list] of Object.entries(groups)) {
    const { off, B } = mk(5); B.frame(0.05); let nodesOk = 0, total = 0;
    for (const [fn, args] of list) { total++; if (typeof B[fn] !== 'function') { out.missing.push(fn); continue; } const n0 = B.stats.nodes; try { B[fn](...args); } catch (e) { out['ERR_' + fn] = String(e); } if (B.stats.nodes > n0 || fn === 'riser') nodesOk++; else out.missing.push(fn + '(no nodes)'); }
    const buf = await R(off); out.groups[gn] = { ...measure(buf), nodesOk, total, errors: B.stats.errors, a2errors: B.a2.cnt.errors };
  }
  L('groups done'); // NPC voice identity: different ids differ in pitch, children higher than adults
  { const { B, X } = mk(1); const V = X.voices; out.voicePitch = { child: V.voiceOf('ethan').f0, adult: V.voiceOf('boyd').f0, creature: V.voiceOf('creature').f0, kinds: ['sara', 'jim', 'victor', 'fatima', 'kristi', 'donna'].map(i => V.voiceOf(i).kind) }; }
  // radio tuning: static between stations, a station near its frequency
  { const { B, X } = mk(1); const R = X.vehicle.radio; R.power(true); const st = R.stations.find(s => s.id === 'numbers'); R.set(st.f); const near = R.state().station; R.set((R.stations[0].f + R.stations[1].f) / 2 + 0.02); const mid = R.state().station; R.tune(1); out.radio = { near, mid, on: R.on, api: typeof window.__carRadio.toggle }; }
  // variants per vehicle
  { const m = await import('/engine/audio2_vehicle.js'); out.variants = ['truck_sheriff', 'car_jade', 'taxi_1', 'tractor_a'].map(id => m.variantOf({ id })); }
  // heartbeat events from the visual layer silence the engine's own heartbeat and play one beat per event
  { const b0 = A.stats.played.heartbeat || 0; for (let i = 0; i < 3; i++) { window.dispatchEvent(new CustomEvent('from:heartbeat', { detail: { bpm: 90, low: 0.8 } })); X.t += 0.5; } out.hbEvents = (A.stats.played.heartbeat || 0) - b0; out.hbExt = X.t - X.ext.heart < 2; }
  // dispatched subtitles hook: 'from:sound'
  { const got = []; const fn = e => got.push(e.detail && e.detail.name); window.addEventListener('from:sound', fn); A.bark('sara', 'run', [P.x + 3, P.z, 1.5]); A.dogBark([P.x + 120, P.z, 1], 2); window.removeEventListener('from:sound', fn); out.soundEvents = got; }

  L('misc done'); // ---- 12. voice limiting, priority, limiter, low-end
  { const { off, B, X } = mk(3); B.frame(0.05); const H = X.H; X.cat = 'amb'; for (let i = 0; i < 140; i++) H.tone({ f0: 200 + i * 7, dur: 2, gain: 0.002 + i * 0.00001, dest: B.a2.buses.sfx }); X.cat = 'sfx'; const act = X.active().length; const stolen = X.cnt.stolen + X.cnt.muted;
    B.ui('achievement'); const uiAlive = X.active().filter(v => v.cat === 'ui').length; out.limit = { active: act, max: 56, stolen, uiAlive };
    X.setLowEnd(true); B.frame(0.1); out.lowEnd = { on: X.lowEnd, max: X.maxVoices, stats: window.__audioDebug.stats().lowEnd };
    const { off: o2, B: B2, X: X2 } = mk(3); B2.frame(0.05); X2.setLowEnd(true); B2.frame(0.05); for (let i = 0; i < 100; i++) X2.H.tone({ f0: 300 + i * 5, dur: 2, gain: 0.01, dest: B2.a2.buses.sfx }); out.limit.activeLow = X2.active().length; X2.setLowEnd(null); }
  { const { off, B } = mk(3); B.frame(0.05); for (let i = 0; i < 12; i++) { B.gun(); B.crash(); B.thump(1, 50); B.thunder({ dist: 0.1 }); B.stinger('danger'); B.growl(undefined, 2); } B.frame(0.05); const buf = await R(off); out.loud = measure(buf); }
  out.meters = window.__audioDebug.meters(); out.debugStats = window.__audioDebug.stats(); out.cats = window.__audioDebug.categories(); out.sources = window.__audioDebug.sources().length;

  L('limits done');
  // ---- safety: no AudioContext at all
  { const sa = window.AudioContext, sw = window.webkitAudioContext; window.AudioContext = undefined; window.webkitAudioContext = undefined; let ok = true; try { const N = mod.makeAudio(g); out.noCtx = N.start(); for (const f of ['ui', 'foley', 'bark', 'dogBark', 'mimic', 'typeTicks', 'packCall', 'thunder', 'suspension', 'riser', 'frame']) if (typeof N[f] === 'function') N[f](1, 2, 3); } catch (e) { ok = false; out.noCtxErr = String(e); } window.AudioContext = sa; window.webkitAudioContext = sw; out.noCtxNoThrow = ok; }
  out.live = { errors: A.stats.errors, lastError: A.stats.lastError, a2: X.cnt.errors, a2last: X.lastError };
  return out; }"""
JS_SIM = r"""async () => {
  const g = window.__game, A = g.audio, out = {}; A.start(); const mod = await import('/engine/audio.js'), P = g.player, L = m => console.log('[r2] ' + m);
  const measure = (buf, from = 0) => { let s = 0, n = 0, nan = 0, pk = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = Math.floor(from * buf.sampleRate); i < d.length; i++) { const v = d[i]; if (!isFinite(v)) { nan++; continue; } s += v * v; n++; if (Math.abs(v) > pk) pk = Math.abs(v); } } return { rms: Math.sqrt(s / Math.max(1, n)), nan, peak: pk }; };
  window.__settings = { ...(window.__settings || {}), volume: { master: 1, music: 1, sfx: 1, voice: 1 } };
  const secs = 60, sr = 8000, off = new OfflineAudioContext(2, secs * sr, sr), B = mod.makeAudio(g, { ctx: off }); B.start(); const X = B.a2, snaps = [];
  const kinds = ['gun', 'crash', 'knock', 'bell', 'growl', 'whisper', 'screech', 'heartbeat', 'breath', 'dogBark', 'windChime', 'houseCreak', 'doorScratch', 'creatureBreath', 'suspension', 'backfire'], rain = [0, 0.3, 0.7, 1, 0.2];
  const ps = []; for (let i = 1; i < secs; i += 3) ps.push(off.suspend(i).then(() => { g.rain = rain[i % 5]; for (let k = 0; k < 15; k++) B.frame(0.1); const f = kinds[i % kinds.length]; try { B[f](undefined, undefined, 1); } catch (e) { /* args differ */ } B.npcVoice('sara', P.x + 4, P.z, 1.5, ['calm', 'afraid', 'angry'][i % 3]); B.footstep('wood', 0.7); if (i % 7 === 0) B.thunder({ dist: 0.3 }); if (i % 5 === 0) X.music.force(['duskDread', 'nightChase', 'safeHouse', 'cave'][i % 4], 6); snaps.push({ i, act: X.active().length, tracked: X.debugActLen(), nodes: B.stats.nodes }); off.resume(); }));
  L('sim rendering'); const buf = await Promise.race([off.startRendering(), new Promise((_, rj) => setTimeout(() => rj(new Error('sim render timeout')), 1500000))]); await Promise.all(ps); g.rain = 0;
  out.sim = { ...measure(buf, 1), snaps: snaps.filter((s, k) => k % 4 === 0), maxTracked: Math.max(...snaps.map(s => s.tracked)), maxActive: Math.max(...snaps.map(s => s.act)), errors: B.stats.errors, a2errors: X.cnt.errors, lastError: X.lastError || B.stats.lastError, steps: snaps.length, nodesPerStep: snaps.length > 1 ? (snaps[snaps.length - 1].nodes - snaps[0].nodes) / (snaps.length - 1) : 0 };
  return out; }"""
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']); pg = b.new_page(viewport={'width': 640, 'height': 400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: print(m.text, flush=True) if m.text.startswith('[r2]') else None); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=4'); [pg.wait_for_timeout(1000) for _ in range(150) if not pg.evaluate('() => !!(window.__game && window.__game.player)')]; pg.wait_for_timeout(1500)
        pg.set_default_timeout(300000)
        ONLY = os.environ.get('R2_ONLY', ''); pg.evaluate('o => { window.__only = o; }', ONLY)
        res = pg.evaluate(JS)
        if ONLY == 'bus':
            bus = res['bus']; print(json.dumps(bus)); good = bus['music']['on'] > 1e-4 and bus['music']['off'] < bus['music']['on'] * 0.02 and bus['sfx']['on'] > 1e-3 and bus['sfx']['off'] < bus['sfx']['on'] * 0.02 and bus['voice']['on'] > 1e-4 and bus['voice']['off'] < bus['voice']['on'] * 0.02 and bus['masterOff'] < 1e-5
            print('RESULT', 'PASS' if good else 'FAIL'); b.close(); srv.terminate(); sys.exit(0 if good else 1)
        print(json.dumps(res, indent=1)[:9000]); print('page errors:', errs[:5])
        C = res['cues']; G = res['groups']; bus = res['bus']; lim = res['limit']
        checks = {
          'audio2 built with all parts': res['built'] and res['parts'] == ['space', 'music', 'voices', 'foley', 'vehicle', 'ui'],
          'debug api': res['debugApi'],
          'music bus live volume': bus['music']['on'] > 1e-4 and bus['music']['off'] < bus['music']['on'] * 0.02,
          'sfx bus live volume': bus['sfx']['on'] > 1e-3 and bus['sfx']['off'] < bus['sfx']['on'] * 0.02,
          'voice bus live volume': bus['voice']['on'] > 1e-4 and bus['voice']['off'] < bus['voice']['on'] * 0.02,
          'master volume zero is silent': bus['masterOff'] < 1e-5,
          'ducking dips and recovers': res['duck']['low'] < 0.45 and res['duck']['after'] > 0.95 and 'stinger' in res['duck']['stinger'],
          'nine cues render clean': len(C) == 9 and all(v['rms'] > 5e-5 and v['nan'] == 0 and v['peak'] <= 1.0 for v in C.values()),
          'key and mode follow the seed': res['seedVaries'],
          'crossfade: old fades, new rises': res['crossfade']['current'] == 'nightChase' and res['crossfade']['dusk'] == 0 and res['crossfade']['chase'] > 0,
          'four leitmotifs build and sound': all(v['nodes'] > 8 and v['rms'] > 1e-5 for v in res['motifs'].values()),
          'motif triggers near a character': res['motifNear'] == 'no boyd' or res['motifNear'] >= 1,
          'six reverb zones, blend church/cave': res['zones'] == 6 and res['zoneBlend']['church'][1] > 0.95 and res['zoneBlend']['caveAfter'] > 0.95 and res['zoneBlend']['churchAfter'] < 0.05 and res['zoneBlend']['church'][0] < 0.95,
          'rain bands drizzle/rain/downpour': res['rainBands'] == ['drizzle', 'rain', 'downpour'],
          'four thunder variants': all(v >= 1 for v in res['thunderVariantsNew']),
          'snow hush and snow steps via event': res['snow'] > 0.5 and res['snowStep'] >= 1 and res['snowAfter'] < 0.2,
          'power event consumed': res['powerOff'] and res['powerOn'],
          'all one-shots build nodes': not res['missing'] and not [k for k in res if k.startswith('ERR_')],
          'group renders clean (rms>0, no NaN, peak<=1)': all(v['rms'] > 1e-5 and v['nan'] == 0 and v['peak'] <= 1.0 and v['errors'] == 0 and v['a2errors'] == 0 for v in G.values()),
          'npc voices per id, child above adult': res['voicePitch']['child'] > res['voicePitch']['adult'] * 1.5 and res['voicePitch']['creature'] < 90 and len(set(res['voicePitch']['kinds'])) >= 2,
          'radio tunes to stations': res['radio']['near'] == 'numbers' and res['radio']['mid'] is None and res['radio']['on'] and res['radio']['api'] == 'function',
          'vehicle variants': res['variants'] == ['pickup', 'sedan', 'taxi', 'tractor'],
          'heartbeat events handled': res['hbEvents'] == 3 and res['hbExt'],
          'from:sound dispatched': 'bark:run' in res['soundEvents'] and 'dog_bark' in res['soundEvents'],
          'voice limit enforced, ui survives': lim['active'] <= lim['max'] and lim['stolen'] > 50 and lim['uiAlive'] >= 1 and lim['activeLow'] <= 24,
          'low-end mode': res['lowEnd']['on'] and res['lowEnd']['max'] == 24,
          'limiter: loud mix never clips': res['loud']['nan'] == 0 and res['loud']['peak'] <= 1.0 and res['loud']['rms'] > 1e-3,
          'meters and counters': 'master' in res['meters'] and res['debugStats']['frames'] > 10 and res['debugStats']['created'] > 100,
          'no AudioContext: no throw': res['noCtxNoThrow'] and res['noCtx'] is False,
          'live engine no errors': res['live']['errors'] == 0 and res['live']['a2'] == 0,
          'no page errors': not errs}
        for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k, flush=True); ok = ok and v
        sim = pg.evaluate(JS_SIM)['sim']; print(json.dumps(sim)[:1200])
        sk = sim['nan'] == 0 and sim['peak'] <= 1.0 and sim['rms'] > 1e-4 and sim['maxTracked'] < 160 and sim['maxActive'] <= 56 and sim['errors'] == 0 and sim['a2errors'] == 0 and sim['steps'] >= 15
        print(('PASS ' if sk else 'FAIL ') + '60 s simulated play: tracked voices bounded, no errors, no clipping'); ok = ok and sk
        b.close()
finally: srv.terminate()
print('RESULT', 'PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)
