import json
from phone import *
# Only the owner-controlled account30 search result; no friendship/message control.
v=read("const e=[...document.querySelectorAll('[role=dialog] button')].find(e=>e.textContent.trim()==='@mr.jjhack3r');if(!e)return null;let f=e[Object.keys(e).find(k=>k.startsWith('__reactFiber'))];let out=[];for(let i=0;f&&i<9;i++,f=f.return)if(f.key)out.push(f.key);return {keys:out,query:document.querySelector('input[aria-label=\"Search users\"]')?.value};")
assert v and v['query']=='mr.jj';print(json.dumps(v))
tap(text('@mr.jjhack3r'))
print(json.dumps({'path':read('return location.pathname'),'method':'native search-result tap'}))
