from phone import *
import phone

def row(name):return '[...document.querySelectorAll("button.cp-task-row")].find(e=>e.querySelector(".cp-task-row-label")?.textContent.trim()==='+json.dumps(name)+')'
def back():tap(selector('.cp-task-heading button[aria-label="Back"]'))
def scenario(query='',reset=True):
 assert read("return location.origin==='capacitor://b6-reader-fixture.local'&&!!(window.__CP04_FIXTURE__||window.__CP05_FIXTURE__);")
 log({'fixtureSetupNavigation':query,'resetSyntheticOnly':reset,'notTouchProof':True})
 read("setTimeout(()=>location.assign("+json.dumps('/verse/71?'+('reset=1&'if reset else'')+query)+"),10);return true;")
 reset_bridge();phone._scale_value=None;time.sleep(.8)
 assert read('return !!(window.__CP04_FIXTURE__||window.__CP05_FIXTURE__);')
def check(name,condition):
 value=read(condition);log({'assertion':name,'value':value});assert value,name;print('PASS '+name,flush=True)
def snapshot(name):
 v=capture(name);assert v['outer']==0,('outer scroll',v['outer']);return v

def receipts(name):
 v=read('const p=window.__CP04_FIXTURE__||window.__CP05_FIXTURE__;return {requests:p.requests,data:p.data,events:p.events,fileReceipts:p.fileReceipts,operations:p.operations()};')
 (E/(name+'-receipts.json')).write_text(json.dumps(v,indent=2)+'\n');return v

def text(s):return '[...document.querySelectorAll("button,[role=tab]")].find(e=>e.textContent.trim()==='+json.dumps(s)+'&&e.getBoundingClientRect().height&&!e.closest("[inert]"))'
def field(s):return '[...document.querySelectorAll("label")].find(e=>e.firstElementChild?.textContent.trim()==='+json.dumps(s)+'||e.childNodes[0]?.textContent.trim()==='+json.dumps(s)+')?.querySelector("input,textarea")'
def fixture_file():
 # File provisioning is synthetic setup, NOT native picker evidence.
 r=read("if(!window.__CP05_FIXTURE__)throw Error('fixture only');const b=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0));const file=new File([b],'cp05-isolated.png',{type:'image/png'});const d=new DataTransfer();d.items.add(file);const e=document.querySelector('input[type=file]');e.addEventListener('click',ev=>ev.preventDefault(),{once:true,capture:true});e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));e.files=d.files;e.dispatchEvent(new Event('change',{bubbles:true}));return {name:file.name,size:file.size,type:file.type,origin:location.origin};")
 log({'syntheticFileSetupNotPickerProof':r});time.sleep(.2)
 read("const p=window.__CP05_FIXTURE__;const mod=await import('/assets/verse-cp02-prototype-yZIEumfC.js');const api=Object.values(mod).find(x=>typeof x==='function'&&x.defaults&&typeof x.defaults.adapter==='function');const original=api.defaults.adapter;let prior=null;p.fileReceipts=[];api.defaults.adapter=async c=>{if(c.data instanceof FormData&&c.data.get('file')){const f=c.data.get('file');p.fileReceipts.push({sameObjectAsPrior:prior===f,size:f.size,name:f.name,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('')});prior=f;}return original(c)};return true;")
def native_confirm(labelText):
 # Only on isolated synthetic origin; fresh screenshot and AX lookup.
 assert read("return location.origin==='capacitor://b6-reader-fixture.local';")
 run(I,'screenshot',str(A/'private'/('native-confirm-'+str(time.time_ns())+'.png')))
 assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId')=='com.rorasocial.app'
 found=run(I,'find','--label',labelText);log({'nativeConfirmationLookup':found})
 log({'nativeConfirm':run(I,'tap-element','--label',labelText)});time.sleep(.3)

def operation_wire(state='not_queued',unknown=False):
 # Additional synthetic transport fixture using the published S2-23 packet.
 # Same installed product; only mocked response/data change, no product edit.
 source=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/cp05-round-755fc050/shared/contracts/verseCommandPanel/v1/fixtures/resources.operation.not-queued.json')
 packet=json.loads(source.read_text())['body'];operation=packet['operation']
 operation['admission']['state']=state
 if state in ['decided','withdrawn']:
  operation.pop('outcome',None);operation['resource']['moderationStatus']='refused' if state=='decided' else 'pending'
  if state=='withdrawn':operation['resource']['status']='deleted'
 script="""if(location.origin!=='capacitor://b6-reader-fixture.local'||!window.__CP05_FIXTURE__)throw Error('fixture only');
 const mod=await import('/assets/verse-cp02-prototype-yZIEumfC.js');const api=Object.values(mod).find(x=>typeof x==='function'&&x.defaults&&typeof x.defaults.adapter==='function');if(!api)throw Error('no existing synthetic adapter');
 const packet=PACKET;const original=api.defaults.adapter;api.defaults.adapter=async config=>{const result=await original(config);if(config.method==='get'&&config.url.includes('/resources/operations/')){const p=structuredClone(packet);p.operation.id=config.url.split('/').at(-1);return {...result,data:p};}return result;};
 window.__CP05_FIXTURE__.data.resources.unshift(structuredClone(packet.operation.resource));return {state:packet.operation.admission.state,resourceId:packet.operation.resource.id};""".replace('PACKET',json.dumps(packet))
 log({'syntheticTransportSetupNotLive':read(script)})
