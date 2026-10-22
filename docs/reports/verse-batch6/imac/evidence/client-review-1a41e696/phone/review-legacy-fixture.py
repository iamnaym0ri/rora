from matrix import *
for palette,name in [('whiteCube','White Cube'),('mossAtelier','Moss Atelier')]:
 prefix='F-unbound-'+palette;origin=enter(name+' homeRail unbound');reset_bridge();save(prefix+'-origin',origin)
 for size in [100,200]:scale(size);snap(prefix+'-home-'+str(size),'.sw-phone')
 scale(100);tap(label('Open Verse menu'));tap(selector('button[data-section="design"]'))
 for size in [100,200]:
  scale(size);tap(selector('[data-slot="hero"] .v-command-panel-design-state'),False);v=snap(prefix+'-held-'+str(size),'.rd-command-page');assert 'waiting for review' in v['text'].lower()
 leave(prefix,origin)
