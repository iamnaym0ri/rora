from phone import *
import phone,sys
phone.ALLOW_LIVE=True
# All live captures and complete UI text stay in the local private evidence directory.
def private_log(v):
 with (A/'private/smoke-native-events.jsonl').open('a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),**v})+'\n')
phone.log=private_log
mode=sys.argv[1];value=sys.argv[2];name=sys.argv[3]
if mode=='label':tap(label(value))
elif mode=='text':tap(text(value))
elif mode=='selector':tap(selector(value))
elif mode=='expression':tap(value)
elif mode=='edge':swipe_area(value,'right',edge=True)
elif mode=='swipe':swipe_area(value,'up')
elif mode=='search':
 assert read('return location.pathname;')=='/main/verses'
 tap(label('Open Search your '+('owned' if name.startswith('owner') else 'joined')+' verses'))
 field='input[aria-label="Search your '+('owned' if name.startswith('owner') else 'joined')+' verses"]'
 tap(selector(field));phone.log({'nativeSearchType':run(I,'type',value)})
 time.sleep(.8);run(I,'dismiss-keyboard');time.sleep(.3);tap(label('Open '+value))
elif mode=='dismiss':run(I,'dismiss-keyboard')
elif mode!='inspect':raise ValueError(mode)
time.sleep(.8)
# Observe reads settling; never resend a request or operate a retry control here.
for _ in range(48):
 pending=read("const p=document.querySelector('.v-command-panel')||document.body;return (!!document.querySelector('[data-role=verse-entry-loading]')||/Loading (resources|diagnostics|members|reports|roles)|Loading…|Opening the channels|Entering The/.test(p.innerText))&&!document.body.innerText.includes('Can’t reach Rora');")
 if not pending:break
 time.sleep(.5)
run(I,'screenshot',str(A/'private'/(name+'.png')))
v=read("return {at:new Date().toISOString(),path:location.pathname+location.search,origin:location.origin,outer:scrollY,focus:document.activeElement?.tagName,keyboard:innerHeight-visualViewport.height,body:document.body.innerText,panelBody:document.querySelector('.v-command-panel')?.innerText,headings:[...document.querySelectorAll('h1,h2,h3')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')).map(e=>e.innerText),buttons:[...document.querySelectorAll('button,input,textarea,select,summary,[role=tab]')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')).map(e=>({label:e.getAttribute('aria-label'),text:e.textContent?.trim().slice(0,120),placeholder:e.placeholder,disabled:!!e.disabled,section:e.dataset.section,command:e.dataset.commandId,rect:e.getBoundingClientRect().toJSON()}))};")
(A/'private'/(name+'.json')).write_text(json.dumps(v,indent=2)+'\n')
print(json.dumps({k:v[k] for k in ['path','outer','focus','keyboard','headings']}))
print(json.dumps([{k:b[k]for k in ['label','text','placeholder','disabled','section','command']if k in b}for b in v['buttons'] if b['rect']['bottom']>44 and b['rect']['y']<896]))
