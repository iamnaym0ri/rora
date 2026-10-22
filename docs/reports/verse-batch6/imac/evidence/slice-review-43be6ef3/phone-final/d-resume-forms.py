from matrix import *
prefix='D-switchboard-porcelain'
origin=json.loads((E/(prefix+'-origin.json')).read_text())
scale(100)
if exists(tb('Close profile')):tap(tb('Close profile'))
if exists(tb('Discard changes')):tap(tb('Discard changes'))
if exists(selector('.sbw-context-close')):tap(selector('.sbw-context-close'))
for title in ['Create room','Edit room','Create channel','Edit channel']:
 tap(label('Open Verse menu'));tap(selector('[data-role=command-panel-input]'));type_text(title);dismiss();tap('[...document.querySelectorAll("[data-role=command-panel-item]")].find(e=>e.innerText.toLowerCase().includes('+json.dumps(title.lower())+'))')
 for size in [100,200]:
  scale(size);snap(prefix+'-'+title.replace(' ','-')+'-'+str(size),'[data-role=action-sheet]')
  count=read("return document.querySelectorAll('[data-role=action-sheet] input:not([type=checkbox])').length;")
  for i in range(count):keyboard(prefix+'-'+title.replace(' ','-')+'-'+str(size)+'-'+str(i),'document.querySelectorAll("[data-role=action-sheet] input:not([type=checkbox])")['+str(i)+']','[data-role=action-sheet]')
 tap(selector('[data-role=action-sheet] button[aria-label="Cancel"]'));scale(100)
leave(prefix,origin)
