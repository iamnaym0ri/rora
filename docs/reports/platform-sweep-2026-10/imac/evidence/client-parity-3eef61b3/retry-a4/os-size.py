"""Owner-authorized normal Dynamic Type range only; capture before every drag."""
from phone import *
import sys
mode=sys.argv[1]; assert mode in ['raise','restore']
def walk(x):
 if isinstance(x,dict):
  yield x
  for v in x.values():yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.apple.Preferences'
run(I,'screenshot',str(E/('text-'+mode+'-before.png')))
run(I,'source','--out',str(E/('text-'+mode+'-before.json')))
nodes=list(walk(json.loads((E/('text-'+mode+'-before.json')).read_text())))
s=next(x for x in nodes if x.get('type')=='Slider')
w=next(x for x in nodes if x.get('type')=='Switch' and x.get('label')=='Larger Accessibility Sizes')
assert w['value']=='0'
assert s['value']==('50%' if mode=='raise' else '100%')
r=s['rect']; y=r['y']+r['height']/2
start=r['x']+r['width']*(.5 if mode=='raise' else .9)
end=r['x']+r['width']*(.94 if mode=='raise' else .5)
log({'textSizeMode':mode,'before':s,'accessibilitySizes':w['value'],'nativeDrag':run(I,'swipe',str(start),str(y),str(end),str(y),'--ms','500')})
run(I,'screenshot',str(E/('text-'+mode+'-after.png')))
run(I,'source','--out',str(E/('text-'+mode+'-after.json')))
a=next(x for x in walk(json.loads((E/('text-'+mode+'-after.json')).read_text())) if x.get('type')=='Slider')
print(json.dumps({'mode':mode,'before':s['value'],'after':a['value']}))
assert a['value']==('100%' if mode=='raise' else '50%')
log({'textSizeConfirmed':a['value'],'nativeActivateRora':run(I,'activate')})
