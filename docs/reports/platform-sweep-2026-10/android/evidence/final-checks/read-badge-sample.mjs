// Passive observation of ordinary account30/thread2 navigation. No request replay.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'}).trim();
if(adb('forward','--list'))throw Error('Existing forward');
let ws;const receipt={at:new Date().toISOString(),evidence:'native-js-located + passive whitelisted read responses',requests:[],newIncomingMessage:false};
try{
 const pid=adb('shell','pidof','com.rorasocial.app');adb('forward','tcp:9222',`localabstract:webview_devtools_remote_${pid}`);
 const page=(await(await fetch('http://127.0.0.1:9222/json')).json()).find(p=>p.type==='page'&&p.url.startsWith('https://localhost'));
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let next=0;const pending=new Map(),requests=new Map();let finish;const done=new Promise(r=>finish=r);
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++next,t=setTimeout(()=>reject(Error('CDP timeout')),12000);pending.set(id,m=>{clearTimeout(t);m.error?reject(Error('CDP error')):resolve(m.result)});ws.send(JSON.stringify({id,method,params}))});
 ws.onmessage=async e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);return;}
  if(m.method==='Network.requestWillBeSent'){const p=new URL(m.params.request.url).pathname;if(['/rora/main/messages/unread-summary','/rora/main/messages/threads/2/read'].includes(p)&&['GET','POST'].includes(m.params.request.method)){const row={path:p,method:m.params.request.method};requests.set(m.params.requestId,row);receipt.requests.push(row);}}
  const row=requests.get(m.params?.requestId);if(!row)return;
  if(m.method==='Network.responseReceived')row.httpStatus=m.params.response.status;
  if(m.method==='Network.loadingFinished'){try{const b=await call('Network.getResponseBody',{requestId:m.params.requestId});const d=JSON.parse(b.body);row.summary=row.path.endsWith('unread-summary')?{direct:d.direct,lookInto:d.lookInto}:{changed:d.changed};}catch{row.responseUnreadable=true;}if(row.path.endsWith('unread-summary'))finish();}
 };
 await call('Network.enable');
 const result=await call('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const row=[...document.querySelectorAll('.main-thread-row')].find(e=>e.dataset.messageListId==='2'),e=row?.querySelector('time');if(!e)return null;const r=e.getBoundingClientRect();return {threadId:2,onTop:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`});
 const target=result.result.value;if(!target?.onTop)throw Error('Thread2 fresh target refused');receipt.target=target;
 receipt.tap=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tap',String(target.x),String(target.y),'--as','android-managed PLATFORM-SWEEP android-mvsvwy9o-0cv9h'],{encoding:'utf8'}));
 const timeout=setTimeout(()=>{receipt.observationWindowEnded=true;finish()},10000);await done;clearTimeout(timeout);
 receipt.limit='Already-read thread sample only; no new incoming message, no new read-mark transition or background push delivery verdict';
}finally{ws?.close();adb('forward','--remove','tcp:9222');writeFileSync(new URL('read-badge-sample.json',import.meta.url),JSON.stringify(receipt,null,2)+'\n');}
process.stdout.write(JSON.stringify(receipt)+'\n');
