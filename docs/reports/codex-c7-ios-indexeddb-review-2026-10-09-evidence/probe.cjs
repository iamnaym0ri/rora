const {webkit}=require('/Users/josh/Projects/rora-ios-p8b/rora-frontend/node_modules/playwright');
(async()=>{
 const [profile,url,mode,id]=process.argv.slice(2);
 const ctx=await webkit.launchPersistentContext(profile,{headless:true});
 const page=ctx.pages()[0]||await ctx.newPage(); await page.goto(url);
 const result=await page.evaluate(async ({mode,id})=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('c7-disposable-strict-probe',1);r.onupgradeneeded=()=>r.result.createObjectStore('journal');r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result);});
  const events=[];
  let invalidOptionRejected=false;
  try{db.transaction('journal','readwrite',{durability:'not-a-valid-mode'});}catch(e){invalidOptionRejected=e.name==='TypeError';}
  const expected={id,account:'synthetic-only',state:'pending',attempts:0,snapshot:{text:'disposable persistence probe',files:[]}};
  let durability;
  if(mode==='write'){
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('journal','readwrite',{durability:'strict'});durability=tx.durability;
    tx.oncomplete=()=>{events.push('transaction-complete');resolve();};
    tx.onabort=()=>reject(tx.error||Error('aborted'));tx.onerror=()=>{};
    const request=tx.objectStore('journal').put(expected,id);
    request.onsuccess=()=>events.push('request-success');
   });
   return {mode,id,durability,invalidOptionRejected,events,userAgent:navigator.userAgent,acknowledgedAtUtc:new Date().toISOString()};
  }
  const read=key=>new Promise((resolve,reject)=>{const tx=db.transaction('journal','readonly');let value;const r=tx.objectStore('journal').get(key);r.onsuccess=()=>value=r.result;tx.oncomplete=()=>resolve(value??null);tx.onabort=()=>reject(tx.error);});
  const restored=await read(id);
  // Prove request success alone is not commit: abort from its success event.
  await new Promise((resolve,reject)=>{const tx=db.transaction('journal','readwrite',{durability:'strict'});durability=tx.durability;const r=tx.objectStore('journal').put({id:'must-not-persist'},'aborted');r.onsuccess=()=>{events.push('request-success');tx.abort();};tx.onabort=()=>{events.push('transaction-abort');resolve();};tx.oncomplete=()=>reject(Error('unexpected commit'));});
  const aborted=await read('aborted');db.close();
  return {mode,id,durability,invalidOptionRejected,restored,exactMatch:JSON.stringify(restored)===JSON.stringify(expected),abortedRecordAbsent:aborted===null,events,userAgent:navigator.userAgent};
 },{mode,id});
 console.log(JSON.stringify(result));
 if(mode==='write') await new Promise(()=>{}); else await ctx.close();
})().catch(e=>{console.error(e);process.exit(1);});
