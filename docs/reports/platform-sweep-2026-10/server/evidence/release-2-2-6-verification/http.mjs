// Release 2.2.6 deploy verification (server-verify-deploy / server-mw737gq4-1qiem): passive, unauthenticated GETs
// only. No credentials, no writes, no authenticated state. Prints statuses, shas, worker names/states, flags.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const base=new URL('.',import.meta.url), API='https://api.rorasocial.com';
const R='f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9';
const EDGE=process.argv.slice(2).filter(x=>/^\d+\.\d+\.\d+\.\d+$/.test(x));
function get(path,edge=null){const a=['-sS','--max-time','30'];if(edge)a.push('--resolve','api.rorasocial.com:443:'+edge);a.push('-w','\n%{http_code}',API+path);let t;try{t=execFileSync('curl',a,{encoding:'utf8'});}catch(e){return {http:0,body:{},error:String(e.message).slice(0,120)};}const i=t.lastIndexOf('\n');let body={};try{body=JSON.parse(t.slice(0,i));}catch{}return {http:Number(t.slice(i+1)),body};}
const out={at:new Date().toISOString(),edges:EDGE,g0:[],versions:[]};
const h=get('/health');
const kc=h.body.knownContent??h.body.mediaSafety?.knownContent??null;
out.health={http:h.http,status:h.body.status,deployedSha:h.body.deployedSha,healthKeys:Object.keys(h.body),checks:h.body.checks,
  workers:Object.fromEntries(Object.entries(h.body.workers||{}).map(([k,v])=>[k,{status:v.status,...(v.error_code?{error_code:v.error_code}:{}),...(v.errorCode?{errorCode:v.errorCode}:{})}])),knownContent:kc};
const ws=Object.values(out.health.workers);
out.health.workerCount=ws.length;out.health.workersOk=ws.filter(w=>w.status==='ok').length;
out.health.notOk=Object.entries(out.health.workers).filter(([,w])=>w.status!=='ok').map(([k,w])=>({name:k,...w}));
for(const edge of EDGE){for(const path of ['/rora/main/legal/catalog','/rora/main/auth/signup/mode','/rora/main/auth/providers']){const d=get(path,edge),c=get(path);out.g0.push({edge,path,direct:d.http,code:d.body.code,cloudflare:c.http,pass:d.http===403&&d.body.code==='origin_not_allowed'&&c.http===200});}
  const dh=get('/health',edge);out['directHealth_'+edge]={http:dh.http,deployedSha:dh.body.deployedSha,pass:dh.http===200&&dh.body.deployedSha===R};}
for(const p of ['ios','android']){const r=get('/rora/main/app/version-policy?platform='+p);out.versions.push({platform:p,http:r.http,minimumVersion:r.body.minimumVersion,updateRequired:r.body.updateRequired,pass:r.http===200&&r.body.minimumVersion===null&&r.body.updateRequired===false});}
const cat=get('/rora/main/legal/catalog');
const up=cat.body.upcoming??cat.body.catalog?.upcoming??null;
out.legal={http:cat.http,keys:Object.keys(cat.body),upcoming:up};
out.pass=out.health.http===200&&out.health.deployedSha===R&&out.g0.length>0&&out.g0.every(x=>x.pass)&&out.versions.every(x=>x.pass);
fs.writeFileSync(new URL('http.json',base),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
