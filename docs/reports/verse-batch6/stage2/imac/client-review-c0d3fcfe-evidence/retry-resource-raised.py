from flow import *
snap('retry-resource-raised-list')
assert read("return getComputedStyle(document.documentElement).webkitTextSizeAdjust;")=='112%'
swipe_area(selector('.v-command-panel-body'),'up')
rows=read("return [...document.querySelectorAll('[data-role=\"resource-row\"]')].map(e=>({id:e.dataset.resourceId,role:e.getAttribute('data-role'),text:e.innerText,rect:e.getBoundingClientRect().toJSON()}));")
log({'resourceRowsBefore':rows})
tap(selector('[data-role="resource-row"]'))
snap('retry-resource-raised-detail')
# Edit is lower in this long detail; the helper scrolls natively to its fresh target.
tap(label('Edit resource'));snap('retry-resource-raised-edit')
assert read("return document.querySelector('.v-command-panel-body').scrollTop===0;")
field='document.querySelector("[data-role=resource-edit-form] input")'
initial=read('return ('+field+').value;')
tap(field);snap('retry-resource-raised-keyboard')
tap(label('Save resource'),False);snap('retry-resource-raised-save-visible');dismiss()
assert read('return ('+field+').value;')==initial
back_task();snap('retry-resource-raised-return-detail');back_task();snap('retry-resource-raised-return-list')
receipts('retry-resource-raised-return-list')
assert not read("return window.__CP05_FIXTURE__.requests.some(r=>r.method&&r.method!=='get');")
print('Resource raised OS entry/keyboard/return PASS',flush=True)
