from phone import *
run(I,'screenshot',str(A/'private/ordinary-current.png'))
print(json.dumps(read("return {path:location.pathname,origin:location.origin,ready:document.readyState,fixture:!!window.__CP09_FULL__,visibleButtons:[...document.querySelectorAll('button')].filter(e=>{const r=e.getBoundingClientRect();return r.height&&r.width&&r.y>=44&&r.bottom<innerHeight&&!e.closest('[inert]')}).map(e=>({label:e.getAttribute('aria-label'),text:e.innerText.slice(0,60)}))};")))
