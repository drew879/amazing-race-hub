import re, json
from wiki import wikitext
out={}
for s in range(1,38):
    wt=wikitext(f'The Amazing Race {s}')
    if not wt: print(s,'MISSING'); continue
    m=re.search(r'\{\{Season(.*?)\n\}\}', wt, re.S)
    info=m.group(1) if m else ''
    def f(k):
        mm=re.search(r'\|\s*'+k+r'\s*=\s*(.*)', info); return mm.group(1).strip() if mm else None
    teams=re.findall(r'\{\{Placement\|([^|]+)\|([^|]+)\|([^|]+)\|([^|]+)\|([^|]+)\|([^}]*)\}\}', wt)
    title=re.search(r"'''''(.*?)'''''", wt)
    out[s]={'title':title.group(1) if title else None,'run':f('seasonrun'),'filming':f('filmingdates'),'legs':f('legs'),'nteams':f('teams'),'winner':f('winner'),'countries':f('countriesvisited'),'teams':teams}
    w=[t for t in teams if t[3]=='winner']
    print(s, '|', out[s]['title'], '|', out[s]['run'], '|', out[s]['filming'], '|', out[s]['winner'], '|', len(teams), '|', [x[0] for x in w])
json.dump(out, open('seasons_raw.json','w'), indent=1)
