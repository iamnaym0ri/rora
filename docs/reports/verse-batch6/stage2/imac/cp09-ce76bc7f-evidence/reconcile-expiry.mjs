import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRecoveryStore,RECOVERY_TTL} from '/Users/josh/Projects/rora-main-b4/.b6-builds/cp09-ce76bc7f/rora-frontend/src/platform/recoveryStore.js';
const E=new URL('./',import.meta.url),read=n=>JSON.parse(fs.readFileSync(new URL(n,E),'utf8'));
const pre=read('fixture-preinstall.json'),post=read('preservation-final.json');
const raw=fs.readFileSync('/Users/josh/Projects/rora-main-b4/.b6-builds/cp09-ce76bc7f-artifacts/private/expiry-input.json','utf8');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
if(sha(raw)!==pre.journalHash)throw Error('Wrong checkpoint');
let projected=raw;const now=Date.parse(post.at);
const store=createRecoveryStore({storage:{getItem:()=>projected,setItem:(_k,v)=>{projected=v;}},now:()=>now});
store.retainAccount(28); // memory-only exact source implementation; no device access
const before=JSON.parse(raw).rows,after=JSON.parse(projected).rows;
const removed=before.filter(r=>!after.some(a=>a.key===r.key));
const result={method:'Exact-source recoveryStore.retainAccount on private checkpoint, in-memory only',source:'ce76bc7ff753c75d5f06b543e165030d8a78ba29',TTL:RECOVERY_TTL,at:post.at,expectedHash:sha(projected),observedHash:post.journalHash,exactProjectionMatch:sha(projected)===post.journalHash,removed:removed.map(r=>({key:r.key,type:r.type,expiry:new Date(r.at+RECOVERY_TTL).toISOString(),alreadyExpiredAtInitialBoundary:r.at+RECOVERY_TTL<=Date.parse(pre.at),expiredBeforeRestore:r.at+RECOVERY_TTL<=now,empty:typeof r.value==='string'?r.value.length===0:r.value===false||r.value==null||(typeof r.value==='object'&&!r.value.text&&!r.value.reply&&!(r.value.files?.length)),valueShape:typeof r.value==='object'?Object.keys(r.value||{}):typeof r.value})),retainedRowsExact:post.rows.every(r=>pre.rows.some(p=>p.rowHash===r.rowHash)),accountUnchanged:post.account===pre.account,pushUnchanged:JSON.stringify(post.push)===JSON.stringify(pre.push),beforeCounts:pre.counts,afterCounts:post.counts,durablePostMatches:post.durable.matchesWorking};
fs.writeFileSync(new URL('expiry-reconciliation.json',E),JSON.stringify(result,null,2)+'\n');
if(!result.exactProjectionMatch||!result.retainedRowsExact||!result.accountUnchanged||!result.pushUnchanged||!result.durablePostMatches||removed.length!==3||result.removed.some(r=>!r.empty)||removed.some(r=>r.type!=='draft'||r.at+RECOVERY_TTL>now))throw Error('Retention mismatch');
process.stdout.write(JSON.stringify({exactProjectionMatch:result.exactProjectionMatch,expiredDrafts:removed.length,allUnresolvedActionsExact:result.retainedRowsExact,counts:post.counts,pushUnchanged:result.pushUnchanged})+"\n");
