from phone import *
d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,text:document.querySelector('.main-settings-content')?.innerText,links:[...document.querySelectorAll('a')].filter(e=>e.getBoundingClientRect().height).map(e=>({text:e.textContent.trim(),href:e.getAttribute('href'),rect:e.getBoundingClientRect().toJSON()}))};")
print(json.dumps(d))
