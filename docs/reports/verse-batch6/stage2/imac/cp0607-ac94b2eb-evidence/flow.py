from phone import *
import phone

def row(name):return '[...document.querySelectorAll("button.cp-task-row")].find(e=>e.querySelector(".cp-task-row-label")?.textContent.trim()==='+json.dumps(name)+')'
def back():tap(selector('.cp-task-heading button[aria-label="Back"]'))
def scenario(query='',reset=True):
 assert read("return location.origin==='capacitor://b6-reader-fixture.local'&&!!(window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__);")
 log({'fixtureSetupNavigation':query,'resetSyntheticOnly':reset,'notTouchProof':True})
 read("setTimeout(()=>location.assign("+json.dumps('/verse/71?'+('reset=1&'if reset else'')+query)+"),10);return true;")
 reset_bridge();phone._scale_value=None;time.sleep(1)
 assert read('return !!(window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__);')
 if read('return !!window.__CP0607_FIXTURE__;'):
  log({'fixtureHostScaffold':read((E/'host-scaffold.js').read_text())});time.sleep(.3)
def check(name,condition):
 value=read(condition);log({'assertion':name,'value':value});assert value,name;print('PASS '+name,flush=True)
def snapshot(name):
 v=capture(name);assert v['outer']==0,('outer scroll',v['outer']);return v

def receipts(name):
 v=read('const p=window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__;return {requests:p.requests,data:p.data,events:p.events,fileReceipts:p.fileReceipts,operations:p.operations()};')
 (E/(name+'-receipts.json')).write_text(json.dumps(v,indent=2)+'\n');return v

def text(s):return '[...document.querySelectorAll("button,[role=tab]")].find(e=>e.textContent.trim()==='+json.dumps(s)+'&&e.getBoundingClientRect().height&&!e.closest("[inert]"))'
def field(s):return '[...document.querySelectorAll("label")].find(e=>e.firstElementChild?.textContent.trim()==='+json.dumps(s)+'||e.childNodes[0]?.textContent.trim()==='+json.dumps(s)+')?.querySelector("input,textarea")'
