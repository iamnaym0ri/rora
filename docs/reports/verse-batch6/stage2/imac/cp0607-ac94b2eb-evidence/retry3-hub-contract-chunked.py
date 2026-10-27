from fullflow import *
contract=json.loads((E/'retry3-current-panel-contracts.json').read_text())['channel_hub']
# Prior oversized Inspector message did not apply (adapter source checked).
# Transfer exact JSON in bounded chunks with expected-length guards.
serialized=json.dumps(contract,separators=(',',':'))
read("if(location.origin!=='capacitor://b6-reader-fixture.local')throw Error('fixture only');window.__CP0607_CONTRACT_TEXT__='';return true;")
for offset in range(0,len(serialized),2500):
 chunk=serialized[offset:offset+2500]
 assert read('if(window.__CP0607_CONTRACT_TEXT__.length!=='+str(offset)+')throw Error("length mismatch");window.__CP0607_CONTRACT_TEXT__+='+json.dumps(chunk)+';return window.__CP0607_CONTRACT_TEXT__.length;')==offset+len(chunk)
# Correct only stale fixture declaration, not product CSS/runtime.
log({'currentContractSetup':read("""if(location.origin!=='capacitor://b6-reader-fixture.local')throw Error('fixture only');
const m=await import('/assets/vendor-CepXsr3e.js');const api=Object.values(m).find(x=>typeof x==='function'&&x.defaults&&typeof x.defaults.adapter==='function');const prior=api.defaults.adapter;
const contract=JSON.parse(window.__CP0607_CONTRACT_TEXT__);api.defaults.adapter=async c=>{const r=await prior(c);const path=new URL(c.url,location.href).pathname;if(/^\/verses\/enter\//.test(path)){const d=structuredClone(r.data);for(const m of [d.manifest,d.verse?.manifest])if(m){m.runtime={...m.runtime,commandPanel:structuredClone(contract)};}window.__CP0607_ENTER_REBOUND__={path,contractVersion:contract.contractVersion};return {...r,data:d};}return r;};return {contractVersion:contract.contractVersion,scope:'existing full-host fixture enter only'};""")})
read("history.pushState({},'', '/main/verses');dispatchEvent(new PopStateEvent('popstate'));return true;");time.sleep(.6)
read("history.pushState({},'', '/verse/foundry-switchboard');dispatchEvent(new PopStateEvent('popstate'));return true;");time.sleep(1)
scale(200);tap(label('Open Verse menu'));tap(selector('button[data-section="recipe"]'));fullcapture('full-hub-current-contract-list-200')
exec((E/'retry3-full-hub-form.py').read_text())
