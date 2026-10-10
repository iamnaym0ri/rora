// Revision-4 installation preflight: metadata/hashes only, no test sends,
// account changes, thread fetches, storage mutations or native watch window.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const OUT = process.argv[2], launch = process.argv.includes('--launch'), foreground = process.argv.includes('--foreground');
if (!OUT || existsSync(OUT)) throw new Error('Supply a new evidence path');
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', SERIAL = 'R5GL54K932P', PKG = 'com.rorasocial.app';
const adb = (...args) => execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const out = { atUtc: new Date().toISOString(), serial: SERIAL, launch, foreground, requests: [], errors: [] };
let ws, port, id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const key = ++id;
  const timer = setTimeout(() => { pending.delete(key); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
  pending.set(key, message => { clearTimeout(timer); message.error ? reject(new Error(`CDP failed: ${method}`)) : resolve(message.result); });
  ws.send(JSON.stringify({ id: key, method, params }));
});
const evaluate = async expression => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error('Preflight evaluation failed (private details omitted)');
  return result.result?.value;
};
const classify = path => /\/messages\/send(?:\/|$)/.test(path) ? 'message-send'
  : path.includes('/actions/') ? 'operation-request'
  : /\/messages\/threads\/[^/]+/.test(path) ? 'thread-request'
  : path.endsWith('/me') ? 'me' : path.includes('/push/') ? 'push-lifecycle' : 'other-api';
