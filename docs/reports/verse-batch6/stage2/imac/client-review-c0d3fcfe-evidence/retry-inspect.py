from flow import *
snap('retry-current');brief()
print(json.dumps(read("return {active:document.activeElement.outerHTML,dialogs:[...document.querySelectorAll('[role=dialog]')].map(e=>e.innerText)};")))
