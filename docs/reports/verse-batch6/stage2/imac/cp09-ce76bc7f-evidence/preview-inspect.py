from flow import *
print(json.dumps(read("return [...document.querySelectorAll('button')].filter(e=>e.innerText.trim()==='Preview').map(e=>({class:e.className,inert:!!e.closest('[inert]'),rect:e.getBoundingClientRect().toJSON(),html:e.outerHTML.slice(0,400)}));")))
