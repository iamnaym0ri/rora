// Invokes only the read-only proof. Never calls a sweep, claim, retry or deletion RPC.
import fs from 'node:fs';import {spawnSync} from 'node:child_process';
const dir=new URL('.',import.meta.url),deadline=Date.now()+20*60*1000;
while(Date.now()<deadline){
 const r=spawnSync(process.execPath,[new URL('post-deploy-read.mjs',dir).pathname,'api','e0edeccd-8900-422e-9cb6-0977bb8891ad','2026-11-06T16:56:22.979Z'],{encoding:'utf8',timeout:90000,maxBuffer:2*1024*1024});
 let x;try{x=JSON.parse(r.stdout.trim());}catch{}
 if(!x||typeof x.pass!=='boolean'){console.log(JSON.stringify({step:'STOP_READ_FAILURE',exit:r.status,errorCode:r.error?.code||null}));process.exit(1);}
 const summary={at:x.at,pass:x.pass,requests:x.database.requests,due:x.database.due,verifications:x.database.verifications,worker:x.database.worker,health:x.health.workerStates['essential.account_deletion']};
 fs.appendFileSync(new URL('sweep-observations.jsonl',dir),JSON.stringify(summary)+'\n');console.log(JSON.stringify(summary));
 if(x.pass){fs.writeFileSync(new URL('sweep-pass.json',dir),JSON.stringify(x,null,2)+'\n');process.exit(0);}
 await new Promise(r=>setTimeout(r,55000));
}
console.log(JSON.stringify({step:'STOP_OBSERVATION_WINDOW',reason:'No completion gate pass; no deletion was triggered'}));process.exitCode=1;
