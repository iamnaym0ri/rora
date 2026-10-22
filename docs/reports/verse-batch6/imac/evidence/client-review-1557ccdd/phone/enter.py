from phone import *
import phone
from capture import snapshot
phone.ALLOW_LIVE=True
route=read('return location.pathname;')
if route=='/profile/iamnaym0ri':tap(label('Feed'))
assert read('return location.pathname;')=='/main/feed'
tap(label('Verse Hub'));time.sleep(.5)
expr="""(()=>{let e=document.querySelector('button[aria-label="Open details for Aesthetic Verse"]');while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()"""
tap(expr,False)
v=read('return {path:location.pathname,scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop};');(E/'main-origin.json').write_text(json.dumps(v))
tap(expr);reset_bridge();time.sleep(.5)
snapshot('arrival')
