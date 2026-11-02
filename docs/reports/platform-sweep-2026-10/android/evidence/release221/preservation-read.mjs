import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'}).trim();
const hash=s=>createHash('sha256').update(s).digest('hex');
if(adb('forward','--list')) throw Error('Existing forward; refusing to replace');
const pid=adb('shell','pidof','com.rorasocial.app');
let ws;
try {
 adb('forward','tcp:9222',`localabstract:webview_devtools_remote_${pid}`);
 const page=(await(await fetch('http://127.0.0.1:9222/json')).json()).find(p=>p.type==='page'&&p.url.startsWith('https://localhost'));
 if(!page)throw Error('No Rora page');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});
 let id=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>reject(Error('CDP timeout')),20000);pending.set(n,m=>{clearTimeout(t);m.error?reject(Error(JSON.stringify(m.error))):resolve(m.result)});ws.send(JSON.stringify({id:n,method,params}))});
 const cookies=await call('Network.getAllCookies');
 const result=await call('Runtime.evaluate',{returnByValue:true,awaitPromise:true,expression:`(async()=>{
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s||'')))).map(b=>b.toString(16).padStart(2,'0')).join('');
 const working=localStorage.getItem('rora.recovery.v1');
 const db=await new Promise((r,j)=>{const q=indexedDB.open('rora.recovery.durable.v1');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
 const rec=await new Promise((r,j)=>{const tx=db.transaction('journal','readonly'),q=tx.objectStore('journal').get('current');let v;q.onsuccess=()=>v=q.result;tx.oncomplete=()=>r(v);tx.onabort=()=>j(tx.error)});db.close();
 const rows=JSON.parse(rec.raw).rows;
 const e=document.getElementById('root'),key=Object.keys(e).find(k=>k.startsWith('__reactContainer'));
 const stack=[e[key]?.stateNode?.current||e[key]],seen=new Set(),accounts=[];
 while(stack.length){const n=stack.pop();if(!n||seen.has(n))continue;seen.add(n);const v=n.memoizedProps?.value;if(v?.user?.id&&typeof v.logout==='function')accounts.push(v.user.id);if(n.child)stack.push(n.child);if(n.sibling)stack.push(n.sibling)}
 const dm=rows.find(r=>r.key==='draft:message:main:2');
 return {route:location.pathname,accounts,viewportScale:visualViewport?.scale,focus:document.activeElement?.tagName,drafts:rows.filter(r=>r.type==='draft').length,actions:rows.filter(r=>r.type==='action').length,mutations:rows.filter(r=>r.type==='mutation').length,journalHash:await hash(rec.raw),workingHash:await hash(working),rows:await Promise.all(rows.map(async r=>({account:r.account,key:r.key,type:r.type,valueHash:await hash(JSON.stringify(r))}))),dmEnvelope:dm?{textEmpty:dm.value?.text==='',replyEmpty:!dm.value?.reply,files:dm.value?.files?.length,selection:dm.value?.selection,gifHint:dm.value?.gifHint}:null,storage:await Promise.all(Object.keys(localStorage).filter(k=>/rora.recovery|rora.push/.test(k)).sort().map(async key=>({key,hash:await hash(localStorage.getItem(key))})))};
 })()`});
 if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));
 const snapshot={evidence:'js-inspection',at:new Date().toISOString(),pid,...result.result.value,cookies:cookies.cookies.map(c=>({name:c.name,domain:c.domain,httpOnly:c.httpOnly,valueHash:hash(c.value)}))};
 writeFileSync(process.argv[2],JSON.stringify(snapshot,null,2)+'\n');
 process.stdout.write(JSON.stringify({...snapshot,rows:undefined,storage:undefined,cookies:snapshot.cookies.map(c=>({...c,valueHash:c.valueHash.slice(0,12)}))},null,2)+'\n');
} finally {ws?.close();adb('forward','--remove','tcp:9222')}
