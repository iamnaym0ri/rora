# Exclusive hold; fresh screenshot and hit-test before the one safe Feed tap.
from pathlib import Path
import subprocess,json,hashlib,datetime
E=Path(__file__).resolve().parent
P=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/containment-33140-artifacts/private')
I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def run(*args):return json.loads(subprocess.check_output(args,text=True))
run(I,'screenshot',str(P/'feed-target-fresh.png'))
t=run(W,"const e=document.querySelector('button[aria-label=Feed]');if(!e)return {ok:false};const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return {ok:!e.disabled&&(e===h||e.contains(h))&&y>0&&y<innerHeight,label:e.getAttribute('aria-label'),x,y,path:location.pathname};")
assert t['ok'] and t['label']=='Feed' and t['path']=='/profile/iamnaym0ri',t
state=run(I,'app-state');assert state['state']==4
result=run(I,'tap',str(t['x']),str(t['y']))
(E/'final-feed-input.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'target':t,'state':state,'result':result},indent=2))
print(json.dumps(result))
