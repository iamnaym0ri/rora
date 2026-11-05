import importlib.util
from phone import *
spec=importlib.util.spec_from_file_location('fp',E/'fixture-phone.py');fp=importlib.util.module_from_spec(spec);spec.loader.exec_module(fp)
fp.frame_read('''const t=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'[sweep-test] channel draft stays');t.dispatchEvent(new Event('input',{bubbles:true}));const e=document.querySelector('input[type=file]');const d=new DataTransfer();d.items.add(new File(['%PDF-1.4\\n[sweep-test] inert fixture'],'shape.pdf',{type:'application/pdf'}));e.files=d.files;e.dispatchEvent(new Event('change',{bubbles:true}));return true;''')
for _ in range(15):
 r=fp.frame_read("return {text:document.body.innerText,posts:window.fixtureCalls.filter(c=>c.method==='post').length,sendDisabled:document.querySelector('[aria-label=\"Send message\"]')?.disabled,errors:window.__psErrors,denied:window.__psDenied};")
 if "this file can't be used" in r['text']:break
 time.sleep(.2)
assert "this file can't be used" in r['text'] and r['posts']==1 and r['sendDisabled'];assert not r['errors'] and not r['denied'];shot('20-hub-refusal');(E/'hub-refusal.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
