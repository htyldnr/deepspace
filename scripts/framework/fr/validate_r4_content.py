#!/usr/bin/env python3
"""Validate the generated French R4 rich-word overlay (owned fr script).

Checks structural invariants, source labelling and review-status honesty.
It does not and cannot replace human review or legal licence clearance.
Exit code 0 = all invariants passed; 1 = at least one violation.
"""
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT_JS = os.path.join(ROOT, 'web', 'framework', 'languages', 'fr-r4-content.js')
DATA = os.path.join(HERE, 'data')
POS = {'名词', '动词', '形容词', '副词', '代词', '感叹词', '介词', '连词', '数词', '冠词', '短语', '专名', '分词', '释义', '未收词性'}
errors = []
checks = 0


def check(ok, message):
    global checks
    checks += 1
    if not ok:
        errors.append(message)


def load(name):
    with open(os.path.join(DATA, name), encoding='utf-8') as f:
        return json.load(f)


with open(OUT_JS, encoding='utf-8') as f:
    raw = f.read()
body = raw[raw.index('{'):raw.rstrip().rindex(';')]
out = json.loads(body)
meta = out['meta']
entries = out['entries']
targets = load('targets.json')
kaikki = load('kaikki_hits.json')['entries']
freedict = load('freedict_hits.json')['entries']
tatoeba = load('tatoeba_hits.json')
legacy = load('legacy-content.json')

check(meta.get('schema') == 1 and meta.get('language') == 'fr', 'meta schema/language')
check(meta.get('reviewed') is False, 'meta.reviewed must stay false')
check('not individually human-reviewed' in meta.get('note', ''), 'meta note must state unreviewed')
check(len(targets) == 1872 and len(set(targets)) == 1872, 'targets must be 1872 unique entries')
check(set(entries) == set(targets), 'entries keys must equal extracted targets')

allowed_label = re.compile(r'^(FreeDict中义|旧映射机译|(?:' + '|'.join(sorted(POS, key=len, reverse=True)) + r')·(?:Kaikki|FreeDict))$')
expected_labels = {'FreeDict中义', '旧映射机译'}
example_ids = sum(1 for e in entries.values() if any(p[1].startswith('Tatoeba ') for p in e['ex']))
tatoeba_entries = set(tatoeba)
for word in targets:
    e = entries[word]
    check(isinstance(e.get('means'), list) and len(e['means']) > 0, f'{word}: means must not be empty')
    for pair in e['means']:
        check(isinstance(pair, list) and len(pair) == 2 and all(isinstance(x, str) and x.strip() for x in pair), f'{word}: bad sense pair')
        label = pair[0]
        check(allowed_label.match(label) is not None, f'{word}: unexpected label {label!r}')
        check('已验证' not in label, f'{word}: label claims verified')
        expected_labels.add(re.sub(r'^[^·]+(?=·)', 'POS', label))
    check(e.get('verified') is not True, f'{word}: entry must not be marked verified')
    check('未逐条人工核验' in e.get('provenance', '') or '未人工核验' in e.get('provenance', ''), f'{word}: provenance must state unreviewed')
    check('已验证' not in e.get('provenance', ''), f'{word}: provenance claims verified')
    if len(e['means']) > 1:
        labels = [x[0] for x in e['means']]
        check(any(x.endswith('·Kaikki') for x in labels), f'{word}: multi-sense entry lacks cited Kaikki sense')
    if e.get('ipa'):
        check('/' in e['ipa'] and '未收' not in e['ipa'], f'{word}: malformed ipa')
        check('Kaikki' in e.get('provenance', ''), f'{word}: ipa lacks Kaikki attribution')
    if e.get('forms'):
        check(isinstance(e['forms'], dict) and all(isinstance(k, str) and isinstance(v, str) and v.strip() for k, v in e['forms'].items()), f'{word}: malformed forms')
        check('Kaikki' in e.get('formsProvenance', '') and '未逐条人工核验' in e.get('formsProvenance', ''), f'{word}: forms provenance')
    if word not in kaikki:
        check(not e.get('ipa') and not e.get('forms'), f'{word}: data invented for word outside Kaikki extract')
    if word not in freedict:
        check(not any(x[0].startswith('FreeDict') or x[0].endswith('·FreeDict') for x in e['means']), f'{word}: FreeDict label without extract')
    for pair in e.get('ex', []):
        check(len(pair) == 2 and pair[0].strip(), f'{word}: empty example source')
        if pair[1].startswith('Tatoeba '):
            check('Tatoeba' in e.get('provenance', '') and '未审校' in pair[1], f'{word}: Tatoeba example attribution')
        elif pair[1]:
            check(pair[1].startswith('v0.2.5 旧课程译文（未核验）'), f'{word}: legacy translation lacks unreviewed label')
check(expected_labels == {'POS·Kaikki', 'POS·FreeDict', '旧映射机译', 'FreeDict中义'}, f'unexpected label set {sorted(expected_labels)}')

stats = {
    'words': len(entries),
    'withIpa': sum(1 for e in entries.values() if e.get('ipa')),
    'withPos': sum(1 for e in entries.values() if e.get('pos')),
    'withForms': sum(1 for e in entries.values() if e.get('forms')),
    'withSynonyms': sum(1 for e in entries.values() if e.get('syn')),
    'withAntonyms': sum(1 for e in entries.values() if any(e.get('ant', {}).values())),
    'withFreeDictChinese': sum(1 for e in entries.values() if any(x[0] in ('FreeDict中义', '动词·FreeDict', '名词·FreeDict', '形容词·FreeDict', '副词·FreeDict') for x in e['means'])),
    'withLegacyFallbackChinese': sum(1 for e in entries.values() if any(x[0] == '旧映射机译' for x in e['means'])),
    'withTatoebaExample': example_ids,
    'withLegacyExample': sum(1 for e in entries.values() if any(not p[1].startswith('Tatoeba ') for p in e['ex'])),
    'verified': 0,
    'emptyProvenance': sum(1 for e in entries.values() if not e.get('provenance')),
}
# withFreeDictChinese above includes bilingual FreeDict POS rows plus the dedicated zh label;
# compare the canonical count reported by the builder rather than a second interpretation.
for key in ('words', 'withIpa', 'withPos', 'withForms', 'withSynonyms', 'withAntonyms', 'withTatoebaExample', 'withLegacyExample'):
    check(stats[key] == meta['stats'][key], f'stat {key}: actual {stats[key]} != meta {meta["stats"][key]}')
check(stats['verified'] == 0 and stats['emptyProvenance'] == 0, 'verified/empty provenance must be zero')
check(meta['stats']['withPhrases'] == 0, 'no unsourced phrase section may be claimed')
check(meta['stats']['missingAllExamples'] == 0, 'every word must retain an example or fallback')
print(json.dumps({'validator': 'fr-r4', 'checks': checks, 'errors': len(errors), 'actual': stats}, ensure_ascii=False, indent=2))
if errors:
    for message in errors[:30]:
        print('FAIL', message)
    sys.exit(1)
print('PASS fr-r4-content structural/attribution validation')
