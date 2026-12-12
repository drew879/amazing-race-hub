"""Portrait pipeline: download originals, find faces, cut consistent crops.
Outputs into the app's public/img folder plus a manifest with focal points."""
import json, os, re, sys, urllib.request
import cv2, dlib, numpy as np
from PIL import Image
from wiki import imageinfo, UA

RAW=os.path.join(os.path.dirname(os.path.abspath(__file__)), '.raw')
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'img')
det=dlib.get_frontal_face_detector()
FACE_FRAC=0.125   # face box height as share of crop height
FACE_Y=0.33       # where the faces sit vertically in the crop
ASPECT=4/5
MIN_W=440        # small source photos: never cut a crop narrower than this when the photo allows it

def slug(name):
    return re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')

def fetch(fname):
    dst=os.path.join(RAW, fname.replace(' ','_'))
    if not os.path.exists(dst):
        ii=imageinfo([fname])
        url=list(ii.values())[0]['url']
        req=urllib.request.Request(url, headers={'User-Agent':UA})
        open(dst,'wb').write(urllib.request.urlopen(req,timeout=60).read())
    return dst

# Photos where the detector misses someone: face boxes set by hand (x, y, width, height), left to right.
MANUAL={'S14_SteveLinda.jpg':[(174,68,82,81),(190,170,96,96)],
        'S29_LizMichael.jpg':[(262,66,161,162),(457,321,136,136)]}

def faces(path, n):
    if os.path.basename(path) in MANUAL:
        im=cv2.imread(path, cv2.IMREAD_COLOR); return MANUAL[os.path.basename(path)], (im.shape[1], im.shape[0])
    img=cv2.imread(path, cv2.IMREAD_COLOR)
    rgb=cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    h,w=rgb.shape[:2]
    up=1 if w>1000 else 2
    rects,scores,_=det.run(rgb, up, -0.2)
    cand=[(s,r.left(),r.top(),r.width(),r.height()) for r,s in zip(rects,scores)]
    if not cand: return [], (w,h)
    # drop boxes far from the typical size, then keep the n most confident
    med=np.median([c[4] for c in sorted(cand,reverse=True)[:n]])
    cand=[c for c in cand if 0.55*med<=c[4]<=1.7*med]
    cand=sorted(cand,reverse=True)[:n]
    cand=sorted(cand,key=lambda c:c[1])   # left to right
    return [(x,y,ww,hh) for s,x,y,ww,hh in cand], (w,h)

def clamp(v,lo,hi): return max(lo,min(hi,v))

def process(fname, team_id, n=2, heads_only=False, winner=True):
    path=fetch(fname)
    fs,(W,H)=faces(path,n)
    im=Image.open(path).convert('RGB')
    rec={'id':team_id,'src':[W,H],'faces':len(fs)}
    if len(fs)<1:
        rec['error']='no faces'; return rec
    F=float(np.mean([f[3] for f in fs]))
    cx=float(np.mean([f[0]+f[2]/2 for f in fs])); cy=float(np.mean([f[1]+f[3]/2 for f in fs]))
    left=min(f[0] for f in fs); right=max(f[0]+f[2] for f in fs); top=min(f[1] for f in fs)
    ch=F/FACE_FRAC; cw=ch*ASPECT
    need_w=(right-left)+1.6*F          # keep every face inside with air on both sides
    if cw<need_w: cw=need_w; ch=cw/ASPECT
    if cw<MIN_W: cw=MIN_W; ch=cw/ASPECT
    if n==4: cw=W; ch=cw/ASPECT        # family photos: the full width, so nobody at the edge is cut
    if cw>W: cw=W; ch=cw/ASPECT
    if ch>H: ch=H; cw=ch*ASPECT
    x0=clamp(cx-cw/2,0,W-cw)
    y0=cy-ch*FACE_Y
    y0=min(y0, top-(0.9 if n==4 else 0.75)*F)   # room for hair
    y0=clamp(y0,0,H-ch)
    box=tuple(int(round(v)) for v in (x0,y0,x0+cw,y0+ch))
    if heads_only:
        return heads(im, fs, team_id, rec, W, H)
    crop=im.crop(box)
    tw=min(1080,crop.width); th=round(tw/ASPECT)
    os.makedirs(f'{OUT}/p',exist_ok=True); os.makedirs(f'{OUT}/t',exist_ok=True); os.makedirs(f'{OUT}/h',exist_ok=True)
    crop.resize((tw,th),Image.LANCZOS).save(f'{OUT}/p/{team_id}.webp',quality=84,method=6)
    rec['portrait']=[tw,th]
    rec['focal']=[round((cx-x0)/cw,3), round((cy-y0)/ch,3)]
    rec['faceFrac']=round(F/ch,3)
    # square team thumb around all faces
    bottom=max(f[1]+f[3] for f in fs)
    side=max((right-left)+0.9*F, (bottom-top)+1.1*F, 2.3*F); side=min(side,W,H)   # also tall enough when one head sits well above the other
    sx=clamp(cx-side/2,0,W-side); sy=clamp(cy-side*0.46,0,H-side)
    im.crop(tuple(int(round(v)) for v in (sx,sy,sx+side,sy+side))).resize((192,192),Image.LANCZOS).save(f'{OUT}/t/{team_id}.webp',quality=82,method=6)
    return heads(im, fs, team_id, rec, W, H) if winner else rec

def heads(im, fs, team_id, rec, W, H):
    # individual headshots, left to right
    os.makedirs(f'{OUT}/h',exist_ok=True)
    for i,(x,y,ww,hh) in enumerate(fs):
        s=hh*1.9; hx=clamp(x+ww/2-s/2,0,W-s); hy=clamp(y+hh/2-s*0.52,0,H-s)
        im.crop(tuple(int(round(v)) for v in (hx,hy,hx+s,hy+s))).resize((160,160),Image.LANCZOS).save(f'{OUT}/h/{team_id}-{i+1}.webp',quality=82,method=6)
    return rec

if __name__=='__main__':
    seasons=json.load(open('seasons_raw.json'))
    pilot={'17','5'}
    manifest={}
    for s,info in seasons.items():
        for fname,page,label,status,place,rel in info['teams']:
            if s in pilot or status=='winner':
                tid=f's{s}-{slug(label)}'
                n=4 if s=='8' else 2
                try: rec=process(fname,tid,n,heads_only=s not in pilot, winner=status=='winner')
                except Exception as e: rec={'id':tid,'error':repr(e)}
                rec['season']=int(s); rec['file']=fname
                manifest[tid]=rec
                print(tid, rec.get('src'), rec.get('faces'), rec.get('portrait'), rec.get('focal'), rec.get('faceFrac'), rec.get('error',''))
    json.dump(manifest, open('manifest.json','w'), indent=1)
