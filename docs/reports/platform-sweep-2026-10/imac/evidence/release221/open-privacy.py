from phone import *
tap(selector('a[href="/privacy"]'))
d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,headings:[...document.querySelectorAll('h1,h2,h3')].map(e=>e.textContent.trim()),links:[...document.querySelectorAll('a')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.textContent.trim(),href:e.getAttribute('href')})),buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.textContent.trim(),label:e.getAttribute('aria-label')}))};")
print(json.dumps(d))
