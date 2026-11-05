# Accessibility setting only; fresh screen/target at each native input.
from phone import *
def walk(x):
 if isinstance(x,dict):
  yield x
  for v in x.values():yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
def tree(name):
 run(I,'screenshot',str(A/'private'/(name+'.png')));p=A/'private'/(name+'.json');run(I,'source','--out',str(p));return list(walk(json.loads(p.read_text())))
run(I,'activate','com.apple.Preferences');nodes=tree('vo-fast-before')
s=next(v for v in nodes if v.get('type')=='Switch' and v.get('label')=='VoiceOver');assert s['value']=='0'
r=s['rect'];log({'VOtoggle':run(I,'tap',str(r['x']+r['width']-30),str(r['y']+r['height']/2))})
nodes=tree('vo-fast-confirm')
buttons=[v for v in nodes if v.get('type')=='Button' and v.get('label')=='Use VoiceOver']
if buttons:
 r=buttons[0]['rect'];x=r['x']+r['width']/2;y=r['y']+r['height']/2
 # XCTest doubleTap is a single native gesture, using the freshly located control.
 run(I,'tap',str(x),str(y));nodes=tree('vo-fast-focus');b=next(v for v in nodes if v.get('type')=='Button' and v.get('label')=='Use VoiceOver');r=b['rect'];x=r['x']+r['width']/2;y=r['y']+r['height']/2
 sid=pathlib.Path('/Users/josh/.local/state/rora-ios-device/session').read_text().strip()
 request=urllib.request.Request('http://127.0.0.1:8100/session/'+sid+'/wda/doubleTap',data=json.dumps({'x':x,'y':y}).encode(),headers={'Content-Type':'application/json'},method='POST')
 out=json.load(urllib.request.urlopen(request,timeout=20));log({'nativeVoiceOverConfirm':out})
nodes=tree('vo-fast-final')
switches=[{k:v.get(k) for k in ['type','label','value']} for v in nodes if v.get('type')=='Switch' and v.get('label')=='VoiceOver'];print(json.dumps(switches));(E/'voiceover-confirmed.json').write_text(json.dumps(switches,indent=2)+'\n')
