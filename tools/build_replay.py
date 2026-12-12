"""Leg-by-leg replay data: placements from the wiki leaderboard, plus the pit stop of each leg."""
import json, os, re, sys
from wiki import wikitext
HERE=os.path.dirname(os.path.abspath(__file__))
def slug(name): return re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')

# Pit stop of each leg, named on the wiki's episode pages. Coordinates are city-level.
ROUTES={
 17:{'start':{'place':'Gloucester, Massachusetts','country':'United States','lat':42.615,'lon':-70.662},
     'stops':[
      {'place':'Eastnor Castle, Ledbury','country':'England','lat':52.03,'lon':-2.38},
      {'place':'Accra','country':'Ghana','lat':5.56,'lon':-0.20},
      {'place':'Doryumu','country':'Ghana','lat':5.88,'lon':0.03},
      {'place':'Riksgränsen','country':'Sweden','lat':68.43,'lon':18.13},
      {'place':'Narvik','country':'Norway','lat':68.42,'lon':17.39},
      {'place':'Saint Petersburg','country':'Russia','lat':59.93,'lon':30.31},
      {'place':'Saint Petersburg','country':'Russia','lat':59.95,'lon':30.32},
      {'place':'Muscat','country':'Oman','lat':23.61,'lon':58.59},
      {'place':'Dhaka','country':'Bangladesh','lat':23.72,'lon':90.39},
      {'place':'Hong Kong','country':'China','lat':22.28,'lon':114.16},
      {'place':'Seoul','country':'South Korea','lat':37.565,'lon':126.98},
      {'place':'Beverly Hills, California','country':'United States','lat':34.09,'lon':-118.40},
     ]},
}

def leaderboard(n):
    wt=wikitext(f'The Amazing Race {n}')
    sec=wt[wt.index('==Leaderboard=='):]
    sec=sec[:sec.index("! colspan=\"2\"|Notes")]
    rows=sec.split('\n|-')[1:]
    teams=[]
    for row in rows:
        m=re.search(r"\[\[([^\]|]+)\]\]", row)
        if not m: continue
        cells=[c for c in row.split('\n') if c.startswith('|') and 'align="left"' not in c]
        legs=[]
        for c in cells:
            if 'colspan' in c or 'background-color' in c: break   # greyed out after elimination
            num=re.search(r'\|\s*(?:\{\{[^|}]+\|)?(\d+)', c)
            if not num: break
            kind='elim' if '{{Eliminated' in c else 'saved' if '{{Non-Elimination' in c else 'ok'
            legs.append((int(num.group(1)),kind))
        teams.append((m.group(1),legs))
    return teams

def build(n):
    teams=leaderboard(n); route=ROUTES[n]
    nlegs=max(len(l) for _,l in teams)
    # the last two cells of a full row are the average and roadblock tally, not legs
    nlegs=len(route['stops'])
    legs=[]
    for i in range(nlegs):
        here=[(l[i][0],name,l[i][1]) for name,l in teams if len(l)>i and i<len(l)]
        here=[h for h in here if True]
        # teams still racing in this leg
        racing=[(p,name,k) for p,name,k in here]
        racing.sort()
        places=[p for p,_,_ in racing]
        assert places==list(range(1,len(places)+1)), (n,i+1,places)
        out=[name for p,name,k in racing if k=='elim']
        saved=[name for p,name,k in racing if k=='saved']
        legs.append({'n':i+1,'to':route['stops'][i],'order':[f's{n}-{slug(name)}' for _,name,_ in racing],
                     'out':[f's{n}-{slug(x)}' for x in out],'saved':[f's{n}-{slug(x)}' for x in saved]})
    return {'start':route['start'],'legs':legs}

if __name__=='__main__':
    out={}
    for n in ROUTES:
        # leaderboard rows carry two trailing stat cells for teams that ran every leg; trim them
        out[str(n)]=build(n)
        for leg in out[str(n)]['legs']:
            print(n, leg['n'], leg['to']['place'], len(leg['order']), 'first', leg['order'][0], 'out', leg['out'], 'saved', leg['saved'])
    json.dump(out, open(os.path.join(HERE,'..','src','data','replay.json'),'w'), indent=1, ensure_ascii=False)
