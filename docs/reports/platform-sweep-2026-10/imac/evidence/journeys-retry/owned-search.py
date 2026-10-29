import json,time
from phone import *
tap(text('Owned'));tap(label('Open Search your owned verses'))
tap(selector('input[placeholder="Search your owned verses"]'))
assert read('return document.activeElement.value')==''
run(I,'type','anShow');time.sleep(.4);run(I,'dismiss-keyboard')
print(json.dumps(inspect()))
