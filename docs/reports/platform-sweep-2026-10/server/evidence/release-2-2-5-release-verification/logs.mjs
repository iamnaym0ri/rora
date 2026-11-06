// Read-only provider query. Raw log text stays in memory and is never emitted or saved.
import fs from 'node:fs';
const deployment='e0edeccd-8900-422e-9cb6-0977bb8891ad';
const start='2026-11-06T19:20:00Z',end='2026-11-06T20:25:00Z';
const out={at:new Date().toISOString(),deployment,window:[start,end],available:false};
try{
 const u=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json')).user;
 const query='query($d:String!,$s:DateTime,$e:DateTime,$l:Int){deploymentLogs(deploymentId:$d,startDate:$s,endDate:$e,limit:$l){timestamp message severity attributes{key value}}}';
 const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:'Bearer '+(u.accessToken||u.token),'content-type':'application/json'},body:JSON.stringify({query,variables:{d:deployment,s:start,e:end,l:5000}}),signal:AbortSignal.timeout(30000)});
 const b=await r.json();if(!r.ok||b.errors)throw Error(b.errors?.[0]?.message||'HTTP '+r.status);
 const rows=b.data.deploymentLogs||[], groups=new Map();out.available=true;out.returned=rows.length;out.truncated=rows.length>=5000;
 for(const row of rows){
  const a=Object.fromEntries((row.attributes||[]).map(x=>{let v=x.value;try{v=JSON.parse(v)}catch{}return[x.key,v]}));
  const route=a.req?.route;if(typeof route!=='string'||!/^\/[A-Za-z0-9_/:.*-]*$/.test(route))continue;
  const key=JSON.stringify([route,a.req?.method,a.res?.statusCode||null,/request aborted/i.test(row.message||'')]);
  const g=groups.get(key)||{route,method:a.req?.method,status:a.res?.statusCode||null,aborted:/request aborted/i.test(row.message||''),count:0,over12s:0,maxMs:0};
  g.count++;const ms=Number(a.responseTime)||0;g.maxMs=Math.max(g.maxMs,ms);if(ms>=12000)g.over12s++;groups.set(key,g);
 }
 out.routes=[...groups.values()];out.scope='Route-pattern aggregates only; no account/request attribution; no absence claim if truncated.';
}catch(e){out.error=String(e.message).slice(0,120)}
fs.writeFileSync(new URL('logs.json',import.meta.url),JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');
