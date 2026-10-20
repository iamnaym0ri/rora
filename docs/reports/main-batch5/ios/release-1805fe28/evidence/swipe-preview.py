import sys,json,subprocess
from pathlib import Path
mode=sys.argv[1];assert mode in ['edge','nonedge'];p=Path('.b5-builds/release-1805fe28-evidence');I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def run(a):return json.loads(subprocess.check_output(a,text=True))
assert run([I,'app-state'])['state']==4
run([I,'screenshot',str(p/('preview-'+mode+'-before.png'))]);run([I,'source','--out',str(p/('preview-'+mode+'-tree.json'))])
t=run([W,"return {path:location.pathname,width:innerWidth,height:innerHeight,dialogs:document.querySelectorAll('[role=dialog]').length,scale:visualViewport?.scale};"]);assert t['path'].endswith('/preview') and t['dialogs']==0,t
x=6 if mode=='edge' else round(t['width']/3);y=round(t['height']/2);end=round(t['width']*.75)
(p/('preview-'+mode+'-target.json')).write_text(json.dumps(t,indent=2)+'\n')
capture=subprocess.Popen([I,'record',str(p/('preview-'+mode+'-frames')),'--seconds','4'],stdout=open(p/('preview-'+mode+'-record.json'),'w'))
r=run([I,'swipe',str(x),str(y),str(end),str(y),'--ms','700']);assert capture.wait()==0
(p/('preview-'+mode+'-touch.json')).write_text(json.dumps(r,indent=2)+'\n')
a=run([W,"return {path:location.pathname,dialogs:document.querySelectorAll('[role=dialog]').length,scale:visualViewport?.scale,scrollY,offset:visualViewport?.offsetTop};"])
(p/('preview-'+mode+'-after.json')).write_text(json.dumps(a,indent=2)+'\n');print(json.dumps(a))
