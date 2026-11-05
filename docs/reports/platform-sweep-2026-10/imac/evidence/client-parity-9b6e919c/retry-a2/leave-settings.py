from phone import *
tap("[...document.querySelectorAll('h1,h2')].find(e=>e.textContent==='Privacy'&&e.getBoundingClientRect().height)")
tap(label('Back to settings'));print(json.dumps(inspect()))
