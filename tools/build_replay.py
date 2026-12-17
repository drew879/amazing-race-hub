"""Leg-by-leg replay data: placements from the wiki leaderboard, plus the pit stop of each leg."""
import json, os, re, sys
from legs import leaderboard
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
 5:{'start':{'place':'Santa Monica, California','country':'United States','lat':34.01,'lon':-118.50},
     'stops':[
      {'place':'Punta Ballena','country':'Uruguay','lat':-34.91,'lon':-55.04},
      {'place':'San Antonio de Areco','country':'Argentina','lat':-34.25,'lon':-59.47},
      {'place':'Bariloche','country':'Argentina','lat':-41.09,'lon':-71.56},
      {'place':'Pushkin','country':'Russia','lat':59.72,'lon':30.40},
      {'place':'Giza','country':'Egypt','lat':29.975,'lon':31.14},
      {'place':'Luxor','country':'Egypt','lat':25.67,'lon':32.63},
      {'place':'Lake Manyara','country':'Tanzania','lat':-3.37,'lon':35.83},
      {'place':'Dubai desert','country':'United Arab Emirates','lat':24.99,'lon':55.62},
      {'place':'Kolkata','country':'India','lat':22.545,'lon':88.34},
      {'place':'Rotorua','country':'New Zealand','lat':-38.14,'lon':176.25},
      {'place':'Manila','country':'Philippines','lat':14.555,'lon':120.98},
      {'place':'El Nido','country':'Philippines','lat':11.08,'lon':119.39},
      {'place':'Dallas, Texas','country':'United States','lat':32.79,'lon':-96.83},
     ]},
}

def route_of(n):
    """The hand-checked pilot routes above, otherwise tools/routes/<n>.json."""
    if n in ROUTES: return ROUTES[n]
    d = json.load(open(os.path.join(HERE, 'routes', f'{n}.json')))
    keep = lambda x: {'place': x['place'], 'country': x['country'], 'lat': x['lat'], 'lon': x['lon']}
    return {'start': keep(d['start']), 'stops': [keep(x) for x in d['stops']]}

def have_route(n):
    return n in ROUTES or os.path.exists(os.path.join(HERE, 'routes', f'{n}.json'))

def build(n):
    nlegs, split, teams = leaderboard(n)
    route = route_of(n)
    assert len(route['stops']) == nlegs, (n, nlegs, len(route['stops']))
    final = {name: i for i, (name, _) in enumerate(teams)}   # rows are in finishing order, which settles ties
    tid = lambda name: f's{n}-{slug(by_page[n].get(name, name))}'
    legs = []; carry = None
    for i in range(nlegs):
        racing = sorted((cell[0], final[name], name, cell[1]) for name, row in teams if (cell := row[i]) and cell[0])
        places = [p for p, *_ in racing]
        # ties share a place on the wiki; the board still needs one row each
        assert places == sorted(places) and places[0] == 1 and len(places) >= 1, (n, i + 1, places)
        names = [x[2] for x in racing]
        leg = {'n': i + 1, 'to': route['stops'][i], 'order': [tid(x) for x in names],
               'out': [tid(x[2]) for x in racing if x[3] == 'elim'], 'saved': [tid(x[2]) for x in racing if x[3] == 'saved']}
        if carry is not None:
            # teams that left without being eliminated, and eliminated teams brought back (season 33)
            left = [x for x in carry if x not in names]; back = [x for x in names if x not in carry]
            if left: leg['left'] = [tid(x) for x in left]
            if back: leg['back'] = [tid(x) for x in back]
        carry = [x[2] for x in racing if x[3] != 'elim']
        legs.append(leg)
    return {'start': route['start'], 'legs': legs}

# Check-in orders where English Wikipedia's results table differs from the wiki leaderboard.
# Wikipedia wins. Only the order changes: the same teams, the same first and last place.
WIKIPEDIA = json.load(open(os.path.join(HERE, 'wikipedia_orders.json')))

def apply_wikipedia(n, data):
    for leg_n, order in WIKIPEDIA.get(str(n), {}).items():
        leg = data['legs'][int(leg_n) - 1]
        assert leg['n'] == int(leg_n) and sorted(leg['order']) == sorted(order), (n, leg_n)
        assert leg['order'][0] == order[0] and leg['order'][-1] == order[-1], (n, leg_n)
        leg['order'] = order
    return data

_raw = json.load(open(os.path.join(HERE, 'seasons_raw.json')))
by_page = {int(k): {t[1]: t[2] for t in v['teams']} for k, v in _raw.items()}

if __name__ == '__main__':
    out = {}
    for n in range(1, 38):
        if not have_route(n): continue
        out[str(n)] = apply_wikipedia(n, build(n))
        legs = out[str(n)]['legs']
        print(n, len(legs), 'legs;', ' > '.join(l['to']['place'] for l in legs))
        for l in legs:
            if l.get('left') or l.get('back'): print('   leg', l['n'], 'left', l.get('left'), 'back', l.get('back'))
    json.dump(out, open(os.path.join(HERE, '..', 'src', 'data', 'replay.json'), 'w'), indent=1, ensure_ascii=False)
