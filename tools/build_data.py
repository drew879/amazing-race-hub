import json, re, os
from datetime import date
raw=json.load(open('seasons_raw.json')); man=json.load(open('manifest.json'))
def slug(name): return re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')
ORDER=[[5,10],[3,10],[12,9],[17,9],[25,9],[31,9],[18,9],[2,8],[7,8],[29,8],[20,8],[11,8],[13,8],[6,8],[10,7],[22,7],[14,7],[1,7],[27,7],[9,7],[21,6],[15,6],[23,6],[4,6],[24,6],[8,6],[19,5],[37,5],[16,5],[32,5],[28,4],[26,4],[30,4],[35,4],[36,4],[34,3],[33,3]]
assert sorted(s for s,_ in ORDER)==list(range(1,38))
rank={s:(i+1,r) for i,(s,r) in enumerate(ORDER)}
SUB={8:'Family Edition',11:'All-Stars',18:'Unfinished Business',24:'All-Stars'}
PILOT={17,5}
_rp=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','data','replay.json')
REPLAYS=set(json.load(open(_rp))) if os.path.exists(_rp) else set()
seasons=[]
def num(v): return int(re.match(r'\s*(\d+)', v).group(1))
for n in range(1,38):
    r=raw[str(n)]
    year=int(re.search(r'(19|20)\d\d', r['run']).group(0))
    w=[t for t in r['teams'] if t[3]=='winner'][0]
    wid=f's{n}-{slug(w[2])}'
    seasons.append({'n':n,'rating':rank[n][1],'rank':rank[n][0],'year':year,'subtitle':SUB.get(n),
        'teamCount':len(r['teams']),'legs':num(r['legs']),'countries':num(r['countries']),
        'winner':{'id':wid,'name':w[2],'heads':man[wid]['faces']},'hasTeams':n in PILOT,'hasReplay':str(n) in REPLAYS})
    assert num(r['nteams'])==len(r['teams']), n

def age(b, on):
    y,m,d=b; return on.year-y-((on.month,on.day)<(m,d))
