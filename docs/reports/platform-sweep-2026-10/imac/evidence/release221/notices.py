from phone import *
d=read("return {at:new Date().toISOString(),path:location.pathname,sections:[...document.querySelectorAll('section[id]')].filter(e=>e.id.includes('interim')).map(e=>({id:e.id,text:e.innerText,rect:e.getBoundingClientRect().toJSON()}))};")
(E/'current-policy-notices.json').write_text(json.dumps(d,indent=2)+'\n')
for row in d['sections']:
 tap(selector('#'+row['id']),False)
 shot('current-'+row['id'])
tap(selector('a[href="/legal/upcoming"]'))
d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,text:document.querySelector('main')?.innerText||document.body.innerText,links:[...document.querySelectorAll('a')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.textContent.trim(),href:e.getAttribute('href')}))};")
(E/'upcoming-summary.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d))
