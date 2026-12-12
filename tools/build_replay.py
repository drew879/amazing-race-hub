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

def build(n):
    nlegs, split, teams = leaderboard(n)
    route = ROUTES[n]
    assert len(route['stops']) == nlegs, (n, nlegs, len(route['stops']))
    final = {name: i for i, (name, _) in enumerate(teams)}   # rows are in finishing order, which settles ties
    legs = []
    for i in range(nlegs):
        racing = sorted((cell[0], final[name], name, cell[1]) for name, row in teams if (cell := row[i]) and cell[0])
        places = [p for p, *_ in racing]
        assert places == list(range(1, len(places) + 1)), (n, i + 1, places)
        tid = lambda name: f's{n}-{slug(name)}'
        legs.append({'n': i + 1, 'to': route['stops'][i], 'order': [tid(x[2]) for x in racing],
                     'out': [tid(x[2]) for x in racing if x[3] == 'elim'], 'saved': [tid(x[2]) for x in racing if x[3] == 'saved']})
    return {'start': route['start'], 'legs': legs}

if __name__ == '__main__':
    out = {}
    for n in sorted(ROUTES):
        out[str(n)] = build(n)
        for leg in out[str(n)]['legs']:
            print(n, leg['n'], leg['to']['place'], len(leg['order']), 'first', leg['order'][0], 'out', leg['out'], 'saved', leg['saved'])
    json.dump(out, open(os.path.join(HERE, '..', 'src', 'data', 'replay.json'), 'w'), indent=1, ensure_ascii=False)
