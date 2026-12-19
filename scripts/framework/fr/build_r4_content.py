#!/usr/bin/env python3
"""Build the owned French R4 rich-word payload from the licensed extracts.

All prose is either copied from the source extract or a short fixed UI label.
Nothing here claims human review. The builder is deterministic and records
exact source ids (Tatoeba), licenses, and per-word review status.
"""
import json
import os
import re
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
DATA = os.path.join(HERE, 'data')
OUT_JS = os.path.join(ROOT, 'web', 'framework', 'languages', 'fr-r4-content.js')
OUT_STATS = os.path.join(HERE, 'r4-build-stats.json')

PO = {
    'noun': '名词', 'verb': '动词', 'adj': '形容词', 'adv': '副词', 'pron': '代词',
    'intj': '感叹词', 'prep': '介词', 'conj': '连词', 'num': '数词', 'article': '冠词',
    'phrase': '短语', 'name': '专名', 'participle': '分词', 'unknown': '释义',
}
FD_POS = {'n': 'noun', 'v': 'verb', 'adj': 'adj', 'adv': 'adv', 'masc': 'noun', 'fem': 'noun'}
CJK = re.compile(r'[\u3400-\u9fff]')
IPA_CHARS = set('ɑɔəɛɥŋʃʒʁɲɟɡɶøœɯɪʊʌæ̃ːˑ‿')


def load(name):
    return json.load(open(os.path.join(DATA, name), encoding='utf-8'))


def norm_text(s):
    return unicodedata.normalize('NFC', str(s)).replace('\u2019', "'").lower()


def tidy_text(s):
    return re.sub(r'\s+', ' ', str(s).replace('\u202f', ' ').replace('\xa0', ' ')).strip()


def clean_form(form):
    f = str(form or '').strip()
    if not f or f in ('-', '–', '—'):
        return ''
    if len(f) > 40 or '/' in f or '[' in f or ']' in f or any(c in IPA_CHARS for c in f):
        return ''
    if not re.search(r'[A-Za-zÀ-ÖØ-öø-ÿŒœÆæÇç]', f):
        return ''
    return f


def select_forms(entries, pos):
    """Pick only listed grammatical cells; never conjugate by rule."""
    out = {}

    def pick(key, pred, limit=1):
        vals = []
        for e in entries:
            if e.get('pos') != pos:
                continue
            for fo in e.get('forms') or []:
                tags = set(fo.get('tags') or [])
                f = clean_form(fo.get('form'))
                if not f or not pred(tags, f) or f in vals:
                    continue
                vals.append(f)
                if len(vals) >= limit:
                    break
            if len(vals) >= limit:
                break
        if vals:
            out[key] = ' / '.join(vals)

    if pos == 'verb':
        def plain_verb(tags, f):
            return 'reflexive' not in tags and ' ' not in f and "'" not in f and not f.startswith('-')
        pick('infinitive', lambda t, f: 'infinitive' in t, 1)
        pick('present1s', lambda t, f: plain_verb(t, f) and {'first-person', 'singular', 'indicative', 'present'} <= t, 1)
        pick('present2s', lambda t, f: plain_verb(t, f) and {'second-person', 'singular', 'indicative', 'present'} <= t, 1)
        pick('present3s', lambda t, f: plain_verb(t, f) and {'third-person', 'singular', 'indicative', 'present'} <= t, 1)
        pick('present1p', lambda t, f: plain_verb(t, f) and {'first-person', 'plural', 'indicative', 'present'} <= t, 1)
        pick('present2p', lambda t, f: plain_verb(t, f) and {'second-person', 'plural', 'indicative', 'present'} <= t, 1)
        pick('present3p', lambda t, f: plain_verb(t, f) and {'third-person', 'plural', 'indicative', 'present'} <= t, 1)
        pick('pastParticiple', lambda t, f: {'participle', 'past'} <= t and 'reflexive' not in t and ' ' not in f, 1)
        pick('presentParticiple', lambda t, f: {'participle', 'present'} <= t and 'reflexive' not in t and ' ' not in f, 1)
    elif pos == 'noun':
        pick('plural', lambda t, f: 'plural' in t and 'reflexive' not in t and 'comparative' not in t and 'superlative' not in t, 2)
    elif pos == 'adj':
        pick('feminine', lambda t, f: 'feminine' in t and 'plural' not in t and 'comparative' not in t and 'superlative' not in t, 1)
        pick('femPlural', lambda t, f: {'feminine', 'plural'} <= t and 'comparative' not in t and 'superlative' not in t, 1)
        pick('mascPlural', lambda t, f: 'plural' in t and 'feminine' not in t and 'comparative' not in t and 'superlative' not in t, 1)
        if not out:
            pick('adjPlural', lambda t, f: 'plural' in t and 'comparative' not in t and 'superlative' not in t, 1)
    return out


