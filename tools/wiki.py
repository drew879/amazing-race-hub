import json, os, sys, time, hashlib, urllib.parse, urllib.request
CACHE=os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache')
API='https://amazingrace.fandom.com/api.php'
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36'
def get(params):
    params=dict(params, format='json')
    url=API+'?'+urllib.parse.urlencode(params)
    os.makedirs(CACHE, exist_ok=True)
    key=os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest()+'.json')
    if os.path.exists(key):
        return json.load(open(key))
    req=urllib.request.Request(url, headers={'User-Agent':UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        d=json.loads(r.read().decode())
    json.dump(d, open(key,'w'))
    time.sleep(0.3)
    return d
def wikitext(page):
    d=get({'action':'parse','page':page,'prop':'wikitext','redirects':1})
    return d.get('parse',{}).get('wikitext',{}).get('*')
def imageinfo(files):
    out={}
    for i in range(0,len(files),40):
        chunk=files[i:i+40]
        d=get({'action':'query','titles':'|'.join('File:'+f for f in chunk),'prop':'imageinfo','iiprop':'url|size|mime'})
        for p in d['query']['pages'].values():
            ii=p.get('imageinfo',[{}])[0]
            out[p['title']]=ii
    return out
if __name__=='__main__':
    print(wikitext(sys.argv[1]))
