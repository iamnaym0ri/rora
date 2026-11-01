// One native action, passive network metadata, and read-only DOM samples.
// No tokens, headers, request bodies, signed media URLs or unrelated text saved.
import {execFileSync} from 'node:child_process';
import {writeFileSync,existsSync} from 'node:fs';
const [name,mode,target,caption='']=process.argv.slice(2);
if(!/^[a-z0-9-]+$/.test(name)||!['pick','send','unsend','post','remove-post'].includes(mode))throw Error('Bad action');
const output=new URL(`${name}.json`,import.meta.url);
if(existsSync(output))throw Error('Existing intent/receipt; never repeat action');
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'}).trim();
if(adb('forward','--list'))throw Error('Existing forward');
const receipt={at:new Date().toISOString(),evidence:'native + passive CDP network and DOM inspection',mode,target,requests:[],samples:[],recipientObserved:false};
const keep=new Set(['id','postId','uploadId','operationId','messageId','threadId','senderId','slot','state','status','code','createdAt','visibleAt','moderationState','viewerVisibility','admissionStatus','visibility','publicationState','released','pending','failed','ok']);
const sanitize=v=>Array.isArray(v)?v.map(sanitize):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).flatMap(([k,x])=>keep.has(k)&&['string','number','boolean'].includes(typeof x)?[[k,x]]:x&&typeof x==='object'?[[k,sanitize(x)]]:[])):undefined;
let ws;
try{
 const pid=adb('shell','pidof','com.rorasocial.app');adb('forward','tcp:9222',`localabstract:webview_devtools_remote_${pid}`);
 const page=(await(await fetch('http://127.0.0.1:9222/json')).json()).find(p=>p.type==='page'&&p.url.startsWith('https://localhost'));
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let id=0;const pending=new Map(),observed=new Map();
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout'))},8000);pending.set(n,m=>{clearTimeout(t);m.error?reject(Error('CDP error')):resolve(m.result)});ws.send(JSON.stringify({id:n,method,params}))});
 ws.onmessage=async e=>{
  const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);return;}
  if(m.method==='Network.requestWillBeSent'){
   const path=new URL(m.params.request.url).pathname;
   if(m.params.request.method!=='OPTIONS'&&(/^\/rora\/main\/(messages|actions\/main_message)\//.test(path)||/^\/verses\/aesthetic\/posts\//.test(path))){
    const safePath=path.replace(/(\/media\/delivery-status\/).*/, '$1[redacted]');
    const row={at:Date.now(),monotonic:m.params.timestamp,method:m.params.request.method,path:safePath};receipt.requests.push(row);observed.set(m.params.requestId,row);
   }
  }
  const row=observed.get(m.params?.requestId);
  if(row&&m.method==='Network.responseReceived'){row.httpStatus=m.params.response.status;row.responseAt=Date.now();}
  if(row&&m.method==='Network.loadingFinished'){
   // Only responses to this explicit mutation; list/history may contain unrelated data.
   if(['POST','DELETE','PATCH'].includes(row.method)){try{const b=await call('Network.getResponseBody',{requestId:m.params.requestId});row.response=sanitize(JSON.parse(b.body));}catch{row.responseUnreadable=true;}}
   row.completedAt=Date.now();
  }
 };
 await call('Network.enable');
 if(mode==='pick'){
  if(!/^sweep-release221-(dm|post)-20261101\.png$/.test(target))throw Error('Wrong generated file');
  receipt.intentAt=Date.now();writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');
  receipt.native=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tapnode','^'+target.replaceAll('.','\\.')+'$','--as','android-managed android-mvycm8tg-amyk6'],{encoding:'utf8'}));
 }else{
  const selector=mode==='send'?'button[aria-label="Send message"]':mode==='unsend'?'button[aria-label="Confirm: Unsend for everyone"]':target;
  if(mode==='remove-post'){
   const proof=await call('Runtime.evaluate',{returnByValue:true,expression:`({route:location.pathname,id:new URLSearchParams(location.search).get('postId'),test:document.body.textContent.includes('[sweep-test] R221 Android post shapes.')})`});
   const p=proof.result.value;if(p?.route!=='/verse/aesthetics/feed/item'||p.id!=='3495'||!p.test)throw Error('Owned post guard refused');receipt.postGuard=p;
  }
  if(mode==='post'){
   const proof=await call('Runtime.evaluate',{returnByValue:true,expression:`({route:location.pathname,value:document.querySelector('.av-phone-composer textarea')?.value,count:document.querySelectorAll('.av-phone-composer__tile').length})`});
   const p=proof.result.value;if(p?.route!=='/verse/aesthetics/compose'||p.value!==caption||!caption.startsWith('[sweep-test]')||p.count!==1)throw Error('Post route/caption/media guard refused');
   receipt.postGuard=p;
  }
  const r=await call('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect();return {value:document.querySelector('textarea[aria-label="Message"]')?.value,disabled:e.disabled,onTop:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`});
  const t=r.result.value;if(!t||t.disabled||!t.onTop||mode==='send'&&(t.value!==caption||!caption.startsWith('[sweep-test]')))throw Error('Fresh target/caption guard refused');
  receipt.intentAt=Date.now();receipt.targetCheck=t;writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');
  receipt.native=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tap',String(t.x),String(t.y),'--as','android-managed android-mvycm8tg-amyk6'],{encoding:'utf8'}));
 }
 receipt.actionFinishedAt=Date.now();
 const end=Date.now()+(['pick','unsend','remove-post'].includes(mode)?12000:30000);
 while(Date.now()<end){
  const r=await call('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const rows=[...document.querySelectorAll('[data-message-id]')].filter(e=>e.textContent.includes('[sweep-test] R221 Android'));return {route:location.pathname,preview:[...document.querySelectorAll('.main-chat-compose img,.main-chat-compose video,.av-phone-composer__tile img,.av-phone-composer__tile video')].map(e=>({tag:e.tagName,loaded:e.tagName==='IMG'?e.complete&&e.naturalWidth>0:e.readyState>0,local:(e.currentSrc||e.src||'').startsWith('blob:')})),testRows:rows.map(e=>({id:e.dataset.messageId,pending:/sending/i.test(e.textContent),failed:/not sent|failed|couldn.t/i.test(e.textContent),images:[...e.querySelectorAll('img')].map(i=>({loaded:i.complete&&i.naturalWidth>0,local:(i.currentSrc||i.src).startsWith('blob:')}))})),alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent.slice(0,180))}})()`});
  receipt.samples.push({at:Date.now(),...r.result.value});
  await new Promise(r=>setTimeout(r,200));
 }
}finally{ws?.close();adb('forward','--remove','tcp:9222');receipt.finishedAt=Date.now();writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');}
process.stdout.write(JSON.stringify({at:receipt.at,finishedAt:receipt.finishedAt,mode:receipt.mode,native:receipt.native,requests:receipt.requests.filter(r=>r.method!=='GET'),samples:receipt.samples.length})+'\n');
