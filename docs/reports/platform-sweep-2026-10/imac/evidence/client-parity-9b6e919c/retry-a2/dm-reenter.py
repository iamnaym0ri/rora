from phone import *
assert read("return document.querySelector('textarea[aria-label=Message]')?.value;")==''
run(I,'screenshot',str(A/'private/dm-before-edge-back.png'))
d=read("return {path:location.pathname,w:innerWidth,h:innerHeight,keyboard:visualViewport.height<innerHeight,composer:document.querySelector('textarea[aria-label=Message]')?.getBoundingClientRect().toJSON()};")
# Dismiss the keyboard via its native Done accessory before testing the edge.
if d['keyboard']:log({'dismissKeyboard':run(I,'dismiss-keyboard')})
run(I,'screenshot',str(A/'private/dm-edge-start.png'))
d=read('return {w:innerWidth,h:innerHeight};')
log({'nativeEdgeBack':run(I,'swipe','3',str(d['h']*.5),str(d['w']*.8),str(d['h']*.5),'--ms','400')})
s=read("return {at:new Date().toISOString(),path:location.pathname,conversationBack:!![...document.querySelectorAll('[aria-label=\"Back to conversations\"]')].find(e=>e.getBoundingClientRect().height),composer:!!document.querySelector('textarea[aria-label=Message]')};")
(E/'dm-edge-back.json').write_text(json.dumps(s,indent=2)+'\n');print(json.dumps(s),flush=True)
if s['conversationBack']:tap(label('Back to conversations'))
tap(selector('[data-message-list-id="2"]'))
# Bounded read of the ordinary rendered server image, never another send.
for n in range(30):
 d=read("const e=document.querySelector('[data-message-id=\"344\"]');const a=[...e?.querySelectorAll('img')||[]].find(i=>i.alt==='sweep-test-dm-r22-a2.png');return {at:new Date().toISOString(),exists:!!e,image:!!a,complete:a?.complete,width:a?.naturalWidth,blob:a?.src.startsWith('blob:'),rect:e?.getBoundingClientRect().toJSON(),buttons:[...e?.querySelectorAll('button,summary')||[]].map(b=>({tag:b.tagName,label:b.getAttribute('aria-label'),text:b.textContent.trim().slice(0,60),rect:b.getBoundingClientRect().toJSON()}))};")
 if d.get('complete') and d.get('width')==160 and not d.get('blob'):break
 time.sleep(1)
(E/'dm-reentered.json').write_text(json.dumps(d,indent=2)+'\n');run(I,'screenshot',str(A/'private/dm-reentered.png'));print(json.dumps(d),flush=True)
