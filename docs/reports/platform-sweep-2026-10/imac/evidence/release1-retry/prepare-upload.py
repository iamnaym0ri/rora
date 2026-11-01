from phone import *
import base64
caption='[sweep-test] iPhone Release 1 benign upload 20261029'
v=read("return {path:location.pathname,caption:document.querySelector('[data-role=composer-caption]')?.value,media:document.querySelectorAll('[data-role=media-tile]').length,context:document.querySelector('[data-role=composer-context]')?.textContent};")
assert v['path']=='/verse/aesthetics/compose' and v['caption']=='' and v['media']==0,v
(E/'compose-empty.json').write_text(json.dumps(v,indent=2)+'\n')
tap(selector('[data-role=composer-caption]'));log({'nativeType':run(I,'type',caption)});log({'nativeKeyboardDismiss':run(I,'dismiss-keyboard')})
b64=base64.b64encode((E/'sweep-test-colours.png').read_bytes()).decode()
v=read("""const e=document.querySelector('[data-role=composer-native-file]');if(!e||e.files.length)throw Error('Expected empty input');const p=e[Object.keys(e).find(k=>k.startsWith('__reactProps$'))];if(!p?.onClick)throw Error('Missing input boundary');p.onClick({target:e,currentTarget:e,preventDefault(){},stopPropagation(){}});const b=Uint8Array.from(atob("""+json.dumps(b64)+"""),c=>c.charCodeAt(0));const d=new DataTransfer();d.items.add(new File([b],'sweep-test-colours.png',{type:'image/png',lastModified:1793307600000}));e.files=d.files;e.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,300));return {at:new Date().toISOString(),method:'Inspector file setup through existing NativeFileInput boundary; not picker proof',path:location.pathname,caption:document.querySelector('[data-role=composer-caption]').value,media:document.querySelectorAll('[data-role=media-tile]').length,postDisabled:document.querySelector('[data-role=composer-publish]').disabled};""")
(E/'upload-prepared.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v));run(I,'screenshot',str(A/'private/upload-prepared.png'))
