from matrix import *
origin={'path':'/main/verses','scroll':6341}
assert read("return location.pathname==='/verse/gallery-homerail-whitecube-member-v2/feed';")
leave('E-role-member',origin)
prefix='E-role-visitor';origin=enter('White Cube homeRail visitor');reset_bridge();tap(selector('.sw-phone-piece'));time.sleep(.3)
assert not exists(label('Manage work'));tap(label('Open Verse menu'))
for size in [100,200]:
 scale(size);v=snap(prefix+'-'+str(size),'.rd-command-page');assert 'Exit Verse' in v['text'];assert not any(x in v['text'] for x in ['Add a new work','Edit wall statement','Design Studio'])
scale(100);tap(tb('About this Verse'));snap(prefix+'-task','.rd-command-page');leave(prefix,origin)
reset_bridge()
for script in ['e-media.py','d-inline-final.py','e-text-probe.py','e-legacy-pending.py']:
 print('START '+script,flush=True)
 r=subprocess.run(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/script)])
 if r.returncode:raise SystemExit(r.returncode)
 print('PASS '+script,flush=True)
