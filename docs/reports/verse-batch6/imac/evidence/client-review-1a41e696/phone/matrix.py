from phone import *

def tb(s):return '[...document.querySelectorAll("button")].find(e=>e.innerText.trim().toLowerCase()==='+json.dumps(s.lower())+'&&e.getBoundingClientRect().height)'
def exists(expr):return read('return !!('+expr+');')
def save(n,v):(E/(n+'.json')).write_text(json.dumps(v,indent=2))
def snap(name,root='body'):
 shot(name)
 v=read('const root=document.querySelector('+json.dumps(root)+');if(!root)throw Error("Missing capture root");const a=document.activeElement,c=Math.max(innerHeight-visualViewport.height,Number(window.__roraKeyboardCover)||0,parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rora-keyboard-cover"))||0);return {at:new Date().toISOString(),source:"1a41e69613a1d44c3db769445d5ff09d554f3991",composition:"b55c637f34361cdcfb3f6f3101cd379568d8f44e",origin:location.origin,route:location.pathname+location.search,outer:scrollY,scale:visualViewport.scale,cover:c,visible:innerHeight-c,viewport:{height:innerHeight,vv:visualViewport.height,top:visualViewport.offsetTop},frame:root.getBoundingClientRect().toJSON(),background:getComputedStyle(root).backgroundColor,font:getComputedStyle(root).fontFamily,field:{tag:a.tagName,id:a.id,label:a.getAttribute("aria-label"),rect:a.getBoundingClientRect().toJSON(),value:a.value},buttons:[...root.querySelectorAll("button")].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute("aria-label"),text:e.innerText,rect:e.getBoundingClientRect().toJSON(),disabled:e.disabled,inert:!!e.closest("[inert]")})),text:root.innerText,images:[...root.querySelectorAll("img")].map(e=>({src:e.src,w:e.naturalWidth,h:e.naturalHeight})),fieldStyles:[...root.querySelectorAll("input,textarea")].map(e=>{const p=getComputedStyle(e,"::placeholder"),c=getComputedStyle(e);const ancestors=[];let n=e;while(n){const s=getComputedStyle(n);ancestors.push({tag:n.tagName,class:n.className,background:s.backgroundColor,image:s.backgroundImage,opacity:s.opacity});n=n.parentElement;}return {id:e.id,label:e.getAttribute("aria-label"),placeholder:e.placeholder,color:c.color,placeholderColor:p.color,placeholderOpacity:p.opacity,ancestors};}),inert:!!document.querySelector(".rora-verse-runtime [inert]")};')
 save(name,v);log({'capture':name,'outer':v['outer'],'cover':v['cover'],'field':v['field']['id'] or v['field']['label']});print(json.dumps({'capture':name,'outer':v['outer'],'cover':v['cover'],'field':v['field']['id'] or v['field']['label']}),flush=True);return v

def keyboard(name,expr,root='body'):
 before=read('const e='+expr+';return {value:e?.value,id:e?.id,label:e?.getAttribute("aria-label")};')
 tap(expr);time.sleep(.65);v=snap(name+'-keyboard',root)
 good=v['cover']>100 and v['outer']==0 and v['scale']==1 and v['viewport']['top']==0 and v['field']['rect']['top']>=44 and v['field']['rect']['bottom']<=v['visible']+2
 if not good:log({'acceptanceObservation':name,'keyboardContainment':False})
 dismiss();v2=read('const e='+expr+';return {present:!!e,value:e?.value,outer:scrollY,cover:Math.max(innerHeight-visualViewport.height,Number(window.__roraKeyboardCover)||0),path:location.pathname};');save(name+'-dismissed',v2);assert v2['present']
 save(name+'-check',{'contained':good,'retained':v2['value']==before['value'],'dismissed':v2['cover']==0 and v2['outer']==0})

def cmd(id,search):
 if not exists(selector('.rd-command-page')):tap(label('Open Verse menu'))
 if not exists(selector('[data-role=command-panel-input]')):tap(label('Back to Verse menu'))
 expr=selector('[data-role=command-panel-input]');tap(expr)
 value=read('return ('+expr+').value;')
 if value:type_text('\b'*len(value))
 type_text(search);dismiss();tap(selector('[data-command-id="'+id+'"]'));time.sleep(.35)

def leave(name,origin):
 scale(100)
 if not read('const e=document.querySelector(".v-command-panel-index-exit");return !!e&&e.getBoundingClientRect().height>0;'):
  if exists(label('Back to Verse menu')):tap(label('Back to Verse menu'))
  elif exists(label('Close Design Studio')):tap(label('Close Design Studio'))
  if not read('const e=document.querySelector(".v-command-panel-index-exit");return !!e&&e.getBoundingClientRect().height>0;'):tap(label('Open Verse menu'))
 tap(selector('.v-command-panel-index-exit'));time.sleep(.4)
 finish=read('return {path:location.pathname,scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop,outer:scrollY};');save(name+'-return',{'origin':origin,'finish':finish,'pass':origin['path']==finish['path'] and abs(origin['scroll']-finish['scroll'])<=1 and finish['outer']==0});assert finish['path']=='/main/verses'
