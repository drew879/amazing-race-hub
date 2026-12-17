"""Episode data for the app: which legs each episode covers, from English Wikipedia's season pages.

tools/wikipedia/episodes.json   every episode's title, air date and legs (numbered as in replay.json)
tools/wikipedia/midpoints.json  the order at the break, for a leg shown over two episodes

Writes src/data/episodes.json: {season: [{t: title, done: legs finished once it has aired,
                                           mid: order at the break | null (only on an episode that ends mid-leg)}]}
"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
load = lambda *p: json.load(open(os.path.join(HERE, *p)))
eps, mids, replay = load('wikipedia', 'episodes.json'), load('wikipedia', 'midpoints.json'), load('..', 'src', 'data', 'replay.json')

out = {}
for n in range(1, 38):
    legs = replay[str(n)]['legs']
    rows, prev = [], 0
    for e in eps[str(n)]['episodes']:
        assert e['ep'] == len(rows) + 1 and e['legsDoneAfter'] >= prev, (n, e)
        row = {'t': e['title'], 'done': e['legsDoneAfter']}
        if e['midLeg']:
            leg = e['legsDoneAfter'] + 1                       # the leg still running when the episode ends
            m = mids[str(n)][str(leg)]
            assert m['afterEp'] == e['ep'], (n, e)
            order = m['order']
            if order is not None:
                # Everyone at the break goes on to check in at the end of the leg.
                assert sorted(order) == sorted(legs[leg - 1]['order']), (n, leg)
            row['mid'] = order
        rows.append(row); prev = e['legsDoneAfter']
    assert rows[-1]['done'] == len(legs) and 'mid' not in rows[-1], n
    out[str(n)] = rows
json.dump(out, open(os.path.join(HERE, '..', 'src', 'data', 'episodes.json'), 'w'), indent=1, ensure_ascii=False)
print(sum(len(v) for v in out.values()), 'episodes;', sum('mid' in r for v in out.values() for r in v), 'end mid-leg')
