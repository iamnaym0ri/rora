// Release 2.2.7: the embed worker's authenticated capability report (GET /moderation/capabilities), as the 2.2.5
// application read it after its worker deploy (deploy/worker-capabilities.json there; no tool was committed for it).
// The worker URL and bearer token come only from the owner-authorized local backend .env, stay in memory and are never
// printed or saved; only a boolean says the URL is the worker's own public host. Read-only: the endpoint starts no job.
//   node worker-capabilities.mjs <label> [expectedMapping] [minBootIso]
import fs from 'node:fs';import assert from 'node:assert/strict';
import {env,save} from './db.mjs';
const [label,expected,minBoot]=process.argv.slice(2);assert.ok(/^[a-z0-9-]+$/.test(label||''),'label');
const WORKER_HOST='adorable-analysis-production.up.railway.app';
const e=env();const base=String(e.EMBED_WORKER_URL||'').replace(/\/$/,'');const token=e.EMBED_WORKER_TOKEN||e.EMBED_TOKEN||'';
assert.ok(base&&token,'worker URL or token absent from the backend .env');
const hostIsWorker=new URL(base).host===WORKER_HOST;assert.ok(hostIsWorker,'EMBED_WORKER_URL is not the worker host');
const r=await fetch(base+'/moderation/capabilities',{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(90000)});
const b=await r.json().catch(()=>({}));
const caps=b.capabilities||{};
const capSummary=Object.fromEntries(Object.entries(caps).map(([k,v])=>[k,v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([kk,vv])=>['status','state','configured','provider','model','enabled','active','credentialSource','reason'].includes(kk)&&(typeof vv!=='string'||vv.length<80))):v]));
const o={at:new Date().toISOString(),label,http:r.status,hostIsWorker,ok:b.ok===true,workerBootAt:b.workerBootAt??null,mappingVersion:b.mappingVersion??null,
 policy:b.policy??null,ignoredEnvNames:b.ignoredEnv??null,capabilities:capSummary,unsupportedClasses:b.unsupportedClasses??null,dispatch:b.dispatch??null,admissionLedger:b.admissionLedger??null,screeningResults:b.screeningResults??null};
const checks=[];const check=(l,p,d)=>checks.push({label:l,pass:!!p,...(d!==undefined?{details:d}:{})});
check('HTTP 200 and ok',r.status===200&&b.ok===true);
check('admission ledger and screening results readable through the worker runtime connection',b.admissionLedger===true&&b.screeningResults===true);
check('active policy read',b.policy?.active===true&&Array.isArray(b.policy?.unknownRequired)&&b.policy.unknownRequired.length===0,b.policy);
check('suitability.image and suitability.video reported',!!caps['suitability.image']&&!!caps['suitability.video']);
if(expected){check('worker default mapping = '+expected,b.mappingVersion===expected);check('effective (policy) mapping = '+expected,b.policy?.mappingVersion===expected);}
if(minBoot)check('workerBootAt after '+minBoot+' (this deployment)',Date.parse(b.workerBootAt)>Date.parse(minBoot),b.workerBootAt);
o.checks=checks;o.pass=checks.every(c=>c.pass);
save('deploy/worker-capabilities-'+label+'.json',o);
console.log(JSON.stringify({label,pass:o.pass,http:o.http,mappingVersion:o.mappingVersion,policy:o.policy&&{active:o.policy.active,mappingVersion:o.policy.mappingVersion,unknownRequired:o.policy.unknownRequired},workerBootAt:o.workerBootAt,failed:checks.filter(c=>!c.pass)}));
if(!o.pass)process.exitCode=1;
