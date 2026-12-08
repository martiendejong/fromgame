#!/usr/bin/env python3
"""Game master console for FROM. Talks to the live server (/api/live/*) with the shared secret.
  python tools/gmlive.py peek                       latest game state of the player (JSON)
  python tools/gmlive.py watch [sec]                print a one-line status every few seconds
  python tools/gmlive.py say "text" [--kind npc --who Boyd]
  python tools/gmlive.py creature [count] [--bearing 90] [--dist 120] [--rel] [--nohunt]
  python tools/gmlive.py building cabin|shack|camp|wreck|stones|grave|bottles [--bearing N] [--dist 220] [--name ".."] [--desc ".."] [--hint ".."]
  python tools/gmlive.py weather clear|fog|rain | time 1320 | objective "text" | item "Name" | apparition boy|girl|yellow | blackout | clear
  python tools/gmlive.py raw '{"commands":[{"type":"say","text":"x"}]}'
Env: FROM_URL (default https://from.martiendejong.nl), LIVE_TOKEN (shared secret; or file tools/.gmlive_token)."""
import json, os, sys, time, urllib.request, pathlib
URL = os.environ.get('FROM_URL', 'https://from.martiendejong.nl').rstrip('/')
tf = pathlib.Path(__file__).with_name('.gmlive_token')
TOKEN = os.environ.get('LIVE_TOKEN') or (tf.read_text().strip() if tf.exists() else '')
def call(path, body=None):
    r = urllib.request.Request(URL + path, data=None if body is None else json.dumps(body).encode(), headers={'x-live-token': TOKEN, 'content-type': 'application/json'})
    with urllib.request.urlopen(r, timeout=20) as f: return json.loads(f.read())
def opts(a):
    o = {}; pos = []; i = 0
    while i < len(a):
        if a[i].startswith('--'):
            k = a[i][2:]
            if k in ('rel',): o['rel'] = True
            elif k == 'nohunt': o['hunt'] = False
            else:
                v = a[i + 1]; i += 1
                o[k] = False if v == 'false' else True if v == 'true' else float(v) if v.replace('.', '', 1).lstrip('-').isdigit() else v
        else: pos.append(a[i])
        i += 1
    return pos, o
def line(s):
    if not s.get('online'): return 'player offline'
    st = s['state']; cr = st['creatures'][0] if st['creatures'] else None
    return f"{st['clock']} d{st['day']} {st['weather']} @({st['x']},{st['z']}) hdg {st['heading']} hp {st['hp']} village {st['villageDist']}m road {st['roadDist']}m quiet {st['quietSec']}s creatures {len(st['creatures'])}" + (f" nearest {cr['d']}m@{cr['b']}" if cr else '') + (f" gm {[p['n'] + ' ' + str(p['d']) + 'm' for p in st['gmPois']]}" if st['gmPois'] else '')
a = sys.argv[1:]
if not a: print(__doc__); sys.exit(0)
cmd, rest = a[0], a[1:]
if cmd == 'peek': print(json.dumps(call('/api/live/peek'), indent=1))
elif cmd == 'watch':
    end = time.time() + (float(rest[0]) if rest else 60)
    while time.time() < end: print(line(call('/api/live/peek')), flush=True); time.sleep(4)
elif cmd == 'raw': print(call('/api/live/send', json.loads(rest[0])))
else:
    pos, o = opts(rest); c = {'type': cmd}
    if cmd == 'say': c['text'] = pos[0]; c.update(o)
    elif cmd == 'creature': c['count'] = int(pos[0]) if pos else 1; c.update(o)
    elif cmd == 'building': c['kind'] = pos[0] if pos else 'cabin'; c.update(o)
    elif cmd == 'weather': c['weather'] = pos[0]
    elif cmd == 'time': c['min'] = int(pos[0])
    elif cmd == 'objective': c['text'] = pos[0]
    elif cmd == 'item': c['name'] = pos[0]
    elif cmd == 'apparition': c['kind'] = pos[0]
    print(call('/api/live/send', {'commands': [c]}))
