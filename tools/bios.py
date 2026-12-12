"""Draft bio data for every team from its wiki page: infobox fields plus the published cast profile.

Writes tools/bios_draft.json. Anything the parser could not settle is listed under "flags" for review.
"""
import json, re, os, sys
from datetime import date
from wiki import wikitext
HERE = os.path.dirname(os.path.abspath(__file__))
raw = json.load(open(os.path.join(HERE, 'seasons_raw.json')))
MONTHS = {m: i + 1 for i, m in enumerate('January February March April May June July August September October November December'.split())}
SUB = {8: ['Family Edition'], 11: ['All-Stars', 'All Stars'], 18: ['Unfinished Business'], 24: ['All-Stars', 'All Stars'], 31: ['Reality Showdown', '31']}

def slug(name): return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')

def filming_start(n):
    m = re.search(r'([A-Z][a-z]+) (\d{1,2}),? (\d{4})', raw[str(n)]['filming'] or '')
    if not m: return None
    return date(int(m.group(3)), MONTHS[m.group(1)], int(m.group(2)))

def clean(v):
    v = re.sub(r'<ref[^>]*?/>|<ref.*?</ref>', '', v, flags=re.S)
    v = re.sub(r'\{\{wp\|([^}|]*)\|?([^}]*)\}\}', lambda m: m.group(2) or m.group(1), v)
    v = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', v)
    v = re.sub(r"'{2,}", '', v)
    return re.sub(r'\s+', ' ', v).strip()

def infobox(wt):
    m = re.search(r'\{\{Team\s*\n(.*?)\n\}\}', wt, re.S)
    if not m: return {}
    out = {}; key = None
    for line in m.group(1).split('\n'):
        mm = re.match(r'\|\s*([a-z0-9]+)\s*=\s*(.*)$', line)
        if mm: key = mm.group(1); out[key] = mm.group(2)
        elif key: out[key] += '\n' + line
    return out

def parts(v):
    """Split an infobox value into (text, tag) pieces, where tag is the trailing '(Name)' if any."""
    out = []
    for piece in re.split(r'<br\s*/?>|\n', v or ''):
        piece = piece.strip()
        if not piece: continue
        season = re.search(r'\{\{S\|(\d+)[a-z]*\}\}', piece)
        piece2 = re.sub(r'\(?\{\{S\|\d+[a-z]*\}\}\)?', '', piece)
        m = re.match(r'^(.*?)\s*\(([^()]*)\)\s*$', clean(piece2))
        text, tag = (m.group(1), m.group(2)) if m else (clean(piece2), None)
        out.append({'text': text.strip(' ,;'), 'tag': tag, 'season': int(season.group(1)) if season else None})
    return out

def for_member(pieces, name, n):
    """Pick the piece meant for this member and this season."""
    def tagged(p):
        if not p['tag']: return False
        names = re.split(r'\s*(?:,|&|\band\b|/)\s*', p['tag'])
        return name in names or p['tag'].lower() in ('both', 'all')
    pool = [p for p in pieces if p['season'] in (None, n)] or pieces
    seasonal = [p for p in pool if p['season'] == n]
    for group in (seasonal, pool):
        hit = [p for p in group if tagged(p)]
        if hit: return hit[-1]['text'], 'tagged'
    untagged = [p for p in (seasonal or pool) if not p['tag']]
    if len(untagged) == 1: return untagged[0]['text'], 'shared'
    if untagged: return untagged[-1]['text'], 'ambiguous'
    return None, 'missing'

def birth(pieces_raw, name):
    pieces_raw = re.sub(r'<ref[^>]*?/>|<ref.*?</ref>', '', pieces_raw or '', flags=re.S)
    for piece in re.split(r'<br\s*/?>|\n', pieces_raw or ''):
        m = re.search(r'\{\{(?:Birth|Death)[ _]date[^|]*\|(\d{4})\|(\d{1,2})\|(\d{1,2})', piece, re.I)
        tag = re.search(r'\(([^()]*)\)\s*$', re.sub(r'\{\{.*?\}\}', '', piece).strip())
        if m and tag and name in re.split(r'\s*(?:,|&|\band\b|/)\s*', tag.group(1)):
            return (int(m.group(1)), int(m.group(2)), int(m.group(3)))
    return None

def profile(wt, n):
    m = re.search(r'==\s*Profile\s*==(.*?)(?=\n==[^=])', wt, re.S)
    if not m: return None, 'no profile section'
    body = m.group(1)
    tab = re.search(r'<tabber>(.*?)</tabber>', body, re.S)
    if not tab: return body, ''
    want = [f'The Amazing Race {n}', f'Season {n}', f'S{n}', f'TAR{n}', f'TAR {n}'] + SUB.get(n, [])
    tabs = re.split(r'\|-\|', tab.group(1))
    for t in tabs:
        title = t.split('=', 1)[0].strip()
        if any(w.lower() == title.lower() or (w.lower() in title.lower() and not re.search(rf'{n}\d', title)) for w in want):
            return t.split('=', 1)[1], f'tab "{title}"'
    return None, 'tabs: ' + ' | '.join(t.split('=', 1)[0].strip() for t in tabs)

