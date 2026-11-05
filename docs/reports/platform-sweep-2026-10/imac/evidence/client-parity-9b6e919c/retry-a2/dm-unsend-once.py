from phone import *
assert json.loads((E/'dm-media-read.json').read_text())['moderation']=={'viewerVisibility':'full','admissionState':'released'}
assert read("return document.querySelector('[data-message-id=\"344\"]')?.textContent.includes('[sweep-test] iPhone R2.2 pick-stage');")
tap(selector('[data-message-id="344"] .main-chat-row-name'))
tap(selector('[data-message-id="344"] summary[aria-label="Message actions"]'))
tap("[...document.querySelectorAll('[data-message-id=\"344\"] button')].find(e=>e.textContent.trim()==='Unsend for everyone')")
marker=E/'dm-unsend-attempt.json';assert not marker.exists(),'Never replay uncertain removal'
marker.write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':28,'thread':2,'message':344,'phase':'before_one_native_confirm'},indent=2)+'\n')
tap("document.querySelector('[data-message-id=\"344\"] [aria-label=\"Confirm: Unsend for everyone\"]')")
print('One native Unsend confirmation pressed',flush=True)
for n in range(20):
 d=read("return {at:new Date().toISOString(),rowPresent:!!document.querySelector('[data-message-id=\"344\"]'),composer:document.querySelector('textarea[aria-label=Message]')?.value.length};")
 if not d['rowPresent']:break
 time.sleep(1)
q=read("const r=await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=50',{credentials:'include'});const d=await r.json();return {at:new Date().toISOString(),status:r.status,message344Present:!!d.messages?.some(m=>String(m.id)==='344'),matchingTestMessages:d.messages?.filter(m=>m.body==='[sweep-test] iPhone R2.2 pick-stage 20261101 a2').length};")
(E/'dm-unsent-proof.json').write_text(json.dumps({'ui':d,'server':q},indent=2)+'\n');print(json.dumps({'ui':d,'server':q}),flush=True)
assert not d['rowPresent'] and q['status']==200 and not q['message344Present'] and q['matchingTestMessages']==0
