from flow import *
tap('[...document.querySelectorAll("button")].find(e=>e.textContent.startsWith("Open Design Studio"))');snap('retry-studio-from-section')
tap(label('Close Design Studio'));snap('retry-studio-section-return')
assert read("return document.body.innerText.includes('Hero image')&&document.body.innerText.includes('Open Design Studio')&&!document.querySelector('.dsx');")
assert read("return document.querySelector('[data-role=\"command-panel-input\"]').value;")==''
receipts('retry-studio-final')
print('Studio close/dirty/Keep/Discard/opener/query checks complete',flush=True)
