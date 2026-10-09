// Storage substrate probe only. Synthetic keys/database, no message/API calls.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { attach, sleep, ADB } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
const output=process.argv[2];assert.ok(output&&!existsSync(output));
process.env.ANDROID_SERIAL='R5GL54K932P';
const adb=(...args)=>execFileSync(ADB,['-s','R5GL54K932P',...args],{encoding:'utf8',timeout:15000}).trim();
assert.equal(adb('forward','--list'),'');
const stamp=Date.now().toString(36),key=`c7-storage-probe-${stamp}`,dbName=`c7-storage-probe-${stamp}`;
const prior=`BASE_${stamp}`,next=`NEW_${stamp}`;
const out={atUtc:new Date().toISOString(),scope:'Synthetic localStorage/strict IndexedDB comparison inside unchanged installed WebView; no sends',
 R:'b4642c052118e47f296f9373b494e0deb673d1ae',revision:1,build:'pr-10',installedSourceChanged:false,keys:[key],database:dbName};
let session,context;
const evaluate=async expression=>{
 const result=await session.send('Runtime.evaluate',{expression,contextId:context,returnByValue:true,awaitPromise:true});
 if(result.timeout||result.result?.exceptionDetails||result.error)throw Error('Probe evaluation failed; private details omitted');
 return result.result.result.value;
};
async function connect(){
 session=await attach({start:true,port:9222});
 for(let i=0;i<80;i++){if(await session.eval(`Boolean(document.querySelector('.main-dock-btn'))`))break;await sleep(250);}
 await session.send('Page.enable');
 const tree=await session.send('Page.getFrameTree');
 const world=await session.send('Page.createIsolatedWorld',{frameId:tree.result.frameTree.frame.id,worldName:'c7-storage-substrate-probe'});
 context=world.result.executionContextId;
}
async function identity(){
 const value=await evaluate(`(async()=>{const raw=localStorage.getItem('rora.recovery.v1')||'';const rows=JSON.parse(raw||'{"rows":[]}').rows;
 return{journalSha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))].map(b=>b.toString(16).padStart(2,'0')).join(''),
 actions:rows.filter(r=>r.type==='action').length,drafts:rows.filter(r=>r.type==='draft').length,accounts:[...new Set(rows.map(r=>r.account))],route:location.pathname,
 entry:[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')};})()`);
 const cookie=(await session.send('Network.getCookies',{urls:['https://api.rorasocial.com']})).result.cookies.find(c=>c.name==='connect.sid');
 value.sessionSha256=cookie?createHash('sha256').update(cookie.value).digest('hex'):null;
 return value;
}
function diskContains(marker){
 const base='app_webview/Default/Local Storage/leveldb';
 const names=adb('shell',`run-as com.rorasocial.app ls '${base}'`).split(/\s+/).filter(n=>/^\d+\.log$/.test(n));
 return names.some(name=>{
  const bytes=execFileSync(ADB,['-s','R5GL54K932P','exec-out',`run-as com.rorasocial.app cat '${base}/${name}'`],{timeout:15000});
  // Raw private storage bytes stay in memory. Only the synthetic marker match
  // is retained; no original file or other key/value is exported.
  return bytes.includes(Buffer.from(marker))||bytes.includes(Buffer.from(marker,'utf16le'));
 });
}
const setup=`async function openProbe(){return await new Promise((resolve,reject)=>{const r=indexedDB.open(${JSON.stringify(dbName)},1);r.onupgradeneeded=()=>r.result.createObjectStore('probe');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function strictWrite(db,value){return await new Promise((resolve,reject)=>{const tx=db.transaction('probe','readwrite',{durability:'strict'});if(tx.durability!=='strict'){tx.abort();reject(Error('strict unsupported'));return;}tx.objectStore('probe').put(value,'phase');tx.oncomplete=()=>resolve(tx.durability);tx.onabort=()=>reject(tx.error||Error('aborted'));});}`;
try{
 const notifications=adb('shell','dumpsys','notification');
 out.notificationRecordsBefore=[...notifications.matchAll(/NotificationRecord\([^\n]*pkg=com\.rorasocial\.app/g)].length;
 assert.equal(out.notificationRecordsBefore,0,'Do not disturb an existing notification');
 out.webView=/Current WebView package \(name, version\): \(([^)]+)\)/.exec(adb('shell','dumpsys','webviewupdate'))?.[1];
 adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');
 await connect();
 for(let i=0;i<80;i++){if(await evaluate(`Boolean(document.querySelector('.main-dock-btn'))`))break;await sleep(250);}
 out.before=await identity();assert.equal(out.before.actions,0);assert.deepEqual(out.before.accounts,[30]);
 assert.equal(out.before.entry,'/assets/index-iwvtDW51.js');assert.equal(out.before.route,'/profile/mr.jj');
 assert.equal(out.before.sessionSha256,'751bd73cf9a894723b3fb07ba8ef7ffc09999cde014168fd703351406400ab95');
 await evaluate(`(async()=>{${setup}const db=await openProbe();await strictWrite(db,${JSON.stringify(prior)});db.close();localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(prior)});return true;})()`);
 const deadline=Date.now()+10000;
 while(Date.now()<deadline&&!diskContains(prior))await sleep(100);
 out.baselineObservedInSeparateProcess=diskContains(prior);assert.equal(out.baselineObservedInSeparateProcess,true);
 out.beforeUpdateUtc=new Date().toISOString();
 out.ack=await evaluate(`(async()=>{${setup}const db=await openProbe();const durability=await strictWrite(db,${JSON.stringify(next)});db.close();localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(next)});return{durability,localReadbackMatches:localStorage.getItem(${JSON.stringify(key)})===${JSON.stringify(next)}};})()`);
 out.ackAtUtc=new Date().toISOString();session.close();session=null;
 adb('shell','am','force-stop','com.rorasocial.app');out.stoppedAtUtc=new Date().toISOString();
 await connect();
 out.recovered=await evaluate(`(async()=>{${setup}const db=await openProbe();const value=await new Promise((resolve,reject)=>{const r=db.transaction('probe').objectStore('probe').get('phase');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return{localPrior:localStorage.getItem(${JSON.stringify(key)})===${JSON.stringify(prior)},localNew:localStorage.getItem(${JSON.stringify(key)})===${JSON.stringify(next)},strictNew:value===${JSON.stringify(next)}};})()`);
 for(let i=0;i<80;i++){if(await evaluate(`Boolean(document.querySelector('.main-dock-btn'))`))break;await sleep(250);}
 out.after=await identity();
 assert.equal(out.after.journalSha256,out.before.journalSha256);assert.equal(out.after.sessionSha256,out.before.sessionSha256);
 assert.equal(out.after.entry,out.before.entry);assert.equal(out.after.actions,0);
 out.result=out.recovered.localPrior&&!out.recovered.localNew&&out.recovered.strictNew?'NATIVE_MECHANISM_REPRODUCED_STRICT_CONTROL_PASS':'INVESTIGATE';
}catch(error){out.result='INCOMPLETE';out.error=error.code==='ERR_ASSERTION'?'Probe precondition or preservation assertion failed':'Probe interrupted; private details omitted';process.exitCode=1;}
finally{
 if(session){
  out.probeCleanup=await evaluate(`(async()=>{localStorage.removeItem(${JSON.stringify(key)});return await new Promise(resolve=>{const r=indexedDB.deleteDatabase(${JSON.stringify(dbName)});r.onsuccess=()=>resolve(true);r.onerror=r.onblocked=()=>resolve(false);});})()`).catch(()=>false);
  adb('shell','input','keyevent','3');await sleep(500);out.hidden=await evaluate('document.hidden').catch(()=>null);session.close();
 }
 adb('forward','--remove','tcp:9222');out.forwardsRemaining=adb('forward','--list');out.finishedAtUtc=new Date().toISOString();
 writeFileSync(output,JSON.stringify(out,null,2)+'\n');
}
process.stdout.write(JSON.stringify(out)+'\n');
