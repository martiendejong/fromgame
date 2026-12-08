#!/usr/bin/env python3
"""Event stream for a game master: prints one line only when something is worth reacting to (online/offline, idle in the wilderness, creature close, low hp, night falls...).
Use with the Monitor tool:  python tools/gmwatch.py   (each line = one notification; then answer with tools/gmlive.py commands)."""
import json, time, sys, os, urllib.request, pathlib
URL = os.environ.get('FROM_URL', 'https://from.martiendejong.nl').rstrip('/')
tf = pathlib.Path(__file__).with_name('.gmlive_token'); TOKEN = os.environ.get('LIVE_TOKEN') or tf.read_text().strip()
def peek():
    r = urllib.request.Request(URL + '/api/live/peek', headers={'x-live-token': TOKEN})
    with urllib.request.urlopen(r, timeout=15) as f: return json.loads(f.read())
was = None; lastIdle = 0; lastNear = 0; lastFlags = {}; t0 = time.time()
def say(s): print(s, flush=True)
while True:
    try:
        s = peek(); on = bool(s.get('online'))
        if on != was: say('PLAYER ' + ('ONLINE' if on else 'OFFLINE')); was = on
        if on:
            st = s['state']; now = time.time(); base = f"{st['clock']} {st['weather']} @({st['x']},{st['z']}) hdg {st['heading']} hp {st['hp']} village {st['villageDist']}m road {st['roadDist']}m inCar {st['inCar']} quiet {st['quietSec']}s creatures {[(c['d'], c['b']) for c in st['creatures'][:3]]} gm {[(p['n'], p['d']) for p in st['gmPois']]} nearest-places {[(p['n'], p['d'], p['b']) for p in st['places'][:2]]}"
            if st['mode'] == 'play' and not st['underground'] and not st['inside']:
                if st['quietSec'] >= 35 and st['villageDist'] > 120 and now - lastIdle > 45: say('IDLE ' + base); lastIdle = now
                elif st['creatures'] and st['creatures'][0]['d'] < 35 and now - lastNear > 30: say('CREATURE NEAR ' + base); lastNear = now
            if st['hp'] < 40 and not lastFlags.get('hp'): say('LOW HP ' + base); lastFlags['hp'] = 1
            if st['hp'] >= 60: lastFlags['hp'] = 0
            if st['night'] != lastFlags.get('night'): lastFlags['night'] = st['night']; say(('NIGHT FALLS ' if st['night'] else 'DAWN ') + base)
            for p in st['gmPois']:
                if p['d'] < 25 and not lastFlags.get('arr' + p['n']): lastFlags['arr' + p['n']] = 1; say('ARRIVED AT ' + p['n'] + ' ' + base)
    except Exception as e:
        if time.time() - t0 > 20: say('WATCH ERROR ' + str(e)[:120]); time.sleep(20)
    time.sleep(4)
