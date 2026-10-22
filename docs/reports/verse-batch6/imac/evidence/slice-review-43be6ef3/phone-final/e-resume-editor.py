from matrix import *
layout='homeRail';palette='whiteCube';prefix='E-homeRail-whiteCube'
origin=json.loads((E/(prefix+'-origin.json')).read_text())
assert exists(selector('.sw-compose'))
for size in [100,200]:
 scale(size);snap(prefix+'-editor-'+str(size),'.sw-compose')
 fields=read('return [...document.querySelectorAll(".sw-compose input:not([type=file]):not([type=checkbox]),.sw-compose textarea")].map(e=>e.id);')
 for id in fields if layout=='homeRail' else [x for x in fields if x in ['sw-compose-title','sw-compose-process']]:keyboard(prefix+'-'+id+'-'+str(size),'document.getElementById('+json.dumps(id)+')','.sw-phone')
tap(label('Close editor and keep draft'));scale(100)
cmd('showcase:edit-statement','Edit wall statement')
for size in [100,200]:scale(size);keyboard(prefix+'-statement-'+str(size),selector('#sw-wall-statement'),'.sw-phone')
tap(label('Close statement and keep draft'));scale(100)
cmd('design:studio','Design Studio')
for size in [100,200]:scale(size);snap(prefix+'-studio-'+str(size),'.rd-studio-page')
scale(100);tap(label('Open design map'));tap(selector('button[data-section="wall_canvas"]'));tap(tb('Edit'))
for size in [100,200]:scale(size);keyboard(prefix+'-studio-color-'+str(size),selector('.dsx-prop[data-property="wallBackground"] .stc-hex input'),'.rd-studio-page')
tap(label('Close Design Studio'));leave(prefix,origin)
