from phone import *
import sys
mode=sys.argv[1];assert mode in ['raise','restore']
run(I,'screenshot',str(E/('retry-os-'+mode+'-before.png')))
run(I,'source','--out',str(E/('retry-os-'+mode+'-before.json')))
def walk(x):
 if isinstance(x,dict):
  yield x
  for v in x.values():
   if isinstance(v,(dict,list)):yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
d=json.loads((E/('retry-os-'+mode+'-before.json')).read_text());slider=next(x for x in walk(d) if x.get('type')=='Slider');sw=next(x for x in walk(d) if x.get('label')=='Larger Accessibility Sizes')
assert sw['value']=='0'
assert slider['value']=='50%' if mode=='raise' else slider['value'] in ['67%','83%']
r=slider['rect'];start=r['x']+r['width']*float(slider['value'].strip('%'))/100;end=r['x']+r['width']*(.66 if mode=='raise' else .5);y=r['y']+r['height']/2
log({'OSSizeBefore':slider,'accessibilitySizes':sw['value'],'nativeSlider':run(I,'swipe',str(start),str(y),str(end),str(y),'--ms','500')})
time.sleep(.3);run(I,'screenshot',str(E/('retry-os-'+mode+'-after.png')));run(I,'source','--out',str(E/('retry-os-'+mode+'-after.json')))
a=next(x for x in walk(json.loads((E/('retry-os-'+mode+'-after.json')).read_text())) if x.get('type')=='Slider')
assert a['value'] in ['67%','83%'] if mode=='raise' else a['value']=='50%'
log({'OSSizeAfter':a,'nativeActivateRora':run(I,'activate')});print(json.dumps({'mode':mode,'before':slider['value'],'after':a['value']}),flush=True)
