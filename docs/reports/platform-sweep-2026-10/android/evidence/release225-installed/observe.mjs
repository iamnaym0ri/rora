// One freshly located native action; passive network metadata and read-only DOM.
// No headers, credentials, signed URLs or unrelated message bodies are retained.
import {execFileSync} from 'node:child_process';
import {writeFileSync,existsSync} from 'node:fs';
const [name,mode,target,guardText='']=process.argv.slice(2);
if(!/^[a-z0-9-]+$/.test(name)||!['pick','reader-pick-publish','tap','observe'].includes(mode))throw Error('Bad mode/name');
const output=new URL(name+'.json',import.meta.url);
if(existsSync(output))throw Error('Existing intent: do not repeat');
const holder='android-managed MAIN-B4 android-mw5bhyok-tgdm5';
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8'}).trim();
const keys=new Set(['id','operationId','uploadId','workId','resourceId','postId','messageId','threadId','senderId','senderSubaccountId','verseId','slot','actionKey','state','status','review','stage','reason','code','createdAt','releasedAt','visibleAt','admissionStatus','visibility','publicationState','committed','exactReplayAllowed','ok','contract','sha256','size','type','cleanupStatus','version','cacheHit','reused','prescreenReused']);
function meta(v){if(Array.isArray(v))return v.map(meta);if(!v||typeof v!=='object')return undefined;return Object.fromEntries(Object.entries(v).flatMap(([k,x])=>keys.has(k)&&['string','number','boolean'].includes(typeof x)?[[k,x]]:x&&typeof x==='object'?[[k,meta(x)]]:[]));}
const receipt={at:new Date().toISOString(),evidence:'native + passive CDP network + read-only DOM',mode,target,requests:[],samples:[],recipientObserved:false};
const snapshots=`(()=>{const tag='[sweep-test] R225';const rows=[...document.querySelectorAll('[data-message-id],[data-msg-id],.av-phone-card,.av-phone-feed__card,.av-phone-post-card')].filter(e=>(e.textContent.includes(tag)||[...e.querySelectorAll('[aria-label]')].some(x=>x.getAttribute('aria-label')?.includes(tag))));const text=document.body.textContent;return {route:location.pathname,query:location.search.replace(/([?&](?:token|secret|signature)=)[^&]+/gi,'$1[redacted]'),tagPresent:text.includes(tag),removalNotice:/Post removed|This post was removed|Content removed|This content was removed/i.test(text),scanNotice:/Your post is in review|awaiting review|Checking (?:image|file)|Awaiting human review/.test(text),done:[...document.querySelectorAll('button')].some(e=>e.textContent.trim()==='Done'&&e.getBoundingClientRect().width>0),rows:rows.map(e=>({id:e.dataset.messageId,scanLabel:/checking|under review|delivering/i.test(e.textContent),failed:/couldn.t be sent|not sent/i.test(e.textContent),images:[...e.querySelectorAll('img')].map(i=>({loaded:i.complete&&i.naturalWidth>0&&!i.src.includes('media-unavailable'),local:(i.currentSrc||i.src).startsWith('blob:')}))})),inputs:[...document.querySelectorAll('textarea,input[type=text]')].map(e=>({label:e.getAttribute('aria-label'),tag:e.value.includes(tag),empty:e.value===''})),alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent.slice(0,200))}})()`;
let ws;
if(adb('forward','--list'))throw Error('Existing forward');
try{
 const pid=adb('shell','pidof','com.rorasocial.app');adb('forward','tcp:9222',`localabstract:webview_devtools_remote_${pid}`);
 const page=(await(await fetch('http://127.0.0.1:9222/json')).json()).find(p=>p.type==='page'&&p.url.startsWith('https://localhost'));
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});let id=0;const pending=new Map(),observed=new Map();
 const call=(method,params={})=>new Promise((res,rej)=>{const n=++id,t=setTimeout(()=>{pending.delete(n);rej(Error('CDP timeout'))},8000);pending.set(n,m=>{clearTimeout(t);m.error?rej(Error('CDP error')):res(m.result)});ws.send(JSON.stringify({id:n,method,params}))});
 ws.onmessage=async e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);return;}
  if(m.method==='Network.requestWillBeSent'){
   const req=m.params.request,path=new URL(req.url).pathname;
   if(req.method!=='OPTIONS'&&/^\/(rora\/main\/messages|verses|verse|api\/verses|resources)(\/|$)/.test(path)){
    const row={at:Date.now(),monotonic:m.params.timestamp,method:req.method,path:path.replace(/(delivery-status\/).*/, '$1[redacted]')};
    if(path==='/verses/chat/messages')row.scope=Object.fromEntries([...new URL(req.url).searchParams].filter(([k])=>['verseType','verseId','room_id','channelKey','limit'].includes(k)));
    if(req.postData){try{row.payload=meta(JSON.parse(req.postData));row.tagged=req.postData.includes('[sweep-test] R225');}catch{row.multipart=req.postData.includes('Content-Disposition');}}
    receipt.requests.push(row);observed.set(m.params.requestId,row);
   }
  }
  const row=observed.get(m.params?.requestId);if(row&&m.method==='Network.responseReceived'){row.httpStatus=m.params.response.status;row.responseAt=Date.now();}
  if(row&&m.method==='Network.loadingFinished'){
   if(row.method==='GET'&&row.path==='/verses/chat/messages'){try{const b=await call('Network.getResponseBody',{requestId:m.params.requestId});const d=JSON.parse(b.body);row.history={count:Array.isArray(d.messages)?d.messages.length:null,hasMore:d.hasMore??null};}catch{row.responseUnreadable=true;}}
   if(['POST','DELETE','PATCH'].includes(row.method)||/work-files|\/uploads\//.test(row.path)){try{const b=await call('Network.getResponseBody',{requestId:m.params.requestId});row.response=meta(JSON.parse(b.body));}catch{row.responseUnreadable=true;}}
   row.completedAt=Date.now();
  }
 };
 await call('Network.enable');
 if(mode==='pick'||mode==='reader-pick-publish'){
  if(!['sweep-r225-post.png','sweep-r225-gif.gif'].includes(target))throw Error('Not an approved generated file');
  receipt.intentAt=Date.now();writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');
  receipt.native=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tapnode','^'+target.replaceAll('.','\\.')+'$','--as',holder],{encoding:'utf8'}));
  if(mode==='reader-pick-publish'){
   // Look afresh after picker return; scroll only the visible composer, and tap
   // Publish at most once. Readiness loops never submit or invoke React handlers.
   const lookup=`(()=>{const title=document.querySelector('input[placeholder="The title of this work"]');const e=[...document.querySelectorAll('button')].find(e=>e.textContent==='Publish work');const priv=[...document.querySelectorAll('button')].find(e=>e.textContent==='Private');if(!title||!e)return null;const r=e.getBoundingClientRect();return {route:location.pathname,title:title.value,private:priv?.getAttribute('aria-pressed')==='true',disabled:e.disabled,y:r.y,h:r.height,onTop:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),x:Math.round((r.x+r.width/2)*devicePixelRatio),tapY:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`;
   let loc;
   for(let i=0;i<5;i++){
    loc=(await call('Runtime.evaluate',{returnByValue:true,expression:lookup})).result.value;
    if(!loc||!loc.route.startsWith('/verse/broadr/')||loc.title!=='[sweep-test] R225 Android Reader file'||!loc.private)throw Error('Reader publish guard refused');
    if(loc.onTop&&!loc.disabled)break;
    if(loc.y>700)receipt.scroll=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','swipe','540','1740','540','720','--ms','300','--as',holder],{encoding:'utf8'}));
    else await new Promise(r=>setTimeout(r,200));
   }
   if(!loc?.onTop||loc.disabled)throw Error('Reader publish not available; no submit');
   receipt.publishIntentAt=Date.now();receipt.publishTarget=loc;writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');
   receipt.publishNative=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tap',String(loc.x),String(loc.tapY),'--as',holder],{encoding:'utf8'}));
  }
 }else if(mode==='tap'){
  const r=await call('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const e=(${target});if(!e)return null;const r=e.getBoundingClientRect();return {guard:${JSON.stringify(guardText)}===''||document.body.textContent.includes(${JSON.stringify(guardText)})||[...document.querySelectorAll('input,textarea')].some(e=>e.value===${JSON.stringify(guardText)}),disabled:e.disabled,onTop:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`});
  const t=r.result.value;if(!t||t.disabled||!t.onTop||!t.guard)throw Error('Fresh target/content guard refused');receipt.targetCheck=t;receipt.intentAt=Date.now();writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');
  receipt.native=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tap',String(t.x),String(t.y),'--as',holder],{encoding:'utf8'}));
 }
 receipt.actionFinishedAt=Date.now();const end=Date.now()+(mode==='observe'?4000:15000);
 while(Date.now()<end){const r=await call('Runtime.evaluate',{returnByValue:true,expression:snapshots});receipt.samples.push({at:Date.now(),...r.result.value});await new Promise(r=>setTimeout(r,250));}
}finally{ws?.close();adb('forward','--remove','tcp:9222');receipt.finishedAt=Date.now();writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');}
process.stdout.write(JSON.stringify({at:receipt.at,finishedAt:receipt.finishedAt,native:receipt.native,requests:receipt.requests.filter(r=>r.method!=='GET'||/work-files|\/uploads\//.test(r.path)),last:receipt.samples.at(-1)})+'\n');
