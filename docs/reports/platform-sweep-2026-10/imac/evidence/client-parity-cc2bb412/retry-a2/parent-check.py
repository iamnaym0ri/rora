import importlib.util
from phone import *
spec=importlib.util.spec_from_file_location('fp',E/'fixture-phone.py');fp=importlib.util.module_from_spec(spec);spec.loader.exec_module(fp)
def button(s):return '[...document.querySelectorAll("button")].find(e=>e.textContent.trim()==='+json.dumps(s)+')'
def box(s):return '[...document.querySelectorAll("label")].find(e=>e.textContent.trim()==='+json.dumps(s)+')'
def wait_for(js):
 for _ in range(30):
  if fp.frame_read(js):return
  time.sleep(.2)
 raise Exception('fixture condition missing '+js)
assert fp.frame_read('return window.__PS_NATIVE_MOCK__===true;')
fp.frame_read('window.fixtureDataUnknown=true;return true;')
fp.ftap(box('Profile picture reference'));fp.ftap(button('Review data deletion'))
fp.ftap(box('I confirm deletion of only the selected data.'));fp.ftap(button('Confirm delete selected data'))
wait_for('return !!'+button('Retry original deletion')+';')
first=fp.frame_read("return window.fixtureCalls.filter(c=>c.method==='post');")
assert len(first)==1
shot('14-parent-retry-unknown')
fp.frame_read('window.fixtureDataUnknown=false;window.fixtureStatusFail=true;return true;')
fp.ftap(button('Retry original deletion'))
wait_for('return !!'+button('Check deletion status')+'&&!'+button('Check deletion status')+'.disabled;')
blocked=fp.frame_read("return {posts:window.fixtureCalls.filter(c=>c.method==='post').length,retry:!!"+button('Retry original deletion')+",text:document.body.innerText};")
assert blocked['posts']==1 and not blocked['retry'];shot('15-parent-status-unavailable')
fp.frame_read('window.fixtureStatusFail=false;return true;');fp.ftap(button('Check deletion status'))
wait_for('return !!'+button('Retry original deletion')+';')
n=fp.frame_read('return window.fixtureCalls.length;');fp.ftap(button('Retry original deletion'))
wait_for("return !!document.querySelector('[aria-label=\"Data deletion result\"]');")
result=fp.frame_read("return {calls:window.fixtureCalls.slice("+str(n)+"),posts:window.fixtureCalls.filter(c=>c.method==='post'),text:document.body.innerText,errors:window.__psErrors,denied:window.__psDenied,nativeCalls:window.__PS_NATIVE_CALLS__||[]};")
assert len(result['posts'])==2;assert result['posts'][0]['operationId']==result['posts'][1]['operationId'];assert result['posts'][0]['body']==result['posts'][1]['body'];assert result['calls'][0]['method']=='get' and '/operations/' in result['calls'][0]['url'];assert not result['errors'] and not result['denied'] and not result['nativeCalls'];shot('16-parent-retry-result')
(E/'parent-retry-proof.json').write_text(json.dumps({'first':first,'statusUnavailable':blocked,'result':result},indent=2)+'\n');print(json.dumps({'mockPosts':2,'sameOperationPayload':True,'freshStatusFirst':True,'unavailableStatusPreventedPost':True}))