def published_ages(prof, names):
    """Ages from the cast bio text, per member."""
    out = {}
    if not prof: return out
    secs = re.split(r'\n===\s*(.*?)\s*===', '\n' + prof)
    for i in range(1, len(secs), 2):
        head = clean(secs[i]); m = re.search(r"'''\s*Ages?:?\s*'''\s*:?\s*(\d{1,2})", secs[i + 1])
        for name in names:
            if m and (head == name or head.split()[0] == name or name in head.split()): out[name] = int(m.group(1))
    if len(out) < len(names):
        m = re.search(r"'''\s*Ages?:?\s*'''\s*:?\s*([^\n<]*)", secs[0])
        if m:
            nums = [int(x) for x in re.findall(r'\b(\d{1,2})\b', m.group(1))]
            named = re.findall(r'([A-Z][\w.\'-]+)[^\d\n]{0,12}?(\d{1,2})', m.group(1))
            for nm, a in named:
                if nm in names: out.setdefault(nm, int(a))
            if len(nums) == len(names) and not any(nm in names for nm, _ in named):
                for nm, a in zip(names, nums): out.setdefault(nm, a)
        # "Name (Age): ..." or "Name, 24," prose styles
        for name in names:
            if name in out: continue
            m = re.search(rf"\b{re.escape(name)}\b[^.\n]{{0,40}}?\(\s*(\d{{2}})\s*\)", prof) or re.search(rf"\b{re.escape(name)}\b,\s*(\d{{2}})\s*,", prof)
            if m: out[name] = int(m.group(1))
    return out

def member_names(label, info):
    if ' & ' in label: return [x.strip() for x in label.split(' & ')]
    tags = [p['tag'] for p in parts(re.sub(r'\{\{(?:Birth|Death)[^}]*\}\}', '', info.get('birthdates', ''))) if p['tag']]
    return tags

def build(n):
    start = filming_start(n); teams = []
    for fname, page, label, status, place, rel in raw[str(n)]['teams']:
        tid = f's{n}-{slug(label)}'; flags = []
        wt = wikitext(page) or ''
        info = infobox(wt)
        if not info: flags.append('no infobox')
        names = member_names(label, info)
        if len(names) < 2: flags.append('member names unclear')
        prof, pnote = profile(wt, n)
        if prof is None: flags.append('profile: ' + pnote)
        pub = published_ages(prof, names)
        hp, op = parts(info.get('hometowns')), parts(info.get('occupations'))
        members = []
        for name in names:
            b = birth(info.get('birthdates'), name)
            computed = start.year - b[0] - ((start.month, start.day) < (b[1], b[2])) if (b and start) else None
            age = pub.get(name, computed)
            if name in pub and computed is not None and abs(pub[name] - computed) > 1: flags.append(f'{name}: published age {pub[name]} vs computed {computed}')
            if age is None: flags.append(f'{name}: no age')
            home, how = for_member(hp, name, n)
            if how in ('ambiguous', 'missing'): flags.append(f'{name}: hometown {how}')
            occ, how2 = for_member(op, name, n)
            if how2 in ('ambiguous', 'missing'): flags.append(f'{name}: occupation {how2}')
            members.append({'name': name, 'age': age, 'ageSource': 'published' if name in pub else ('computed' if computed is not None else None),
                            'birth': b, 'hometown': home, 'occupation': occ})
        relation = clean(re.split(r'<br', rel)[0]).replace('{{S|', '').strip()
        seasons_in = sorted({int(x) for x in re.findall(r'\|\s*season\d*\s*=\s*\{\{S\|(\d+)', wt)})
        teams.append({'id': tid, 'name': label, 'page': page, 'place': int(re.match(r'(\d+)', place).group(1)), 'relation': relation,
                      'members': members, 'otherSeasons': [s for s in seasons_in if s != n], 'flags': flags,
                      'raw': {'hometowns': clean(re.sub(r'<br\s*/?>', ' ; ', info.get('hometowns', ''))), 'occupations': clean(re.sub(r'<br\s*/?>', ' ; ', info.get('occupations', ''))),
                              'relation': clean(info.get('relation', ''))}})
    return teams

if __name__ == '__main__':
    out = {str(n): build(n) for n in range(1, 38)}
    json.dump(out, open(os.path.join(HERE, 'bios_draft.json'), 'w'), indent=1, ensure_ascii=False)
    tot = flagged = 0
    for n, teams in out.items():
        fl = [(t['name'], t['flags']) for t in teams if t['flags']]
        tot += len(teams); flagged += len(fl)
        src = [m['ageSource'] for t in teams for m in t['members']]
        print(n, len(teams), 'flagged', len(fl), 'ages pub/comp/none', src.count('published'), src.count('computed'), src.count(None))
        for name, f in fl[:40]: print('    ', name, f)
    print(tot, 'teams', flagged, 'flagged')
