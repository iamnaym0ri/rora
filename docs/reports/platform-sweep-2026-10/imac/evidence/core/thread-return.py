from phone import *
# Native Back; inspect only our own conversation and badge aggregate.
tap(label('Back to conversations'))
v=read("const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads',{credentials:'include',cache:'no-store'});const d=await r.json();const rows=d.threads||[];const t=rows.find(x=>String(x.id)==='2');return {at:new Date().toISOString(),status:r.status,path:location.pathname,thread2:t?{id:t.id,counterpartId:t.counterpart?.id,unreadCount:t.unreadCount,lastMessageId:t.lastMessage?.id}:null,messageNav:[...document.querySelectorAll('button')].map(e=>e.getAttribute('aria-label')).filter(x=>x&&/^Messages/.test(x)),ownerRowPresent:!!document.querySelector('[data-message-list-id=\"2\"]')};")
(E/'thread-return.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
