from phone import *
tap("[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Back'&&e.getBoundingClientRect().height&&e.getBoundingClientRect().y<150&&!e.closest('[inert]'))")
time.sleep(.5)
p=read('return location.pathname;')
assert p=='/settings',p
tap(label('Back to settings'));tap(label('Back to Main'));time.sleep(.4);tap(label('Feed'))
print(json.dumps({'at':read('return new Date().toISOString();'),'path':read('return location.pathname;')}))
