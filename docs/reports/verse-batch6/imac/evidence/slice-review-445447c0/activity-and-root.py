from phone import *
import sys
layout,palette=sys.argv[1:];name=('Kiln Assembly' if palette=='foundry' else 'Open Bench')+({'switchboard':'','stage_forward_rail':' Rail','community_map':' Terraces'}[layout]);prefix='extra-'+layout+'-'+palette
origin=enter(name);reset_bridge();
if read("return document.querySelector('.ch-phone')?.dataset.phoneView;")=='channel':tap(selector('.ch-phone-chrome button[aria-label="Back"]'))
tap('document.querySelectorAll(".ch-phone-channel")[0]');menu();command('activity','stats:channel-activity')
for size in [100,200]:
 scale(size);shot(prefix+'-activity-'+str(size));v=read((E/'hub-geometry.js').read_text().replace('ROOT_SELECTOR',json.dumps('.rd-command-page')));(E/(prefix+'-activity-'+str(size)+'.json')).write_text(json.dumps(v,indent=2));print(prefix+' activity '+str(size),flush=True)
scale(100);tap(label('Back to Verse menu'));tap(label('Back to Verse'));tap(selector('.ch-phone-chrome button[aria-label="Back"]'))
shot(prefix+'-root-before-exit');before=read("return {path:location.pathname,view:document.querySelector('.ch-phone')?.dataset.phoneView};");tap(selector('.ch-phone-chrome button[aria-label="Exit Verse"]'));time.sleep(.3);after=read("return {path:location.pathname,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop,outer:scrollY};");(E/(prefix+'-root-exit.json')).write_text(json.dumps({'origin':origin,'before':before,'after':after,'pass':after['path']==origin['path'] and after['scroll']==origin['scroll']},indent=2));print(after,flush=True)
