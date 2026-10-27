from phone import *
import sys
mode=sys.argv[1]
assert mode in ['raise','restore']
run(I,'screenshot',str(E/('os-'+mode+'-fresh.png')))
tree=run(I,'source','--out',str(E/('os-'+mode+'-fresh.json')))
d=json.loads((E/('os-'+mode+'-fresh.json')).read_text())
def walk(x):
 if isinstance(x,dict):
  yield x
  for v in x.values():
   if isinstance(v,(dict,list)):yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
slider=next(x for x in walk(d) if x.get('type')=='Slider')
switch=next(x for x in walk(d) if x.get('label')=='Larger Accessibility Sizes')
assert switch['value']=='0';assert slider['value']==('50%' if mode=='raise' else '67%'),slider
r=slider['rect'];start=r['x']+r['width']*(.5 if mode=='raise' else .62);end=r['x']+r['width']*(.74 if mode=='raise' else .5);y=r['y']+r['height']/2
log({'OSSizeBefore':slider,'accessibilitySizes':switch['value'],'requestedNormalSteps':2 if mode=='raise' else -1,'nativeSlider':run(I,'swipe',str(start),str(y),str(end),str(y),'--ms','500')})
time.sleep(.4);run(I,'screenshot',str(E/('os-text-'+mode+'.png')));run(I,'source','--out',str(E/('os-text-'+mode+'.json')))
actual=next(x for x in walk(json.loads((E/('os-text-'+mode+'.json')).read_text())) if x.get('type')=='Slider');print(json.dumps({'mode':mode,'value':actual['value']}),flush=True)
assert actual['value']==('83%' if mode=='raise' else '50%')
log({'OSSizeAfter':actual,'nativeActivateRora':run(I,'activate')})
