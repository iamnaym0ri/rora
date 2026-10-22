from phone import *
import phone
phone.ALLOW_LIVE=True
assert read('return location.pathname.startsWith("/verse/aesthetics");')
v=read('const s=document.querySelector(".av-phone-shell"),t=document.querySelector(".av-phone-tabbar"),r=document.querySelector(".rora-verse-runtime");return {at:new Date().toISOString(),path:location.pathname,outer:scrollY,visible:visualViewport.height,top:visualViewport.offsetTop,active:document.activeElement.tagName,shell:s.dataset,bar:t.dataset,barRect:t.getBoundingClientRect().toJSON(),barOpacity:getComputedStyle(t).opacity,inset:getComputedStyle(r).getPropertyValue("--mobile-keyboard-inset")};')
(E/'aesthetic-stale-tabbar.json').write_text(json.dumps(v,indent=2));print(json.dumps(v))
tap(label('Exit Aesthetic verse'));time.sleep(.5);reset_bridge()
v=read('return {route:location.pathname,outer:scrollY,scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop,labels:[...document.querySelectorAll("button[aria-label]")].map(e=>e.getAttribute("aria-label")).filter(s=>s.includes("details for"))};')
(E/'aesthetic-return.json').write_text(json.dumps(v,indent=2));print(json.dumps(v))
assert v['route']=='/main/verses'
expr="(()=>{let e=[...document.querySelectorAll('button[aria-label]')].find(e=>/Open details for Music Verse/i.test(e.getAttribute('aria-label')));while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()"
tap(expr,False)
v=read('return {path:location.pathname,scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop};');(E/'legacy-origin.json').write_text(json.dumps(v))
tap(expr);reset_bridge();time.sleep(.8)
v=read('return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,outer:scrollY,root:[...document.querySelectorAll("[data-archetype],[data-block-mode],[data-recipe-key]")].map(e=>({class:e.className,archetype:e.dataset.archetype,blockMode:e.dataset.blockMode,recipe:e.dataset.recipeKey})),fields:[...document.querySelectorAll("input,textarea")].map(e=>({id:e.id,label:e.getAttribute("aria-label"),placeholder:e.placeholder,rect:e.getBoundingClientRect().toJSON()})),buttons:[...document.querySelectorAll("button")].filter(e=>e.getBoundingClientRect().height&&e.getBoundingClientRect().y<896).map(e=>({label:e.getAttribute("aria-label"),text:e.innerText.slice(0,50)}))};')
(E/'legacy-entry.json').write_text(json.dumps(v,indent=2));print(json.dumps(v))
run(I,'screenshot',str(A/'private'/'legacy-entry.png'))
