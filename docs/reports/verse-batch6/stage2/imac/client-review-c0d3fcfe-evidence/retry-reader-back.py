from flow import *
scene('verse=reading-room-0')
open_command('new work','reader:new-work');snap('retry-reader-clean')
tap(text('Cancel'));snap('retry-reader-clean-cancel')
assert read("return document.querySelector('[data-role=\"command-panel-input\"]').value;")=='new work'
# Use the restored result directly: do not clear/retype an unchanged query.
tap(selector('[data-command-id="reader:new-work"]'));snap('retry-reader-clean-reopen')
swipe_area(selector('.rd-compose'),'right',edge=True);snap('retry-reader-clean-edge')
assert read("return document.querySelector('[data-role=\"command-panel-input\"]').value;")=='new work'
tap(selector('[data-command-id="reader:new-work"]'))
tap(selector('.rd-compose .title'));type_text('Temporary fixture Back draft');snap('retry-reader-dirty-keyboard');dismiss()
swipe_area(selector('.rd-compose'),'right',edge=True);snap('retry-reader-dirty-edge');brief()
