from phone import *
import phone
phone.ALLOW_LIVE=True
assert read('return location.origin;')=='capacitor://app.rorasocial.com'
tap(label('Verse Hub'));time.sleep(1)
expr="(()=>{let e=document.querySelector('button[aria-label=\"Open details for Aesthetic Verse\"]');while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()"
tap(expr,False)
v=read('return {path:location.pathname,scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop};');(E/'aesthetic-origin.json').write_text(json.dumps(v))
tap(expr);reset_bridge();time.sleep(1)
print(json.dumps(read('return {origin:location.origin,path:location.pathname,outer:scrollY,root:!!document.querySelector(".av-phone-shell"),fields:[...document.querySelectorAll("input,textarea")].map(e=>({id:e.id,label:e.getAttribute("aria-label")})),buttons:[...document.querySelectorAll("button")].filter(e=>e.getBoundingClientRect().height&&e.getBoundingClientRect().y<896).map(e=>({label:e.getAttribute("aria-label"),text:e.innerText.slice(0,50)}))};')))
run(I,'screenshot',str(A/'private'/'aesthetic-entry.png'))
