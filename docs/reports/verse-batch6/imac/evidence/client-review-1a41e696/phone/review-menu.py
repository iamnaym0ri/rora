from matrix import *
import sys
palette=sys.argv[1];prefix='F-menu-'+palette;origin=enter(('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' homeRail V1');reset_bridge();save(prefix+'-origin',origin);tap(label('Open Verse menu'))
for section in ['insights','diagnostics','members','setup','recipe']:
 tap(selector('button[data-section="'+section+'"]'))
 for size in [100,200]:
  scale(size);snap(prefix+'-'+section+'-'+str(size),'.rd-command-page')
  v=read('return [...document.querySelectorAll(".v-command-panel-utility,.v-command-panel-insights-retry,.v-command-panel-members button,[data-role=command-panel-setup-open],.v-command-panel-lifecycle button,.v-command-panel-window-select select")].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute("aria-label"),text:e.innerText,utility:e.classList.contains("v-command-panel-utility"),rect:e.getBoundingClientRect().toJSON()}));');save(prefix+'-targets-'+section+'-'+str(size),v)
  assert all(x['rect']['height']>=44 and x['rect']['width']>=44 for x in v)
  assert all(x['text']=='' and x['label'] and x['label'].startswith(('Refresh ','Open ')) for x in v if x['utility'])
 tap(label('Back to Verse menu'));scale(100)
leave(prefix,origin)
