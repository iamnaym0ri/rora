from phone import *
tap('[...document.querySelectorAll(\'input[placeholder="Search your owned verses"]\')].find(e=>e.getBoundingClientRect().width>0&&!e.closest("[inert]"))')
assert read('return document.activeElement?.placeholder==="Search your owned verses"&&document.activeElement.value==="";')
run(I,'type','anShow');time.sleep(.4);run(I,'dismiss-keyboard')
print(json.dumps(inspect()))
