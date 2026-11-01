from phone import *
d=read("const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads',{credentials:'include'});const d=await r.json();const t=d.threads?.find(x=>String(x.id)==='2');return {at:new Date().toISOString(),status:r.status,id:t?.id,kind:t?.kind,counterpart:t?.counterpart?.id,handle:t?.counterpart?.username,selected:[...document.querySelectorAll('.main-thread-row.is-selected')].map(e=>e.dataset.messageListId),path:location.pathname};")
print(json.dumps(d));assert d['status']==200 and str(d['counterpart'])=='30'
(E/'dm-counterparty.json').write_text(json.dumps(d,indent=2)+'\n')
if read("return !!document.querySelector('[data-message-list-id=\"2\"]');"):
 tap(selector('[data-message-list-id="2"]'))
print(json.dumps({'path':read('return location.pathname+location.search;'),'controls':inspect()['buttons'],'textareaLength':read("return document.querySelector('textarea[aria-label=Message]')?.value.length;")}))
