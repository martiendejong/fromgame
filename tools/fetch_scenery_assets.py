"""Download CC0 Poly Haven PBR textures (1k jpg) for the FROM scenery into assets/pbr/<set>/{diff,nor,rough}.jpg.
Usage: python tools/fetch_scenery_assets.py   (idempotent)"""
import json, os, urllib.request
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
UA = {'User-Agent': 'from-game-dev'}
TEX = {'ground': 'forrest_ground_01', 'grass': 'leafy_grass', 'asphalt': 'asphalt_02', 'rock': 'mossy_rock', 'bark': 'pine_bark',
       'siding': 'weathered_plank_siding', 'shingle': 'grey_roof_tiles', 'stone': 'mossy_stone_wall', 'cave': 'rock_wall_08', 'mud': 'brown_mud_leaves_01'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()
def save(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(get(url)); print('got', os.path.relpath(path, ROOT))
for k, name in TEX.items():
    f = json.loads(get('https://api.polyhaven.com/files/' + name))
    for m, out in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough')):
        try: save(f[m]['1k']['jpg']['url'], os.path.join(ROOT, 'assets', 'pbr', k, out + '.jpg'))
        except Exception as e: print('MISSING', k, m, e)

# grey, brightness-normalised detail sets: vertex colours decide the hue (grass / moss / dirt / mud / rock), the texture only adds structure
try:
    from PIL import Image
    import numpy as np
    def detail(src, dst, mean=0.92, gain=1.25):
        out = os.path.join(ROOT, 'assets', 'pbr', dst); os.makedirs(out, exist_ok=True)
        im = np.asarray(Image.open(os.path.join(ROOT, 'assets', 'pbr', src, 'diff.jpg')).convert('L'), dtype=np.float32) / 255.0
        v = (im - im.mean()) * gain + mean; v = np.clip(v, 0.05, 1.0)
        Image.fromarray((v * 255).astype('uint8')).convert('RGB').save(os.path.join(out, 'diff.jpg'), quality=88)
        for f in ('nor.jpg', 'rough.jpg'):
            s = os.path.join(ROOT, 'assets', 'pbr', src, f); d = os.path.join(out, f)
            if os.path.exists(s) and not os.path.exists(d): open(d, 'wb').write(open(s, 'rb').read())
        print('detail', dst)
    detail('ground', 'ground_d'); detail('grass', 'grass_d'); detail('mud', 'mud_d'); detail('rock', 'rock_d', 0.85, 1.1); detail('siding', 'siding_d', 0.88, 0.9)
except ImportError: print('PIL/numpy missing: detail sets skipped')
