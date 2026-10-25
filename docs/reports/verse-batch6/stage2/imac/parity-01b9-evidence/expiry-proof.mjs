// Archived from .b6-builds/cp00-parity-artifacts/expiry-proof.mjs.
// Execute that retained private copy with its private snapshot inputs; no device writes.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRecoveryStore, RECOVERY_KEY, RECOVERY_TTL } from '../cp00-parity-01b9/rora-frontend/src/platform/recoveryStore.js';
const base=new URL('./',import.meta.url),read=p=>JSON.parse(readFileSync(new URL(p,base),'utf8'));
const before=read('private/preservation-before.json'),after=read('private/preservation-after.json');
let raw=readFileSync(new URL('private/recovery-before-raw.json',base),'utf8');
const original=JSON.parse(raw);const now=Date.parse(after.at);
const store=createRecoveryStore({storage:{getItem:k=>k===RECOVERY_KEY?raw:null,setItem:(k,v)=>{if(k!==RECOVERY_KEY)throw Error('unexpected key');raw=v;}},now:()=>now});
store.retainAccount(before.account);
const hash=s=>createHash('sha256').update(s).digest('hex');
const expected=JSON.parse(raw);const expired=original.rows.filter(r=>r.type==='draft'&&r.at+RECOVERY_TTL<=now);
const checks={sameAccount:before.account===after.account&&after.meStatus===200,exactSourceProjectionMatchesActual:hash(raw)===after.journalHash,oneExpiredDraftOnly:expired.length===1&&original.rows.length-expected.rows.length===1,allRemainingRowsExact:after.rows.every(r=>before.rows.some(b=>b.rowHash===r.rowHash)),noUnresolvedActionLoss:before.counts.actions===after.counts.actions&&before.counts.mutations===after.counts.mutations,durableMatchesProjected:after.durable.matchesWorking&&after.durable.hash===hash(raw),pushUnchanged:JSON.stringify(before.push)===JSON.stringify(after.push)};
const result={method:'isolated memory proof using exact unchanged recoveryStore.js retainAccount; no device write',source:'01b9bddb438bc9c93deabe2e228ffde253009617',ttl:RECOVERY_TTL,at:after.at,beforeAt:before.at,beforeCounts:before.counts,afterCounts:after.counts,beforeRawHash:before.journalHash,expectedAfterHash:hash(raw),actualAfterHash:after.journalHash,checks,expired:expired.map(r=>({type:r.type,at:new Date(r.at).toISOString(),expiresAt:new Date(r.at+RECOVERY_TTL).toISOString(),expiredBeforeBaseline:r.at+RECOVERY_TTL<=Date.parse(before.at),rowHash:hash(JSON.stringify(r)),keyHash:hash(r.key)})),strictEqualityPassed:false,pass:Object.values(checks).every(Boolean)};
writeFileSync(new URL('phone/expiry-proof.json',base),JSON.stringify(result,null,2));process.stdout.write(JSON.stringify(result,null,2)+'\n');if(!result.pass)process.exitCode=1;
