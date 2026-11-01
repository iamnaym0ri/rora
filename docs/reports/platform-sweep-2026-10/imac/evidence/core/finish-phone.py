from phone import *
v=read('return {at:new Date().toISOString(),path:location.pathname,headings:[...document.querySelectorAll("h1,h2,h3")].map(e=>e.textContent.trim()).filter(s=>!/^anShow$/.test(s)),retryPresent:[...document.querySelectorAll("button")].some(e=>e.textContent.trim()==="Try again"),searchChars:document.querySelector("input[placeholder=\\"Search commands\\"]")?.value.length};')
(E/'cp-members-settled.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
tap(label('Back to Command Panel'))
tap(label('Exit Verse'))
v=read('return {at:new Date().toISOString(),path:location.pathname,focus:document.activeElement?.tagName,dialogs:document.querySelectorAll("[role=dialog]").length,viewport:visualViewport.height};')
(E/'return-main.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
