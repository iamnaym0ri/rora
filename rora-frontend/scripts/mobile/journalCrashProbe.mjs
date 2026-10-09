// Isolated browser-process termination probe. Only localhost synthetic data.
// Never connects to the installed app or any Rora service.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { tmpdir } from 'node:os';

const output = process.argv[2];
assert.ok(output, 'Pass an explicit output JSON path');
// Keep live Chromium databases outside Vite's watched source tree (Windows
// locks these files; watching them can terminate an unrelated test server).
const runRoot = resolve(tmpdir(), 'rora-c7-journal-crash', new Date().toISOString().replaceAll(':', '-'));
await mkdir(runRoot, { recursive: true });
const fixture = `<!doctype html><title>Local journal crash probe</title><script>
window.openJournal = () => new Promise((resolve,reject) => {
 const request=indexedDB.open('c7-crash-probe',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('records');
 request.onerror=()=>reject(request.error); request.onsuccess=()=>resolve(request.result);
});
window.putStrict = async value => {
 const db=await openJournal();
 try { return await new Promise((resolve,reject)=>{
  const tx=db.transaction('records','readwrite',{durability:'strict'});
  if(tx.durability!=='strict'){tx.abort();reject(Error('strict durability unavailable'));return;}
  tx.oncomplete=()=>resolve({durability:tx.durability}); tx.onabort=()=>reject(tx.error||Error('aborted'));
  tx.objectStore('records').put(value,'journal');
 }); } finally { db.close(); }
};
window.getStrict = async () => {
 const db=await openJournal();
 try { return await new Promise((resolve,reject)=>{
  const request=db.transaction('records').objectStore('records').get('journal');
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 }); } finally { db.close(); }
};
window.nativeJournal = async () => {
 const {createRecoveryStore,attachRecoveryBoundary}=await import('/modules/recoveryStore.js');
 const {createDurableRecoveryStorage}=await import('/modules/durableRecoveryStorage.js');
 const {createReliableActions}=await import('/modules/reliableActions.js');
 const {createSessionBoundary}=await import('/modules/sessionBoundary.js');
 const storage=createDurableRecoveryStorage({storage:localStorage,indexedDB});
 if(!await storage.ready)throw Error('Native journal initialization failed');
 const store=createRecoveryStore({storage});const boundary=createSessionBoundary();
 attachRecoveryBoundary(store,boundary);boundary.reset(1);
 const http={
  get:async path=>{const response=await fetch('/receipt/'+path.split('/').pop());const data=await response.json();if(!response.ok)throw {response:{status:response.status,data}};return {data};},
  post:async (path,body,options)=>{const response=await fetch('/synthetic-send',{method:'POST',headers:{...options.headers,'Content-Type':'application/json'},body:JSON.stringify(body)});return {data:await response.json()};}
 };
 const actions=createReliableActions({store,boundary,http});
 return {store,boundary,actions,http};
};
</script>`;
const receipts=new Map();let postCount=0,lostReply=false;
const modules=new Set(['recoveryStore.js','durableRecoveryStorage.js','reliableActions.js','sessionBoundary.js']);
const server = createServer(async (req, res) => {
 if(req.url.startsWith('/modules/')) {
  const name=req.url.slice('/modules/'.length);if(!modules.has(name)){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await readFile(new URL('../../src/platform/'+name,import.meta.url)));return;
 }
 if(req.url==='/synthetic-send'&&req.method==='POST'){
  postCount++;let body='';for await(const chunk of req)body+=chunk;
  const id=req.headers['idempotency-key'];if(!receipts.has(id))receipts.set(id,{id:'synthetic-result',snapshot:JSON.parse(body)});
  if(lostReply){res.writeHead(200,{'Content-Type':'application/json','Content-Length':'1000'});res.flushHeaders();res.write('{');setTimeout(()=>res.destroy(),50);return;}
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(receipts.get(id)));return;
 }
 if(req.url.startsWith('/receipt/')){
  const found=receipts.get(req.url.slice('/receipt/'.length));res.writeHead(found?200:404,{'Content-Type':'application/json'});
  res.end(JSON.stringify(found?{result:found}:{code:'operation_not_found'}));return;
 }
 res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }); res.end(fixture);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}`;
const sleep = ms => new Promise(done => setTimeout(done, ms));
let child, browser;
async function launch(profile) {
 await mkdir(profile, { recursive: true });
 // A new port file is written on each launch. Read after the process reports
 // DevTools ready, so a previous run's port is never reused accidentally.
 child=spawn(chromium.executablePath(), ['--headless=new','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-component-update','--disable-extensions','--disable-sync',
  '--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'], { windowsHide: true, stdio: ['ignore','ignore','pipe'] });
 const endpoint=await new Promise((done, reject) => {
  let diagnostic='';
  const timer=setTimeout(()=>reject(Error('DevTools startup timeout')),15000);
  child.once('error',error=>{clearTimeout(timer);reject(error);});
  child.stderr.on('data',chunk=>{diagnostic+=chunk.toString();const match=diagnostic.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);done(match[1]);}});
 });
 browser=await chromium.connectOverCDP(endpoint);
 const context=browser.contexts()[0];
 await context.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
 const page=await context.newPage();await page.goto(url);
 return page;
}
async function hardStop() {
 const pid=child.pid; assert.ok(Number.isInteger(pid)&&pid>0);
 if(process.platform==='win32') execFileSync('taskkill.exe',['/PID',String(pid),'/T','/F'],{windowsHide:true,stdio:'pipe'});
 else process.kill(pid,'SIGKILL');
 await browser.close().catch(()=>{});browser=null;child=null;
}
async function closeGracefully() {
 const session=await browser.newBrowserCDPSession();
 await session.send('Browser.close');
 await new Promise((done,reject)=>{
  if(child.exitCode!==null)return done();
  const timer=setTimeout(()=>reject(Error('Browser did not close')),10000);
  child.once('exit',()=>{clearTimeout(timer);done();});
 });
 await browser.close().catch(()=>{});child=null;browser=null;
}
const result={startedAtUtc:new Date().toISOString(),scope:'Isolated Chromium, localhost, synthetic journal only',runRoot,cases:[]};
try {
 const onlyMode=process.argv.find(arg=>arg.startsWith('--mode='))?.slice(7);
 const iterations=Number(process.argv.find(arg=>arg.startsWith('--iterations='))?.slice(13) || 3);
 assert.ok(Number.isInteger(iterations)&&iterations>0&&iterations<=10, 'Require 1-10 iterations');
 const modes=(process.argv.includes('--actual')?['nativeBeforeDispatch','nativePrepared','nativeLostReply','nativeCancelled']:['localStorage','strictIndexedDB']).filter(mode=>!onlyMode||mode===onlyMode);
 assert.ok(modes.length, 'Unknown probe mode');
 for(const mode of modes) {
  for(let iteration=1;iteration<=iterations;iteration++) {
   const profile=resolve(runRoot,`${mode}-${iteration}`);
   let page=await launch(profile);
   result.browserVersion=browser.version();
   if(mode.startsWith('native')){
    receipts.clear();postCount=0;lostReply=mode==='nativeLostReply';
    await page.evaluate(async ()=>{
     localStorage.setItem('rora.recovery.v1',JSON.stringify({v:1,rows:[{account:1,key:'draft:thread',at:Date.now(),type:'draft',value:{text:'synthetic caption',files:[{name:'fixture.jpg',size:123}]}}]}));
     const {store}=await nativeJournal();if(!await store.flush())throw Error('Baseline checkpoint failed');
    });
    await closeGracefully();page=await launch(profile);
    const ack=await page.evaluate(async mode=>{
     const {store,actions,http}=await nativeJournal();
     const snapshot={fields:{text:'synthetic caption'},files:[{name:'fixture.jpg',size:123,digest:'synthetic-digest'}]};
     const row=actions.prepare(1,'synthetic',{snapshot,kind:'main_message',endpoint:'/synthetic-send'});
     await actions.persist(1);
     if(mode==='nativeCancelled')await actions.cancelOperation(1,'synthetic');
     else if(mode!=='nativeBeforeDispatch') {
      store.put(1,'draft:thread',{text:'',files:[]});
      if(mode==='nativePrepared')http.post=async()=>{throw Error('Synthetic offline');};
      await actions.run(1,'synthetic').catch(()=>{});
     }
     return {id:row.id,stagedCaption:row.snapshot.fields.text,checkpointedBeforePost:true};
    },mode);
    const postCountBeforeRestart=postCount;
    const ackAt=Date.now();await hardStop();const stoppedAt=Date.now();
    page=await launch(profile);lostReply=false;
    const recovered=await page.evaluate(async ({mode,id})=>{
     const {store,actions}=await nativeJournal();const row=actions.get(1,'synthetic');
     const sameOperation=row?.id===id;const descriptorRetained=row?.snapshot?.files?.[0]?.digest==='synthetic-digest';
     const draft=store.get(1,'draft:thread');
     const result=mode==='nativeCancelled'?null:await actions.run(1,'synthetic');
     return {sameOperation,descriptorRetained,draftPreserved:Boolean(draft),draftTextLength:draft?.text?.length,
      actionAbsent:!row,reconciled:result?.reconciled===true,confirmed:result?.data?.id==='synthetic-result'};
    },{mode,id:ack.id});
    const pass=mode==='nativeCancelled'?recovered.actionAbsent&&postCount===0&&recovered.draftTextLength===17
     :recovered.sameOperation&&recovered.descriptorRetained&&recovered.confirmed&&postCount===1&&receipts.size===1
      &&(mode!=='nativeLostReply'||recovered.reconciled&&postCountBeforeRestart===1);
    const item={mode,iteration,ackToTerminationMs:stoppedAt-ackAt,...recovered,postCountBeforeRestart,postCount,acceptedCopies:receipts.size,result:pass?'PASS':'FAIL'};
    result.cases.push(item);process.stdout.write(JSON.stringify(item)+'\n');
    await closeGracefully();continue;
   }
   const prior={v:1,rows:[{type:'draft',value:{text:'synthetic caption',files:[{name:'fixture.jpg',size:123}]}}]};
   await page.evaluate(async ({mode,prior})=>{if(mode==='localStorage')localStorage.setItem('journal',JSON.stringify(prior));else await putStrict(prior);},{mode,prior});
   // Graceful baseline close establishes the old draft on disk. The measured
   // update below always ends with hard process termination, never close().
   await closeGracefully();
   page=await launch(profile);
   const sent={...prior,rows:[...prior.rows,{type:'action',value:{id:`synthetic-${mode}-${iteration}`,attempts:1,state:'unknown',snapshot:{text:'synthetic caption'}}}]};
   const writeStarted=Date.now();
   const ack=await page.evaluate(async ({mode,sent})=>{
    if(mode==='localStorage'){localStorage.setItem('journal',JSON.stringify(sent));return {readback:JSON.parse(localStorage.getItem('journal')).rows.length};}
    return await putStrict(sent);
   },{mode,sent});
   const ackAt=Date.now();
   // Model the failing phone's sub-second write-to-kill interval. This is a
   // test termination point, not a persistence wait or proposed workaround.
   await sleep(225);
   await hardStop();const stoppedAt=Date.now();
   page=await launch(profile);
   const recovered=await page.evaluate(async mode=>mode==='localStorage'?JSON.parse(localStorage.getItem('journal')):await getStrict(),mode);
   const item={mode,iteration,ack,acknowledgementMs:ackAt-writeStarted,ackToTerminationMs:stoppedAt-ackAt,
    recoveredDraft:recovered?.rows?.some(r=>r.type==='draft')===true,
    recoveredOperation:recovered?.rows?.find(r=>r.type==='action')?.value?.id===sent.rows[1].value.id};
   result.cases.push(item);process.stdout.write(JSON.stringify(item)+'\n');
   await closeGracefully();
  }
 }
 result.result=process.argv.includes('--actual')?(result.cases.every(r=>r.result==='PASS')?'ACTUAL_JOURNAL_CRASH_CASES_PASS':'FAIL')
  :result.cases.filter(r=>r.mode==='localStorage').some(r=>!r.recoveredOperation)
  && result.cases.filter(r=>r.mode==='strictIndexedDB').every(r=>r.recoveredOperation&&r.recoveredDraft)?'MECHANISM_REPRODUCED_STRICT_CONTROL_PASS':'INVESTIGATE';
} finally {
 if(child)await hardStop().catch(()=>{});
 await new Promise(done=>server.close(done));
 result.finishedAtUtc=new Date().toISOString();await writeFile(output,JSON.stringify(result,null,2)+'\n');
}
process.stdout.write(JSON.stringify({result:result.result,evidence:output})+'\n');
if (!result.result?.endsWith('_PASS')) process.exitCode = 1;
