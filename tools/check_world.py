#!/usr/bin/env python
"""World consistency checker for a world pack (default: worlds/from). Lists:
  - places that are buildings but have no interior plan (missing interiors)
  - places that look unreachable (far from every road, inside the lake, outside the world, or hidden with no way to learn about them)
  - events that are empty or broken (no effects, unknown ops, blank text, unknown cast ids, unknown place ids, unknown schedule targets, flags that nothing ever sets)
  - cast members whose home/day places or vehicle keys do not exist
  - round 2 canon data: streets, house owners and season data that point at places or people that do not exist
Usage: python tools/check_world.py [--world from] [--json]    Exit code 1 when there are errors (warnings do not fail).
It uses node to read the ES module data (no npm packages needed)."""
import argparse, json, math, os, re, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

DUMP = r"""
const w = process.argv[1];
const pack = (await import(`./worlds/${w}/pack.js`)).default;
const ev = await import(`./worlds/${w}/events.js`);
let canon = null; try { canon = await import(`./worlds/${w}/canon_r2.js`); } catch (e) { canon = null; }
console.log(JSON.stringify({ pack, events: ev.EVENTS, scenarios: ev.SCENARIOS, pools: ev.POOLS, capacity: ev.CAPACITY,
  canon: canon ? { STREETS: canon.STREETS, HOUSES: canon.HOUSES, SEASONS: canon.SEASONS, SEASON_STATE: canon.SEASON_STATE, FACTS: canon.FACTS } : null }));
"""

def load(world):
    r = subprocess.run(['node', '--input-type=module', '-e', DUMP, world], cwd=ROOT, capture_output=True, text=True)
    if r.returncode != 0: print(r.stderr[-1500:]); sys.exit(2)
    return json.loads(r.stdout)

def read(path):
    try: return open(os.path.join(ROOT, path), encoding='utf-8').read()
    except OSError: return ''

def poly_dist(pts, x, z):
    best = 1e12
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        dx, dz = bx - ax, bz - az; L = dx * dx + dz * dz; t = 0 if not L else max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L)); best = min(best, math.hypot(x - ax - t * dx, z - az - t * dz))
    return best

def interior_kinds():
    src = read('engine/interiors.js') + read('engine/world.js')
    ks = set(re.findall(r"kind === '(\w+)'", read('engine/interiors.js')))
    m = re.search(r"PL = \[([^\]]+)\]\.includes\(p\.kind\)", src)
    if m: ks |= set(re.findall(r"'(\w+)'", m.group(1)))
    return ks

def op_names():
    ops = set(re.findall(r"^\s*case '(\w+)':", read('engine/story.js'), re.M)) | set(re.findall(r"(\w+):\s*\[", re.search(r"OP_FIELDS = \{(.*?)\};", read('engine/story.js'), re.S).group(1)))
    m = re.search(r"Object\.assign\(OP_FIELDS, \{(.*?)\}\);", read('engine/story_r2.js'), re.S)
    if m: ops |= set(re.findall(r"(\w+):\s*\[", m.group(1)))
    return ops

