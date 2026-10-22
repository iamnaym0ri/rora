from phone import *
import sys
palette=sys.argv[1];name='Kiln Assembly' if palette=='foundry' else 'Open Bench';prefix='profile-'+palette
enter(name);reset_bridge()
if read("return document.querySelector('.ch-phone')?.dataset.phoneView;")=='channel':tap(selector('.ch-phone-chrome button[aria-label="Back"]'))
tap('document.querySelectorAll(".ch-phone-channel")[1]');time.sleep(.4)
tap('[...document.querySelectorAll(".ch-phone-context-nav button")].find(e=>e.innerText==="People")');time.sleep(.3);tap('[...document.querySelectorAll(".sbw-context button")].find(e=>e.textContent.includes("Fixture Curator"))');time.sleep(.6)
def snap(n):
 shot(prefix+'-'+n);v=read((E/'hub-geometry.js').read_text().replace('ROOT_SELECTOR',json.dumps('.chp-panel')));v['profileStyle']=read("const a=document.querySelector('.chp-root'),p=document.querySelector('.chp-panel'),h=document.querySelector('.ch-phone');return {root:a.getBoundingClientRect().toJSON(),panel:p.getBoundingClientRect().toJSON(),profileBackground:getComputedStyle(p).backgroundColor,verseBackground:getComputedStyle(h).backgroundColor,verseFont:getComputedStyle(h).fontFamily,profileFont:getComputedStyle(a).fontFamily,close:document.querySelector('.chp-close').getBoundingClientRect().toJSON(),bodyChildren:[...document.body.children].map(e=>({id:e.id,class:e.className,inert:e.inert})),inputs:[...p.querySelectorAll('input,textarea')].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute('aria-label'),labels:e.labels?[...e.labels].map(l=>l.textContent):null,rect:e.getBoundingClientRect().toJSON()}))};");(E/(prefix+'-'+n+'.json')).write_text(json.dumps(v,indent=2));print(prefix+' '+n+' '+str({'outer':v['outer'],'cover':v['cover'],'overflow':len(v['overflow'])}),flush=True);return v
snap('view-100');scale(200);snap('view-200');scale(100);tap(text('Edit profile'))
for group in ['Identity & pictures','About','What I listen to','Profile canvas']:
 expr='[...document.querySelectorAll(".chpe-accordion-btn")].find(e=>e.textContent.includes('+json.dumps(group)+'))'
 if read('return '+expr+'.getAttribute("aria-expanded");')!='true':tap(expr)
 if group=='Profile canvas':
  tap(text('Paint my canvas'));log({'isolatedLocalDraftOnly':'Profile canvas gradient, never submitted'})
 for size in [100,200]:
  scale(size);snap(group.split()[0].lower()+'-'+str(size))
  fields=read("return [...document.querySelectorAll('.chpe-accordion[data-open=true] input,.chpe-accordion[data-open=true] textarea')].filter(e=>e.getBoundingClientRect().height&&!e.disabled&&!e.readOnly&&!['file','range','color','checkbox','radio'].includes(e.type)).map((e,i)=>({index:i,label:e.getAttribute('aria-label'),type:e.type}));")
  for f in fields:
   expr='[...document.querySelectorAll(".chpe-accordion[data-open=true] input,.chpe-accordion[data-open=true] textarea")].filter(e=>e.getBoundingClientRect().height&&!e.disabled&&!e.readOnly&&!["file","range","color","checkbox","radio"].includes(e.type))['+str(f['index'])+']'
   tap(expr);time.sleep(.65);snap(group.split()[0].lower()+'-'+str(size)+'-field'+str(f['index'])+'-keyboard');dismiss()
  scale(100)
close=read("return document.querySelector('.chp-close').getBoundingClientRect().toJSON();")
if close['top']<44:
 log({'profileCleanup':'Close overlaps native status region; fixture-only reload, not physical dismissal proof','close':close});read("if(!window.__B6_DEVICE_FIXTURE__)throw Error('fixture required');location.href='/main/verses';return true;");reset_bridge();time.sleep(1);exit()
tap(selector('.chp-close'))
if read("return !!document.querySelector('.sbw-context-close');"):tap(selector('.sbw-context-close'))
menu();tap(selector('.v-command-panel-index-exit'))
