from phone import *
palette='daylight'
enter('Daylight Letters');menu();command('Add a reference','reader:add-reference');scale(200);capture(palette+'-resource')
tap(selector('[data-role="resource-title-input"]'));time.sleep(.6);capture(palette+'-resource-keyboard');dismiss();tap(label('Close create form'));scale(100);tap(label('Back to Verse menu'));capture(palette+'-menu-index');tap(selector('[data-role="command-panel-exit-verse"]'));capture(palette+'-menu-exit')

from phone import *
# Focus only; no entered content, save, publication or submit.
for palette in ['night']:
 enter('Daylight Letters' if palette=='daylight' else 'Night Margins');menu();command('Edit curator profile','reader:edit-curator')
 scale(200);capture(palette+'-curator');tap(selector('#rd-curator-name'));time.sleep(.6);capture(palette+'-curator-keyboard');dismiss();tap(label('Close Edit curator profile'));scale(100)
 menu();command('Publish a new work','reader:new-work');scale(200);capture(palette+'-compose');tap(selector('.rd-compose input'));time.sleep(.6);capture(palette+'-compose-keyboard');dismiss();tap("[...document.querySelectorAll('.rd-compose button')].find(e=>e.textContent.trim()==='Cancel')");scale(100);capture(palette+'-compose-returned')
 menu();command('Add a reference','reader:add-reference');scale(200);capture(palette+'-resource')
 tap(selector('[data-role=\"resource-title-input\"]'));time.sleep(.6);capture(palette+'-resource-keyboard');dismiss();tap(label('Close create form'));scale(100);tap(label('Back to Verse menu'));capture(palette+'-menu-index');tap(selector('[data-role=\"command-panel-exit-verse\"]'));capture(palette+'-menu-exit')
