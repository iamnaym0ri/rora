from cp04flow import *
scenario('recipe=channel_hub');scale(200);tap(row('Roles'));tap(row('Helper'));tap(selector('input:not([type=checkbox])'));type_text(' viewport')
p=tap(text('Save role'),False)
# Reach the full action through an internal native scroll while the keyboard stays open.
run(I,'screenshot',str(E/'save-viewport-before-scroll.png'))
v=read("const e=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Save role');return {origin:location.origin,rect:e.getBoundingClientRect().toJSON(),keyboardTop:visualViewport.height};")
assert v['origin']=='capacitor://b6-reader-fixture.local'
assert run(I,'app-state')['state']==4
if v['rect']['bottom']>v['keyboardTop']-10:
 log({'nativeSaveRevealSwipe':run(I,'swipe','350','400','350','290','--ms','350')});time.sleep(.3)
snapshot('role-200-full-save-keyboard')
check('full Save action above keyboard after internal scroll',"const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Save role').getBoundingClientRect();return b.top>100&&b.bottom<visualViewport.height&&document.activeElement.tagName==='INPUT'&&scrollY===0;")
# Discard synthetic unsaved draft by the already tested Rora sheet; never submit.
dismiss();back();tap(text('Discard changes'))
