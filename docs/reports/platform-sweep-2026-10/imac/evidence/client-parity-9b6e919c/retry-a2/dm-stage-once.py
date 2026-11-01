"""One benign attachment at the ordinary input boundary. Native typing; Inspector file setup, not picker proof."""
from phone import *
import base64
marker=E/'dm-stage-attempt.json';assert not marker.exists(),'Never replay uncertain selection'
assert read('return location.pathname;')=='/main/messages'
assert json.loads((E/'dm-counterparty.json').read_text())['counterpart']==30
assert read("return document.querySelector('textarea[aria-label=Message]')?.value;")==''
assert not read("return JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.some(r=>r.key==='draft-media:message:main:2');")
marker.write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':28,'thread':2,'counterparty':30,'phase':'before_native_typing_and_one_input_selection'},indent=2)+'\n')
tap(selector('textarea[aria-label=Message]'))
log({'nativeType':run(I,'type','[sweep-test] iPhone R2.2 pick-stage 20261101 a2')})
d=read("const e=document.querySelector('textarea[aria-label=Message]');return {at:new Date().toISOString(),outer:scrollY,focus:document.activeElement?.getAttribute('aria-label'),text:e.value,composer:e.closest('footer').getBoundingClientRect().toJSON(),viewport:{width:innerWidth,height:innerHeight,vv:visualViewport.height,offset:visualViewport.offsetTop},keyboardCover:getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover')};")
(E/'dm-keyboard.json').write_text(json.dumps(d,indent=2)+'\n');run(I,'screenshot',str(A/'private/dm-keyboard.png'));print(json.dumps({'phase':'typed','geometry':d}),flush=True)
f=E/'sweep-test-dm-r22-a2.png';b64=base64.b64encode(f.read_bytes()).decode()
js="const e=document.querySelector('input.main-chat-attach-input');if(!e||e.disabled)throw Error('input missing');const p=e[Object.keys(e).find(k=>k.startsWith('__reactProps$'))];p.onClick({target:e,currentTarget:e,preventDefault(){},stopPropagation(){}});const bytes=Uint8Array.from(atob("+json.dumps(b64)+"),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([bytes],"+json.dumps(f.name)+",{type:'image/png',lastModified:1793512200000}));e.files=dt.files;const at=new Date().toISOString();e.dispatchEvent(new Event('change',{bubbles:true}));return {at,method:'Inspector generated-file setup through ordinary NativeFileInput change; not native picker proof',name:"+json.dumps(f.name)+",bytes:bytes.length};"
pick=read(js);(E/'dm-picked.json').write_text(json.dumps(pick,indent=2)+'\n');print(json.dumps({'phase':'selected',**pick}),flush=True)
previous=None
for attempt in range(120):
 d=read("const r=JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.find(r=>r.key==='draft-media:message:main:2');return {at:new Date().toISOString(),id:r?.value?.id,slots:r?.value?.slots?.map(s=>({slot:s.slot,stored:!!s.stored,refused:s.refused||null})),sendDisabled:document.querySelector('[aria-label=\"Send message\"]')?.disabled,notice:document.querySelector('.main-chat-compose-note')?.textContent||null};")
 shape=json.dumps({k:v for k,v in d.items() if k!='at'})
 if shape!=previous:print(json.dumps({'phase':'selection-state',**d}),flush=True);previous=shape
 if d.get('slots') and any(s.get('refused') for s in d['slots']):break
 if d.get('slots') and all(s['stored'] for s in d['slots']):break
 time.sleep(1)
(E/'dm-stage-result.json').write_text(json.dumps(d,indent=2)+'\n');run(I,'screenshot',str(A/'private/dm-staged.png'))
assert d.get('slots') and all(s['stored'] for s in d['slots']),'Selection outcome unknown; do not send/reselect'
print('Stage stored before native Send; send not pressed',flush=True)
