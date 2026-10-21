from phone import *
s=read("return {path:location.pathname,text:document.querySelector('.ch-phone')?.innerText,requests:window.__B6_DEVICE_FIXTURE__?.requests.slice(-15),images:[...document.images].map(e=>({src:e.src,natural:e.naturalWidth})),buttons:[...document.querySelectorAll('button,summary')].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.getAttribute('aria-label'),text:e.innerText}))};")
(E/'current-hub-inspection.json').write_text(json.dumps(s,indent=2));print(json.dumps(s)[:4500])
