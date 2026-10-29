from flow import *
tap('[...document.querySelectorAll("button")].find(e=>e.textContent.startsWith("Ember Study"))');snap('retry-studio-dirty')
tap(label('Close Design Studio'));snap('retry-studio-discard-guard')
assert read("return document.querySelector('[role=\"alertdialog\"]').innerText.includes('Discard your local preview?');")
swipe_area(selector('[role="alertdialog"]'),'right',edge=True);snap('retry-studio-guard-edge-isolated')
assert read("return !!document.querySelector('[role=\"alertdialog\"]');")
tap(text('Keep editing'));snap('retry-studio-kept')
assert read("return !!document.querySelector('.dsx')&&!document.querySelector('[role=\"alertdialog\"]')&&document.body.innerText.includes('Ember Study');")
tap(label('Close Design Studio'));tap(text('Discard changes'));snap('retry-studio-discard-return')
assert read("return document.querySelector('[data-role=\"command-panel-input\"]').value;")=='studio'
# Opening from the actual Appearance section must return to that section.
tap(label('Back to Command Panel'));page('design');snap('retry-studio-section-opener');brief()
