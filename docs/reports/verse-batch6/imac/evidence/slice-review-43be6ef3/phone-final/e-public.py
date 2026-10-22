from matrix import *
tap(tb('Open signed-out gallery fixture'));time.sleep(1.2);reset_bridge()
for size in [100,200]:
 scale(size);v=snap('E-public-home-'+str(size),'.sw-phone');assert v['route'].startswith('/showcase/');assert not exists(label('Open Verse menu'))
scale(100);tap(label('Share wall'));time.sleep(.5);snap('E-public-wall-share','body');save('E-public-proof',read('return window.__B6_DEVICE_FIXTURE__;'))
