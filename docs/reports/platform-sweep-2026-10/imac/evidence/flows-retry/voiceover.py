"""Owner-authorized VoiceOver check; read fresh state before switching."""
from phone import *
import sys
mode=sys.argv[1];assert mode in ['on','off','inspect']
stage=sys.argv[2] if len(sys.argv)>2 else mode
assert stage.replace('-','').isalnum()
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.apple.Preferences'
run(I,'screenshot',str(E/('voiceover-'+stage+'-before.png')))
run(I,'source','--out',str(E/('voiceover-'+stage+'-before.json')))
def walk(x):
 if isinstance(x,dict):
  yield x
  for v in x.values():yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
s=next(x for x in walk(json.loads((E/('voiceover-'+stage+'-before.json')).read_text())) if x.get('type')=='Switch' and x.get('label')=='VoiceOver')
if mode!='inspect':
 assert s['value']==('0' if mode=='on' else '1')
 r=s['rect'];x=r['x']+r['width']-30;y=r['y']+r['height']/2
 log({'VoiceOverBefore':s,'nativeTap':run(I,'tap',str(x),str(y))})
run(I,'screenshot',str(E/('voiceover-'+stage+'-after.png')))
run(I,'source','--out',str(E/('voiceover-'+stage+'-after.json')))
a=[{k:x.get(k) for k in ['type','label','value','rect']} for x in walk(json.loads((E/('voiceover-'+stage+'-after.json')).read_text())) if x.get('type')=='Switch' and x.get('label')=='VoiceOver']
print(json.dumps({'mode':mode,'before':s['value'],'after':a}))
