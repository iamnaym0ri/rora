from pathlib import Path
import subprocess,json
E=Path(__file__).resolve().parent;A=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-c-review-artifacts');I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def call(*a):return json.loads(subprocess.check_output(a,text=True,timeout=55))
prior=json.loads((E/'preservation-receipt.json').read_text());prior['path']='/profile/<self>';prior['redaction']='Self username removed; all preservation checks passed except final Feed location.';(E/'pre-feed-preservation.json').write_text(json.dumps(prior,indent=2))
call(I,'screenshot',str(A/'private/fresh-feed-target.png'))
t=call(W,'const e=document.querySelector("button[aria-label=Feed]");if(!e)return {missing:true};const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,p=document.elementFromPoint(x,y);return {at:new Date().toISOString(),origin:location.origin,label:e.getAttribute("aria-label"),x,y,ok:e===p||e.contains(p),fixture:!!window.__B6_DEVICE_FIXTURE__};')
assert t.get('ok') and t['label']=='Feed' and t['origin']=='capacitor://app.rorasocial.com' and not t['fixture']
assert call(I,'app-state')['state']==4
r=call(I,'tap',str(t['x']),str(t['y']));(E/'return-feed.json').write_text(json.dumps({'freshTarget':t,'nativeInput':r},indent=2))
