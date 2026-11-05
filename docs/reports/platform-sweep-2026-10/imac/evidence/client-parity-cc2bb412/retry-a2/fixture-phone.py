from phone import *
import sys

def frame_read(s):
 return read("const f=document.querySelector('#ps-phone-fixture');if(!f?.contentWindow?.__PS_PHONE_FIXTURE__)throw Error('fixture missing');return f.contentWindow.eval("+json.dumps('(async()=>{'+s+'})()')+");")
def ftap(expr):
 for attempt in range(6):
  shot('fixture-pre-tap')
  d=frame_read("const e="+expr+";if(!e)throw Error('target missing');const r=e.getBoundingClientRect();const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{label:e.getAttribute('aria-label'),text:e.textContent?.trim().slice(0,70),rect:r.toJSON(),hit:!!t&&(t===e||e.contains(t)),disabled:!!e.disabled,h:innerHeight};")
  log({'fixtureTarget':d})
  r=d['rect'];assert not d['disabled'];x=r['x']+r['width']/2;y=r['y']+r['height']/2
  assert run(I,'app-state')['state']==4
  if d['hit'] and 8<x<406 and 8<y<d['h']-8:
   log({'fixtureNativeTap':run(I,'tap',str(x),str(y+44))});return
  direction=1 if y<8 else -1
  log({'fixtureNativeScroll':run(I,'swipe','280',str(260 if direction==1 else 720),'280',str(650 if direction==1 else 290),'--ms','350')})
 raise Exception('target not reached')
def fs():return frame_read("return {text:document.body.innerText.slice(0,4000),errors:window.__psErrors,denied:window.__psDenied,controls:[...document.querySelectorAll('button,input,textarea,select')].filter(e=>e.getBoundingClientRect().height).map(e=>({tag:e.tagName,text:e.textContent?.trim().slice(0,80),label:e.getAttribute('aria-label'),type:e.type,disabled:e.disabled,rect:e.getBoundingClientRect().toJSON()}))};")
if __name__=='__main__':
 mode=sys.argv[1]
 if mode=='text':ftap('[...document.querySelectorAll("button")].find(e=>e.textContent.trim()==='+json.dumps(sys.argv[2])+')')
 if mode=='label':ftap('document.querySelector('+json.dumps('[aria-label="'+sys.argv[2]+'"]')+')')
 if mode=='selector':ftap('document.querySelector('+json.dumps(sys.argv[2])+')')
 if mode=='read':print(json.dumps(frame_read(sys.argv[2])))
 elif mode=='shot':shot(sys.argv[2])
 else:print(json.dumps(fs()))