def clean_fd(word, fd_entries):
    rows = []
    for e in fd_entries or []:
        raw = str(e.get('posRaw') or '')
        hw = norm_text(e.get('headword') or '')
        if raw.startswith('pn') or hw != word:
            continue
        lines = []
        for line in e.get('lines') or []:
            if not CJK.search(line):
                continue
            t = re.sub(r'^\d+\.\s*', '', line).strip()
            t = re.sub(r'\s+\d+\.\s*$', '', t).strip()
            if t and t not in lines:
                lines.append(t)
        if not lines:
            continue
        p = raw.split(',')[0].strip()
        rows.append({'pos': FD_POS.get(p, ''), 'zh': '；'.join(lines[:4])})
    return rows


SAFE_WORD_OVERRIDE_LEGACY = {'baiser', 'gueule', 'foutre', 'cul', 'con', 'crever', 'bol'}
SENSITIVE_RE = re.compile(
    r"(?i)(?<![a-zàâçéèêëîïôûùüÿœæ])(crever|crève|foutre|fous|merde|puta(?:in|ine)|con|conne|connard|salaud|salope|bais(?:er|e|é)|cul|bite|encul\w*|nique[rz]?|chiant\w*|gueule|pisse|chier|chie|ivrogne)(?![a-zàâçéèêëîïôûùüÿœæ])"
)


def choose_tatoeba(word, entry, candidates):
    if word in SAFE_WORD_OVERRIDE_LEGACY:
        return None
    if not entry:
        return None
    options = [entry] + [c for c in (candidates or []) if c and c.get('frId') != entry.get('frId')]
    for c in options:
        fr, zh = tidy_text(c.get('fr')), tidy_text(c.get('zh'))
        if not fr or not zh or len(fr) < 6 or len(zh) < 2:
            continue
        # Ignore occurrences of the headword itself, so a neutral headword such
        # as "drogue" or "con" is not rejected just because it is the target.
        probe = re.sub(re.escape(word), ' ', fr, flags=re.I)
        if SENSITIVE_RE.search(probe):
            continue
        return {'fr': fr, 'zh': zh, 'frId': str(c.get('frId') or ''), 'zhId': str(c.get('zhId') or '')}
    return None


