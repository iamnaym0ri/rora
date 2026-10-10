// One-shot authorized install preflight: no navigation, sends, account or notification actions.
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s||'')))).map(x=>x.toString(16).padStart(2,'0')).join('');
const raw=localStorage.getItem('rora.recovery.v1');const journal=JSON.parse(raw||'{"rows":[]}');
const databases=await indexedDB.databases();let durable={present:false};
if(databases.some(x=>x.name==='rora.recovery.durable.v1')){
 const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('rora.recovery.durable.v1');q.onupgradeneeded=()=>{q.transaction.abort();reject(Error('Unexpected database creation'));};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
 try{
  const stored=await new Promise((resolve,reject)=>{const tx=db.transaction('journal','readonly');let value;tx.objectStore('journal').get('current').onsuccess=e=>{value=e.target.result;};tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error);});
  durable={present:true,version:db.version,currentRecordPresent:stored!==undefined,rawHash:await hash(stored?.raw),matchesWorkingJournal:stored?.raw===raw};
 }finally{db.close();}
}
const me=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',cache:'no-store'}).then(async r=>({status:r.status,data:await r.json()}));
const hashes={};for(const k of ['rora.recovery.v1','rora.push.binding.v1','rora.push.taps.v1','rora.push.installation.v1','rora.push.notificationOwner.v1'])hashes[k]=await hash(localStorage.getItem(k));
return {at:new Date().toISOString(),performanceNow:performance.now(),origin:location.origin,path:location.pathname,entries:[...document.scripts].map(s=>s.src).filter(Boolean),account:me.data?.user?.id,meStatus:me.status,hashes,durable,recovery:{rows:journal.rows.map(r=>({account:r.account,key:r.key,type:r.type,state:r.value?.state,textChars:(r.value?.text||'').length,files:r.value?.files?.length||0})),pendingActions:journal.rows.filter(r=>r.type==='action').length},viewport:{width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth},openingGateVisible:document.body.innerText.includes('Opening Rora'),visibleStorageError:/cannot save|cannot be saved|could not save|storage is unavailable/i.test(document.body.innerText),recoveryRelatedResources:performance.getEntriesByType('resource').filter(x=>/\/messages\/send|\/actions\//.test(x.name)).map(x=>({path:new URL(x.name).pathname,startTime:x.startTime,duration:x.duration})),resourceTimingLimit:'Current WebView resource timing entries only; not a network collector or complete server audit',diagnosticKeys:Object.keys(window).filter(k=>/^__(?:c7|rora.*(?:watch|probe))/i.test(k))};
