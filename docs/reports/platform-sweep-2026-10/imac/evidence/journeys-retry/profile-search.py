import json
from phone import *
v=read("const d=document.querySelector('[aria-label=\"Edit profile visuals\"]');const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Save changes');return {at:new Date().toISOString(),dialog:!!d,dialogRect:d?.getBoundingClientRect().toJSON(),saveDisabled:b?.disabled,fileCounts:[...document.querySelectorAll('input[type=file]')].map(e=>e.files?.length||0),path:location.pathname,outer:scrollY};")
(E/'profile-editor.json').write_text(json.dumps(v,indent=2)+'\n');run(I,'screenshot',str(A/'private/profile-editor.png'))
assert v['saveDisabled'] and not any(v['fileCounts'])
tap(text('Cancel'));tap(label('Open Search users'))
print(json.dumps(inspect()))
