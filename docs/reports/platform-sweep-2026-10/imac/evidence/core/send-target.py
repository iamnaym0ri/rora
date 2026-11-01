from phone import *
assert not (E/'send-attempt.json').exists(), 'Never replay; inspect server outcome'
v=read("const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=50',{credentials:'include',cache:'no-store'});const d=await r.json();return {status:r.status,thread:d.thread,tagged:(d.messages||[]).filter(x=>/^\\[sweep-test\\]/.test(x.body)).map(x=>({id:x.id,senderId:x.senderId,body:x.body}))};")
# Restrict recorded thread projection to IDs; no message history.
t=v['thread'];projection={k:t.get(k) for k in ['id','kind']};projection['counterpartId']=(t.get('counterpart') or {}).get('id')
assert v['status']==200 and str(t.get('id'))=='2' and projection['counterpartId']==30,projection
(E/'thread-before-send.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'thread':projection,'tagged':v['tagged']},indent=2)+'\n')
assert read('return document.querySelector("textarea[aria-label=Message]")?.value.length===0 && !document.querySelector(".main-chat-replybar") && !document.querySelector(".main-chat-compose-gif") && document.querySelectorAll(".main-attachment-picker-item").length===0;')
tap(selector('textarea[aria-label="Message"]'))
assert read('return document.activeElement?.getAttribute("aria-label")==="Message"&&document.activeElement.value.length===0;')
run(I,'screenshot',str(A/'private/message-pre-type.png'))
msg='[sweep-test] iPhone portal report target 20261029. Account 30 may report spam or other; retain until portal pass.'
run(I,'type',msg)
v=read('return {matches:document.querySelector("textarea[aria-label=Message]")?.value==='+json.dumps(msg)+',sendDisabled:document.querySelector("button[aria-label=\\"Send message\\"]")?.disabled,focus:document.activeElement?.tagName};')
assert v['matches'] and not v['sendDisabled'],v
(E/'send-attempt.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':28,'counterparty':30,'threadId':2,'text':msg,'attempts':1,'method':'one native Send tap'},indent=2)+'\n')
tap(label('Send message'))
for _ in range(20):
 v=read('return {at:new Date().toISOString(),composerChars:document.querySelector("textarea[aria-label=Message]")?.value.length,pending:document.querySelectorAll(".main-chat-row.is-pending").length,failed:document.querySelectorAll(".main-chat-row.is-failed").length};')
 if not v.get('composerChars') and not v.get('pending'):break
 time.sleep(.5)
(E/'send-ui-outcome.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
v=read("const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=50',{credentials:'include',cache:'no-store'});const d=await r.json();return {at:new Date().toISOString(),status:r.status,count:d.messages?.length,tagged:(d.messages||[]).filter(x=>/^\\[sweep-test\\]/.test(x.body)).map(x=>({id:x.id,senderId:x.senderId,body:x.body,createdAt:x.createdAt,attachmentCount:x.attachments?.length}))};")
(E/'send-persisted.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
run(I,'dismiss-keyboard')
