from phone import *
assert json.loads((E/'remove-readback.json').read_text())['detailStatus']==404
# The focus caches its just-removed item; close it without sending another delete.
if read("return !!document.querySelector('[aria-label=\"Close post\"]');"):tap(label('Close post'))
tap(label('Exit Aesthetic verse'))
print(json.dumps(inspect()))
