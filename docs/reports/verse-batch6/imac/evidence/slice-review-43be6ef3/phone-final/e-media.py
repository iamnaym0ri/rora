from matrix import *
for palette in ['whiteCube','mossAtelier']:
 prefix='E-media-'+palette;origin=enter(('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' homeRail V2');reset_bridge()
 for size in [100,200]:scale(size);snap(prefix+'-home-'+str(size),'.sw-phone')
 scale(100);tap(selector('button[aria-label^="Open An Extremely Long"]'))
 for size in [100,200]:scale(size);snap(prefix+'-portrait-'+str(size),'.sw-phone')
 scale(100);tap(selector('.sw-phone-chrome button'));tap(label('Open Winter Ledger'));snap(prefix+'-unavailable','.sw-phone');leave(prefix,origin)
