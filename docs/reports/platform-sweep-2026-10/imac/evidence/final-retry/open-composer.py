from phone import *
tap(label('Verse Hub'));tap(text('Owned'));tap(label('Open Search your owned verses'))
tap('[...document.querySelectorAll(\'input[placeholder="Search your owned verses"]\')].find(e=>e.getBoundingClientRect().width>0&&!e.closest("[inert]"))')
assert read('return document.activeElement.value==="";')
run(I,'type','anShow');time.sleep(.5);run(I,'dismiss-keyboard')
tap(label('Preview anShow'));tap(text('Enter'))
tap(label('Open Verse menu'));tap(text('Content and identity'));tap(selector('button[data-command-id="showcase:new-work"]'))
print(json.dumps(inspect()))
