import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const expression = `(async()=>{
 const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value||'')))).map(b=>b.toString(16).padStart(2,'0')).join('');
 const db=await new Promise((r,j)=>{const q=indexedDB.open('rora.recovery.durable.v1');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
 const rec=await new Promise((r,j)=>{const tx=db.transaction('journal','readonly'),q=tx.objectStore('journal').get('current');let value;q.onsuccess=()=>value=q.result;tx.oncomplete=()=>r(value);tx.onabort=()=>j(tx.error)});db.close();
 const rows=JSON.parse(rec.raw).rows;
 const root=document.getElementById('root'),key=Object.keys(root).find(k=>k.startsWith('__reactContainer'));
 const stack=[root[key]?.stateNode?.current||root[key]],seen=new Set(),accounts=[];
 while(stack.length){const n=stack.pop();if(!n||seen.has(n))continue;seen.add(n);const v=n.memoizedProps?.value;if(v?.user?.id&&typeof v.logout==='function')accounts.push(v.user.id);if(n.child)stack.push(n.child);if(n.sibling)stack.push(n.sibling)}
 return {route:location.pathname,accounts,focus:document.activeElement?.tagName,drafts:rows.filter(r=>r.type==='draft').length,actions:rows.filter(r=>r.type==='action').length,mutations:rows.filter(r=>r.type==='mutation').length,journalHash:await hash(rec.raw),workingHash:await hash(localStorage.getItem('rora.recovery.v1')),rows:await Promise.all(rows.map(async row=>({account:row.account,type:row.type,keyHash:await hash(row.key),valueHash:await hash(JSON.stringify(row))})))};
})()`;
const snapshot=JSON.parse(execFileSync('node',['C:/Users/Joshua/rora-device-tools/android/phone.mjs','web','eval',expression],{encoding:'utf8'}));
if (!snapshot.ok || !snapshot.value?.accounts?.includes(30)) throw Error('Account 30 preservation inspection failed');
writeFileSync(process.argv[2],JSON.stringify(snapshot,null,2)+'\n');
process.stdout.write(JSON.stringify({...snapshot,value:{...snapshot.value,rows:undefined}})+'\n');
