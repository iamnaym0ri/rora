// Release 2.2.6 smoke: call polling cadence from Railway HTTP logs, read-only. Selects ONLY timestamp, method, path
// and status (never source IP, user agent or any identifier) and stores per-minute counts per call path.
//   node http-cadence.mjs <deploymentId> <label>
import fs from 'node:fs';import {BASE} from './db.mjs';
const [id,label]=process.argv.slice(2);
const u=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json','utf8')).user;
const query='query($d:String!,$l:Int,$f:String){httpLogs(deploymentId:$d,limit:$l,filter:$f){timestamp method path httpStatus}}';
const paths=['/calls/active','/calls/history','/calls/incoming'];const out={at:new Date().toISOString(),label,deploymentId:id,paths:{}};
for(const p of paths){
 const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:'Bearer '+(u.accessToken||u.token),'content-type':'application/json'},body:JSON.stringify({query,variables:{d:id,l:5000,f:null}}),signal:AbortSignal.timeout(30000)});
 const b=await r.json();if(!r.ok||b.errors){out.paths[p]={error:b.errors?.[0]?.message?.slice(0,160)||r.status};continue;}
 const rows=(b.data.httpLogs||[]).filter(x=>String(x.path||'').includes(p));const per={};for(const x of rows){const m=String(x.timestamp).slice(0,16)+'Z';per[m]=(per[m]||0)+1;}
 const ts=rows.map(x=>Date.parse(x.timestamp)).filter(Number.isFinite).sort((a,b)=>a-b);
 out.paths[p]={requests:rows.length,first:ts.length?new Date(ts[0]).toISOString():null,last:ts.length?new Date(ts.at(-1)).toISOString():null,statuses:Object.fromEntries(Object.entries(rows.reduce((a,x)=>(a[x.httpStatus]=(a[x.httpStatus]||0)+1,a),{}))),perMinute:per};
}
fs.writeFileSync(BASE+'/smoke/http-cadence-'+label+'.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(Object.fromEntries(Object.entries(out.paths).map(([k,v])=>[k,v.error?{error:v.error}:{requests:v.requests,first:v.first,last:v.last,statuses:v.statuses,minutes:Object.keys(v.perMinute).length}]))));
