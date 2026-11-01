import json,time
from phone import *
assert read("return location.pathname")== '/profile/mr.jj'
tap(text('Block'));time.sleep(.3)
v=read("return {at:new Date().toISOString(),path:location.pathname,viewport:{w:innerWidth,h:innerHeight},outer:scrollY,dialogs:[...document.querySelectorAll('[role=dialog]')].map(e=>({label:e.getAttribute('aria-label'),rect:e.getBoundingClientRect().toJSON(),position:getComputedStyle(e).position,buttons:[...e.querySelectorAll('button')].map(b=>({label:b.getAttribute('aria-label'),text:b.textContent.trim(),rect:b.getBoundingClientRect().toJSON()}))})),visibleErrors:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent.slice(0,160))};")
(E/'block-walk.json').write_text(json.dumps(v,indent=2)+'\n');run(I,'screenshot',str(A/'private/block-walk.png'));print(json.dumps(v))
