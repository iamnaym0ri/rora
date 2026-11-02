from phone import *
import sys
mode=sys.argv[1]
if mode=='settings':
 target="[...document.querySelectorAll('p')].find(e=>e.textContent.includes('Verse one-to-one direct messages'))"
 tap(target,False)
 d=read("const e="+target+";return {at:new Date().toISOString(),path:location.pathname,outer:scrollY,copy:e?.textContent,rect:e?.getBoundingClientRect().toJSON(),viewport:{w:innerWidth,h:innerHeight,vh:visualViewport.height},buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')).map(e=>({label:e.getAttribute('aria-label'),text:e.textContent.trim()}))};")
 assert 'minor mode limits them to friends unless a linked parent allows more' in d['copy']
 name='settings-copy'
elif mode=='upcoming':
 d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,outer:scrollY,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,headings:[...document.querySelectorAll('h1,h2,h3')].map(e=>({text:e.textContent,id:e.id})),notInEffect:document.body.innerText.includes('Not in effect'),interim:[...document.querySelectorAll('[id$=interim]')].map(e=>({id:e.id,text:e.textContent,rect:e.getBoundingClientRect().toJSON()}))};")
 assert d['path'].startswith('/legal/upcoming') and d['notInEffect']
 name='upcoming-notices'
elif mode=='upcoming-visible':
 tap(selector('#backups-interim'),False)
 d=read("const e=document.querySelector('#backups-interim');return {at:new Date().toISOString(),path:location.pathname,outer:scrollY,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,text:e.textContent,rect:e.getBoundingClientRect().toJSON()};")
 name='upcoming-backups-visible'
else:raise Exception('Unknown read-only capture')
(E/(name+'.json')).write_text(json.dumps(d,indent=2)+'\n')
shot(name);print(json.dumps(d))
