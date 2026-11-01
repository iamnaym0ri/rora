from phone import *
tap(label('Messages'))
tap(selector('[data-message-list-id="2"]'))
v=read("""const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=50',{credentials:'include',cache:'no-store'});const d=await r.json(),m=(d.messages||[]).find(x=>String(x.id)==='337');return {at:new Date().toISOString(),status:r.status,threadId:d.thread?.id,counterpartId:d.thread?.counterpart?.id,target:m?{id:m.id,senderId:m.senderId,tagged:m.body?.startsWith('[sweep-test]'),exact:m.body==='[sweep-test] iPhone portal report target 20261029. Account 30 may report spam or other; retain until portal pass.'}:null,domTarget:!!document.querySelector('[data-message-id="337"]')};""")
(E/'unsend-before.json').write_text(json.dumps(v,indent=2)+'\n');assert v['status']==200 and v['counterpartId']==30 and v['target']['senderId']==28 and v['target']['exact'],v
assert v['domTarget'];tap(selector('[data-message-id="337"] summary[aria-label="Message actions"]'))
print(json.dumps(read("""return {at:new Date().toISOString(),buttons:[...document.querySelectorAll('[data-message-id="337"] button')].map(e=>({text:e.textContent.trim(),label:e.getAttribute('aria-label')}))};""")))
