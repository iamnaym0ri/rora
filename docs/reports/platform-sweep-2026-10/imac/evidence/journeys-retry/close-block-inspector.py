import json
from phone import *
# CLEANUP ONLY. Not touch or successful native dismissal evidence.
v=read("const d=document.querySelector('[role=dialog]');return {at:new Date().toISOString(),path:location.pathname,top:d?.getBoundingClientRect().top,text:d?.textContent?.includes('Block or restrict'),inert:document.querySelectorAll('[inert]').length};")
assert v['path']=='/profile/mr.jj' and v['top']>896 and v['text']
run(I,'screenshot',str(A/'private/block-before-cleanup.png'))
r=read("const d=document.querySelector('[role=dialog]');d.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));return {method:'Inspector Escape event for transient own-overlay cleanup ONLY; not native input'};")
import time;time.sleep(.4)
r.update(read("return {at:new Date().toISOString(),path:location.pathname,dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length};"));assert r['dialogs']==0 and r['inert']==0
(E/'block-cleanup.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
tap(label('Feed'));tap(label('Verse Hub'))
print(json.dumps(inspect()))
