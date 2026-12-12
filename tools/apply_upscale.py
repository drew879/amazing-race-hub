"""Swap in AI-upscaled portraits. Each <team id>.png in the given folder is an upscale of that team's
existing 4:5 site portrait (same framing), so the focal point stays as it is; the card image, the square
thumb and (where the team already has them) the headshots are all cut again from the sharper picture."""
import glob, json, os, sys, tempfile
from PIL import Image
import process as P
HERE = os.path.dirname(os.path.abspath(__file__))
mpath = os.path.join(HERE, 'manifest.json'); man = json.load(open(mpath))
src, model = sys.argv[1], sys.argv[2]
for path in sorted(glob.glob(os.path.join(src, '*.png'))):
    tid = os.path.basename(path)[:-4]; rec = man[tid]
    im = Image.open(path).convert('RGB'); W, H = im.size
    assert abs(W / H - P.ASPECT) < 0.01, (tid, im.size)
    small = im.resize((1080, 1350), Image.LANCZOS)
    with tempfile.NamedTemporaryFile(suffix='.png') as tmp:
        small.save(tmp.name); fs, _ = P.faces(tmp.name, 2)
    assert len(fs) == rec['faces'], (tid, len(fs))
    kx, ky = W / 1080, H / 1350
    fs = [(x * kx, y * ky, w * kx, h * ky) for x, y, w, h in fs]
    F = sum(f[3] for f in fs) / len(fs)
    cx = sum(f[0] + f[2] / 2 for f in fs) / len(fs); cy = sum(f[1] + f[3] / 2 for f in fs) / len(fs)
    left = min(f[0] for f in fs); right = max(f[0] + f[2] for f in fs)
    top = min(f[1] for f in fs); bottom = max(f[1] + f[3] for f in fs)
    drift = (round(cx / W - rec['focal'][0], 3), round(cy / H - rec['focal'][1], 3))
    small.save(f'{P.OUT}/p/{tid}.webp', quality=84, method=6)
    side = max((right - left) + 0.9 * F, (bottom - top) + 1.1 * F, 2.3 * F); side = min(side, W, H)
    sx = P.clamp(cx - side / 2, 0, W - side); sy = P.clamp(cy - side * 0.46, 0, H - side)
    im.crop(tuple(int(round(v)) for v in (sx, sy, sx + side, sy + side))).resize((192, 192), Image.LANCZOS).save(f'{P.OUT}/t/{tid}.webp', quality=82, method=6)
    if os.path.exists(f'{P.OUT}/h/{tid}-1.webp'): P.heads(im, fs, tid, rec, W, H)
    rec['portrait'] = [1080, 1350]; rec['upscaled'] = model
    print(tid, im.size, 'faces', len(fs), 'focal drift', drift, flush=True)
json.dump(man, open(mpath, 'w'), indent=1)
