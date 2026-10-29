from phone import *
assert not (E/'unsend-attempt.json').exists(),'Never replay an uncertain unsend; inspect outcome first'
assert read('return document.querySelector(\'[data-message-id="337"] .main-chat-text\')?.textContent.startsWith("[sweep-test]");')
(E/'unsend-attempt.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':28,'messageId':337,'threadId':2,'method':'one native Confirm: Unsend for everyone tap','attempt':1},indent=2)+'\n')
tap(selector('[data-message-id="337"] button[aria-label="Confirm: Unsend for everyone"]'))
for _ in range(16):
 if read('return !document.querySelector(\'[data-message-id="337"]\');'):break
 time.sleep(.5)
assert read('return !document.querySelector(\'[data-message-id="337"]\');'),'Uncertain; do not resend'
tap(label('Back to conversations'));tap(selector('[data-message-list-id="2"]'))
v=read("""const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=50',{credentials:'include',cache:'no-store'});const d=await r.json();return {at:new Date().toISOString(),status:r.status,threadId:d.thread?.id,counterpartId:d.thread?.counterpart?.id,count:d.messages?.length,target337Present:(d.messages||[]).some(x=>String(x.id)==='337'),taggedOwnCount:(d.messages||[]).filter(x=>x.senderId===28&&x.body?.startsWith('[sweep-test]')).length,dom337Present:!!document.querySelector('[data-message-id="337"]'),composerChars:document.querySelector('textarea[aria-label="Message"]')?.value.length};""")
assert v['status']==200 and str(v['threadId'])=='2' and v['counterpartId']==30 and not v['target337Present'] and not v['dom337Present'] and v['taggedOwnCount']==0,v
(E/'unsend-reopened.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
tap(label('Back to conversations'));tap(label('Feed'))
