import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
const origin='https://api.rorasocial.com',get=path=>{const raw=execFileSync('curl',['-sS','--max-time','30','-A','Mozilla/5.0 Rora-release225-verify','-w','\n%{http_code}',origin+path],{encoding:'utf8'});const i=raw.lastIndexOf('\n');return{http:Number(raw.slice(i+1)),body:raw.slice(0,i)};};
const h=get('/health'),b=JSON.parse(h.body);
const out={at:new Date().toISOString(),health:{http:h.http,sha:b.deployedSha,status:b.status,checks:b.checks,workers:Object.fromEntries(Object.entries(b.workers||{}).map(([k,v])=>[k,v.status])),knownContent:b.knownContent??b.mediaSafety?.knownContent},share:[]};
for(const id of [3515,3516,3517]){
 const r=get('/s/post/'+id+'?card=1');
 const title=r.body.match(/<meta property="og:title" content="([^"]*)"/),description=r.body.match(/<meta property="og:description" content="([^"]*)"/);
 out.share.push({id,http:r.http,sha256:crypto.createHash('sha256').update(r.body).digest('hex'),genericTitle:title?.[1]==='Rora',noFixtureCaption:!r.body.includes('[sweep-test]'),descriptionHash:description?crypto.createHash('sha256').update(description[1]).digest('hex'):null});
}
out.pass=h.http===200&&b.deployedSha==='868614a3c9e0fd38f6a840324501eeb134aa8393'&&b.status==='ok'&&Object.values(out.health.workers).every(x=>x==='ok')&&out.share.every(x=>x.http===200&&x.genericTitle&&x.noFixtureCaption);
fs.writeFileSync(new URL('http.json',import.meta.url),JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');
