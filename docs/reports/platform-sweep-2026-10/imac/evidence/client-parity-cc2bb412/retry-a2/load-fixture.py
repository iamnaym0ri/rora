# RETIRED: synchronous working-copy isolation failed; never run on an owner phone.
raise RuntimeError("Retired review harness: prove storage isolation on a disposable device before reuse")
# In-memory fixture document. Product artifact stays ordinary and fixture-free.
from phone import *
import sys,gzip,base64
name=sys.argv[1];query=sys.argv[2] if len(sys.argv)>2 else ''
assert name in ['cs6-observation','room-remove','native-retry','cs1','cs1-main-composer','parent-link']
folder=A/'fixtures'/name;js=(folder/('platform-sweep-'+name+'.js')).read_text();css=(folder/('platform-sweep-'+name+'.css')).read_text()
prelude='''window.__PS_PHONE_FIXTURE__=true;window.__PS_QUERY__=QUERY;window.__psErrors=[];window.__psDenied=[];
window.addEventListener('error',e=>__psErrors.push(String(e.message)));window.addEventListener('unhandledrejection',e=>__psErrors.push(String(e.reason)));
function memory(){const map=new Map();return{get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(String(k))??null,setItem:(k,v)=>map.set(String(k),String(v)),removeItem:k=>map.delete(String(k)),clear:()=>map.clear()}}
Object.defineProperty(window,'localStorage',{value:memory()});Object.defineProperty(window,'sessionStorage',{value:memory()});Object.defineProperty(window,'indexedDB',{value:undefined});
Object.defineProperty(document,'cookie',{get:()=>'',set:()=>{}});
window.fetch=(...a)=>{__psDenied.push('fetch');return Promise.reject(Error('Isolated fixture network refused'))};window.XMLHttpRequest=class{constructor(){__psDenied.push('XHR');throw Error('Fixture network refused')}};window.WebSocket=class{constructor(){__psDenied.push('WS');throw Error('Fixture network refused')}};window.EventSource=class{constructor(){__psDenied.push('SSE');throw Error('Fixture network refused')}};
Object.defineProperty(navigator,'sendBeacon',{value:()=>false});
'''.replace('=QUERY;','='+json.dumps(query)+';')
html='<!doctype html><html><head><meta name="csrf-token" content="fixture-only"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\' \'unsafe-eval\' blob:;style-src \'unsafe-inline\';img-src data: blob:;media-src data: blob:;font-src data:;connect-src \'none\';form-action \'none\';base-uri \'none\'"><style>'+css+'</style><style>html,body,#root{margin:0;min-height:100%;background:#000}</style></head><body><div id="root"></div><script>'+prelude.replace('</script','<\\/script')+'</script><script type="module">'+js.replace('</script','<\\/script')+'</script></body></html>'
if name=='cs1' and 'hub' not in query:
 html=html.replace('html,body,#root{margin:0;min-height:100%;background:#000}','html,body,#root{margin:0;min-height:100%;background:#fff;color:#000}')
payload=base64.b64encode(gzip.compress(html.encode())).decode()
read("if(location.origin!=='capacitor://app.rorasocial.com')throw Error('ordinary app required');window.__PS_PAYLOAD__=[];return true;")
for i in range(0,len(payload),2048):
 read('window.__PS_PAYLOAD__.push('+json.dumps(payload[i:i+2048])+');return true;')
d=read('''const b=Uint8Array.from(atob(window.__PS_PAYLOAD__.join('')),c=>c.charCodeAt(0));delete window.__PS_PAYLOAD__;const html=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();document.querySelector('#ps-phone-fixture')?.remove();const root=document.querySelector('#root');root.inert=true;const f=document.createElement('iframe');f.id='ps-phone-fixture';f.title='Isolated sweep fixture';f.sandbox='allow-scripts allow-same-origin';f.style='position:fixed;inset:44px 0 34px;width:100%;height:calc(100% - 78px);border:0;z-index:2147483646;background:black';f.srcdoc=html;document.body.append(f);return{fixture:true,network:'blocked',storage:'memory-only',bridge:false,phoneFrame:'inset44/34; not safe-area certification'};''')
log({'fixtureLoad':name,'query':query,'isolation':d});print(json.dumps(d))
