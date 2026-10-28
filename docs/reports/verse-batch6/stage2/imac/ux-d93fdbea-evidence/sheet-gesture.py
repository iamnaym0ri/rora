from phone import *
import sys
name=sys.argv[1];kind=sys.argv[2]
run(I,'screenshot',str(A/'private'/(name+'-before.png')))
before=read("const e=document.querySelector('.rd-command-sheet');if(!e)throw Error('sheet missing');const r=e.getBoundingClientRect();return {rect:r.toJSON(),upper:[...document.querySelectorAll('.cp-choice-sheet')].filter(e=>e.getClientRects().length).length,report:true,translate:e.querySelector('.v-overlay-panel')?.style.translate,outer:scrollY,keyboard:innerHeight-visualViewport.height};")
assert run(I,'app-state')['state']==4 and before['keyboard']==0
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.rorasocial.app'
r=before['rect'];y=max(200,min(650,r['y']+r['height']*.5));end=110 if kind=='flick' else 80 if kind=='quick' else 28 if kind=='short' else r['width']*.82;ms=60 if kind=='flick' else 100 if kind=='quick' else 650 if kind=='short' else 380
native=run(I,'swipe','3',str(y),str(end),str(y),'--ms',str(ms),'--hold-ms','0' if kind=='flick' else '80');time.sleep(.8)
after=read("return {report:!!document.querySelector('.rd-command-sheet'),upper:[...document.querySelectorAll('.cp-choice-sheet')].filter(e=>e.getClientRects().length).length,translate:document.querySelector('.rd-command-sheet .v-overlay-panel')?.style.translate,settings:!![...document.querySelectorAll('.cp-task-heading h2')].find(e=>e.innerText.endsWith('Settings')),outer:scrollY,keyboard:innerHeight-visualViewport.height};")
run(I,'screenshot',str(A/'private'/(name+'-after.png')))
v={'kind':kind,'method':'P2 fresh-screen native WDA gesture, I state observation','before':before,'native':native,'after':after};(E/(name+'.json')).write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
