from phone import *
v=read('return {tag:document.activeElement?.tagName,placeholder:document.activeElement?.placeholder,chars:document.activeElement?.value?.length};')
assert v['tag']=='INPUT' and 'owned' in v['placeholder'] and v['chars']==0,v
run(I,'screenshot',str(A/'private/owned-search-before-type.png'));run(I,'type','anShow')
# Wait only for the local input to settle.
for _ in range(10):
 if read('return document.activeElement?.value==="anShow";'):break
 time.sleep(.2)
run(I,'dismiss-keyboard')
tap(label('Open details for anShow'))
v=read('return {at:new Date().toISOString(),path:location.pathname,buttons:[...document.querySelectorAll("button")].filter(e=>e.getBoundingClientRect().height&&!e.closest("[inert]")).map(e=>({label:e.getAttribute("aria-label"),text:e.textContent.trim()}))};')
(E/'showcase-details.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