const digest = value => createHash('sha256').update(value).digest('hex');
const summarize = raw => {
  const data=raw?JSON.parse(raw):null, rows=data?.rows||[];
  const drafts=rows.filter(r=>r.type==='draft').map(r=>({key:r.key,account:r.account,value:r.value}));
  return { exists:raw!==null,format:data?.v??null,rows:rows.length,draftRows:drafts.length,actionRows:rows.length-drafts.length,
    rawSha256:digest(raw||''),draftValuesSha256:digest(JSON.stringify(drafts)),
    rowMetadata:rows.map(r=>({account:r.account,type:r.type,keySha256:digest(r.key),valueSha256:digest(JSON.stringify(r.value)),
      ...(r.type==='draft'?{}:{state:r.value?.state,attempts:r.value?.attempts,operationSha256:digest(r.value?.id||''),snapshotSha256:digest(JSON.stringify(r.value?.snapshot||null))})})) };
};
const snapshot = `async () => {
  const digest = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(v => v.toString(16).padStart(2,'0')).join('');
  const summarize = async raw => {
    const data = raw ? JSON.parse(raw) : null, rows = data?.rows || [];
    const drafts = rows.filter(r => r.type === 'draft').map(r => ({key:r.key,account:r.account,value:r.value}));
    const actions = rows.filter(r => r.type !== 'draft');
    return { exists: raw !== null, format: data?.v ?? null, rows: rows.length, draftRows: drafts.length, actionRows: actions.length,
      rawSha256: await digest(raw || ''), draftValuesSha256: await digest(JSON.stringify(drafts)),
      rowMetadata: await Promise.all(rows.map(async r => ({account:r.account,type:r.type,keySha256:await digest(r.key),valueSha256:await digest(JSON.stringify(r.value)),
        ...(r.type === 'draft' ? {} : {state:r.value?.state,attempts:r.value?.attempts,operationSha256:await digest(r.value?.id || ''),snapshotSha256:await digest(JSON.stringify(r.value?.snapshot || null))})}))) };
  };
  const legacy = await summarize(localStorage.getItem('rora.recovery.v1'));
  const databases = await indexedDB.databases();
  let durable = { exists: false };
  if (databases.some(db => db.name === 'rora.recovery.durable.v1')) {
    const db = await new Promise((resolve,reject) => { const request=indexedDB.open('rora.recovery.durable.v1'); request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('Journal read failed')); });
    try {
      const row = await new Promise((resolve,reject) => { const tx=db.transaction('journal','readonly');let value;const request=tx.objectStore('journal').get('current');request.onsuccess=()=>{value=request.result;};tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(Error('Journal read aborted')); });
      durable = { exists: true, currentRecordPresent: row !== undefined, data: await summarize(row?.raw ?? null) };
    } finally { db.close(); }
  }
  const entry = [...document.scripts].find(s => s.type === 'module' && s.src.includes('/assets/'))?.src;
  return { route:location.pathname, origin:location.origin, visibility:document.visibilityState, ready:document.readyState,
    shell:Boolean(document.querySelector('.main-shell-root')), conversationOpen:Boolean(document.querySelector('.main-chat-head')),
    online:navigator.onLine,native:window.Capacitor?.isNativePlatform(),platform:window.Capacitor?.getPlatform(),
    legacy,durable,entryPath:entry ? new URL(entry).pathname : null,
    resourceCount:performance.getEntriesByType('resource').length,
    earlyRelevantResourcePaths:performance.getEntriesByType('resource').map(r=>new URL(r.name)).filter(u=>u.origin==='https://api.rorasocial.com' && (/\\/messages\\/send/.test(u.pathname)||u.pathname.includes('/actions/'))).map(u=>u.pathname.includes('/actions/')?'operation-request':'message-send') };
}`;
try {
  const dump = adb('shell','dumpsys','package',PKG);
  out.package = Object.fromEntries(['versionCode','versionName','firstInstallTime','lastUpdateTime'].map(key=>[key,dump.match(new RegExp('\\b'+key+'=([^\\r\\n]+)'))?.[1]?.trim() || null]));
  const start = () => {
    out.launchAtUtc=new Date().toISOString();
    const answer=adb('shell','am','start','-W','-n',`${PKG}/com.rorasocial.trial.MainActivity`);
    out.launchResult=Object.fromEntries(answer.split(/\r?\n/).map(line=>line.split(': ')).filter(([key])=>['Status','LaunchState','TotalTime','WaitTime'].includes(key)));
  };
  if (launch) start();
  const deadline=Date.now()+20000;
  while(!ws && Date.now()<deadline) {
    try {
      const pid=adb('shell','pidof',PKG).trim().split(/\s+/)[0];
      if(pid) {
        if(!port) port=adb('forward','tcp:0',`localabstract:webview_devtools_remote_${pid}`).trim();
        const pages=await(await fetch(`http://127.0.0.1:${port}/json`,{signal:AbortSignal.timeout(1500)})).json();
        const page=pages.find(p=>p.type==='page' && p.url.startsWith('https://localhost'));
        if(page) { const socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=()=>reject(Error('CDP connection failed'));});ws=socket;out.pid=Number(pid); }
      }
    } catch { /* Bounded local attach only. */ }
    if(!ws) await sleep(200);
  }
  if(!ws) throw Error('WebView unavailable within attach budget');
  ws.onmessage=({data})=>{
    const message=JSON.parse(data);
    if(pending.has(message.id)){const finish=pending.get(message.id);pending.delete(message.id);finish(message);return;}
    if(message.method==='Network.requestWillBeSent') {
      const request=message.params.request,url=new URL(request.url);
      if(url.origin==='https://api.rorasocial.com') out.requests.push({atUtc:new Date().toISOString(),method:request.method,kind:classify(url.pathname)});
    }
    if(message.method==='Runtime.exceptionThrown') out.errors.push({atUtc:new Date().toISOString(),kind:'runtime-exception',text:message.params.exceptionDetails.text});
  };
  await send('Network.enable'); await send('Runtime.enable');
  out.attachedAtUtc=new Date().toISOString();
  // Save metadata independently of any network/foreground work.
  if(launch || process.argv.includes('--visible-snapshot')) out.initial=await evaluate(`(${snapshot})()`);
  else {
    // Background WebView pauses async work. Read synchronously, hash private
    // values in this process, and never serialize them into the evidence.
    const state=await evaluate(`({raw:localStorage.getItem('rora.recovery.v1'),route:location.pathname,origin:location.origin,visibility:document.visibilityState,shell:Boolean(document.querySelector('.main-shell-root')),conversationOpen:Boolean(document.querySelector('.main-chat-head')),online:navigator.onLine,entryPath:[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src'),earlyRelevantResourcePaths:performance.getEntriesByType('resource').map(r=>new URL(r.name)).filter(u=>u.origin==='https://api.rorasocial.com'&&(/\\/messages\\/send/.test(u.pathname)||u.pathname.includes('/actions/'))).map(u=>u.pathname.includes('/actions/')?'operation-request':'message-send')})`);
    const {raw,...safe}=state; out.initial={...safe,legacy:summarize(raw),durable:{checked:false,reason:'Background snapshot is synchronous; database inspection follows safe foreground.'}};
  }
  // Browser-domain IndexedDB inspection works while the app is backgrounded;
  // it reads existing data without opening/creating a page transaction or waking UI.
  if (!launch && !process.argv.includes('--continuity') && !process.argv.includes('--visible-snapshot')) {
    await send('IndexedDB.enable');
    const names = await send('IndexedDB.requestDatabaseNames', {securityOrigin:'https://localhost'});
    if (!names.databaseNames.includes('rora.recovery.durable.v1')) throw Error('Expected durable journal missing');
    const data = await send('IndexedDB.requestData', {securityOrigin:'https://localhost',databaseName:'rora.recovery.durable.v1',objectStoreName:'journal',indexName:'',skipCount:0,pageSize:10});
    if (data.hasMore || data.objectStoreDataEntries.length !== 1) throw Error('Unexpected journal record count');
    const record = data.objectStoreDataEntries[0];
    const value = await send('Runtime.callFunctionOn',{objectId:record.value.objectId,functionDeclaration:'function(){ return {raw:this.raw}; }',returnByValue:true});
    if (value.exceptionDetails || typeof value.result?.value?.raw !== 'string') throw Error('Could not read durable journal record');
    out.initial.durable={exists:true,currentRecordPresent:true,method:'CDP IndexedDB read-only background inspection',data:summarize(value.result.value.raw)};
    await send('IndexedDB.disable');
  }
  if (!launch && process.argv.includes('--continuity')) {
    const prior=JSON.parse(readFileSync(new URL('../install-r3/after-install.json',import.meta.url)));
    const stats=adb('shell','run-as',PKG,'sh','-c', '\'stat -c "%n|%s|%Y" app_webview/Default/IndexedDB/https_localhost_0.indexeddb.leveldb/*\'').trim().split(/\r?\n/).map(line=>{const [path,bytes,modified]=line.split('|');return {path,bytes:Number(bytes),modifiedEpoch:Number(modified)};});
    const sameProcess=out.pid===prior.pid;
    const sameEntry=out.initial.entryPath===prior.entry.path;
    const rawMatched=out.initial.legacy.rawSha256===prior.final.durable.data.rawSha256;
    const diskUnchangedSincePriorRead=stats.length>=4 && stats.every(s=>Number.isFinite(s.modifiedEpoch) && s.modifiedEpoch*1000<Date.parse(prior.finishedAtUtc));
    if (!sameProcess || !sameEntry || !rawMatched || !diskUnchangedSincePriorRead || prior.final.durable.data.actionRows!==0) throw Error('Background continuity cannot establish safe journal state');
    out.backgroundContinuity={priorReadAtUtc:prior.finishedAtUtc,sameProcess,sameEntry,rawMatched,diskUnchangedSincePriorRead,files:stats,priorDurableActions:0,scope:'Fresh working copy plus unchanged journal-file metadata and same process since prior durable read; NOT a new durability or IDB-read claim'};
    out.initial.durable={checked:false,reason:'Suspended background IDB read timed out; explicit unchanged-state continuity gate used before foreground',data:prior.final.durable.data};
  }
  out.safety=await evaluate(`(()=>({instrumentation:Object.getOwnPropertyNames(window).filter(n=>/^__(c7|r2|r3|r4)/i.test(n)),editorOpen:!!document.querySelector('.main-chat-inline-edit'),attachmentCount:document.querySelectorAll('.main-chat-attachment-preview,.main-chat-compose-attachment').length,keyboardCover:window.__roraKeyboardCover||0,fetchNative:Function.prototype.toString.call(window.fetch).includes('[native code]'),idbTransactionNative:Function.prototype.toString.call(IDBDatabase.prototype.transaction).includes('[native code]')}))()`);
  if (out.safety.instrumentation.length || out.safety.editorOpen || out.safety.attachmentCount || !out.safety.fetchNative || !out.safety.idbTransactionNative) throw Error('Unsafe active editor/attachment/instrumentation');
  if (out.initial.legacy.actionRows !== 0 || out.initial.durable?.data?.actionRows !== 0) throw Error('Pending or unknown action state; no foreground/replacement');
  const cookies=await send('Network.getCookies',{urls:['https://api.rorasocial.com/rora/main/me']});
  out.session={fingerprints:(cookies.cookies||[]).filter(c=>c.name==='connect.sid').map(c=>({domain:c.domain,path:c.path,httpOnly:c.httpOnly,secure:c.secure,sha256:createHash('sha256').update(c.value).digest('hex')}))};
  writeFileSync(OUT,JSON.stringify(out,null,2)+'\n');
  if(foreground) {
    if(out.initial.legacy.actionRows!==0 || out.initial.durable?.data?.actionRows!==0 || out.initial.conversationOpen) throw Error('Foreground requires a parked shell and zero pending actions; inspect the captured metadata before continuing');
    start();
  }
  if(launch || foreground) {
    await sleep(6000);
    out.identity=await evaluate(`(async()=>{const response=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',signal:AbortSignal.timeout(8000)});const body=await response.json();return {status:response.status,accountId:body?.user?.id??null};})()`);
    out.final=await evaluate(`(${snapshot})()`);
    out.entry=await evaluate(`(async()=>{const path=[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.src;if(!path)return null;const bytes=await(await fetch(path)).arrayBuffer();return {path:new URL(path).pathname,sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('')};})()`);
  }
  out.messageSendObserved=out.requests.some(r=>r.kind==='message-send') || Boolean((out.final||out.initial).earlyRelevantResourcePaths.includes('message-send'));
  out.operationRequestObserved=out.requests.some(r=>r.kind==='operation-request') || Boolean((out.final||out.initial).earlyRelevantResourcePaths.includes('operation-request'));
  out.finishedAtUtc=new Date().toISOString();
} catch(error) { out.error=error.message;process.exitCode=1; }
finally {
  ws?.close();
  if(port){adb('forward','--remove',`tcp:${port}`);out.temporaryForwardRemoved=true;}
  writeFileSync(OUT,JSON.stringify(out,null,2)+'\n');
}
process.stdout.write(JSON.stringify(out,null,2)+'\n');
