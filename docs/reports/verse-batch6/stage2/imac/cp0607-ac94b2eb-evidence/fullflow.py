from phone import *
import phone

def fullscene(slug):
 assert read("return location.origin==='capacitor://b6-reader-fixture.local';")
 log({'fixtureFullAppSetup':slug,'notNavigationProof':True})
 read('setTimeout(()=>location.assign('+json.dumps('/?cp00='+slug)+'),10);return true;')
 reset_bridge();phone._scale_value=None;time.sleep(1)
 assert read('return !!window.__B6_DEVICE_FIXTURE__;')
 read("document.querySelector('[aria-label=\"CP00 fixture controls\"]')?.remove();for(const e of document.querySelectorAll('button'))if(e.textContent==='Advance fixture time 28 minutes')e.style.display='none';return true;")
def fullcapture(name):
 v=capture(name);assert v['outer']==0
 return v
def fullcheck(name,js):
 v=read(js);log({'fullAppAssertion':name,'value':v});assert v,name;print('PASS '+name,flush=True)
def fullrequests(name):
 v=read('return {requests:window.__B6_DEVICE_FIXTURE__.requests,blocked:window.__B6_DEVICE_FIXTURE__.blocked,isolatedWrites:window.__B6_DEVICE_FIXTURE__.isolatedWrites};')
 (E/(name+'-receipts.json')).write_text(json.dumps(v,indent=2)+'\n');return v
def fullcommand(query,id):
 tap(label('Open Verse menu'))
 command(query,id)
def refusal_fixture():
 # Only isolated transport, preserves all normal GET fixtures and deny-default.
 # This makes the newly changed 4xx-vs-uncertain identity outcome visible.
 log({'syntheticRefusalSetup':read("""if(location.origin!=='capacitor://b6-reader-fixture.local'||!window.__B6_DEVICE_FIXTURE__)throw Error('fixture only');
 const m=await import('/assets/vendor-CepXsr3e.js');const api=Object.values(m).find(x=>typeof x==='function'&&x.defaults&&typeof x.defaults.adapter==='function');if(!api)throw Error('no fixture adapter');
 const prior=api.defaults.adapter;window.__B6_DEVICE_FIXTURE__.isolatedWrites=[];
 api.defaults.adapter=async c=>{const p=new URL(c.url,location.href).pathname;
 if(c.method!=='get'&&/\/(admin\/config|reader\/notes|reader\/curator\/me)$/.test(p)){
 const body=typeof c.data==='string'?JSON.parse(c.data):c.data;window.__B6_DEVICE_FIXTURE__.isolatedWrites.push({path:p,method:c.method,body});
 throw Object.assign(new Error('Synthetic validation refusal'),{response:{status:422,data:{error:'Synthetic validation refusal'},config:c},config:c});}
 return prior(c);};return {mode:'only config/notes/curator mutations return422',origin:location.origin};""")})
