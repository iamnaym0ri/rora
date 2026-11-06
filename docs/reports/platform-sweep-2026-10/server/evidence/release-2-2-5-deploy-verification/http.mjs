// Passive GETs only. Receipt fixture IDs only; no authenticated state, writes, or replay.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const base=new URL('.',import.meta.url), API='https://api.rorasocial.com';
const sha='868614a3c9e0fd38f6a840324501eeb134aa8393';
function get(path,direct=false){const a=['-sS','--max-time','30','-A','Mozilla/5.0 Rora-release225-verify'];if(direct)a.push('--resolve','api.rorasocial.com:443:69.46.46.98');a.push('-w','\n%{http_code}',API+path);const t=execFileSync('curl',a,{encoding:'utf8'}),i=t.lastIndexOf('\n');let body={};try{body=JSON.parse(t.slice(0,i));}catch{}return {http:Number(t.slice(i+1)),body};}
const out={at:new Date().toISOString(),g0:[],versions:[],refusals:[]};
const h=get('/health');out.health={http:h.http,status:h.body.status,deployedSha:h.body.deployedSha,checks:h.body.checks,workers:Object.fromEntries(Object.entries(h.body.workers||{}).map(([k,v])=>[k,v.status])),knownContent:h.body.knownContent??h.body.mediaSafety?.knownContent??null};
out.healthKeys=Object.keys(h.body);out.health.workersAllOk=Object.values(out.health.workers).every(v=>v==='ok');
for(const path of ['/rora/main/legal/catalog','/rora/main/auth/signup/mode','/rora/main/auth/providers']){const d=get(path,true),c=get(path);out.g0.push({path,direct:d.http,code:d.body.code,cloudflare:c.http,pass:d.http===403&&d.body.code==='origin_not_allowed'&&c.http===200});if(path.endsWith('/providers'))out.providers=c.body;}
out.healthExemption=get('/health',true).http;
for(const p of ['ios','android']){const r=get('/rora/main/app/version-policy?platform='+p);out.versions.push({platform:p,http:r.http,...r.body,pass:r.http===200&&r.body.minimumVersion===null&&r.body.updateRequired===false});}
for(const id of ['bcb21192-6472-45d3-b977-5a0d35b73343']){const path='/media/owned/'+id;const r=get(path);out.refusals.push({path,http:r.http,pass:r.http===404});}
out.pass=out.health.http===200&&out.health.status==='ok'&&out.health.deployedSha===sha&&out.health.workersAllOk&&out.health.knownContent?.state==='ready'&&out.healthExemption===200&&out.g0.every(x=>x.pass)&&out.versions.every(x=>x.pass)&&out.refusals.every(x=>x.pass);
fs.writeFileSync(new URL('http.json',base),JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify({pass:out.pass,health:out.health.http,sha:out.health.deployedSha,workers:Object.keys(out.health.workers).length,workersAllOk:out.health.workersAllOk,knownContent:out.health.knownContent?.state,g0:out.g0,versions:out.versions,refusals:out.refusals})+'\n');if(!out.pass)process.exitCode=1;
