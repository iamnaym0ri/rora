from phone import *
# One passive, once-only observation of the native event. No DOM/app-state change,
# prevention, synthetic event, focus, request or value write. The sample is removed.
run(I,'screenshot',str(A/'private/filter-coordinate-before.png'))
v=read("const e=document.querySelector('[data-role=resource-filter-open]'),r=e.getBoundingClientRect();const x=r.x+r.width/2+21.5,y=r.y+r.height/2;window.__roraReviewTouch=null;document.addEventListener('touchstart',e=>{const t=e.touches[0];window.__roraReviewTouch={x:t.clientX,y:t.clientY,target:e.target.getAttribute('data-role'),tag:e.target.tagName};},{once:true,passive:true,capture:true});return {x,y,rect:r.toJSON(),hit:document.elementFromPoint(x,y)?.getAttribute('data-role'),keyboard:innerHeight-visualViewport.height};")
assert v['keyboard']==0 and run(I,'app-state')['state']==4
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.rorasocial.app'
native=run(I,'tap',str(v['x']),str(v['y']));time.sleep(.6)
after=read("const sample=window.__roraReviewTouch;delete window.__roraReviewTouch;return {sample,expanded:document.querySelector('[data-role=resource-filter-open]').getAttribute('aria-expanded'),focus:document.activeElement?.getAttribute('data-role'),keyboard:innerHeight-visualViewport.height,outer:scrollY};")
run(I,'screenshot',str(A/'private/filter-coordinate-after.png'))
result={'method':'Native WDA tap plus one passive native touchstart observation; no event synthesis or app mutation','before':v,'native':native,'after':after};(E/'filter-coordinate.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
