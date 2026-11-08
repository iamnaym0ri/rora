// Release 2.2.7: bounded read-only observation of the prod-pin-triggered API job (runs pin-deployments-read.mjs every
// 20 s, up to 8 minutes). Touches nothing; stops when the triggered job (any deployment newer than the step-5 API)
// reaches a terminal state.
import {execFileSync} from 'node:child_process';
const API='3c80867a-7a34-48ec-bb5a-b327c2c5cc7c',APIAT=Date.parse('2026-11-08T21:44:16Z');
const end=Date.now()+8*60000;let last='';
while(Date.now()<end){
 const o=JSON.parse(execFileSync('node',['pin-deployments-read.mjs'],{encoding:'utf8'}).trim().split('\n').pop());
 const newer=o.deployments.filter(d=>d.id!==API&&Date.parse(d.createdAt)>APIAT);
 const key=JSON.stringify(newer.map(d=>[d.id,d.status]));if(key!==last){console.log(o.at,'triggered:',key,'| api:',JSON.stringify(o.deployments.find(d=>d.id===API)?.status));last=key;}
 if(newer.length&&newer.every(d=>['SKIPPED','FAILED','CRASHED','REMOVED','SUCCESS'].includes(d.status)))break;
 await new Promise(r=>setTimeout(r,20000));
}
