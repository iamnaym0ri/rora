from phone import *
import phone
run(I,'activate');time.sleep(.6);reset_bridge()
run(I,'screenshot',str(A/'private'/'ordinary-start.png'))
assert run(I,'app-state')['state']==4
v=read("return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,fixture:!!(window.__B6_DEVICE_FIXTURE__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__),tabs:[...document.querySelectorAll('button,[role=tab],a')].filter(e=>e.getAttribute('aria-label')==='Feed'||e.textContent.trim()==='Feed').map(e=>({tag:e.tagName,label:e.getAttribute('aria-label'),text:e.textContent,rect:e.getBoundingClientRect().toJSON()}))};")
assert v['origin']=='capacitor://app.rorasocial.com' and not v['fixture'],v
(E/'ordinary-start.json').write_text(json.dumps(v,indent=2)+'\n')
if v['path']!='/main/feed':
 phone.ALLOW_LIVE=True;tap("[...document.querySelectorAll('button,[role=tab],a')].find(e=>(e.getAttribute('aria-label')==='Feed'||e.textContent.trim()==='Feed')&&e.getBoundingClientRect().width)");time.sleep(.4)
run(I,'screenshot',str(A/'private'/'ordinary-feed.png'))
print(json.dumps(read("return {origin:location.origin,path:location.pathname,fixture:!!(window.__B6_DEVICE_FIXTURE__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__),keyboard:visualViewport.height<innerHeight,dialogs:document.querySelectorAll('[role=dialog]').length};")))
