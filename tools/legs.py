"""Leg-by-leg placements for every season, read from the leaderboard table on each season's wiki page.

Writes legs_all.json: {season: {"legs": N, "split": [legs shown as more than one column],
                                "teams": {team label: [None | [place or None, kind], ...]}}}
kind is "ok", "saved" (last on a non-elimination leg), "elim" or "withdrew".
"""
import json, re, difflib
from wiki import wikitext

GREY = re.compile(r'background(-color)?\s*:|bgcolor', re.I)
ATTR = re.compile(r'\s*((?:data-sort-value|style|colspan|rowspan|class|align)\s*=\s*"[^"]*"\s*)+')

def split_cell(c):
    """A table cell's attributes and its content."""
    m = ATTR.match(c)
    attrs = m.group(0) if m else ''
    body = c[len(attrs):].lstrip()
    if body.startswith('|'): body = body[1:]
    return attrs, body.strip()

def span(attrs):
    m = re.search(r'colspan\s*=\s*"?(\d+)', attrs)
    return int(m.group(1)) if m else 1

def leaderboard(n):
    wt = wikitext(f'The Amazing Race {n}')
    i = wt.index('==Leaderboard==')
    j = wt.find('\n==', i + 20)
    head, *rows = wt[i:j if j > 0 else len(wt)].split('\n|-')
    cols = []          # leg number of each column
    for line in head.split('\n'):
        if not line.startswith('!'): continue
        attrs, body = split_cell(line[1:])
        m = re.match(r'Leg (\d+)', body)
        if m: cols += [int(m.group(1))] * span(attrs)
    nlegs = max(cols)
    teams = []
    for row in rows:
        m = re.search(r'align="left"\s*\|.*?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]', row)
        if not m: continue
        cells = []
        for line in row.split('\n'):
            if not line.startswith('|') or 'align="left"' in line: continue
            for c in line[1:].split('||'):
                attrs, body = split_cell(c)
                cells += [(attrs, body)] * span(attrs)
        legs = [None] * nlegs
        for leg, (attrs, body) in zip(cols, cells):
            if GREY.search(attrs) and not body: continue
            t = re.search(r'\{\{\s*([^|}]+?)\s*\|\s*([^|}]*)\}\}', body)
            name = t.group(1).lower() if t else ''
            plain = re.sub(r'<sup>.*?</sup>|\[\[.*?\]\]|\{\{.*?\}\}', '', body)
            num = re.search(r'\d+', t.group(2)) if t and name not in ('note',) and re.search(r'\d', t.group(2)) else re.search(r'\d+', plain)
            if 'non-elim' in name: kind = 'saved'
            elif 'eliminat' in name: kind = 'elim' if num else 'withdrew'
            else: kind = 'ok'
            if not num and kind == 'ok': continue
            cell = [int(num.group(0)) if num else None, kind]
            # a leg shown as two columns keeps the later check-in, but never loses an elimination
            if legs[leg - 1] and legs[leg - 1][1] != 'ok' and kind == 'ok': cell[1] = legs[leg - 1][1]
            legs[leg - 1] = cell
        teams.append((m.group(1).strip(), legs))
    split = sorted({l for l in cols if cols.count(l) > 1})
    return nlegs, split, teams

def valid_ranking(pl):
    return all(p == i + 1 or (i and p == pl[i - 1]) for i, p in enumerate(pl))

if __name__ == '__main__':
    raw = json.load(open('seasons_raw.json'))
    out = {}
    for n in range(1, 38):
        nlegs, split, teams = leaderboard(n)
        info = raw[str(n)]['teams']
        by_page = {t[1]: t[2] for t in info}
        labels = [t[2] for t in info]
        issues, res = [], {}
        for name, legs in teams:
            label = by_page.get(name) or (name if name in labels else None)
            if not label:
                close = difflib.get_close_matches(name, labels, 1, 0.6)
                label = close[0] if close else None
                issues.append(('renamed', name, label))
            res[label] = legs
            raced = [i for i, l in enumerate(legs) if l]
            if not raced: issues.append(('never raced', name)); continue
            last = legs[raced[-1]]
            if raced[-1] < nlegs - 1 and last[1] not in ('elim', 'withdrew'): issues.append(('stops without elim', name, raced[-1] + 1))
            early = [i + 1 for i in raced[:-1] if legs[i][1] in ('elim', 'withdrew')]
            if early: issues.append(('came back after elimination', name, early))
            gaps = [i + 1 for i in range(raced[0], raced[-1]) if not legs[i]]
            if gaps: issues.append(('sat out', name, gaps))
        if sorted(res) != sorted(labels): issues.append(('team mismatch', sorted(set(labels) ^ set(res))))
        for i in range(nlegs):
            pl = sorted(l[i][0] for l in res.values() if l[i] and l[i][0])
            if i + 1 not in split and not valid_ranking(pl): issues.append((f'leg {i+1} places', pl))
            if not pl: issues.append((f'leg {i+1} empty',))
        fin = [k for k, l in res.items() if l[-1]]
        declared = int(re.match(r'\s*(\d+)', raw[str(n)]['legs']).group(1))
        if declared != nlegs: issues.append(('legs declared', declared))
        out[str(n)] = {'legs': nlegs, 'split': split, 'teams': res}
        print(n, 'legs', nlegs, 'teams', len(res), 'in final leg', len(fin), 'split', split, issues or 'OK')
    json.dump(out, open('legs_all.json', 'w'), indent=0)
