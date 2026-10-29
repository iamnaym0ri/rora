from flow import *
tap(label('Close Design Studio'));snap('retry-studio-clean-close')
assert read("return document.querySelector('[data-role=\"command-panel-input\"]').value;")=='studio'
tap(selector('[data-command-id="design:studio"]'));swipe_area(selector('.dsx'),'right',edge=True);snap('retry-studio-clean-edge')
assert read("return document.querySelector('[data-role=\"command-panel-input\"]').value;")=='studio'
tap(selector('[data-command-id="design:studio"]'));tap(text('Presets'));snap('retry-studio-presets');brief()
