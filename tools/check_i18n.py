#!/usr/bin/env python3
"""i18n audit for FROM: every user facing string must exist in EN and NL.

Checks
  1. engine/ui.js STR: the en and nl tables have exactly the same keys, no empty values.
  2. engine/ui_tips.js TIPS: en and nl have the same number of tips.
  3. L('english', 'dutch') helper calls in engine/*.js: both halves non-empty.
  4. Hard coded English sentences in engine/*.js (say / npcSpeak / setObjective / interaction labels / menus): each must be translated by
     engine/ux2_nl.js (exact table or pattern). Sentences that already sit next to a Dutch twin ([nl, en] pairs) are skipped.
  5. Story data (worlds/from/events*.js): reported as information (count of English sentences), not as a failure.
Usage: python tools/check_i18n.py [--list]   (exit code 1 when something is missing)
"""
import json, os, re, subprocess, sys, glob

if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
os.chdir(ROOT)
problems = []


def node(code):
    r = subprocess.run(['node', '--input-type=module', '-e', code], capture_output=True, text=True, encoding='utf-8', cwd=ROOT)
    if r.returncode:
        problems.append('node failed: ' + r.stderr.strip()[:300])
        return None
    return json.loads(r.stdout)


# 1 + 2: STR and TIPS parity
d = node("import {STR} from './engine/ui.js'; import {TIPS} from './engine/ui_tips.js'; console.log(JSON.stringify({str:STR,tips:TIPS}))")
if d:
    en, nl = d['str']['en'], d['str']['nl']
    for k in sorted(set(en) - set(nl)): problems.append(f'STR.nl missing key: {k}')
    for k in sorted(set(nl) - set(en)): problems.append(f'STR.en missing key: {k}')
    for lang in ('en', 'nl'):
        for k, v in d['str'][lang].items():
            if not str(v).strip(): problems.append(f'STR.{lang}.{k} is empty')
    if len(d['tips']['en']) != len(d['tips']['nl']): problems.append(f"TIPS: en has {len(d['tips']['en'])}, nl has {len(d['tips']['nl'])}")

# 3: L('en','nl') pairs (single quoted, simple)
PAIR = re.compile(r"\bL\('((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)'\)")
for f in sorted(glob.glob('engine/*.js')):
    for i, line in enumerate(open(f, encoding='utf8'), 1):
        for m in PAIR.finditer(line):
            a, b = m.group(1).strip(), m.group(2).strip()
            if not a or not b: problems.append(f'{f}:{i} L() with an empty half: {a!r} / {b!r}')

# 4: hard coded English sentences
LIT = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\\n]|\\.)*)`")
SKIP = re.compile(r'ux2|ui_tips|offline|ui\.js|ui_style|ui_menus|ui_settings|ui_hud|ui_dialog|ui_journal|ui_input|ui_plus|render|fx_|shader|pbr|assets|models|scenery|world\.js|charfx|charprops|characters|tunnels|interiors|util|ambient|wildlife|settlement|audio')
DUTCH = re.compile(r"\b(je|de|het|een|niet|van|dat|ik|jij|naar|met|voor|zijn|wordt|maar|als|jullie|heb|ben|wij|hier|ze|er|op|aan)\b", re.I)
dutch = lambda t: len(DUTCH.findall(t)) >= 2
found = {}
for f in sorted(glob.glob('engine/*.js')):
    if SKIP.search(os.path.basename(f)): continue
    for line in open(f, encoding='utf8'):
        prev = None
        for m in LIT.finditer(line):
            t = next(x for x in m.groups() if x is not None)
            was, prev = prev, (t, m.end())
            if len(t) < 12 or ' ' not in t or not re.match(r'[A-Z+]', t) or not re.search(r'[.!?:)\]}]$|\$\{', t): continue
            if dutch(t): continue
            if was and dutch(was[0]) and m.start() - was[1] <= 12: continue          # the English half of an [nl, en] pair
            if re.search(r"^[A-Z][a-z]+ [a-z]+$", t) and len(t) < 14: continue
            pre = re.split(r'[;{}]', line[max(0, m.start() - 200):m.start()])[-1]
            if re.search(r"'nl'|nl:|BEAT_NL", pre): continue
            if re.search(r"console\.|throw |warn\(|\.note\(|dir\.|log\.push|import |\bfunction\b|\bnote\(", pre): continue
            found.setdefault(t.replace("\\'", "'"), os.path.basename(f))
miss = []
if found:
    tmp = os.path.join(os.environ.get('TEMP', '.'), 'from_i18n_lits.json')
    json.dump(list(found), open(tmp, 'w', encoding='utf8'))
    out = node("import fs from 'node:fs'; import {translate} from './engine/ux2_nl.js'; const inp = JSON.parse(fs.readFileSync(" + json.dumps(tmp) + ", 'utf8')); console.log(JSON.stringify(inp.map(t => translate(t, 'nl') !== t)))")
    if out:
        for (t, f), ok in zip(found.items(), out):
            if not ok: miss.append((f, t))
for f, t in miss: problems.append(f'untranslated in {f}: {t}')
print(f'checked {len(found)} sentence literals, {len(found) - len(miss)} translated')

# 5: story data (worlds/from/events*.js): the sentence templates must have a Dutch rule too
story = {}
for f in glob.glob('worlds/from/events*.js'):
    for line in open(f, encoding='utf8'):
        for m in re.finditer(r"\b(?:text|say|narrate|line)\s*:\s*'((?:[^'\\]|\\.){20,})'", line): story.setdefault(m.group(1).replace("\\'", "'"), f)
smiss = []
if story:
    tmp2 = os.path.join(os.environ.get('TEMP', '.'), 'from_i18n_story.json'); json.dump(list(story), open(tmp2, 'w', encoding='utf8'))
    out2 = node("import fs from 'node:fs'; import {translate} from './engine/ux2_nl.js'; const inp = JSON.parse(fs.readFileSync(" + json.dumps(tmp2) + ", 'utf8')); console.log(JSON.stringify(inp.map(t => translate(t, 'nl') !== t)))")
    if out2: smiss = [t for t, ok in zip(story, out2) if not ok]
for t in smiss: problems.append('untranslated story sentence: ' + t)
print(f'checked {len(story)} story sentences, {len(story) - len(smiss)} translated')
if '--list' in sys.argv:
    for t, f in found.items(): print(' ', f, '|', t)
for p in problems: print('PROBLEM', p)
print('OK' if not problems else f'{len(problems)} problem(s)')
sys.exit(1 if problems else 0)
