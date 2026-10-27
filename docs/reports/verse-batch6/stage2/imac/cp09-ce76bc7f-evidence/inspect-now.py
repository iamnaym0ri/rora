from flow import *
print(json.dumps(read("return {scale:getComputedStyle(document.documentElement).webkitTextSizeAdjust,inline:document.documentElement.style.webkitTextSizeAdjust,body:document.body.innerText,buttons:[...document.querySelectorAll('button')].map(e=>({text:e.innerText,label:e.getAttribute('aria-label')}))};")),flush=True)
