from phone import *
import sys
role,palette=sys.argv[1:]
name=('Kiln Assembly' if palette=='foundry' else 'Open Bench')+(' '+role.title() if role!='owner' else '')
enter(name);reset_bridge();menu()
def snap(n,root='.rd-command-page'):
 key='roles-'+role+'-'+palette+'-'+n;shot(key)
 v=read((E/'hub-geometry.js').read_text().replace('ROOT_SELECTOR',json.dumps(root)));v['formTargets']=read("return [...document.querySelectorAll('.rd-design-page input,.rd-design-page textarea,.rd-design-page label,.rd-design-page button')].filter(e=>e.getBoundingClientRect().height).map(e=>({tag:e.tagName,type:e.type,id:e.id,for:e.htmlFor,labels:e.labels?[...e.labels].map(l=>l.textContent):null,text:e.textContent,label:e.getAttribute('aria-label'),rect:e.getBoundingClientRect().toJSON()}));");(E/(key+'.json')).write_text(json.dumps(v,indent=2));print(key,flush=True);return v
for size in [100,200]:scale(size);snap('index-'+str(size))
scale(100)
if role=='reviewer':
 command('access','owner:access-requests') if False else None
 # Native member role snapshot uses the same supported custom capability as the contract fixture.
 command('moderation','moderation:queue');snap('reports');tap(label('Review report 17'));tap(selector('textarea[aria-label="Report decision note"]'));time.sleep(.6);snap('note-keyboard');dismiss();tap(label('Cancel report decision'));tap(label('Back to Verse menu'))
if role=='owner':
 for labeltext,cmd in [('Create room','owner:create-room'),('Create channel','owner:create-channel'),('Edit room','owner:edit-room')]:
  command(labeltext,cmd);time.sleep(.4)
  root='.rd-design-page';snap(cmd.replace(':','-'),root)
  fields=read("return [...document.querySelectorAll('.rd-design-page input:not([type=file]):not([type=checkbox]):not([type=radio]),.rd-design-page textarea')].filter(e=>e.getBoundingClientRect().height&&!e.disabled&&!e.readOnly).map((e,i)=>({index:i,label:e.getAttribute('aria-label'),placeholder:e.placeholder}));")
  for size in [100,200]:
   scale(size)
   for f in fields:
    expression="[...document.querySelectorAll('.rd-design-page input:not([type=file]):not([type=checkbox]):not([type=radio]),.rd-design-page textarea')].filter(e=>e.getBoundingClientRect().height&&!e.disabled&&!e.readOnly)["+str(f['index'])+"]"
    tap(expression);time.sleep(.65);snap(cmd.replace(':','-')+'-'+str(size)+'-field'+str(f['index']),root);dismiss()
  scale(100);tap(selector('.v-sheet-close'))
  if not read("return !!document.querySelector('.rd-command-page');"):menu()
if not read("return !!document.querySelector('.v-command-panel-index-exit');"):
 if read("return !!document.querySelector('button[aria-label=\"Back to Verse menu\"]');"):tap(label('Back to Verse menu'))
tap(selector('.v-command-panel-index-exit'))