def engine_flags():
    flags = set()
    for f in os.listdir(os.path.join(ROOT, 'engine')):
        if f.endswith('.js'):
            src = read('engine/' + f)
            flags |= set(re.findall(r"flags\.(\w+)\s*=[^=]", src)) | set(re.findall(r"flags\[['\"](\w+)['\"]\]\s*=[^=]", src))
            flags |= {m for m in re.findall(r"flags\[\s*['\"](\w+)['\"]\s*\+", src)}   # prefixes like 'met_', 'dawn'
    return flags

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--world', default='from'); ap.add_argument('--json', action='store_true'); a = ap.parse_args()
    D = load(a.world); pack = D['pack']; places = {p['id']: p for p in pack['places']}; cast = {c['id']: c for c in pack['cast']}
    errors, warns = [], []; E = lambda m: errors.append(m); W = lambda m: warns.append(m)
    # ---- interiors
    kinds = interior_kinds()
    missing = [p['id'] for p in pack['places'] if p.get('size') and p.get('kind') not in kinds]
    for pid in missing: W(f"missing interior: {pid} ({places[pid].get('kind')}) is a building with a footprint but no interior plan")
    # ---- reachability
    roads = pack['road']['points'] + pack['town']['road']; lake = pack.get('lake'); size = pack.get('size', 2600) / 2 + 1800
    for p in pack['places']:
        x, z = p['at']; d = poly_dist(roads, x, z)
        if abs(x) > size or abs(z) > size * 3: E(f"unreachable: {p['id']} is outside the world ({x},{z})")
        if lake and math.hypot(x - lake['at'][0], z - lake['at'][1]) < lake['r'] * 0.8 and p.get('size'): W(f"shore: building {p['id']} is inside the lake circle; check there is dry land under it")
        if p.get('size') and d > 160 and not p.get('faceRoad') and p['id'] not in ('colony',): W(f"far building: {p['id']} is {int(d)} m from any road (people walk, cars cannot reach it)")
        elif not p.get('size') and d > 900: W(f"remote place: {p['id']} is {int(d)} m from the road (a long forest walk; check it can be found: map, drawing, note, boy)")
        if p.get('hidden') and not any(p['id'] in json.dumps(e) for e in D['events']) and not read('engine/story_r2_puzzle.js').count(p['id']): W(f"hidden place {p['id']} is never referred to by an event or the puzzle")
    # ---- cast
    for c in pack['cast']:
        for dest, _ in c.get('day', []):
            if dest not in places and dest != 'patrol': E(f"cast {c['id']}: day place '{dest}' does not exist")
        if c.get('home') not in places: E(f"cast {c['id']}: home '{c.get('home')}' does not exist")
    vehicles = {v['id']: v for v in pack.get('vehicles', [])}
    for c in pack['cast']:
        for k in c.get('keys', []):
            if k not in vehicles: E(f"cast {c['id']}: keys for unknown vehicle '{k}'")
    for v in vehicles.values():
        if v.get('at') and v['at'] not in places: E(f"vehicle {v['id']}: parked at unknown place '{v['at']}'")
        if v.get('owner') not in (None, 'player') and v.get('owner') not in cast: E(f"vehicle {v['id']}: owner '{v.get('owner')}' is not in the cast")
    # ---- events
    ops = op_names(); seen = set(); setters = set(); eng = engine_flags(); evs = D['events']; evid = {e['id'] for e in evs}
    def fxlist(e): return list(e.get('fx') or []) + [x for v in e.get('variants', []) for x in v.get('fx', [])]
    for e in evs:
        for x in fxlist(e):
            if x.get('op') == 'flag' and x.get('key'): setters.add(re.sub(r"\{\w+\}", '', x['key']))
    placeish = set(places) | {'player', 'H', 'A.house', 'B.house', 'T.house'}
    for e in evs:
        eid = e['id']
        if eid in seen: E(f"event {eid}: duplicate id")
        seen.add(eid); fx = fxlist(e)
        if not fx and not e.get('variants'): E(f"empty event: {eid} has no effects")
        elif e.get('variants') and not fx: E(f"empty event: {eid} has variants without effects")
        if e.get('phase') not in ('morning', 'day', 'dusk', 'night', 'roam', 'arrival', 'sched', 'tunnel'): E(f"event {eid}: unknown phase {e.get('phase')}")
        if not any(x.get('op') in ('narrate', 'say', 'radio', 'voice', 'knock', 'objective') or x.get('op') in ('clue', 'item', 'apparition', 'broadcast') for x in fx) and not any(x.get('op') in ('flag', 'rel', 'relNpc', 'tension', 'creature', 'kill', 'spawnStranger', 'damage', 'project', 'schedule') for x in fx): W(f"event {eid}: effects change nothing the player can see or the world remembers")
        for x in fx:
            op = x.get('op')
            if op not in ops: E(f"event {eid}: unknown op '{op}'")
            if op in ('narrate', 'say', 'radio', 'voice') and len(str(x.get('text', '')).strip()) < 5: E(f"event {eid}: {op} with blank text")
            if op == 'say' and x.get('who') not in cast and not re.match(r'^[A-Z]$', str(x.get('who'))) and x.get('who') not in ('girl', 'boy', 'creature', 'yellowman'): W(f"event {eid}: say by unknown speaker '{x.get('who')}'")
            if op in ('knock', 'crack', 'openDoor', 'burnHouse', 'damage', 'revealPoi', 'apparition') and x.get('place') and str(x['place']) not in placeish: E(f"event {eid}: {op} refers to unknown place '{x['place']}'")
            if op == 'schedule' and x.get('event') not in evid: E(f"event {eid}: schedules unknown event '{x.get('event')}'")
        req = e.get('req') or {}
        for ids in ('alive', 'dead'):
            for i in req.get(ids, []):
                if i not in cast: E(f"event {eid}: req.{ids} references unknown cast '{i}'")
        for f in req.get('flags', []):
            f = f.lstrip('!')
            if f not in setters and f not in eng and not f.startswith(('scenario:', 'met_', 'dawn', 'sun', 'dusk')): W(f"event {eid}: requires flag '{f}' that no event or engine code ever sets")
    # scenarios
    for s in D['scenarios']:
        for p in s['people']:
            if p.get('named') and p['named'] not in cast: E(f"opening {s['id']}: unknown cast '{p['named']}'")
        if not s.get('intro') or len(s['intro']) < 30: E(f"opening {s['id']}: intro missing or too short")
    if len({s['id'] for s in D['scenarios']}) != len(D['scenarios']): E('openings: duplicate ids')
    # ---- canon
    cn = D.get('canon')
    if cn:
        for h, v in cn['HOUSES'].items():
            if h not in places: E(f"canon: house '{h}' is not a place")
            for w in v.get('who', []):
                if w not in cast: W(f"canon: house {h} lists '{w}' who is not in the cast")
            if v['street'] not in {s['id'] for s in cn['STREETS']}: E(f"canon: house {h} on unknown street '{v['street']}'")
        for pid, p in places.items():
            if p.get('size') and p.get('kind') in ('house', 'station', 'diner', 'clinic', 'church', 'mansion') and pid not in cn['HOUSES']: W(f"canon: building {pid} has no owner entry")
        days = sorted(s['days'] for s in cn['SEASONS'])
        for a1, b1 in zip(days, days[1:]):
            if b1[0] != a1[1] + 1: E(f"canon: season days do not join up ({a1} then {b1})")
        for s in cn['SEASONS']:
            if s['id'] not in cn['SEASON_STATE']: E(f"canon: season {s['id']} has no settlement state")
    out = {'errors': errors, 'warnings': warns, 'counts': {'places': len(places), 'cast': len(cast), 'events': len(evs), 'openings': len(D['scenarios']), 'interior_kinds': sorted(kinds)}}
    if a.json: print(json.dumps(out, indent=1))
    else:
        print(f"world '{a.world}': {len(places)} places, {len(cast)} cast, {len(evs)} events, {len(D['scenarios'])} openings; interiors exist for kinds: {', '.join(sorted(kinds))}")
        print(f"\nERRORS ({len(errors)})"); [print('  ' + m) for m in errors]; print(f"\nWARNINGS ({len(warns)})"); [print('  ' + m) for m in warns]
    return 1 if errors else 0

if __name__ == '__main__': sys.exit(main())
