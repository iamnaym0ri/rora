from phone import *
import sys
layout,palette=sys.argv[1:3]
prefix=layout+'-'+palette
name=('Kiln Assembly' if palette=='foundry' else 'Open Bench')+({'switchboard':'','stage_forward_rail':' Rail','community_map':' Terraces'}[layout])
results=[]
def snap(n,root='.ch-phone'):
 shot(prefix+'-'+n)
 script=(E/'hub-geometry.js').read_text().replace('ROOT_SELECTOR',json.dumps(root))
 v=read(script)
 if 'gif-search' in n:v['icons']=read((E/'icon-contrast.js').read_text())
 (E/(prefix+'-'+n+'.json')).write_text(json.dumps(v,indent=2));results.append({'name':n,**v})
 log({'capture':prefix+'-'+n,'outer':v['outer'],'cover':v['cover'],'field':v['field']});print(prefix+' '+n+' '+json.dumps({'outer':v['outer'],'cover':v['cover'],'overflow':len(v['overflow']),'contrast':len(v['contrast'])}),flush=True);return v
def keyboard(n,expr,root='.ch-phone'):
 if layout!='switchboard' and n not in ['channel-search','composer']:
  scale(200);snap(n+'-shared-input-200',root);scale(100);return
 for size in [100,200]:
  scale(size);tap(expr);time.sleep(.65);reset_bridge();v=snap(n+'-'+str(size)+'-keyboard',root)
  assert v['cover']>100 and v['outer']==0 and v['scale']==1,(n,v['cover'],v['outer'])
  assert v['field']['rect']['top']>=0 and v['field']['rect']['bottom']<=v['visible']+2,(n,v['field'],v['visible'])
  dismiss()
 scale(100)
def backmenu():tap(label('Back to Verse menu'))
expr="document.querySelector("+json.dumps('button[aria-label="Open details for '+name+'"]')+")?.closest('article')?.querySelector('.main-verses-mobile-enter')"
if len(sys.argv)>3 and sys.argv[3] in ['resume','search']:
 origin=json.loads((E/(prefix+'-origin.json')).read_text());scale(100)
else:
 scale(100);tap(expr,False);origin=read("return {path:location.pathname,scroll:document.querySelector('.main-verses-mobile-stage').scrollTop};")
 (E/(prefix+'-origin.json')).write_text(json.dumps(origin));tap(expr);time.sleep(.65);reset_bridge()
log({'fixtureTransportSetup':read((E/'fixture-media-bridge.js').read_text())})
if read("return document.querySelector('.ch-phone')?.dataset.phoneView;")=='channel':tap(selector('.ch-phone-chrome button[aria-label="Back"]'))
if len(sys.argv)>3 and sys.argv[3]=='search':
 dismiss()
else:
 snap('floor-100');scale(200);snap('floor-200');scale(100);tap(label('Search channels'))
keyboard('channel-search',selector('.ch-phone-search input'));tap(label('Close search'))
tap('document.querySelectorAll(".ch-phone-channel")[1]',False);floor=read("return document.querySelector('.ch-phone-floor').scrollTop;");tap('document.querySelectorAll(".ch-phone-channel")[1]');time.sleep(.6)
log({'fixtureTransportSetup':read((E/'fixture-media-bridge.js').read_text())});snap('conversation-100');scale(200);snap('conversation-200');scale(100)
keyboard('composer',selector('.sbw-composer-input'))
tap(label('Choose a GIF'));keyboard('gif-search',selector('input[aria-label="Search GIFs"]'));tap(label('Close GIF picker'))
tap(label('Earlier messages'),False)
anchor=read("const root=document.querySelector('.sbw-stage-scroll'),top=root.getBoundingClientRect().top;const row=[...root.querySelectorAll('[data-message-id]')].find(e=>e.getBoundingClientRect().bottom>top);return {id:row?.dataset.messageId,top:row?.getBoundingClientRect().top,count:root.querySelectorAll('[data-message-id]').length};")
tap(label('Earlier messages'));time.sleep(.9)
history=read('return {count:document.querySelectorAll("[data-message-id]").length,top:document.querySelector('+json.dumps('[data-message-id="'+anchor['id']+'"]')+')?.getBoundingClientRect().top};')
(E/(prefix+'-history.json')).write_text(json.dumps({'anchor':anchor,'history':history},indent=2));snap('history-100')
tap(label('Return to latest messages and composer'));time.sleep(.6)
if read("return !!document.querySelector('.sbw-msg-media-image img');"):tap(selector('.sbw-msg-media-image img'),False)
snap('media-100')
tap(selector('[data-message-id="11111111-1111-4111-8111-000000000147"] .sbw-msg-text'))
tap(selector('[data-message-id="11111111-1111-4111-8111-000000000147"] summary[aria-label="Message actions"]'));snap('message-actions')
tap('[...document.querySelectorAll("[role=menuitem]")].find(e=>e.innerText==="Edit message"&&e.getBoundingClientRect().top>0)')
keyboard('inline-edit',selector('input[aria-label="Edit message"]'));tap(label('Cancel edit'))
for pane in ['People','Material','References']:
 tap('[...document.querySelectorAll(".ch-phone-context-nav button")].find(e=>e.innerText==='+json.dumps(pane)+')');time.sleep(.25);snap('context-'+pane.lower()+'-100');scale(200);snap('context-'+pane.lower()+'-200');scale(100);tap(selector('.sbw-context-close'))
menu();snap('menu-index','.rd-command-page');keyboard('menu-search',selector('[data-role=command-panel-input]'),'.rd-command-page')
command('access','owner:access-requests');snap('access-100','.rd-command-page');scale(200);snap('access-200','.rd-command-page');scale(100);backmenu()
tap(selector('.v-command-panel-section-btn[data-section=moderation]'));snap('moderation','.rd-command-page');tap(label('Review report 17'));keyboard('report-note',selector('textarea[aria-label="Report decision note"]'),'.rd-command-page');tap(label('Cancel report decision'));backmenu()
command('Design Studio','design:studio');snap('studio-preview-100','.rd-studio-page');scale(200);snap('studio-preview-200','.rd-studio-page');scale(100)
tap(label('Open design map'));tap(selector('button[data-section=context_pane]'));tap(text('Edit'));keyboard('studio-color',selector('.dsx-prop[data-property=islandBackground] .stc-hex input'),'.rd-studio-page');tap(label('Close Design Studio'))
if not read("return !!document.querySelector('.rd-command-page');"):menu()
if not read("return !!document.querySelector('.v-command-panel-index-exit');"):backmenu()
tap(selector('.v-command-panel-index-exit'));time.sleep(.35);finish=read("return {path:location.pathname,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop,outer:scrollY};")
(E/(prefix+'-receipt.json')).write_text(json.dumps({'origin':origin,'finish':finish,'floor':floor,'anchor':anchor,'history':history,'results':results},indent=2))
print(json.dumps({'done':prefix,'origin':origin,'finish':finish,'history':history,'anchor':anchor}),flush=True)
