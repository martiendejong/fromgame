# Renders every procedural cue and a set of sounds offline (OfflineAudioContext inside the headless game page) to WAV files in shots/audio/,
# so the owner can listen without playing: cues, leitmotifs, weather, voices and barks, creatures, foley, vehicles, ambient events, UI.
# Usage: python tools/render_audio_demo.py [--only cue_,voice_] [--secs 14] [--seed 4] [--sr 32000]    (PORT env var, default 9450)
import subprocess, time, os, json, sys, base64, wave, argparse
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--only', default=''); ap.add_argument('--secs', type=float, default=14); ap.add_argument('--seed', default='4'); ap.add_argument('--sr', type=int, default=32000); a = ap.parse_args()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); PORT = os.environ.get('PORT', '9450'); OUT = os.path.join(ROOT, 'shots', 'audio'); os.makedirs(OUT, exist_ok=True)
only = [s for s in a.only.split(',') if s]
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT=PORT)); time.sleep(1.5)
JS = r"""async ({ only, secs, sr }) => {
  const g = window.__game, A0 = g.audio; A0.start(); for (let i = 0; i < 20; i++) g.update(1 / 30);
  const mod = await import('/engine/audio.js'), P = g.player, at = (dx = 4, dz = 0, y = 1.4) => [P.x + dx, P.z + dz, y];
  const items = [];   // {name, secs, setup(B,X), steps?: per-second callback}
  const add = (name, s, setup, step) => items.push({ name, secs: s, setup, step });
  for (const c of Object.keys(A0.a2.music.CUES)) add('cue_' + c, secs, (B, X) => X.music.renderCue(c, secs));
  for (const m of ['boyd', 'donna', 'yellow', 'girl']) add('motif_' + m, 6, (B, X) => X.music.motif(m, at()));
  for (const [n, r] of [['drizzle', 0.15], ['rain', 0.5], ['downpour', 0.95]]) add('weather_' + n, 6, (B) => { g.rain = r; }, (B) => { for (let k = 0; k < 6; k++) B.frame(0.1); });
  add('weather_wind_gusts', 6, (B) => { g.rain = 0; }, (B) => { for (let k = 0; k < 6; k++) B.frame(0.1); });
  add('weather_rain_in_car', 6, (B) => { g.rain = 0.6; g.inCar = true; }, (B) => { for (let k = 0; k < 6; k++) B.frame(0.1); }, () => { g.inCar = false; g.rain = 0; });
  for (const [n, d] of [['crack', 0.1], ['close', 0.3], ['rolling', 0.55], ['distant', 0.9]]) add('thunder_' + n, 9, (B) => B.thunder({ dist: d }));
  for (const [id, mood] of [['sara', 'calm'], ['victor', 'afraid'], ['boyd', 'angry'], ['girl', 'calm'], ['fatima', 'calm'], ['creature', 'angry']]) add('voice_' + id + '_' + mood, 3, (B) => B.npcVoice(id, undefined, undefined, 2.2, mood, ''));
  for (const k of ['hey', 'stop', 'run', 'help', 'no', 'ouch', 'look', 'wait']) add('bark_' + k, 2, (B) => B.bark('kenny', k));
  for (const w of ['help', 'mama', 'please', 'come', 'here', 'hello']) add('mimic_' + w, 3, (B) => B.mimic(undefined, undefined, 1.5, w));
  add('creature_breath', 3, (B) => B.creatureBreath(undefined, 0.9)); add('creature_door_scratch', 3, (B) => B.doorScratch(undefined)); add('creature_claws_wood', 2, (B) => B.clawsWood(undefined));
  add('creature_pack_call', 5, (B) => B.packCall({ x: P.x + 20, z: P.z }, { x: P.x - 25, z: P.z + 10 })); add('creature_dread_riser', 8, (B) => { B.riser(1); }, (B) => { for (let k = 0; k < 5; k++) B.riser(1), B.frame(0.1); });
  const Fo = A0.a2.foley.kinds; for (const k of Fo) add('foley_' + k, 3, (B) => B.foley(k, { name: 'Knife' }));
  for (const k of ['suspension', 'brakeHiss', 'backfire', 'stonePing']) add('vehicle_' + k, 2, (B) => B[k]());
  add('ambient_dog', 4, (B) => B.dogBark(at(120, 0, 1), 3)); add('ambient_far_bell', 9, (B) => B.farBell(at(200, 0, 12), 3)); add('ambient_wind_chime', 4, (B) => B.windChime(at(8, 0, 2.3))); add('ambient_house_creak', 3, (B) => B.houseCreak(at(3, 0, 1.5), 1)); add('ambient_footsteps_upstairs', 5, (B) => B.upstairsSteps(at(0, 0, 4.2), 6));
  add('ambient_clock', 5, (B) => { for (let i = 0; i < 4; i++) B.clockTick(at(2, 0, 1.6), i % 2 === 0); });
  for (const k of ['hover', 'click', 'back', 'toggle', 'notify', 'objective', 'error', 'achievement', 'dawnChime', 'deathSting', 'mapOpen', 'mapClose', 'paper']) add('ui_' + k, 3, (B) => B.ui(k)); add('ui_typewriter', 3, (B) => B.typeTicks('Stay inside after dark. They cannot pass the door.'));
  const res = {};
  for (const it of items) {
    if (only.length && !only.some(o => it.name.startsWith(o) || it.name.includes(o))) continue;
    g.rain = 0; g.inCar = false; const off = new OfflineAudioContext(2, Math.floor(sr * it.secs), sr), B = mod.makeAudio(g, { ctx: off }); B.start(); B.a2.ambOff = !(it.name.startsWith('weather_') || it.name.startsWith('thunder_')); B.frame(0.05); B.frame(0.05);   // the background beds are muted except for the weather demos, so each sound can be judged alone
   
    const ps = []; if (it.step) for (let t = 0.5; t < it.secs; t += 0.5) ps.push(new Promise(r => off.suspend(t).then(() => { it.step(B, B.a2); off.resume(); r(); })));
    it.setup(B, B.a2); const buf = await off.startRendering(); await Promise.all(ps); if (it.after) it.after();
    const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, pcm = new Int16Array(n * 2); let pk = 0, s = 0;
    for (let i = 0; i < n; i++) { const l = isFinite(L[i]) ? L[i] : 0, r = isFinite(R[i]) ? R[i] : 0; pk = Math.max(pk, Math.abs(l), Math.abs(r)); s += l * l + r * r; }
    const gain = pk > 0 && pk < 0.2 ? Math.min(4, 0.5 / pk) : 1;   // very quiet sounds are lifted so they can be judged; the log shows the real level
    for (let i = 0; i < n; i++) { const l = Math.max(-1, Math.min(1, (isFinite(L[i]) ? L[i] : 0) * gain)), r = Math.max(-1, Math.min(1, (isFinite(R[i]) ? R[i] : 0) * gain)); pcm[i * 2] = l * 32767; pcm[i * 2 + 1] = r * 32767; }
    let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    res[it.name] = { b64: btoa(bin), peak: pk, rms: Math.sqrt(s / (2 * n)), lift: gain, secs: it.secs };
  }
  g.rain = 0; g.inCar = false; return res; }"""
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']); pg = b.new_page(viewport={'width': 640, 'height': 400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(600000)
        pg.goto(f'http://127.0.0.1:{PORT}/index.html?auto=1&at=town&t=700&scenario=empty_road&seed={a.seed}'); [pg.wait_for_timeout(1000) for _ in range(150) if not pg.evaluate('() => !!(window.__game && window.__game.player)')]; pg.wait_for_timeout(1500)
        res = pg.evaluate(JS, {'only': only, 'secs': a.secs, 'sr': a.sr})
        lines = []
        for name, r in sorted(res.items()):
            path = os.path.join(OUT, name + '.wav'); raw = base64.b64decode(r['b64'])
            with wave.open(path, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(a.sr); w.writeframes(raw)
            lines.append(f"{name}.wav  {r['secs']:.0f}s  peak {r['peak']:.3f}  rms {r['rms']:.4f}" + (f"  (lifted x{r['lift']:.1f})" if r['lift'] != 1 else ''))
        open(os.path.join(OUT, 'INDEX.txt'), 'w').write('\n'.join(lines) + '\n'); print('\n'.join(lines)); print(f'{len(res)} files in {OUT}'); print('page errors:', errs[:5]); b.close()
finally: srv.terminate()
