from phone import *
marker=E/'dm-send-attempt.json';assert not marker.exists(),'Never repeat uncertain send'
assert read('return location.pathname;')=='/main/messages'
stage=json.loads((E/'dm-stage-result.json').read_text());assert stage['slots'][0]['stored']
d=read("const e=document.querySelector('textarea[aria-label=Message]');const s=JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.find(r=>r.key==='draft-media:message:main:2');return {at:new Date().toISOString(),text:e.value,id:s?.value?.id,selected:[...document.querySelectorAll('.main-thread-row.is-selected')].map(e=>e.dataset.messageListId),fileCount:document.querySelector('input.main-chat-attach-input')?.files.length};")
assert d['text'].startswith('[sweep-test] iPhone R2.2 pick-stage') and d['id']==stage['id'] and d['selected']==['2']
marker.write_text(json.dumps({'hostBeforeTap':datetime.datetime.now(datetime.timezone.utc).isoformat(),**d},indent=2)+'\n')
tap(label('Send message'));print('One native Send pressed',flush=True)
for n in range(90):
 d=read("const e=[...document.querySelectorAll('.main-chat-row')].find(e=>e.textContent.includes('[sweep-test] iPhone R2.2 pick-stage'));return {at:new Date().toISOString(),id:e?.closest('[data-message-id]')?.dataset.messageId,className:e?.className,text:e?.textContent?.slice(0,250),imageCount:e?.querySelectorAll('img').length,loaded:[...e?.querySelectorAll('img')||[]].map(i=>({alt:i.alt,complete:i.complete,w:i.naturalWidth,blob:i.src.startsWith('blob:')})),composerLength:document.querySelector('textarea[aria-label=Message]')?.value.length};")
 if d.get('id') or (d.get('className') and 'failed' in d['className']):break
 time.sleep(1)
(E/'dm-sent-ui.json').write_text(json.dumps(d,indent=2)+'\n');run(I,'screenshot',str(A/'private/dm-sent.png'));print(json.dumps(d),flush=True)
assert d.get('id'),'Send not confirmed: no resend'
q=read("const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=50',{credentials:'include'});const data=await r.json();const m=data.messages?.find(m=>String(m.id)==="+json.dumps(d['id'])+");return {at:new Date().toISOString(),status:r.status,present:!!m,keys:m?Object.keys(m):[],id:m?.id,senderId:m?.senderId,meta:m?.meta,media:m?.media,bodyMatches:m?.body?.startsWith('[sweep-test] iPhone R2.2 pick-stage')};")
# Only IDs/states are persisted; URLs and other message fields never leave Inspector.
# q currently needs sanitizing before any output/file operation.
def safe(x):
 if isinstance(x,list):return [safe(v) for v in x]
 if isinstance(x,dict):return {k:safe(v) for k,v in x.items() if k in ['at','status','present','keys','id','senderId','meta','media','bodyMatches','type','state','publicationState','publicationStatus','moderationStatus','safetyStatus','attachments','mediaId','mediaEntryId','objectId','visibility','admissionId','uploadId','clientOpId','sourceId','provider','reasonCode']}
 return x
q=safe(q);(E/'dm-server-projection.json').write_text(json.dumps(q,indent=2)+'\n');print(json.dumps(q),flush=True)
