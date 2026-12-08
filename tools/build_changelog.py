#!/usr/bin/env python3
"""docs/CHANGELOG_GAME.md -> engine/changelog.json (shown by the 'What is new' card). Run after editing the markdown."""
import json, os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
src = open(os.path.join(ROOT, 'docs', 'CHANGELOG_GAME.md'), encoding='utf8').read()
entries, cur = [], None
for line in src.splitlines():
    m = re.match(r'^##\s+(\S+)\s+[·\-]\s+(\S+)\s*$', line)
    if m:
        cur = {'version': m.group(1), 'date': m.group(2), 'en': [], 'nl': []}; entries.append(cur); continue
    if cur is not None and line.startswith('- '):
        en, _, nl = line[2:].partition(' || ')
        cur['en'].append(en.strip()); cur['nl'].append((nl or en).strip())
out = os.path.join(ROOT, 'engine', 'changelog.json')
json.dump({'version': entries[0]['version'] if entries else '', 'entries': entries}, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('wrote', out, len(entries), 'releases')
