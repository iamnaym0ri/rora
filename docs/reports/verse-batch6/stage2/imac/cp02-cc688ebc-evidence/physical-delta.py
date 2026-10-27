from cpflow import *
setup('recipe=hub&tier=owner&variant=large200&page=role')
tap(selector('input[aria-label="Role name"]'));time.sleep(2)
v=capture('role-200-first-focus-bundled')
assert v['active']['rect']['bottom']<=v['viewport']['vv']-7 and v['outer']==0
assert read('return document.activeElement.value;')=='Helper'
dismiss();swipe_area(selector('.cp-prototype'),'right',True)
v=capture('role-200-clean-edge-back-bundled');assert 'Edit role' not in v['body'] and 'Overview' in v['body']
setup('recipe=hub&tier=owner&variant=large200&page=role')
tap(selector('input[aria-label="Role name"]'));type_text('X');dismiss()
swipe_area(selector('.cp-prototype'),'right',True)
v=capture('role-200-dirty-guard-bundled');assert 'Keep editing?' in v['body']
tap(text('Keep editing'));v=capture('role-200-draft-kept-bundled');assert any(c.get('value')=='HelperX' for c in v['controls'])
swipe_area(selector('.cp-prototype'),'right',True);tap(text('Discard changes'));v=capture('role-200-dirty-exit-bundled');assert 'Overview' in v['body']
setup('recipe=reader&tier=owner&page=health');tap(selector('[data-target="technical"]'));capture('health-detail-delta');swipe_area(selector('.cp-prototype'),'right',True);v=capture('health-nested-edge-back');assert 'Newest check' in v['body'] and 'Health' in v['body']
setup('recipe=hub&page=recovery&variant=unknown');tap(text('Create room'));capture('production-room-pending');saveproof('production-room-pending')
swipe_area(selector('.cp-prototype'),'right',True);capture('production-room-back')
tap(selector('.cp-review-controls summary'));tap(selector('select[aria-label="Review task"]'));shot('review-task-picker');run(I,'source','--out',str(E/'review-task-picker-ax.json'))
