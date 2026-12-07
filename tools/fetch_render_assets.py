"""Download the CC0 render assets (Poly Haven HDRIs 1k + PBR textures 1k jpg) into assets/env and assets/pbr.
Usage: python tools/fetch_render_assets.py   (idempotent; skips files that exist)"""
import json, os, urllib.request
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
UA = {'User-Agent': 'valsuani-game-dev'}
HDRIS = {'overcast': 'kloofendal_overcast_puresky', 'golden': 'belfast_sunset_puresky', 'night': 'kloppenheim_07_puresky'}
TEX = {'cobble': 'cobblestone_pavement', 'plaster': 'beige_wall_001', 'slate': 'roof_slates_02', 'brick': 'brick_wall_02',
       'wood': 'wood_planks', 'iron': 'rusty_metal_02', 'pavement': 'concrete_pavement'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
def save(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(get(url)); print('got', os.path.relpath(path, ROOT))
for k, name in HDRIS.items():
    f = json.loads(get('https://api.polyhaven.com/files/' + name)); save(f['hdri']['1k']['hdr']['url'], os.path.join(ROOT, 'assets', 'env', k + '.hdr'))
for k, name in TEX.items():
    f = json.loads(get('https://api.polyhaven.com/files/' + name))
    for m, out in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough')):
        save(f[m]['1k']['jpg']['url'], os.path.join(ROOT, 'assets', 'pbr', k, out + '.jpg'))
