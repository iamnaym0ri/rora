// Isolated in-memory proof using exact reviewed source. Never writes device data.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const read=f=>JSON.parse(fs.readFileSync(new URL(f,import.meta.url)));
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const before=read('before-preservation.json'),after=read('after-ordinary-observation.json');
const commit='33140e421e87ad3996753f6cf3daf07f6f0194b3';
const path='rora-frontend/src/platform/recoveryStore.js';
const source=execFileSync('git',['show',`${commit}:${path}`],{encoding:'utf8'});
assert.equal(source,execFileSync('git',['show',`15ed3a31:${path}`],{encoding:'utf8'}));
const {createRecoveryStore,RECOVERY_TTL,RECOVERY_KEY}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const python=`from pathlib import Path
import sqlite3,hashlib,sys
root=Path(sys.argv[1]);wanted=sys.argv[2];found=[]
for p in root.rglob('localstorage.sqlite3'):
 with sqlite3.connect(p.resolve().as_uri()+'?mode=ro',uri=True) as db:
  r=db.execute('select value from ItemTable where key=?',['rora.recovery.v1']).fetchone()
  if r:
   raw=r[0].decode('utf-16-le')
   if hashlib.sha256(raw.encode()).hexdigest()==wanted:found.append(raw)
assert len(found)==1
sys.stdout.write(found[0])`;
let raw=execFileSync('python3',['-c',python,'/Users/josh/Projects/rora-main-b4/.b6-builds/containment-33140-artifacts/private/webkit-before-restore',before.journalHash],{encoding:'utf8'});
assert.equal(sha(raw),before.journalHash);
const oldRows=JSON.parse(raw).rows;
const missing=before.rows.filter(r=>!after.rows.some(a=>a.key===r.key));
const predicted=before.rows.filter(r=>!['action','mutation'].includes(r.type)&&r.at+RECOVERY_TTL<=Date.parse(after.at));
assert.deepEqual(missing,predicted);assert.equal(missing.length,2);
assert.equal(oldRows.find(r=>r.key===missing[0].key).value,'');
assert.equal(oldRows.find(r=>r.key===missing[1].key).value,false);
for(const row of after.rows)assert.deepEqual(row,before.rows.find(r=>r.key===row.key));
assert.deepEqual(after.push,before.push);assert.equal(after.durable.matchesWorking,true);
assert.equal(after.rows.length,29);assert.deepEqual(after.counts,{drafts:26,actions:3,mutations:0});
const storage={getItem:k=>k===RECOVERY_KEY?raw:null,setItem:(k,v)=>{assert.equal(k,RECOVERY_KEY);raw=v;}};
const store=createRecoveryStore({storage,now:()=>Date.parse(after.at)});
assert.equal(store.retainAccount(28),true);
assert.equal(sha(raw),after.journalHash);
assert.deepEqual(JSON.parse(raw).rows.map(r=>sha(JSON.stringify(r))),after.rows.map(r=>r.rowHash));
const result={method:'C exact private pre-restoration snapshot and row-hash comparison; I actual reviewed recoveryStore in memory. No device writes, no claim to have instrumented the runtime caller.',source:commit,sourceSha256:sha(source),sourceUnchangedFrom15ed:true,ttlMs:RECOVERY_TTL,expired:missing.map((r,i)=>({key:r.key,at:new Date(r.at).toISOString(),expires:new Date(r.at+RECOVERY_TTL).toISOString(),emptyKind:i?'false reply marker':'empty string'})),before:before.counts,after:after.counts,remainingRows:29,allRetainedRowsIdentical:true,pushUnchanged:true,durableMatchesWorking:true,actualSourcePredictsExactWholeJournal:true,beforeHash:before.journalHash,afterHash:after.journalHash};
fs.writeFileSync(new URL('expiry-verification.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.info(JSON.stringify(result));
