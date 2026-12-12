"""Ages and hometowns from the cast table of each season's English Wikipedia article.

Reads the saved article text (one file per season, folder given as argv[1]) and writes tools/wp_cast.json:
{season: [{"first": ..., "last": ..., "age": ..., "hometown": ...}, ...]} in table order.
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
def clean(v):
    v = re.sub(r'<ref[^>]*?/>|<ref.*?</ref>', '', v, flags=re.S)
    v = re.sub(r'\{\{efn[^}]*\}\}', '', v)
    v = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', v)
    return re.sub(r"'{2,}", '', v).strip()
def parse(text):
    m = re.search(r'==\s*(?:Contestants|Cast)\s*==(.*?)(?=\n==[^=])', text, re.S)
    if not m: return []
    t = re.search(r'\{\|.*?\n\|\}', m.group(1), re.S)
    if not t: return []
    rows = t.group(0).split('\n|-'); out = []; home = None
    heads = [clean(h.split('|')[-1]) for h in re.findall(r'^!\s*(?!scope="row")(.*)$', rows[0], re.M)]
    for row in rows[1:]:
        name = re.search(r'\{\{sortname\|([^|}]*)\|([^|}]*)', row) or re.search(r'^!\s*scope="row"\s*\|\s*(\S+)\s+(.*)$', row, re.M)
        if not name: continue
        cells = [c for c in re.findall(r'^\|(.*)$', row, re.M)]
        vals = [clean(re.sub(r'^\s*(?:(?:rowspan|colspan|bgcolor|style|align|class)\s*=\s*"?[^|"]*"?\s*)+\|', '', c)) for c in cells]
        age = next((int(v) for v in vals[:2] if re.fullmatch(r'\d{1,2}', v)), None)
        towns = [v for v in vals if re.search(r', [A-Z]', v) and not re.search(r'Eliminated|Winner|place|Runner|Third|Second', v)]
        if towns: home = towns[0]
        first = clean(name.group(1)); last = clean(name.group(2))
        out.append({'first': first, 'last': last, 'age': age, 'hometown': home})
    return out
if __name__ == '__main__':
    src = sys.argv[1]; res = {}
    for n in range(1, 38):
        p = os.path.join(src, f'{n}.txt')
        if os.path.exists(p): res[str(n)] = parse(open(p).read())
    json.dump(res, open(os.path.join(HERE, 'wp_cast.json'), 'w'), indent=1, ensure_ascii=False)
    for n, r in res.items(): print(n, len(r), 'people,', sum(1 for x in r if x['age'] is None), 'without age;', ', '.join(f"{x['first']} {x['age']}" for x in r[:6]))
