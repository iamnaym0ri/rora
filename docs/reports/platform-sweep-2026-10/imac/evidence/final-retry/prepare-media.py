from phone import *
import base64
assert not (E/'media-prepared.json').exists(),'Inspect existing preparation; do not repeat'
assert read('return location.pathname==="/verse/anshow/feed"&&document.querySelector("#sw-compose-title")?.value===""&&document.querySelector("#sw-compose-file")?.files.length===0;')
tap(selector('#sw-compose-title'));run(I,'type','[sweep-test] iPhone media audit 20261029');run(I,'dismiss-keyboard')
b64=base64.b64encode((E/'sweep-test-colours.png').read_bytes()).decode()
v=read("""const e=document.querySelector('#sw-compose-file');if(!e||e.files.length)throw Error('Expected empty new composer input');const p=e[Object.keys(e).find(k=>k.startsWith('__reactProps$'))];if(!p?.onClick)throw Error('Missing existing input boundary');p.onClick({target:e,currentTarget:e,preventDefault(){},stopPropagation(){}});const b=Uint8Array.from(atob("""+json.dumps(b64)+"""),c=>c.charCodeAt(0));const d=new DataTransfer();d.items.add(new File([b],'sweep-test-colours.png',{type:'image/png',lastModified:1793242800000}));e.files=d.files;e.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,300));return {at:new Date().toISOString(),method:'Inspector fixture setup through existing NativeFileInput onClick boundary and normal change event; not native picker selection',title:document.querySelector('#sw-compose-title').value,file:{name:e.files[0]?.name,size:e.files[0]?.size,type:e.files[0]?.type},preview:!!document.querySelector('.sw-art img')};""")
assert v['file']['type']=='image/png' and v['preview'],v
(E/'media-prepared.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v));print(json.dumps(inspect()))
