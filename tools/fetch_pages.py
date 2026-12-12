"""Fetch (and cache) the wiki page of every team and every season. Safe to re-run."""
import json
from wiki import wikitext
r=json.load(open('seasons_raw.json'))
miss=[]
for s,info in r.items():
    wikitext(f'The Amazing Race {s}')
    for t in info['teams']:
        try:
            if not wikitext(t[1]): miss.append((s,t[1]))
        except Exception as e: miss.append((s,t[1],repr(e)))
print('missing',miss)
