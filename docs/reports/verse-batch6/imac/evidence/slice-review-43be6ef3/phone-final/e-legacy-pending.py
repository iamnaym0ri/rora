from matrix import *
import sys
appearances=json.loads((E/'legacy-pending-appearances.json').read_text())['appearances']
if '--resume' not in sys.argv:save('legacy-pending-setup',read('const appearances='+json.dumps(appearances)+';'+(E/'legacy-pending-correction.js').read_text()))
for palette,name in [('whiteCube','White Cube'),('mossAtelier','Moss Atelier')]:
 prefix='E-legacy-pending-'+palette
 if palette=='whiteCube' and '--resume' in sys.argv:
  rows=[json.loads(x) for x in (E/'native-events.jsonl').read_text().splitlines()]
  t=[x['target'] for x in rows if 'White Cube homeRail unbound' in x.get('locate','') and x.get('target',{}).get('ok') and x['target'].get('path')=='/main/verses'][-1]
  origin={'path':t['path'],'scroll':t['scrollTop']}
 else:
  origin=enter(name+' homeRail unbound');reset_bridge()
  tap(label('Open Verse menu'));tap(selector('button[data-section="design"]'))
 for size in [100,200]:
  if '--resume' in sys.argv and palette=='whiteCube' and size==100:continue
  scale(size);tap(selector('[data-slot="hero"] .v-command-panel-design-state'),False)
  v=snap(prefix+'-'+str(size),'.rd-command-page');assert 'waiting for review' in v['text'].lower()
 save(prefix+'-response',read('return window.__B6_LEGACY_PENDING_CORRECTION__.changes;'))
 leave(prefix,origin)
save('legacy-pending-cleanup',read('const changes=window.__B6_LEGACY_PENDING_CORRECTION__.changes;window.__B6_LEGACY_PENDING_CORRECTION__.restore();return {restored:true,changes};'))
