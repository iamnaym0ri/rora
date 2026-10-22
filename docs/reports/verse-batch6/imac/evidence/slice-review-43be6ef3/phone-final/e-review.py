from matrix import *
import sys
layout,palette=sys.argv[1:3];prefix='E-'+layout+'-'+palette;name=('White Cube' if palette=='whiteCube' else 'Moss Atelier')+' '+layout+' V2'
origin=json.loads((E/(prefix+'-origin.json')).read_text()) if '--resume' in sys.argv else enter(name);reset_bridge();save(prefix+'-origin',origin)
if '--resume' in sys.argv:
 if read("return new URLSearchParams(location.search).has('work');"):tap(selector('.sw-phone-chrome button'))
 run(I,'screenshot',str(A/'private/fresh-resume-root.png'));assert run(I,'app-state')['state']==4
 log({'nativeResetGallery':run(I,'swipe','269','300','269','700','--ms','550')});time.sleep(.4)

for size in [100,200]:scale(size);snap(prefix+'-home-'+str(size),'.sw-phone')
scale(100)
run(I,'screenshot',str(A/'private/fresh-gallery-scroll.png'))
assert run(I,'app-state')['state']==4
log({'nativeGalleryScroll':run(I,'swipe','269','640','269','470','--ms','650','--hold-ms','180')});time.sleep(.4)
work='document.querySelectorAll(".sw-phone-piece")[1]';tap(work,False)
if layout=='promenade':
 run(I,'screenshot',str(A/'private/fresh-horizontal.png'))
 r=read('const e=document.querySelector(".sw-phone-works"),r=e.getBoundingClientRect();return {r:r.toJSON(),x:e.scrollLeft};')
 y=min(700,max(160,r['r']['top']+70));log({'nativeHorizontal':run(I,'swipe','360',str(y),'80',str(y),'--ms','350')});time.sleep(.3)
 work='[...document.querySelectorAll(".sw-phone-works .sw-phone-piece")].find(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.left<150&&r.right>120})'
 tap(work,False)
position=read('return {vertical:document.querySelector("[data-showcase-scroll-owner]").scrollTop,horizontal:document.querySelector(".sw-phone-works")?.scrollLeft};');save(prefix+'-gallery-before',position)
tap(work);time.sleep(.3)
for size in [100,200]:
 scale(size);snap(prefix+'-work-'+str(size),'.sw-phone');keyboard(prefix+'-discussion-'+str(size),selector('textarea[aria-label="Add to the discussion"]'),'.sw-phone')
 tap(selector('[data-role=showcase-discussion] button[aria-label="Reply"]'));keyboard(prefix+'-reply-'+str(size),selector('textarea[aria-label="Write a reply"]'),'.sw-phone');tap(label('Cancel reply'))
scale(100);tap(label('Manage work'));snap(prefix+'-manage','[role=dialog]');tap(label('Close Manage work'))
tap(selector('.sw-phone-chrome button'));time.sleep(.3)
restored=read('return {vertical:document.querySelector("[data-showcase-scroll-owner]").scrollTop,horizontal:document.querySelector(".sw-phone-works")?.scrollLeft};');save(prefix+'-gallery-return',{'before':position,'after':restored})
cmd('showcase:new-work','Add a new work');tap(tb('Advanced details'))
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
