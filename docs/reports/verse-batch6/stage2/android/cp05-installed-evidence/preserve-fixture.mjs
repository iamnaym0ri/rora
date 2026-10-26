// Read-only preservation evidence. Never prints cookie/session or draft contents.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const adb = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const phone = 'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-parity-evidence/fixture-phone.mjs';
const expression = `(async()=>{
 const hash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('rora.recovery.durable.v1');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
 const rec=await new Promise((resolve,reject)=>{const tx=db.transaction('journal','readonly'),q=tx.objectStore('journal').get('current');let result;q.onsuccess=()=>result=q.result;tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error)});db.close();
 const rows=JSON.parse(rec.raw).rows;
 const root=document.getElementById('root');const fiber=root[Object.keys(root).find(k=>k.startsWith('__reactContainer$'))];
 const stack=[fiber?.stateNode?.current||fiber],ids=new Set();let count=0;
 while(stack.length&&count++<30000){const node=stack.pop();if(!node)continue;const id=node.memoizedProps?.value?.user?.id;if(id)ids.add(String(id));if(node.child)stack.push(node.child);if(node.sibling)stack.push(node.sibling);}
 return {route:location.pathname,accountIds:[...ids],focused:document.activeElement?.tagName,viewportScale:visualViewport?.scale,
   journalHash:await hash(rec.raw),rows:await Promise.all(rows.map(async row=>({account:row.account,key:row.key,type:row.type,valueHash:await hash(JSON.stringify(row.value))}))),
   localStorage:await Promise.all(Object.keys(localStorage).map(async key=>({key,hash:await hash(localStorage.getItem(key))}))),
   scripts:[...document.scripts].map(s=>s.src).filter(Boolean)};
})()`;
const web = JSON.parse(execFileSync(process.execPath, [phone,'web','eval',expression], {encoding:'utf8'}));
if (!web.ok) throw new Error('WebView preservation read failed');
const cookies = execFileSync(adb, ['-s','R5GL54K932P','exec-out','run-as','com.rorasocial.app','cat','app_webview/Default/Cookies']);
const cookieValues = JSON.parse(execFileSync('python', ['-c', `import sys,sqlite3,hashlib,json
c=sqlite3.connect(':memory:');c.deserialize(sys.stdin.buffer.read());h=hashlib.sha256();rows=c.execute('SELECT host_key,name,value,encrypted_value FROM cookies ORDER BY host_key,name').fetchall()
for row in rows:
 for value in row:
  b=value if isinstance(value,bytes) else str(value).encode();h.update(len(b).to_bytes(8,'big'));h.update(b)
print(json.dumps({'cookieCount':len(rows),'cookieValuesHash':h.hexdigest(),'cookies':[{'host':r[0],'name':r[1],'hash':hashlib.sha256((r[2].encode()+r[3])).hexdigest()} for r in rows]}))`], {input:cookies,encoding:'utf8'}));
const result = {at:web.at,...web.value,...cookieValues,cookieStoreHash:createHash('sha256').update(cookies).digest('hex')};
writeFileSync(process.argv[2], JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({at:result.at,accountIds:result.accountIds,route:result.route,drafts:result.rows.filter(r=>r.type==='draft').length,actions:result.rows.filter(r=>r.type==='action').length,journalHash:result.journalHash,cookieValuesHash:result.cookieValuesHash}));
