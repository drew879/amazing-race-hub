"""Combine the reviewed bios (tools/bios/<N>.json) with birthdates from the wiki draft (bios_draft.json).

Age rule: the age published for the season (in the cast bio on the fan wiki, else in Wikipedia's cast
table). Where those two disagree the birthdate decides. Where the published age is two or more years off
the birthdate, where the season aired more than a year after filming (LATE), or where no age was
published, the age on the first day of filming worked out from the birthdate.
Writes tools/bios_final.json and prints everything a person should look at.
"""
import json, os, re, sys
from datetime import date
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'bios')
draft = json.load(open(os.path.join(HERE, 'bios_draft.json')))
import bios as B
_wp = os.path.join(HERE, 'wp_cast.json')
WP = json.load(open(_wp)) if os.path.exists(_wp) else {}
def same(member, first):
    f = first.replace('"', ' ').replace("'", ' ').split()
    return member == first or member in f or (member.split()[0] in f) or first.startswith(member)
def wp_team(n, names):
    """The Wikipedia cast rows for this team: consecutive rows whose first names match every member."""
    rows = WP.get(str(n), []); k = len(names)
    for i in range(0, len(rows) - k + 1):
        chunk = rows[i:i + k]
        if all(any(same(m, r['first']) for r in chunk) for m in names) and all(any(same(m, r['first']) for m in names) for r in chunk):
            return {m: next(r for r in chunk if same(m, r['first'])) for m in names}
    return {}
STATES = set('''Alabama Alaska Arizona Arkansas California Colorado Connecticut Delaware Florida Georgia Hawaii Idaho Illinois Indiana Iowa Kansas Kentucky Louisiana Maine Maryland Massachusetts Michigan Minnesota Mississippi Missouri Montana Nebraska Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio Oklahoma Oregon Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee Texas Utah Vermont Virginia Washington|West Virginia|Wisconsin Wyoming|District of Columbia|Washington, D.C.'''.replace('\n', ' ').replace('|', '\n').split('\n'))
STATES = {s2 for s in STATES for s2 in ([s] if ' ' in s.strip() and s.strip() in ('New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Rhode Island', 'South Carolina', 'South Dakota', 'West Virginia', 'District of Columbia', 'Washington, D.C.') else s.split())}
STATES |= {'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Rhode Island', 'South Carolina', 'South Dakota', 'West Virginia', 'District of Columbia', 'D.C.'}
# Seasons shown more than a year after they were filmed: the published ages are ages at air time,
# so the birthdate is used wherever one is known.
LATE = {32, 36}
out, review = {}, []
for n in range(1, 38):
    p = os.path.join(SRC, f'{n}.json')
    if not os.path.exists(p): continue
    got = {t['id']: t for t in json.load(open(p))['teams']}
    start = B.filming_start(n); res = []
    if set(got) != {t['id'] for t in draft[str(n)]}: review.append((n, 'TEAM IDS DIFFER', sorted(set(got) ^ {t['id'] for t in draft[str(n)]})))
    for d in draft[str(n)]:
        h = got.get(d['id'])
        if not h: continue
        dm = {m['name']: m for m in d['members']}
        label_names = [x.strip() for x in d['name'].split(' & ')] if ' & ' in d['name'] else None
        names = [m['name'] for m in h['members']]
        if label_names and names != label_names: review.append((n, d['id'], 'names', names, 'label', label_names))
        if not label_names and len(names) != 4: review.append((n, d['id'], 'family size', names))
        members = []
        wp = wp_team(n, names)
        if str(n) in WP and WP[str(n)] and not wp: review.append((n, d['id'], 'not found in Wikipedia cast table'))
        for m in h['members']:
            x = dm.get(m['name'], {})
            b = x.get('birth')
            comp = start.year - b[0] - ((start.month, start.day) < (b[1], b[2])) if b and start else None
            pub = m.get('agePublished')
            wage = wp.get(m['name'], {}).get('age')
            if pub is not None and wage is not None and pub != wage: review.append((n, d['id'], m['name'], 'wiki profile age', pub, 'Wikipedia age', wage, 'birthdate', comp))
            # Two published ages that disagree: the birthdate decides, when there is one.
            if pub is not None and wage is not None and pub != wage and comp in (pub, wage): pub = comp
            if pub is None: pub = wage
            mine = x.get('age') if x.get('ageSource') == 'published' else None
            if pub is not None and mine is not None and pub != mine: review.append((n, d['id'], m['name'], 'helper age', pub, 'parser age', mine, 'computed', comp))
            if pub is not None and comp is not None and abs(pub - comp) >= 2:
                review.append((n, d['id'], m['name'], 'published', pub, 'vs birthdate', comp, '-> using birthdate')); age = comp
            elif n in LATE and comp is not None: age = comp
            else: age = pub if pub is not None else comp
            if age is None: review.append((n, d['id'], m['name'], 'NO AGE'))
            elif not 8 <= age <= 80: review.append((n, d['id'], m['name'], 'odd age', age))
            home = m.get('hometown')
            if home is None: review.append((n, d['id'], m['name'], 'NO HOMETOWN'))
            elif ',' not in home or home.rsplit(', ', 1)[-1] not in STATES: review.append((n, d['id'], m['name'], 'hometown form', home))
            occ = m.get('occupation')
            if occ is None: review.append((n, d['id'], m['name'], 'NO OCCUPATION'))
            elif len(occ) > 34 or occ != occ.strip() or occ[0] != occ[0].upper(): review.append((n, d['id'], m['name'], 'occupation form', occ))
            members.append({'name': m['name'], 'age': age, 'hometown': home, 'occupation': occ})
        relation = re.sub(r'\s*→.*', '', d['relation']).strip()
        res.append({'id': d['id'], 'name': d['name'], 'place': d['place'], 'relation': relation, 'members': members,
                    'before': sorted(s for s in d['otherSeasons'] if s < n), 'note': h.get('note', '')})
    out[str(n)] = res
json.dump(out, open(os.path.join(HERE, 'bios_final.json'), 'w'), indent=1, ensure_ascii=False)
for r in review: print(*r)
print(len(review), 'items to review;', sum(len(v) for v in out.values()), 'teams in', len(out), 'seasons')
