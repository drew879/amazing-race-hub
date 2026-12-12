"""Redo the portrait crops of the given team ids (or of every non-pilot team whose crop is narrower than
process.MIN_W although its photo is wider), and fold manifest_overrides.json into manifest.json."""
import json, os, sys
import process as P
HERE = os.path.dirname(os.path.abspath(__file__))
seasons = json.load(open(os.path.join(HERE, 'seasons_raw.json')))
mpath = os.path.join(HERE, 'manifest.json'); man = json.load(open(mpath))
opath = os.path.join(HERE, 'manifest_overrides.json')
if os.path.exists(opath):
    for k, v in json.load(open(opath)).items(): man[k] = {**man.get(k, {}), **v}
    os.remove(opath)
rows = {f's{s}-{P.slug(t[2])}': (s, t) for s, d in seasons.items() for t in d['teams']}
ids = sys.argv[1:]
if not ids:
    for tid, (s, t) in rows.items():
        m = man.get(tid, {})
        if s in ('5', '17') or not m.get('portrait'): continue
        W, H = m['src']; mx = min(W, int(H * P.ASPECT))
        if m['portrait'][0] < min(P.MIN_W, mx) - 3: ids.append(tid)
for tid in ids:
    s, (fname, page, label, status, place, rel) = rows[tid]
    rec = P.process(fname, tid, 4 if s == '8' else 2, heads_only=False, winner=status == 'winner')
    rec['season'] = int(s); rec['file'] = fname; man[tid] = rec
    print(tid, rec.get('src'), rec.get('faces'), rec.get('portrait'), rec.get('focal'), rec.get('faceFrac'), rec.get('error', ''), flush=True)
json.dump(man, open(mpath, 'w'), indent=1); print(len(ids), 'redone')
