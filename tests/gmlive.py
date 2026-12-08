# Live game-master bridge: the game posts its state, a GM reads it and queues commands that the game executes (building, creature, say, weather).
import subprocess, time, os, json, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); URL = 'http://127.0.0.1:8874'; TOK = 'test-token-0123456789abcdef'
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8874', LIVE_TOKEN=TOK)); time.sleep(1.2)
def call(path, body=None, tok=TOK):
    r = urllib.request.Request(URL + path, data=None if body is None else json.dumps(body).encode(), headers={'x-live-token': tok, 'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=10) as f: return json.loads(f.read())
    except urllib.error.HTTPError as e: return {'http': e.code}
res = {}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 640, 'height': 400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL + '/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(9000)
        res['bad token refused'] = call('/api/live/peek', tok='nope').get('http') == 403
        for _ in range(30):
            pk = call('/api/live/peek')
            if pk.get('online'): break
            pg.wait_for_timeout(1000)
        print('PEEK', json.dumps(pk)[:600]); res['state arrives'] = bool(pk.get('online')) and 'x' in pk['state'] and 'creatures' in pk['state']
        n0 = pg.evaluate("window.__game.creatures.length"); h0 = pg.evaluate("window.__game.world.allPois().length")
        call('/api/live/send', {'commands': [{'type': 'building', 'kind': 'cabin', 'bearing': 90, 'dist': 180, 'name': 'Lit cabin'}, {'type': 'creature', 'count': 2, 'bearing': 0, 'dist': 60}, {'type': 'say', 'text': 'Something moves between the trees.'}, {'type': 'weather', 'weather': 'fog'}, {'type': 'evil', 'x': 1}]})
        pg.wait_for_timeout(5000)
        o = pg.evaluate("(() => { const g = window.__game; return { cr: g.creatures.length, pois: g.world.allPois().filter(p => p.gm).length, w: g.weather.type, obj: g.objective, hunt: g.creatures.filter(c => c.state === 'hunt').length, log: g.gmLive.state.log } })()")
        res['2 creatures spawned'] = o['cr'] - n0 >= 2; res['creatures hunt'] = o['hunt'] >= 2; res['cabin placed + objective'] = o['pois'] == 1 and 'Lit cabin' in o['obj']; res['weather fog'] = o['w'] == 'fog'; res['say reached the log'] = any('Something moves' in s for s in o['log'])
        for _ in range(40):
            pk = call('/api/live/peek')
            if pk.get('state') and pk['state']['gmPois'] and pk['ageMs'] < 6000: break
            pg.wait_for_timeout(1000)
        print('PEEK2', json.dumps(pk)[:900]); pk = pk.get('state') or {'gmPois': [], 'creatures': []}; res['snapshot sees cabin'] = any('Lit cabin' in q['n'] for q in pk['gmPois']) and any(c['d'] < 150 for c in pk['creatures'])
        pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(ROOT, 'shots', 'gmlive.png')); res['no page errors'] = not errs
        print(json.dumps(res, indent=1)); print(errs); print('PASS' if all(res.values()) else 'FAIL'); b.close()
finally: srv.terminate()
