from phone import *
assert read('return location.pathname==="/main/anshow/preview"&&[...document.querySelectorAll("button")].some(e=>e.textContent.trim()==="Enter");')
tap(text('Enter'))
for _ in range(10):
 v=read('return {path:location.pathname,loading:document.body.textContent.includes("Loading"),controls:[...document.querySelectorAll("button")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&r.bottom>44&&r.top<innerHeight&&!e.closest("[inert]")}).map(e=>({label:e.getAttribute("aria-label"),text:e.textContent.trim()}))};')
 if any('Command' in (x.get('label') or '') or 'Command' in x['text'] for x in v['controls']):break
 time.sleep(.5)
(E/'showcase-enter.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
