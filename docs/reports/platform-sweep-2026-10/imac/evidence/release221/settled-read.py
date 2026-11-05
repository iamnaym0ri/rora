from phone import *
d=read("return {at:new Date().toISOString(),path:location.pathname,dialogs:document.querySelectorAll('[role=dialog]').length,loading:document.body.innerText.includes('LOADING'),timeoutVisible:document.body.innerText.includes('Can’t reach Rora'),focus:document.activeElement?.tagName};")
(E/'settled-feed.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d))
