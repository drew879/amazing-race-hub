"""Run the portrait pipeline for every team of the given seasons (default: all). Keeps what is already done."""
import json, os, sys
from process import process, slug
HERE = os.path.dirname(os.path.abspath(__file__))
seasons = json.load(open(os.path.join(HERE, 'seasons_raw.json')))
mpath = os.path.join(HERE, 'manifest.json')
manifest = json.load(open(mpath))
want = [s for s in sys.argv[1:]] or list(seasons)
for s in want:
    for fname, page, label, status, place, rel in seasons[s]['teams']:
        tid = f's{s}-{slug(label)}'
        if manifest.get(tid, {}).get('portrait') and os.path.exists(os.path.join(HERE, '..', 'public', 'img', 'p', tid + '.webp')): continue
        n = 4 if s == '8' else 2
        try: rec = process(fname, tid, n, heads_only=False, winner=status == 'winner')
        except Exception as e: rec = {'id': tid, 'error': repr(e)}
        rec['season'] = int(s); rec['file'] = fname
        if status == 'winner' and tid in manifest and 'faces' in manifest[tid] and 'faces' not in rec: rec['faces'] = manifest[tid]['faces']
        manifest[tid] = rec
        print(tid, rec.get('src'), rec.get('faces'), rec.get('portrait'), rec.get('focal'), rec.get('faceFrac'), rec.get('error', ''), flush=True)
    json.dump(manifest, open(mpath, 'w'), indent=1)
print('DONE')
