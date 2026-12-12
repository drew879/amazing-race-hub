"""Rasterize Natural Earth land (world-atlas, 50m) into a small 1-bit mask the globe samples for its dots.

Run from the project root after `npm install`:  python3 tools/build_land.py
"""
import json, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
W, H = 1024, 512
SS = 4  # supersample, then threshold, so coasts are not jagged

geo = json.loads(subprocess.check_output(['node', '-e', '''
const t = require("topojson-client");
const w = require("world-atlas/land-50m.json");
process.stdout.write(JSON.stringify(t.feature(w, w.objects.land)));
'''], cwd=ROOT))

img = Image.new('L', (W * SS, H * SS), 0)
d = ImageDraw.Draw(img)
xy = lambda p: ((p[0] + 180) / 360 * W * SS, (90 - p[1]) / 180 * H * SS)
feats = geo['features'] if geo['type'] == 'FeatureCollection' else [geo]
polys = []
for f in feats:
    g = f['geometry']
    polys += [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
def draw(ring, fill):
    # Rings that cross the antimeridian are unwrapped, then drawn once per side.
    pts, shift = [], 0
    for i, (lon, lat) in enumerate(ring):
        if i and lon + shift - pts[-1][0] > 180: shift -= 360
        elif i and lon + shift - pts[-1][0] < -180: shift += 360
        pts.append((lon + shift, lat))
    lo, hi = min(p[0] for p in pts), max(p[0] for p in pts)
    for off in ([0] if lo >= -180 and hi <= 180 else [-360, 0, 360]):
        d.polygon([xy((x + off, y)) for x, y in pts], fill=fill)

for rings in polys:
    draw(rings[0], 255)
for rings in polys:
    for hole in rings[1:]:
        draw(hole, 0)
mask = img.resize((W, H), Image.LANCZOS).point(lambda v: 255 if v >= 128 else 0).convert('1')
out = ROOT / 'src' / 'replay' / 'land.png'
mask.save(out, optimize=True)
land = mask.histogram()[-1] / (W * H)
print(f'{out.name}: {out.stat().st_size} bytes, {land:.1%} of pixels are land')
