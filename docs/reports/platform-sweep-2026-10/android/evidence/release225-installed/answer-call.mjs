// Owner explicitly requested answering account 28's incoming call. Native tap
// only after fresh visible, uncovered Join call in that account's DM card.
import {execFileSync} from 'node:child_process';
import {writeFileSync,existsSync} from 'node:fs';
const islandMode=process.argv[3]==='island';
const name=process.argv[2];if(!/^[a-z0-9-]+$/.test(name))throw Error('Bad name');
const out=new URL(name+'.json',import.meta.url);if(existsSync(out))throw Error('Existing attempt');
const adb=(...a)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...a],{encoding:'utf8'}).trim();
const receipt={at:new Date().toISOString(),evidence:'read-only DOM + passive network + native answer',samples:[],requests:[]};
const keys=new Set(['id','sessionId','threadId','creator_user_id','creatorUserId','state','status','startedAt','endedAt','ringingUntil','unansweredUntil','activeParticipants','durationSeconds','canJoin','scope','ok','reason','code']);
const safe=v=>Array.isArray(v)?v.map(safe):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).flatMap(([k,x])=>keys.has(k)&&['string','number','boolean'].includes(typeof x)?[[k,x]]:x&&typeof x==='object'?[[k,safe(x)]]:[])):undefined;
if(adb('forward','--list'))throw Error('Existing forward');let ws;
try{
 const pid=adb('shell','pidof','com.rorasocial.app');adb('forward','tcp:9222',`localabstract:webview_devtools_remote_${pid}`);
 const page=(await(await fetch('http://127.0.0.1:9222/json')).json()).find(p=>p.type==='page'&&p.url.startsWith('https://localhost'));
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});let id=0;const pending=new Map(),rows=new Map();
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>reject(Error('CDP timeout')),8000);pending.set(n,m=>{clearTimeout(t);m.error?reject(Error('CDP error')):resolve(m.result)});ws.send(JSON.stringify({id:n,method,params}));});
 ws.onmessage=async e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);return;}
  if(m.method==='Network.requestWillBeSent'){const r=m.params.request,p=new URL(r.url).pathname;if(p.startsWith('/rora/main/calls/')&&r.method!=='OPTIONS'){const row={at:Date.now(),method:r.method,path:p};try{row.payload=safe(JSON.parse(r.postData))}catch{}receipt.requests.push(row);rows.set(m.params.requestId,row);}}
  const row=rows.get(m.params?.requestId);if(row&&m.method==='Network.responseReceived'){row.httpStatus=m.params.response.status;row.responseAt=Date.now();}
  if(row&&m.method==='Network.loadingFinished'){try{const body=await call('Network.getResponseBody',{requestId:m.params.requestId});row.response=safe(JSON.parse(body.body));}catch{row.unreadable=true;}}
 };
 await call('Network.enable');const until=Date.now()+45000;let answeredAt=0;
 while(Date.now()<until){
  const {result}=await call('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const cards=[...document.querySelectorAll('.call-timeline-card')];const e=cards.filter(e=>e.classList.contains('is-active')&&e.textContent.includes('@iamnaym0ri started a call')).flatMap(e=>[...e.querySelectorAll('button')]).find(e=>e.textContent.trim()==='Join call');const r=e?.getBoundingClientRect();return {island:(()=>{const el=document.querySelector('.main-dm-island');return el?{text:el.innerText,top:el.getBoundingClientRect().top}:null})(),route:location.pathname,cards:cards.map(e=>({text:e.innerText,active:e.classList.contains('is-active')})),target:e?{disabled:e.disabled,onTop:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}:null,callControls:[...document.querySelectorAll('button')].map(e=>e.getAttribute('aria-label')).filter(s=>s&&/microphone|mute|deafen|call|volume/i.test(s))}})()`});
  const v=result.value;receipt.samples.push({at:Date.now(),...v});
  if(islandMode&&v?.island?.text.includes('[sweep-test]')){receipt.islandObservedAt=Date.now();receipt.screenshot=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','shot','C:/rw/main-b4/output/release225-installed/'+name+'.png'],{encoding:'utf8'}));break;}
  if(!islandMode&&!answeredAt&&v?.route==='/main/messages'&&v.target?.onTop&&!v.target.disabled){receipt.answerIntentAt=Date.now();writeFileSync(out,JSON.stringify(receipt,null,2)+'\n');receipt.native=JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs','tap',String(v.target.x),String(v.target.y),'--as','android-managed MAIN-B4 android-mw5bhyok-tgdm5'],{encoding:'utf8'}));answeredAt=Date.now();}
  if(answeredAt&&Date.now()-answeredAt>4000)break;
  await new Promise(r=>setTimeout(r,500));
 }
}finally{ws?.close();adb('forward','--remove','tcp:9222');receipt.finishedAt=new Date().toISOString();writeFileSync(out,JSON.stringify(receipt,null,2)+'\n');}
process.stdout.write(JSON.stringify({at:receipt.at,finishedAt:receipt.finishedAt,answered:!!receipt.native,requests:receipt.requests,last:receipt.samples.at(-1)})+'\n');
