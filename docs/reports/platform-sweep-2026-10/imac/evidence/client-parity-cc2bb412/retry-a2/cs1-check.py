import importlib.util
from phone import *
spec=importlib.util.spec_from_file_location('fp',E/'fixture-phone.py');fp=importlib.util.module_from_spec(spec);spec.loader.exec_module(fp)
fp.frame_read('''for(const [s,v] of [['input:not([type]),input[type=text]','[sweep-test] title stays'],['textarea','[sweep-test] description stays']]){const e=document.querySelector(s);Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));}const e=document.querySelector('input[type=file]');const d=new DataTransfer();d.items.add(new File(['%PDF-1.4\\n[sweep-test] inert fixture'],'shape.pdf',{type:'application/pdf'}));e.files=d.files;e.dispatchEvent(new Event('change',{bubbles:true}));return true;''')
fp.ftap('[...document.querySelectorAll("button")].find(e=>e.textContent.trim()==="Upload resource")')
r=fp.frame_read('''return{text:document.body.innerText,title:document.querySelector('input:not([type]),input[type=text]').value,description:document.querySelector('textarea').value,files:document.querySelector('input[type=file]').files.length,posts:window.fixtureCalls.filter(c=>c.method==='post').length,errors:window.__psErrors,denied:window.__psDenied};''')
assert 'This file is too large to check.' in r['text'];assert r['posts']==1 and r['files']==0;assert r['title']=='[sweep-test] title stays';shot('13-cs1-refusal')
fp.ftap('[...document.querySelectorAll("button")].find(e=>e.textContent.trim()==="Upload resource")')
r2=fp.frame_read("return{text:document.body.innerText,posts:window.fixtureCalls.filter(c=>c.method==='post').length};")
assert r2['posts']==1 and 'Choose a file to upload.' in r2['text'];assert not r['errors'] and not r['denied'];(E/'cs1-proof.json').write_text(json.dumps({'refusal':r,'secondTap':r2},indent=2)+'\n');print(json.dumps({'posts':r2['posts'],'fileCleared':True,'draftRetained':True}))
