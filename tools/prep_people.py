"""Prepare the CC0 Quaternius people assets for the game (run once; the output is committed).
Sources (CC0): Universal Base Characters [Standard] and Universal Animation Library [Standard] by Quaternius, from itch.io / OpenGameArt.
usage: python tools/prep_people.py <ubc_dir> <ual1_glb> <ual2_glb>
Output: assets/models/people/ {male,female}.gltf+bin, hair_*.gltf+bin, skin textures (3 tones per gender), hair textures, ual.glb"""
import json, shutil, sys, os
from PIL import Image, ImageEnhance
ubc, ual, ual2 = sys.argv[1], sys.argv[2], sys.argv[3]
out = os.path.join(os.path.dirname(__file__), '..', 'assets', 'models', 'people'); os.makedirs(out, exist_ok=True)
base = os.path.join(ubc, 'Base Characters', 'Godot - UE'); hairdir = os.path.join(ubc, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)')
def tex(src, dst, size=1024, fn=None):
    im = Image.open(src).convert('RGB'); im = im.resize((size, size), Image.LANCZOS)
    if fn: im = fn(im)
    im.save(os.path.join(out, dst), quality=88)
def lighten(im, k):   # pale skin for Paris: lift and slightly desaturate; the dark underwear is covered by clothes anyway
    im = ImageEnhance.Brightness(im).enhance(k); return ImageEnhance.Color(im).enhance(0.8)
def darken(im): return ImageEnhance.Brightness(im).enhance(0.62)
for g, tfile in (('male', 'T_Superhero_Male_Dark.png'), ('female', 'T_Superhero_Female_Dark_BaseColor.png')):
    src = os.path.join(base, tfile)
    tex(src, f'{g}_skin0.jpg', fn=lambda im: lighten(im, 1.38)); tex(src, f'{g}_skin1.jpg'); tex(src, f'{g}_skin2.jpg', fn=darken)
    j = json.load(open(os.path.join(base, f'Superhero_{g.capitalize()}_FullBody.gltf')))
    for m in j['materials']:
        m.pop('normalTexture', None); m['pbrMetallicRoughness'].pop('metallicRoughnessTexture', None); m['pbrMetallicRoughness']['roughnessFactor'] = 0.85
    j['textures'] = [t for t in j['textures']]   # kept; images are rewritten below
    uri_by_name = {}
    for im in j['images']:
        im['uri'] = im['uri']
    shutil.copy(os.path.join(base, f'Superhero_{g.capitalize()}_FullBody.bin'), os.path.join(out, f'{g}.bin'))
    j['buffers'][0]['uri'] = f'{g}.bin'
    for im in j['images']:   # point to small files (eyes and hair keep their small versions)
        n = im['uri'].replace('%20', ' ')
        if 'Superhero' in n and 'Normal' not in n and 'Roughness' not in n: im['uri'] = f'{g}_skin1.jpg'
        elif 'Normal' in n or 'Roughness' in n: im['uri'] = 'blank.png'
        elif 'Hair_2_Base' in n: im['uri'] = 'hair2.png'
        elif 'Hair_1_Base' in n: im['uri'] = 'hair1.png'
    json.dump(j, open(os.path.join(out, f'{g}.gltf'), 'w'))
Image.new('RGB', (4, 4), (128, 128, 255)).save(os.path.join(out, 'blank.png'))
for n in ('T_Eye_Brown.png',): shutil.copy(os.path.join(base, n), os.path.join(out, n))
tex(os.path.join(hairdir, 'T_Hair_1_BaseColor.png'), 'hair1.png', 512); tex(os.path.join(hairdir, 'T_Hair_2_BaseColor.png'), 'hair2.png', 512)
for n in ('Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_Buns', 'Hair_Beard', 'Eyebrows_Regular', 'Eyebrows_Female'):
    j = json.load(open(os.path.join(hairdir, n + '.gltf')))
    shutil.copy(os.path.join(hairdir, n + '.bin'), os.path.join(out, n + '.bin')); j['buffers'][0]['uri'] = n + '.bin'
    for m in j['materials']: m.pop('normalTexture', None)
    for im in j['images']:
        u = im['uri'].replace('%20', ' ')
        im['uri'] = 'hair2.png' if 'Hair_2_Base' in u else 'hair1.png' if 'Hair_1_Base' in u else 'blank.png'
    json.dump(j, open(os.path.join(out, n + '.gltf'), 'w'))
shutil.copy(ual, os.path.join(out, 'ual.glb')); shutil.copy(ual2, os.path.join(out, 'ual2.glb'))
print(sorted(os.listdir(out)))
