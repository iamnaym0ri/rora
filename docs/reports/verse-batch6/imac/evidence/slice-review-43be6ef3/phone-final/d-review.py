from matrix import *
import sys
palette=sys.argv[1];layout=sys.argv[2] if len(sys.argv)>2 else 'switchboard';prefix='D-'+layout+'-'+palette
name=('Kiln Assembly' if palette=='foundry' else 'Open Bench')+('' if layout=='switchboard' else ' Rail' if layout=='stage_forward_rail' else ' Terraces')
if '--resume' in sys.argv:
 origin=json.loads((E/(prefix+'-origin.json')).read_text());log({'resumeAfterOSAlert':True,'route':read('return location.pathname;')})
else:
 origin=enter(name);reset_bridge();save(prefix+'-origin',origin)
if '--profile-resume' not in sys.argv and read("return document.querySelector('.ch-phone')?.dataset.phoneView;")=='floor':tap(selector('.ch-phone-channel'))
for size in ([] if '--profile-resume' in sys.argv else [100,200]):
 scale(size);snap(prefix+'-composer-'+str(size),'.ch-phone');keyboard(prefix+'-composer-'+str(size),selector('.sbw-composer-input'),'.ch-phone')
 boxes=read("return [...document.querySelectorAll('.sbw-composer-send,.sbw-composer-attach-btn,.sbw-composer-gif-btn')].map(e=>({label:e.getAttribute('aria-label'),rect:e.getBoundingClientRect().toJSON()}));");save(prefix+'-buttons-'+str(size),boxes)
 tap(label('Choose a GIF'));keyboard(prefix+'-gif-'+str(size),selector('input[aria-label="Search GIFs"]'),'.ch-phone');snap(prefix+'-gif-'+str(size),'.ch-phone')
 save(prefix+'-gif-color-'+str(size),read("const b=document.querySelector('button[aria-label=\"Close GIF picker\"]'),s=b.querySelector('svg');return {button:getComputedStyle(b).color,stroke:getComputedStyle(s).stroke,background:getComputedStyle(b.closest('.main-gif-modal-card')).backgroundColor,rect:b.getBoundingClientRect().toJSON()};"));tap(label('Close GIF picker'))
scale(100)
if layout=='switchboard':
 if '--profile-resume' not in sys.argv:
  tap(tb('People'));tap('[...document.querySelectorAll("button")].find(e=>e.getAttribute("aria-label")?.startsWith("Open profile for"))');time.sleep(.4)
 for size in [100,200]:scale(size);snap(prefix+'-profile-view-'+str(size),'.chp-panel')
 scale(100);tap(tb('Edit profile'))
 for size in [100,200]:
  scale(size);snap(prefix+'-profile-edit-'+str(size),'.chp-panel')
  for group in ['Identity','About','What I listen to','Profile canvas']:
   expr='[...document.querySelectorAll(".chp-root button")].find(e=>e.innerText.startsWith('+json.dumps(group)+'))'
   if read('return '+expr+'.getAttribute("aria-expanded");')!='true':tap(expr)
   if group=='Profile canvas' and exists(tb('Paint my canvas')):tap(tb('Paint my canvas'))
   selectorFields='.chpe-accordion[data-open=true] input:not([type=file]):not([type=range]):not([type=checkbox]),.chpe-accordion[data-open=true] textarea'
   count=read('return document.querySelectorAll('+json.dumps(selectorFields)+').length;')
   for i in range(count):keyboard(prefix+'-profile-'+str(size)+'-'+group.replace(' ','-')+'-'+str(i),'document.querySelectorAll('+json.dumps(selectorFields)+')['+str(i)+']','.chp-panel')
 tap(tb('Close profile'))
 if exists(tb('Discard changes')):snap(prefix+'-dirty','.chp-root');tap(tb('Discard changes'))
 if exists(selector('.sbw-context-close')):tap(selector('.sbw-context-close'))
 scale(100)
 for title in ['Create room','Edit room','Create channel','Edit channel']:
  tap(label('Open Verse menu'));tap(selector('[data-role=command-panel-input]'));type_text(title);dismiss();tap('[...document.querySelectorAll("[data-role=command-panel-item]")].find(e=>e.innerText.toLowerCase().includes('+json.dumps(title.lower())+'))')
  for size in [100,200]:
   scale(size);snap(prefix+'-'+title.replace(' ','-')+'-'+str(size),'[data-role=action-sheet]')
   count=read("return document.querySelectorAll('[data-role=action-sheet] input:not([type=checkbox])').length;")
   for i in range(count):keyboard(prefix+'-'+title.replace(' ','-')+'-'+str(size)+'-'+str(i),'document.querySelectorAll("[data-role=action-sheet] input:not([type=checkbox])")['+str(i)+']','[data-role=action-sheet]')
  tap(selector('[data-role=action-sheet] button[aria-label="Cancel"]'));scale(100)
leave(prefix,origin)
