from fullflow import *
contract=json.loads((E/'retry3-current-panel-contracts.json').read_text())['channel_hub']
# Prior oversized Inspector message did not apply (adapter source checked).
# Transfer exact JSON in bounded chunks with expected-length guards.
import base64
serialized=json.dumps(contract,separators=(',',':'))
offset=read("return window.__CP0607_CONTRACT_TEXT__?.length||0;")
assert offset==2500,offset # observed after timeout, do not resend that applied chunk
for index in range(offset,len(serialized),1500):
 chunk=serialized[index:index+1500]
 encoded=base64.b64encode(chunk.encode()).decode()
 assert read('if(window.__CP0607_CONTRACT_TEXT__.length!=='+str(index)+')throw Error("length mismatch");window.__CP0607_CONTRACT_TEXT__+=atob('+json.dumps(encoded)+');return window.__CP0607_CONTRACT_TEXT__.length;')==index+len(chunk)
# Correct only stale fixture declaration, not product CSS/runtime.
log({'currentContractSetup':read("""if(location.origin!=='capacitor://b6-reader-fixture.local')throw Error('fixture only');
const m=await import('/assets/vendor-CepXsr3e.js');const api=Object.values(m).find(x=>typeof x==='function'&&x.defaults&&typeof x.defaults.adapter==='function');const prior=api.defaults.adapter;
const contract=JSON.parse(window.__CP0607_CONTRACT_TEXT__);api.defaults.adapter=async c=>{const r=await prior(c);const path=new URL(c.url,location.href).pathname;if(/^\/verses\/enter\//.test(path)){const d=structuredClone(r.data);for(const m of [d.manifest,d.verse?.manifest])if(m){m.runtime={...m.runtime,commandPanel:structuredClone(contract)};}window.__CP0607_ENTER_REBOUND__={path,contractVersion:contract.contractVersion};return {...r,data:d};}return r;};return {contractVersion:contract.contractVersion,scope:'existing full-host fixture enter only'};""")})
read("history.pushState({},'', '/main/verses');dispatchEvent(new PopStateEvent('popstate'));return true;");time.sleep(.6)
read("history.pushState({},'', '/verse/foundry-switchboard');dispatchEvent(new PopStateEvent('popstate'));return true;");time.sleep(1)
scale(200);tap(label('Open Verse menu'));tap(selector('button[data-section="recipe"]'));fullcapture('full-hub-current-contract-list-200')
exec((E/'retry3-full-hub-form.py').read_text())
