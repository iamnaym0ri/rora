import json,subprocess
from pathlib import Path
p=Path('.b5-builds/client-a422d174-evidence');I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def run(args): return json.loads(subprocess.check_output(args,text=True))
assert run([I,'app-state'])['state']==4
run([I,'screenshot',str(p/'outside-before.png')]);run([I,'source','--out',str(p/'outside-tree.json')])
t=run([W,"const e=document.querySelector('.rora-service-layer'),d=document.querySelector('.rora-service-dialog'),r=d.getBoundingClientRect();const x=8,y=r.y+r.height/2;return {path:location.pathname,x,y,hit:document.elementFromPoint(x,y)===e,dialog:r.toJSON(),kind:d.dataset.serviceKind};"])
assert t['hit'] and t['kind']=='uncertain',t
(p/'outside-target.json').write_text(json.dumps(t,indent=2)+'\n')
r=run([I,'tap',str(t['x']),str(t['y'])]);(p/'outside-touch.json').write_text(json.dumps(r,indent=2)+'\n')
