// Release 2.2.13 retarget of release-2-2-9-application/tools/transport.mjs (acc1df19…: old = 4b679c6d, release = R2.2.13; output p0/ before, smoke/ final, else deploy/). Read-only production G-0, health and version-policy probes. No credentials or content printed.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const label=process.argv[2];if(!/^[a-z-]+$/.test(label||''))throw Error('label required');
const API='https://api.rorasocial.com',old='4b679c6d2d87ff67f0890fc0ebfed2393c2fe747',release='c1e0562f607591bb36cc0bd63363f01a8894f86e';
const probe=(path,direct=false)=>{const args=['-sS','--max-time','30'];if(direct)args.push('--resolve','api.rorasocial.com:443:69.46.46.98');args.push('-w','\n%{http_code}',API+path);const t=execFileSync('curl',args,{encoding:'utf8'}),i=t.lastIndexOf('\n');let body={};try{body=JSON.parse(t.slice(0,i))}catch{}return {http:Number(t.slice(i+1)),body};};
const out={at:new Date().toISOString(),label,g0:[],versions:[]};
for(const path of ['/rora/main/legal/catalog','/rora/main/auth/signup/mode','/rora/main/auth/providers']){const d=probe(path,true),c=probe(path);out.g0.push({path,direct:d.http,directCode:d.body.code,cloudflare:c.http,pass:d.http===403&&d.body.code==='origin_not_allowed'&&c.http===200});}
for(const platform of ['ios','android']){const r=probe('/rora/main/app/version-policy?platform='+platform);out.versions.push({platform,http:r.http,...r.body,pass:r.http===200&&r.body.minimumVersion===null&&r.body.updateRequired===false});}
for(const direct of [true,false]){const r=probe('/health',direct);out[direct?'directHealth':'health']={http:r.http,status:r.body.status,sha:r.body.deployedSha,workers:Object.keys(r.body.workers||{}).length,workersAllOk:Object.values(r.body.workers||{}).every(w=>w.status==='ok'),pass:r.http===200&&r.body.status==='ok'&&r.body.deployedSha===(label==='before'?old:release)};}
out.pass=out.g0.every(x=>x.pass)&&out.versions.every(x=>x.pass)&&out.directHealth.pass&&out.health.pass;
fs.writeFileSync(new URL('../'+(label==='before'?'p0':label==='final'?'smoke':'deploy')+'/transport-'+label+'.json',import.meta.url),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));if(!out.pass)process.exitCode=1;
