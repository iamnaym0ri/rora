from phone import *
import phone,sys
from capture import snapshot
phone.ALLOW_LIVE=True
name,prefix=sys.argv[1:3]
assert name in ['Quiet Machines','Food Medicine','Cast and Weld']
assert read('return location.pathname;')=='/main/verses'
expr="(()=>{let e=document.querySelector("+json.dumps('button[aria-label="Open details for '+name+'"]')+");while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()"
tap(expr,False)
snapshot(prefix+'-origin')
tap(expr);reset_bridge()
time.sleep(1)
snapshot(prefix+'-arrival')
print(json.dumps(inspect()),flush=True)
