// One owner-authorized native report tap. CDP only observes UI and this response.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'}).trim();
if(adb('forward','--list'))throw Error('Existing forward');
let ws;
const receipt={at:new Date().toISOString(),evidence:'native-js-located + passive own report response',requestCount:0};
try {
 const pid=adb('shell','pidof','com.rorasocial.app');
 adb('forward','tcp:9222',`localabstract:webview_devtools_remote_${pid}`);
 const page=(await(await fetch('http://127.0.0.1:9222/json')).json()).find(p=>p.type==='page'&&p.url.startsWith('https://localhost'));
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let id=0;const pending=new Map();let wanted;
 let finish; const done=new Promise(r=>{finish=r});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>reject(Error('CDP timeout')),15000);pending.set(n,m=>{clearTimeout(t);m.error?reject(Error('CDP error')):resolve(m.result)});ws.send(JSON.stringify({id:n,method,params}))});
 ws.onmessage=async e=>{
  const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);return;}
  if(m.method==='Network.requestWillBeSent'&&new URL(m.params.request.url).pathname==='/rora/main/moderation/report'){
   wanted=m.params.requestId;receipt.requestCount++;const p=JSON.parse(m.params.request.postData||'{}');
   receipt.request={method:m.params.request.method,subjectType:p.subject_type,subjectId:p.subject_id,reason:p.reason_code};
  }
  if(m.method==='Network.responseReceived'&&m.params.requestId===wanted)receipt.httpStatus=m.params.response.status;
  if(m.method==='Network.loadingFinished'&&m.params.requestId===wanted){
   try{const b=await call('Network.getResponseBody',{requestId:wanted});const d=JSON.parse(b.body);receipt.result={reportId:d.reportId,status:d.status};}catch{receipt.responseUnreadable=true;}finish();
  }
 };
 await call('Network.enable');
 const result=await call('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const d=document.querySelector('[role=dialog]');const e=[...d.querySelectorAll('button')].find(b=>b.textContent==='Report');const r=e.getBoundingClientRect();return {reason:d.querySelector('input:checked')?.value,subject:document.getElementById('rora-report-subject')?.textContent,emptyDetails:d.querySelector('textarea')?.value==='',disabled:e.disabled,onTop:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`});
 const target=result.result.value;
 if(!target||target.reason!=='spam'||!target.emptyDetails||target.disabled||!target.onTop)throw Error('Report UI guard refused');
 receipt.target=target;
 receipt.tap=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tap',String(target.x),String(target.y),'--as','android-managed PLATFORM-SWEEP android-mvstq9f1-unztk'],{encoding:'utf8'}));
 const timeout=setTimeout(()=>{receipt.timedOut=true;finish()},20000);await done;clearTimeout(timeout);
} finally {ws?.close();adb('forward','--remove','tcp:9222');writeFileSync(new URL('report-receipt.json',import.meta.url),JSON.stringify(receipt,null,2)+'\n');}
process.stdout.write(JSON.stringify(receipt)+'\n');
