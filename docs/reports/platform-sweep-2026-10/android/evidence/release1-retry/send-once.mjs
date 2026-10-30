// One native Send. CDP observes only this account's message/upload responses;
// no request headers, cookies, bodies, media URLs or unrelated content are saved.
import {execFileSync} from 'node:child_process';
import {writeFileSync,existsSync} from 'node:fs';
const output=new URL('send-receipt.json',import.meta.url);
if(existsSync(output))throw Error('Receipt already exists: never resend');
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'}).trim();
if(adb('forward','--list'))throw Error('Existing forward');
let ws,timer;
const receipt={at:new Date().toISOString(),evidence:'native-js-located + passive network observation',requests:[]};
const keep=new Set(['id','uploadId','operationId','messageId','threadId','senderId','slot','state','status','code','createdAt','visibleAt','expiresAt','moderationState','viewerVisibility','since']);
const sanitize=value=>Array.isArray(value)?value.map(sanitize):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).flatMap(([k,v])=>keep.has(k)&&['string','number','boolean'].includes(typeof v)?[[k,v]]:v&&typeof v==='object'?[[k,sanitize(v)]]:[])):undefined;
try{
 const pid=adb('shell','pidof','com.rorasocial.app');
 adb('forward','tcp:9222',`localabstract:webview_devtools_remote_${pid}`);
 const page=(await(await fetch('http://127.0.0.1:9222/json')).json()).find(p=>p.type==='page'&&p.url.startsWith('https://localhost'));
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let id=0;const pending=new Map(),observed=new Map();let finish;
 const done=new Promise(r=>{finish=r});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>reject(Error('CDP timeout')),12000);pending.set(n,m=>{clearTimeout(t);m.error?reject(Error('CDP error')):resolve(m.result)});ws.send(JSON.stringify({id:n,method,params}))});
 ws.onmessage=async e=>{
  const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);return;}
  if(m.method==='Network.requestWillBeSent'){
   const path=new URL(m.params.request.url).pathname;
   if(m.params.request.method!=='OPTIONS'&&/^\/rora\/main\/(messages|actions\/main_message)\//.test(path)){
    const row={at:new Date().toISOString(),method:m.params.request.method,path};receipt.requests.push(row);observed.set(m.params.requestId,row);
   }
  }
  const row=observed.get(m.params?.requestId);
  if(row&&m.method==='Network.responseReceived')row.httpStatus=m.params.response.status;
  if(row&&m.method==='Network.loadingFinished'){
   try{const body=await call('Network.getResponseBody',{requestId:m.params.requestId});row.response=sanitize(JSON.parse(body.body));}catch{row.responseUnreadable=true;}
   row.completedAt=new Date().toISOString();
   if(/\/messages\/send(?:-staged)?$/.test(row.path))finish();
  }
 };
 await call('Network.enable');
 const r=await call('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const e=[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Send message');const r=e.getBoundingClientRect();return {caption:document.querySelector('textarea[aria-label=Message]')?.value,images:[...document.querySelectorAll('.main-chat-compose img')].map(i=>i.alt),disabled:e.disabled,onTop:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`});
 const target=r.result.value;
 if(target?.caption!=='[sweep-test] Android release 1 retry benign shapes 20261029.'||target.images.length!==1||target.images[0]!=='Preview of sweep-release1-retry-android-20261029.png'||target.disabled||!target.onTop)throw Error('Composer guard refused');
 receipt.target=target;
 // Save intent before the one touch, so interruptions cannot cause a rerun.
 writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');
 receipt.tap=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tap',String(target.x),String(target.y),'--as','android-managed PLATFORM-SWEEP android-mvu1ji44-5ubvz.a2'],{encoding:'utf8'}));
 timer=setTimeout(()=>{receipt.observationTimeout=true;finish()},40000);await done;
}finally{clearTimeout(timer);ws?.close();adb('forward','--remove','tcp:9222');receipt.finishedAt=new Date().toISOString();writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');}
process.stdout.write(JSON.stringify(receipt,null,2)+'\n');
