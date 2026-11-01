from phone import *
s=read("return {at:new Date().toISOString(),path:location.pathname,conversationBackVisible:!![...document.querySelectorAll('[aria-label=\"Back to conversations\"]')].find(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')),thread2Visible:document.querySelector('[data-message-list-id=\"2\"]')?.getBoundingClientRect().toJSON()};")
(E/'dm-edge-back-settled.json').write_text(json.dumps(s,indent=2)+'\n');assert not s['conversationBackVisible']
tap(selector('[data-message-list-id="2"]'))
# Bounded read of the ordinary rendered server image, never another send.
for n in range(30):
 d=read("const e=document.querySelector('[data-message-id=\"344\"]');const a=[...e?.querySelectorAll('img')||[]].find(i=>i.alt==='sweep-test-dm-r22-a2.png');return {at:new Date().toISOString(),exists:!!e,image:!!a,complete:a?.complete,width:a?.naturalWidth,blob:a?.src.startsWith('blob:'),rect:e?.getBoundingClientRect().toJSON(),buttons:[...e?.querySelectorAll('button,summary')||[]].map(b=>({tag:b.tagName,label:b.getAttribute('aria-label'),text:b.textContent.trim().slice(0,60),rect:b.getBoundingClientRect().toJSON()}))};")
 if d.get('complete') and d.get('width')==160 and not d.get('blob'):break
 time.sleep(1)
(E/'dm-reentered.json').write_text(json.dumps(d,indent=2)+'\n');run(I,'screenshot',str(A/'private/dm-reentered.png'));print(json.dumps(d),flush=True)