def main():
    legacy = load('legacy-content.json')
    words = [w for g in legacy['vocabulary'] for w in g['words']]
    kd = load('kaikki_hits.json')['entries']
    fd = load('freedict_hits.json')['entries']
    ta = load('tatoeba_hits.json')
    entries = {}
    stats = {
        'words': len(words), 'withPos': 0, 'withIpa': 0, 'withFreeDictChinese': 0,
        'withKaikkiEnglish': 0, 'withLegacyFallbackChinese': 0, 'withTatoebaExample': 0,
        'withLegacyExample': 0, 'withForms': 0, 'verbForms': 0, 'nounForms': 0, 'adjForms': 0,
        'withSynonyms': 0, 'withAntonyms': 0, 'withPhrases': 0, 'missingAllExamples': 0,
    }
    for w in words:
        word = w['text']
        key = norm_text(word)
        kentries = kd.get(key) or []
        fdrows = clean_fd(key, fd.get(key))

        # Keep only lexical entries when the dictionary also lists inflection-only
        # homographs; if every entry is inflectional, keep it so e.g. "légumes"
        # still shows "plural of légume" honestly.
        lexical = []
        for e in kentries:
            senses = [s for s in e.get('senses') or [] if 'form-of' not in (s.get('tags') or [])]
            lexical.append((e, senses))
        if any(senses for _, senses in lexical):
            usable = [(e, senses) for e, senses in lexical if senses]
        else:
            usable = [(e, e.get('senses') or []) for e in kentries]

        # Primary POS preference follows FreeDict's unambiguous POS if it agrees
        # with Kaikki; otherwise the first Kaikki lexical POS.
        pos_order = []
        for e, _ in usable:
            p = e.get('pos') or 'unknown'
            if p not in pos_order:
                pos_order.append(p)
        fd_positions = [r['pos'] for r in fdrows if r['pos'] in pos_order]
        if fd_positions:
            pos_order.sort(key=lambda p: fd_positions.index(p) if p in fd_positions else 99)
        primary_pos = pos_order[0] if pos_order else ''
        if primary_pos:
            stats['withPos'] += 1

        ipa = ''
        for e, _ in usable:
            vals = [tidy_text(x) for x in (e.get('ipa') or []) if x]
            phonemic = [x for x in vals if x.startswith('/') and x.endswith('/')]
            if phonemic:
                ipa = ' '.join(phonemic[:2])
                break
        if not ipa:
            for e in kentries:
                vals = [tidy_text(x) for x in (e.get('ipa') or []) if str(x).startswith('/')]
                if vals:
                    ipa = ' '.join(vals[:1])
                    break
        if ipa:
            stats['withIpa'] += 1

        means = []
        fd_used = False
        merged_fd = {}
        for r in fdrows:
            label = (PO.get(r['pos'], '') + '·FreeDict') if r['pos'] in pos_order else 'FreeDict中义'
            if label in merged_fd:
                if r['zh'] not in merged_fd[label]:
                    merged_fd[label] += '；' + r['zh']
            else:
                merged_fd[label] = r['zh']
        for label, zh in merged_fd.items():
            means.append([label, zh])
        if merged_fd:
            fd_used = True
            stats['withFreeDictChinese'] += 1
        else:
            legacy_zh = str(w.get('zh') or '').strip()
            if legacy_zh:
                means.append(['旧映射机译', legacy_zh + '（旧流水线，未核验）'])
                stats['withLegacyFallbackChinese'] += 1

        pos_glosses = {}
        for e, senses in usable:
            p = e.get('pos') or 'unknown'
            bucket = pos_glosses.setdefault(p, [])
            for se in senses:
                gl = [tidy_text(g) for g in (se.get('glosses') or []) if g]
                if not gl:
                    continue
                g = gl[0]
                if len(g) > 180:
                    g = g[:177].rstrip() + '…'
                if g not in bucket:
                    bucket.append(g)
        for p in pos_order:
            gl = pos_glosses.get(p) or []
            if not gl:
                continue
            txt = '; '.join(gl[:4])
            if len(gl) > 4:
                txt += '（等 ' + str(len(gl)) + ' 条义项）'
            means.append([PO.get(p, '释义') + '·Kaikki', txt])
        if any(means and row[0].endswith('·Kaikki') for row in means):
            stats['withKaikkiEnglish'] += 1
        means = means[:6]

        forms = select_forms([e for e, _ in usable], primary_pos)
        if forms:
            stats['withForms'] += 1
            if primary_pos == 'verb':
                stats['verbForms'] += 1
            elif primary_pos == 'noun':
                stats['nounForms'] += 1
            elif primary_pos == 'adj':
                stats['adjForms'] += 1
        # A factual "no inflection" note is used only for invariant POS. For an
        # inflectional POS where the dictionary simply lacks a cell, stay silent.
        if not forms and primary_pos in {'adv', 'intj', 'prep', 'conj'}:
            forms_kind = 'other'
        else:
            forms_kind = 'pending'

        # Tatoeba example (one auto-linked pair, ids kept), else curated legacy.
        tat = choose_tatoeba(key, ta.get('entries', {}).get(key), ta.get('candidates', {}).get(key))
        ex = []
        prov_parts = []
        if tat:
            ex.append([tat['fr'], 'Tatoeba 自动配对中译（未审校）：' + tat['zh']])
            stats['withTatoebaExample'] += 1
            prov_parts.append('例句：Tatoeba 法语句 #' + tat['frId'] + ' ↔ 中文句 #' + tat['zhId'] + '，自动链接未审校（CC BY 2.0 FR）。')
        else:
            if w.get('example'):
                zh = tidy_text(w.get('example_zh') or '')
                ex.append([tidy_text(w['example']), ('v0.2.5 旧课程译文（未核验）：' + zh) if zh else ''])
                stats['withLegacyExample'] += 1
                prov_parts.append('例句：v0.2.5 法语课程资料例句' + ('及旧译文' if zh else '（旧译文未收录）') + '（CC BY 4.0，无逐句 ID，未核验）。')
            else:
                stats['missingAllExamples'] += 1

        syn = []
        ant_by_pos = {}
        for p in pos_order:
            syn_list, ant_list = [], []
            for e, senses in usable:
                if (e.get('pos') or 'unknown') != p:
                    continue
                for s in [e.get('synonyms') or []] + [x.get('synonyms') or [] for x in senses]:
                    for x in s:
                        x = tidy_text(x)
                        if x and '/' not in x and ' ' not in x and x not in syn_list:
                            syn_list.append(x)
                for s in [e.get('antonyms') or []] + [x.get('antonyms') or [] for x in senses]:
                    for x in s:
                        x = tidy_text(x)
                        if x and '/' not in x and x not in ant_list:
                            ant_list.append(x)
            if syn_list:
                syn.append([PO.get(p, '释义'), 'Kaikki 同义关系（英文维基词典，未人工核验）', ' / '.join(syn_list[:6])])
            if ant_list:
                ant_by_pos[p] = ant_list[:6]
        if syn:
            stats['withSynonyms'] += 1
        if ant_by_pos:
            stats['withAntonyms'] += 1

        # Explicit per-source provenance; no blanket "verified" wording.
        src = []
        if ipa:
            src.append('音标：Kaikki / 英文维基词典（CC BY-SA 4.0）。')
        if any(row[0].endswith('·Kaikki') for row in means):
            src.append('英文多词性释义：Kaikki / 英文维基词典（CC BY-SA 4.0）。')
        if fd_used:
            src.append('中文义项：FreeDict fra-zho（CC BY-SA 3.0）。')
        elif w.get('zh'):
            src.append('中文：旧流水线映射（未核验，无 FreeDict 对应词条）。')
        if forms:
            src.append('词形：Kaikki（CC BY-SA 4.0）。')
        dirtext = ('；Tatoeba 句 #' + tat['frId'] + '/' + tat['zhId']) if tat else ''
        if syn or ant_by_pos:
            src.append('近义/反义关系：Kaikki（CC BY-SA 4.0，自动抽取，未人工核验）。')
        src.extend(prov_parts)
        src.append('全部词典/例句字段均未逐条人工核验；旧课程词条（CC BY 4.0）仅作中文/例句兜底。')

        payload = {
            'ipa': ipa,
            'pos': primary_pos,
            'posOrder': pos_order,
            'means': means,
            'forms': forms,
            'formsKind': forms_kind,
            'formsProvenance': '词形取自 Kaikki / 英文维基词典词形表（CC BY-SA 4.0；自动抽取，未逐条人工核验）。' if forms else '',
            'syn': syn,
            'ant': ant_by_pos,
            'ex': ex,
            'provenance': ' '.join(src),
        }
        entries[word] = payload

    meta = {
        'schema': 1,
        'language': 'fr',
        'name': 'French R4 rich dictionary overlay',
        'reviewed': False,
        'note': 'All entries are automatically derived from the cited licensed sources and are not individually human-reviewed. No entry is marked verified.',
        'sources': [
            {'id': 'freedict-fra-zho', 'license': 'CC BY-SA 3.0', 'url': 'https://freedict.org/downloads/', 'fields': ['zh (Chinese senses, POS label)']},
            {'id': 'kaikki-fr', 'license': 'CC BY-SA 4.0', 'url': 'https://kaikki.org/dictionary/French/', 'fields': ['ipa', 'pos', 'en glosses', 'forms', 'synonyms', 'antonyms']},
            {'id': 'tatoeba-fr-cmn', 'license': 'CC BY 2.0 FR', 'url': 'https://tatoeba.org/en/downloads', 'fields': ['linked French example and Chinese translation with sentence ids']},
            {'id': 'deepspace-v0.2.5-fr', 'license': 'CC BY 4.0', 'fields': ['fallback legacy zh and curated examples']},
        ],
        'stats': stats,
    }
    out = {'meta': meta, 'entries': entries}
    with open(OUT_JS, 'w', encoding='utf-8') as f:
        f.write('/* Owned French R4 rich-word overlay. Generated by scripts/framework/fr/build_r4_content.py.\n')
        f.write(' * Sources: FreeDict fra-zho (CC BY-SA 3.0), Kaikki/English Wiktionary (CC BY-SA 4.0),\n')
        f.write(' * Tatoeba linked sentences (CC BY 2.0 FR), legacy v0.2.5 course data (CC BY 4.0).\n')
        f.write(' * Automatically derived; not individually human-reviewed; no entry is marked verified. */\n')
        f.write('window.__DS_FR_R4_CONTENT__ = ')
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        f.write(';\n')
    with open(OUT_STATS, 'w', encoding='utf-8') as f:
        json.dump({'meta': meta, 'bytes': os.path.getsize(OUT_JS)}, f, ensure_ascii=False, indent=2)
    print(json.dumps({'bytes': os.path.getsize(OUT_JS), 'stats': stats}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
