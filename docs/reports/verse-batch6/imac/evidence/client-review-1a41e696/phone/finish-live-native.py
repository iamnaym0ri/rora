from phone import *
import phone
from live_capture import snapshot
phone.ALLOW_LIVE=True
assert read('return location.pathname;')=='/verse/music-verse/feed'
tap(label('Exit Verse'));time.sleep(.4);reset_bridge()
v=read('return {route:location.pathname,scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop};');(E/'legacy-return.json').write_text(json.dumps(v));print(json.dumps(v),flush=True)
assert v['route']=='/main/verses'
expr="(()=>{let e=document.querySelector('button[aria-label=\"Open details for Aesthetic Verse\"]');while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()"
tap(expr);reset_bridge();time.sleep(.4)
v=read('return {path:location.pathname,shell:document.querySelector(".av-phone-shell")?.dataset,compose:document.querySelector("button[aria-label=Compose]")?.getBoundingClientRect().toJSON()};');(E/'aesthetic-compose-reentry.json').write_text(json.dumps(v,indent=2));print(json.dumps(v),flush=True)
assert v['compose']['bottom']<896
tap(label('Compose'));time.sleep(.5)
tap(selector('#av-phone-composer-caption'));time.sleep(.6)
snapshot('aesthetic-compose-focused',selector('#av-phone-composer-caption'),selector('[data-role="composer-publish"]'))
dismiss()
snapshot('aesthetic-compose-dismissed',selector('#av-phone-composer-caption'),selector('[data-role="composer-publish"]'))
tap(label('Close composer'));time.sleep(.3)
assert not read('return !!document.querySelector("#av-phone-composer-caption");')
tap(label('Exit Aesthetic verse'));time.sleep(.4);reset_bridge()
tap(label('Feed'));time.sleep(.4)
v=read((E/'preservation.js').read_text());(A/'private'/'after.json').write_text(json.dumps(v,indent=2));print(json.dumps({k:v[k] for k in ['path','account','counts','journalHash','dialogs','viewport']}),flush=True)
run(I,'screenshot',str(A/'private'/'final-safe-feed.png'))
