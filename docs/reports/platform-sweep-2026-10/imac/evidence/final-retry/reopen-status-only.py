from phone import *
tap(label('Messages'));tap(selector('[data-message-list-id="2"]'))
v=read("""const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=50',{credentials:'include',cache:'no-store'});const d=await r.json();const m=(d.messages||[]).find(x=>String(x.id)==='337');return {at:new Date().toISOString(),status:r.status,threadId:d.thread?.id,counterpartId:d.thread?.counterpart?.id,target337Present:!!m,senderId:m?.senderId,exactTestText:m?.body==='[sweep-test] iPhone portal report target 20261029. Account 30 may report spam or other; retain until portal pass.',dom337Present:!!document.querySelector('[data-message-id="337"]')};""")
(E/'unsend-reopened-status.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
tap(label('Back to conversations'));tap(label('Feed'))
