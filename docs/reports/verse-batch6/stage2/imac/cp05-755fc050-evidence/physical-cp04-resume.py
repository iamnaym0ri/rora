from cp05flow import *
# Prior400 settled already; no repeat write. Initial assertion imposed25px
# padding missing from this supplied fixture. Judge its actual113..896 scroller;
# ordinary full-host safe area carries separately, not certified by this fixture.
check('400 notice within fixture scroller',"return [...document.querySelectorAll('.cp-task-page p[role=status]')].some(e=>e.innerText&&e.getBoundingClientRect().top>=113&&e.getBoundingClientRect().bottom<=896);")
check('400 retained onePUT',"return document.querySelector('input:not([type=checkbox])').value==='HelperXYZ'&&window.__CP04_FIXTURE__.requests.filter(r=>r.method==='put').length===1;")
tap(selector('input:not([type=checkbox])'));type_text('Q');type_text('R');snapshot('role-refused-continued-typing-100')
check('400 continuous typing focus',"return document.activeElement?.tagName==='INPUT'&&document.activeElement.value==='HelperXYZQR';");dismiss()

for variant,recipe,size in [('role-in-use','showcase_wall',100),('revision-conflict','channel_hub',200)]:
 scenario('family=cp04&variant='+variant+'&recipe='+recipe)
 tap(row('Roles'));tap(row('Helper'));scale(size)
 tap(selector('input:not([type=checkbox])'));type_text('XYZ');snapshot(variant+'-typing-'+str(size));dismiss()
 tap(text('Save role'));time.sleep(.3)
 v=snapshot(variant+'-settled-'+str(size));receipts(variant+'-settled-'+str(size))
 check('notice automatically visible '+variant,"return [...document.querySelectorAll('.cp-task-page p[role=status]')].some(e=>e.innerText&&e.getBoundingClientRect().top>=100&&e.getBoundingClientRect().bottom<=innerHeight+1);")
 check('draft and one PUT '+variant,"return document.querySelector('input:not([type=checkbox])').value==='HelperXYZ'&&window.__CP04_FIXTURE__.requests.filter(r=>r.method==='put').length===1;")
 tap(selector('input:not([type=checkbox])'));type_text('Q');type_text('R');snapshot(variant+'-continued-typing-'+str(size))
 check('continuous typing focus '+variant,"return document.activeElement?.tagName==='INPUT'&&document.activeElement.value==='HelperXYZQR'&&window.__CP04_FIXTURE__.requests.filter(r=>r.method==='put').length===1;")
 dismiss()
scenario('family=cp04&recipe=showcase_wall&page=reports');tap(row('Price list'));tap(text('Remove resource'));tap(selector('textarea'));type_text('Saved synthetic decision note');dismiss();tap(text('Confirm content change'));time.sleep(.3)
for action in ['Restore resource','Remove resource']:
 tap(text(action));snapshot('final-'+action.split()[0].lower()+'-no-note')
 check('final '+action+' has no unsupported note',"return !document.querySelector('textarea[aria-label=\"Report decision note\"]')&&document.body.innerText.includes('The previous report decision and its note stay unchanged.');")
 tap(text('Confirm content change'));time.sleep(.3);snapshot('final-'+action.split()[0].lower()+'-result');receipts('final-'+action.split()[0].lower())
 check('decision retained '+action,"const p=window.__CP04_FIXTURE__;const b=p.requests.filter(r=>r.method==='patch').at(-1).body;return Object.keys(b).length===1&&Object.hasOwn(b,'resolution_action')&&p.data.reports.some(r=>r.resolution_note==='Saved synthetic decision note');")
swipe_area('document.querySelector(".cp-prototype-body")','right',edge=True);snapshot('final-report-edge-back')
