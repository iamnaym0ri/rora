from phone import *
from header_probe import control,enter_work
# Finish Ink's already-captured adjacent-control check, then its shared grid consumers.
tap(label('Close Command Panel'));control(100);tap(selector('.rd-phone-back'));tap(text('Next fixture'));time.sleep(.6);reset_bridge()
for slug in ['reading-room-0','broadsheet-0']:
 assert slug in read('return location.pathname;')
 enter_work();control(200)
 tap(selector('.rd-phone-paper button:nth-child(2)'));assert read('return document.querySelector(".rd-phone-paper button:nth-child(2)").getAttribute("aria-pressed");')=='true'
 capture(slug+'-paper-200');tap(selector('.rd-phone-paper button:first-child'))
 tap(label('Work options'));capture(slug+'-options-200');tap(label('Close Work options'))
 tap(label('Open Verse menu'));capture(slug+'-panel-200');tap(label('Close Command Panel'))
 capture(slug+'-adjacent-return-200');control(100);tap(selector('.rd-phone-back'));tap(text('Next fixture'));time.sleep(.6);reset_bridge()
# Same header menu adjacent to the expanded Back target in the other two recipes.
for slug in ['foundry-switchboard','gallery-promenade-whitecube-owner-v2']:
 assert slug in read('return location.pathname;')
 tap(label('Open Verse menu'));capture(slug+'-menu');tap(label('Close Command Panel'));capture(slug+'-menu-return')
 if slug=='foundry-switchboard':tap(text('Next fixture'));time.sleep(.6);reset_bridge()
print('ADJACENT_CONTROLS_COMPLETE',flush=True)
