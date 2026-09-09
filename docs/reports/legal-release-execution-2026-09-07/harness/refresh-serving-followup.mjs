import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const old=JSON.parse(fs.readFileSync(new URL('../railway-baseline.json',import.meta.url)));
const result={observedAt:new Date().toISOString(),projectId:old.projectId,environment:'production',services:[]};
for(const s of old.services.filter(s=>['backend','audience','scrapper','verse rec worker','builder','embed worker'].some(n=>s.name.toLowerCase().includes(n)))){
 try{const raw=JSON.parse(execFileSync('railway',['deployment','list','--project',old.projectId,'--service',s.id,'--environment','production','--limit','5','--json'],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}));
 const rows=Array.isArray(raw)?raw:raw.deployments||[];
 result.services.push({id:s.id,name:s.name,deployments:rows.map(d=>({id:d.id,status:d.status,createdAt:d.createdAt,commitHash:d.meta?.commitHash||d.meta?.commit?.hash||d.commitHash||null}))});
 }catch(e){result.services.push({id:s.id,name:s.name,state:'read_failed',exit:e.status});}
}
for(const url of ['https://rorasocial.com','https://join.rorasocial.com','https://api.rorasocial.com/health']){
 try{const r=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(15000)});(result.publicOrigins??=[]).push({origin:url,status:r.status,server:r.headers.get('server'),vercelId:r.headers.get('x-vercel-id')});}catch{(result.publicOrigins??=[]).push({origin:url,state:'unavailable'});}
}
result.vercelAliasCommit='not independently available from authenticated Vercel alias metadata';
fs.writeFileSync(new URL('../serving-followup.json',import.meta.url),JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify({services:result.services.length})+'\n');
