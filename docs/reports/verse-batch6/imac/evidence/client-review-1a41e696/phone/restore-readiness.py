from phone import *
assert read('return location.origin;')=='capacitor://b6-reader-fixture.local'
run(I,'screenshot',str(A/'private'/'before-ordinary-restore.png'))
assert run(I,'app-state')['state']==4
v=read("return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,fixture:!!window.__B6_DEVICE_FIXTURE__,outer:scrollY,active:document.activeElement.tagName,cover:innerHeight-visualViewport.height,scale:getComputedStyle(document.documentElement).webkitTextSizeAdjust,requests:window.__B6_DEVICE_FIXTURE__.requests.length,blocked:window.__B6_DEVICE_FIXTURE__.blocked};")
(E/'restore-readiness.json').write_text(json.dumps(v,indent=2));assert v['cover']==0 and v['outer']==0 and v['scale'] in ['auto','100%'];print(json.dumps(v))
