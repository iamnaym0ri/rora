import importlib.util
from phone import *
spec=importlib.util.spec_from_file_location('fp',E/'fixture-phone.py');fp=importlib.util.module_from_spec(spec);spec.loader.exec_module(fp)
def wait_for(js):
 for i in range(25):
  if fp.frame_read(js):return
  time.sleep(.2)
 raise Exception('fixture condition missing: '+js)
# Native tap opens a synthetic thread; no real account or request is involved.
fp.ftap('document.querySelector(".main-thread-row")')
wait_for("return !!document.querySelector('.main-chat-attach-input');")
setup=fp.frame_read("""const e=document.querySelector('textarea[aria-label="Message"]');if(e){Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'[sweep-test] isolated image');e.dispatchEvent(new Event('input',{bubbles:true}));}const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillRect(0,0,8,8);const blob=await new Promise(r=>c.toBlob(r));const d=new DataTransfer();d.items.add(new File([blob],'shape.png',{type:'image/png'}));const f=document.querySelector('.main-chat-attach-input');f.files=d.files;f.dispatchEvent(new Event('change',{bubbles:true}));return{network:window.__psDenied,nativeMock:window.__PS_NATIVE_MOCK__};""")
assert setup['nativeMock'] and not setup['network']
fp.ftap('document.querySelector('+json.dumps('[aria-label="Send message"]')+')')
wait_for('return !!window.fixtureFinishStage;')
pending=fp.frame_read("return{text:document.querySelector('.main-chat-row.is-pending')?.innerText,serverRows:window.fixtureState.rows.length};")
shot('10-main-pending');assert pending['serverRows']==0
fp.frame_read('await window.fixtureFinishStage();return true;');wait_for('return !!window.fixtureFinishSend;')
fp.frame_read('window.fixtureFinishSend();return true;');wait_for('return window.fixtureState.rows.length===1;')
checking=fp.frame_read("return{text:document.querySelector('.main-chat-row')?.innerText,images:document.querySelectorAll('.main-chat-row img').length};")
assert not any(x in (checking['text'] or '') for x in ['Checking media','Awaiting review','Delivering'])
shot('11-main-checking')
fp.frame_read("window.fixtureVerdict('failed');document.dispatchEvent(new Event('visibilitychange'));return true;")
wait_for("return document.body.innerText.includes(\"Couldn't be sent\");")
failed=fp.frame_read("return{text:document.querySelector('.main-chat-row-status')?.innerText,buttons:[...document.querySelectorAll('.main-chat-row-status button')].map(e=>({text:e.innerText,rect:e.getBoundingClientRect().toJSON()})),errors:window.__psErrors,denied:window.__psDenied,nativeCalls:window.__PS_NATIVE_CALLS__||[]};")
shot('12-main-failed');assert [v['text'] for v in failed['buttons']]==['Retry','Remove']
assert not failed['errors'] and not failed['denied'] and not failed['nativeCalls']
(E/'main-states-proof.json').write_text(json.dumps({'setup':setup,'pending':pending,'checking':checking,'failed':failed},indent=2)+'\n');print(json.dumps({'pending':pending,'checking':checking,'failed':failed}))
