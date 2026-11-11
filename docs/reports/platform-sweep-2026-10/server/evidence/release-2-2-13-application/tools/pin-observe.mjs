// Release 2.2.13: release-2-2-9-application/tools/pin-observe.mjs (eda7209d…) unchanged; earlier: release-2-2-8-application/tools/pin-observe.mjs (0d2335a1…); it reads the step-2 API from ../deploy/api-deploy.jsonl. Its header: Release 2.2.8 retarget of release-2-2-7-application/tools/pin-observe.mjs 8fdaef9e…: the step-4 API deployment id
// and its creation time are read from deploy/api-deploy.jsonl instead of being constants. Bounded read-only
// observation of the prod-pin-triggered API job (runs pin-deployments-read.mjs every 20 s, up to 8 minutes). Touches
// nothing; stops when the triggered job (any deployment newer than the step-4 API) reaches a terminal state.
import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const L=fs.readFileSync(new URL('../deploy/api-deploy.jsonl',import.meta.url),'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x));
const API=L.at(-1).deploymentId,APIAT=Date.parse(L.find(x=>x.step==='status'&&x.deployment?.id===API).deployment.createdAt);
const end=Date.now()+8*60000;let last='';
while(Date.now()<end){
 const o=JSON.parse(execFileSync('node',['pin-deployments-read.mjs'],{encoding:'utf8',cwd:new URL('.',import.meta.url).pathname}).trim().split('\n').pop());
 const newer=o.deployments.filter(d=>d.id!==API&&Date.parse(d.createdAt)>APIAT);
 const key=JSON.stringify(newer.map(d=>[d.id,d.status]));if(key!==last){console.log(o.at,'triggered:',key,'| api:',JSON.stringify(o.deployments.find(d=>d.id===API)?.status));last=key;}
 if(newer.length&&newer.every(d=>['SKIPPED','FAILED','CRASHED','REMOVED','SUCCESS'].includes(d.status)))break;
 await new Promise(r=>setTimeout(r,20000));
}
