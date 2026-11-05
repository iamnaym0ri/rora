from phone import *
assert read("return location.pathname==='/main/feed'&&!document.querySelector('[role=dialog]')&&!document.querySelector('#ps-phone-fixture')&&document.activeElement.tagName==='BODY';")
raw=read("const db=await new Promise((res,rej)=>{const q=indexedDB.open('rora.recovery.durable.v1');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);q.onupgradeneeded=()=>q.transaction.abort();});try{return await new Promise((res,rej)=>{const q=db.transaction('journal','readonly').objectStore('journal').get('current');q.onsuccess=()=>res(q.result.raw);q.onerror=()=>rej(q.error);});}finally{db.close();}")
assert hashlib.sha256(raw.encode()).hexdigest()=='241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f'
p=A/'private/durable-pre-reload.json';p.write_text(raw);p.chmod(0o600)
print(json.dumps({'durableBackupHash':hashlib.sha256(raw.encode()).hexdigest(),'ordinaryReload':read("setTimeout(()=>location.reload(),100);return {scheduled:true,reason:'restore authoritative durable journal through normal native startup'};")}))
