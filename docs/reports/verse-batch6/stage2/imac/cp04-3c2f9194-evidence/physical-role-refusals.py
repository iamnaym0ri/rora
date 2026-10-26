from cp04flow import *
for variant in ['revision-conflict','role-refused','role-in-use']:
 scenario('recipe=reader&variant='+variant)
 tap(row('Roles'));tap(row('Helper'));tap(selector('input:not([type=checkbox])'));type_text('Z')
 dismiss();tap(text('Save role'));time.sleep(.3)
 v=snapshot(variant+'-after-save');receipts(variant+'-after-save')
 statuses=[s for s in v['statuses'] if s['text']]
 print(json.dumps({'variant':variant,'noticeRects':statuses,'scrollers':v['scrollers']}),flush=True)
 # Reveal the existing notice with native internal scrolling, not a DOM scroll.
 for _ in range(10):
  if read("return [...document.querySelectorAll('.cp-task-page [role=status]')].some(e=>e.innerText && e.getBoundingClientRect().top>=127 && e.getBoundingClientRect().top<700);"):break
  swipe_area('document.querySelector(".cp-prototype-body")','down')
 snapshot(variant+'-notice-revealed')
 check(variant+' draft retained',"return document.querySelector('input:not([type=checkbox])').value.includes('Z') && window.__CP04_FIXTURE__.requests.filter(r=>r.method==='put').length===1;")
