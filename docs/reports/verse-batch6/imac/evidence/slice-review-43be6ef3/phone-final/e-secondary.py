from matrix import *
import sys
palette=sys.argv[1];prefix='E-secondary-'+palette;origin=enter(('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' homeRail V2');reset_bridge();tap(selector('.sw-phone-piece'));time.sleep(.3)
for size in [100,200]:
 scale(size);tap(selector('[data-role=showcase-discussion] button[aria-label="Edit"]'));keyboard(prefix+'-edit-'+str(size),selector('textarea[aria-label="Edit comment"]'),'.sw-phone');tap(label('Cancel edit'))
scale(100);tap(label('Open Verse menu'))
for size in [100,200]:scale(size);keyboard(prefix+'-menu-search-'+str(size),selector('[data-role=command-panel-input]'),'.rd-command-page')
scale(100);cmd('showcase:open-materials','Open materials');tap(tb('Notes'));tap(selector('.sw-mat'))
for size in [100,200]:scale(size);snap(prefix+'-note-'+str(size),'[role=dialog]')
tap('document.querySelector(".sw-note-head button")');leave(prefix,origin)
