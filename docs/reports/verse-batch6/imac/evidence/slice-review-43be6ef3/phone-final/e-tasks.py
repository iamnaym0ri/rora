from matrix import *
import sys
palette=sys.argv[1];prefix='E-tasks-'+palette;origin=enter(('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' homeRail V1');reset_bridge();tap(label('Open Verse menu'))
sections=read('return [...document.querySelectorAll("button[data-section]")].map(e=>e.dataset.section);');save(prefix+'-inventory',sections)
for section in [x for x in sections if x!='design']:
 tap(selector('button[data-section="'+section+'"]'));time.sleep(.2)
 for size in [100,200]:
  scale(size);snap(prefix+'-'+section+'-'+str(size),'.rd-command-page')
  fields='.rd-command-page input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([disabled]):not([readonly]),.rd-command-page textarea:not([disabled]):not([readonly])'
  count=read('return document.querySelectorAll('+json.dumps(fields)+').length;')
  for i in range(count):keyboard(prefix+'-'+section+'-input-'+str(size)+'-'+str(i),'document.querySelectorAll('+json.dumps(fields)+')['+str(i)+']','.rd-command-page')
 if section=='resources':
  for kind in ['link','text','file']:
   scale(100);tap(selector('button[data-role="resource-create-'+kind+'"]'))
   for size in [100,200]:
    scale(size);fields='[data-role="resource-create-'+kind+'-form"] input:not([type=file]):not([type=checkbox]),[data-role="resource-create-'+kind+'-form"] textarea'
    count=read('return document.querySelectorAll('+json.dumps(fields)+').length;')
    for i in range(count):keyboard(prefix+'-resource-'+kind+'-'+str(size)+'-'+str(i),'document.querySelectorAll('+json.dumps(fields)+')['+str(i)+']','.rd-command-page')
   tap(label('Close create form'))
 tap(label('Back to Verse menu'));scale(100)
leave(prefix,origin)
