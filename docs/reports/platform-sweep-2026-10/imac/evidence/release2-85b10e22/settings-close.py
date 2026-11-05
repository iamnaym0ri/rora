from phone import *
tap(label('Close'))
assert read("return document.querySelectorAll('[role=dialog]').length;")==0
tap(label('Back to settings'));tap(label('Back to Main'));tap(label('Feed'))
d=read('return {at:new Date().toISOString(),path:location.pathname,outer:scrollY,focus:document.activeElement.tagName,dialogs:document.querySelectorAll("[role=dialog]").length};');(E/'settings-closed.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d))