S5=date(2004,1,30)   # first day of filming
P={
 # Season 17: ages, hometowns and occupations as published in the CBS cast bios
 's17-nat-kat':        ('Doctors',[('Nat',31,'Scottsdale, Arizona','Doctor'),('Kat',35,'Santa Monica, California','Doctor')]),
 's17-brook-claire':   ('Home Shopping Hosts',[('Brook',27,'San Diego, California','Home shopping TV host'),('Claire',30,'Reno, Nevada','Home shopping TV host')]),
 's17-jill-thomas':    ('Dating',[('Jill',27,'Marina del Rey, California','Hair stylist'),('Thomas',30,'Marina del Rey, California','Ad sales director')]),
 's17-nick-vicki':     ('Dating',[('Nick',26,'Henderson, Nevada','Bartender'),('Vicki',26,'Henderson, Nevada','Hairstylist')]),
 's17-chad-stephanie': ('Newly Dating',[('Chad',26,'Fort Lauderdale, Florida','Operations manager'),('Stephanie',23,'Fort Lauderdale, Florida','Hair stylist')]),
 's17-gary-mallory':   ('Father & Daughter',[('Gary',53,'Morganfield, Kentucky','Entrepreneur'),('Mallory',24,'Lexington, Kentucky','Miss Kentucky 2009')]),
 's17-michael-kevin':  ('Father & Son',[('Michael',58,'Sugar Land, Texas','Software consultant'),('Kevin',19,'Sugar Land, Texas','Student and internet entertainer')]),
 's17-katie-rachel':   ('Beach Volleyball Partners',[('Katie',23,'Rahway, New Jersey','Beach volleyball player'),('Rachel',24,'Moorestown, New Jersey','Beach volleyball player')]),
 's17-connor-jonathan':('Ivy League A Cappella Singers',[('Connor',22,'Chesterland, Ohio','Student'),('Jonathan',22,'Cranford, New Jersey','Student')]),
 's17-andie-jenna':    ('Birth Mom & Daughter',[('Andie',43,'Atlanta, Georgia','Stay-at-home mom'),('Jenna',21,'Athens, Georgia','Student')]),
 's17-ron-tony':       ('Best Friends',[('Ron',45,'Los Angeles, California','Director and choreographer'),('Tony',42,'Tucson, Arizona','Doctoral student')]),
 # Season 5: no published ages on the wiki, so age is worked out from birthdate at the start of filming
 's5-chip-kim':        ('Married Parents',[('Chip',age((1957,10,2),S5),'Coto de Caza, California','Web company owner'),('Kim',age((1959,11,10),S5),'Coto de Caza, California','Recruiting company owner')]),
 's5-colin-christie':  ('Dating',[('Colin',age((1979,11,21),S5),'Corpus Christi, Texas','Cell phone store owner'),('Christie',age((1977,10,21),S5),'Corpus Christi, Texas','Pharmaceutical sales rep')]),
 's5-brandon-nicole':  ('Dating Models',[('Brandon',age((1979,4,21),S5),'Los Angeles, California','Model'),('Nicole',age((1982,8,10),S5),'Los Angeles, California','Actress')]),
 's5-linda-karen':     ('Bowling Moms',[('Linda',age((1958,10,30),S5),'Palmdale, California','Tennis teacher'),('Karen',age((1962,10,5),S5),'Palmdale, California','Homemaker')]),
 's5-kami-karli':      ('Twins',[('Kami',age((1977,11,7),S5),'Eugene, Oregon','Café manager'),('Karli',age((1977,11,7),S5),'Eugene, Oregon','Student')]),
 's5-charla-mirna':    ('Cousins',[('Charla',age((1976,7,23),S5),'Phoenix, Maryland','Store manager'),('Mirna',age((1976,8,23),S5),'Towson, Maryland','Attorney')]),
 's5-marshall-lance':  ('Brothers',[('Marshall',age((1973,1,3),S5),'Dallas, Texas','Pizza restaurant owner'),('Lance',age((1978,8,16),S5),'Dallas, Texas','Pizza restaurant owner')]),
 's5-bob-joyce':       ('Internet Dating Couple',[('Bob',age((1943,10,16),S5),'Mount Laurel, New Jersey','Retired'),('Joyce',age((1949,2,26),S5),'Mount Laurel, New Jersey','Medical practice administrator')]),
 's5-jim-marsha':      ('Military Dad & Daughter',[('Jim',age((1950,10,4),S5),'Jacksonville, Florida','Helicopter pilot'),('Marsha',age((1977,7,5),S5),'Gainesville, Florida','Law student')]),
 's5-alison-donny':    ('Dating',[('Alison',age((1980,8,7),S5),'Meadville, Pennsylvania','Unemployed'),('Donny',age((1982,8,3),S5),'Shenandoah, Pennsylvania','Student')]),
 's5-dennis-erika':    ('Once Engaged',[('Dennis',age((1977,1,30),S5),'West Nyack, New York','Mortgage broker'),('Erika',age((1978,9,18),S5),'Piermont, New York','Wedding planner')]),
}
# leg in which each team left the race (from the wiki leaderboards); None = reached the final leg
# The leg each team left the race in, from the leaderboard (tools/legs.py writes legs_all.json)
_legs=json.load(open('legs_all.json'))
OUT_LEG={}
for _n,_info in _legs.items():
    for _label,_row in _info['teams'].items():
        _last=max(i for i,c in enumerate(_row) if c)
        if _row[_last][1] in ('elim','withdrew'): OUT_LEG[f's{_n}-{slug(_label)}']=_last+1
teams={}
for n in sorted(PILOT):
    lst=[]
    for fname,page,label,status,place,rel in raw[str(n)]['teams']:
        tid=f's{n}-{slug(label)}'; rel_,mem=P[tid]; m=man[tid]
        pl=int(re.match(r'(\d+)',place).group(1))
        lst.append({'id':tid,'name':label,'place':pl,'relation':rel_,
          'members':[{'name':a,'age':b,'hometown':c,'occupation':d} for a,b,c,d in mem],
          'focal':m['focal'],'outLeg':OUT_LEG.get(tid)})
        print(tid, pl, [(x[0],x[1]) for x in mem])
    assert [t['place'] for t in lst]==list(range(1,len(lst)+1))
    teams[str(n)]=lst
dst=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data'); os.makedirs(dst,exist_ok=True)
json.dump(seasons, open(f'{dst}/seasons.json','w'), indent=1, ensure_ascii=False)
json.dump(teams, open(f'{dst}/teams.json','w'), indent=1, ensure_ascii=False)
print(len(seasons),'seasons')
