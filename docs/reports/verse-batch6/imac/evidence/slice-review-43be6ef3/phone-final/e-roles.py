from matrix import *
for role in ['member','visitor']:
 prefix='E-role-'+role;origin=enter('White Cube homeRail '+role);reset_bridge();tap(selector('.sw-phone-piece'));time.sleep(.3)
 assert not exists(label('Manage work'));tap(label('Open Verse menu'))
 for size in [100,200]:
  scale(size);v=snap(prefix+'-'+str(size),'.rd-command-page');assert 'Exit Verse' in v['text'];assert not any(x in v['text'] for x in ['Add a new work','Edit wall statement','Design Studio'])
 scale(100);tap(tb('Your resources' if role=='member' else 'About this Verse'));snap(prefix+'-task','.rd-command-page');leave(prefix,origin)
