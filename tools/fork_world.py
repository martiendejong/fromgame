"""Fork the game engine into a new project for another story world.
Usage: python tools/fork_world.py <world-id> "<Title>" <destination-folder>
Copies engine, server, lib, assets, tests, deploy, index.html and the FROM world as a starting point, renames worlds/from to worlds/<id>,
and rewrites the import paths. Nothing outside the destination folder is touched. The result still contains the FROM pack: replace pack.js, events.js and the
interiors/models that are FROM specific using the story bible (see the story-to-game skill)."""
import os, re, shutil, sys

SKIP_DIRS = {'.git', '.local', 'shots', 'node_modules', '__pycache__', 'docs'}
TEXT_EXT = ('.js', '.mjs', '.py', '.html', '.json', '.md', '.config', '.txt')

def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    wid, title, dest = sys.argv[1], sys.argv[2], os.path.abspath(sys.argv[3])
    if not re.fullmatch(r'[a-z][a-z0-9_]{1,30}', wid):
        sys.exit('world-id: lower case letters, digits, underscore')
    src = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    if os.path.exists(dest) and os.listdir(dest):
        sys.exit('destination exists and is not empty: ' + dest)
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        rel = os.path.relpath(root, src)
        out = os.path.join(dest, rel)
        os.makedirs(out, exist_ok=True)
        for f in files:
            if f.endswith('.pyc'):
                continue
            shutil.copy2(os.path.join(root, f), os.path.join(out, f))
    old = os.path.join(dest, 'worlds', 'from')
    if os.path.isdir(old):
        os.rename(old, os.path.join(dest, 'worlds', wid))
    n = 0
    for root, _, files in os.walk(dest):
        for f in files:
            if not f.lower().endswith(TEXT_EXT) or 'lib' + os.sep in os.path.relpath(os.path.join(root, f), dest)[:4]:
                continue
            p = os.path.join(root, f)
            try:
                s = open(p, encoding='utf-8').read()
            except UnicodeDecodeError:
                continue
            t = s.replace('worlds/from/', 'worlds/%s/' % wid).replace("'./from/", "'./%s/" % wid)
            if t != s:
                open(p, 'w', encoding='utf-8').write(t)
                n += 1
    open(os.path.join(dest, 'WORLD.md'), 'w', encoding='utf-8').write(
        '# %s\n\nForked from the FROM game engine with tools/fork_world.py (world id `%s`).\nNext: follow the story-to-game skill: story bible -> pack.js -> events.js -> models/interiors -> tests -> deploy.\n' % (title, wid))
    print('forked into %s (%d files rewritten); world pack: worlds/%s/' % (dest, n, wid))

main()
