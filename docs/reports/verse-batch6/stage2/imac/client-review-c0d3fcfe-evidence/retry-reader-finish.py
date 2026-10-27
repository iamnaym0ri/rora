from flow import *
assert read("return !!document.querySelector('[role=\"alertdialog\"]');")
tap(text('Keep draft'));snap('retry-reader-kept')
assert read("return document.querySelector('.rd-compose .title').value;")=='Temporary fixture Back draft'
tap(text('Cancel'));snap('retry-reader-cancel-dirty-guard');tap(text('Discard draft'));snap('retry-reader-discard-query-return')
assert read("return document.querySelector('[data-role=\"command-panel-input\"]').value;")=='new work'
tap(selector('[data-command-id="reader:new-work"]'));snap('retry-reader-discard-reopened-empty')
assert read("return document.querySelector('.rd-compose .title').value;")==''
swipe_area(selector('.rd-compose'),'right',edge=True)
receipts('retry-reader-final')
assert not read("return window.__CP09_FULL__.requests.some(r=>['patch','put','delete'].includes(r.method)||(r.method==='post'&&r.path.includes('/works')));")
print('Reader clean Cancel/edge dirty guard Keep exact draft Discard search return PASS',flush=True)
