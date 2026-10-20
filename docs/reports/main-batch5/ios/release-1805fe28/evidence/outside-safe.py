import sys,json,subprocess
from pathlib import Path
layer,card,stem=sys.argv[1:];p=Path('.b5-builds/release-1805fe28-evidence');I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def run(a):return json.loads(subprocess.check_output(a,text=True))
assert layer in ['.main-feed-post-overlay-backdrop','.main-mobile-sheet-layer','.main-shared-verse-overlay','.main-verses-mobile-detail-overlay']
assert run([I,'app-state'])['state']==4
run([I,'screenshot',str(p/(stem+'-before.png'))]);run([I,'source','--out',str(p/(stem+'-tree.json'))])
js='''const l=document.querySelector(LAYER),c=document.querySelector(CARD);if(!l||!c)throw Error('missing layer/card');const a=l.getBoundingClientRect(),b=c.getBoundingClientRect();const y=Math.max(150,Math.min(innerHeight-20,b.y+b.height/2));const candidates=[[a.left+(b.left-a.left)/2,y],[b.right+(a.right-b.right)/2,y],[innerWidth/2,(Math.max(145,a.top)+b.top)/2]];const target=candidates.find(([x,y])=>x>0&&y>145&&x<innerWidth&&y<innerHeight-12&&!((x>=b.left&&x<=b.right)&&(y>=b.top&&y<=b.bottom))&&document.elementFromPoint(x,y)===l);if(!target)throw Error('no verified outside point');return {at:new Date().toISOString(),path:location.pathname,x:target[0],y:target[1],layer:l.className,card:c.className,layerRect:a.toJSON(),cardRect:b.toJSON()};'''.replace('LAYER',json.dumps(layer)).replace('CARD',json.dumps(card))
t=run([W,js]);(p/(stem+'-target.json')).write_text(json.dumps(t,indent=2)+'\n');r=run([I,'tap',str(t['x']),str(t['y'])]);(p/(stem+'-touch.json')).write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(t))
