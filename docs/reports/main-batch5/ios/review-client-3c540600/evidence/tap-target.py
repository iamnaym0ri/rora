import sys,json,subprocess
selector,out=sys.argv[1:]
js='const e=document.querySelector('+json.dumps(selector)+');if(!e)throw Error("target missing");const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;if(x<0||y<0||x>innerWidth||y>innerHeight)throw Error("target offscreen");return {x,y,tag:e.tagName,label:e.getAttribute("aria-label"),text:e.innerText?.slice(0,80),hit:e.contains(document.elementFromPoint(x,y))};'
r=json.loads(subprocess.check_output(['/Users/josh/.cache/rora-ios-tooling/wi',js],text=True));assert r['hit'],r
res=json.loads(subprocess.check_output(['/Users/josh/.local/share/rora-ios-device/bin/iphone','tap',str(r['x']),str(r['y'])],text=True))
json.dump({'target':r,'native':res},open(out,'w'),indent=2)
