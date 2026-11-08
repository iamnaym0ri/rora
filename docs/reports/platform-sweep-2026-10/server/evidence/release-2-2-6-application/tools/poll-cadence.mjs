// Release 2.2.6 smoke: call polling cadence from the API deployment's own logs, COUNTS ONLY. Runs
// `rel.mjs logs <deploymentId> <pattern>...` (read-only) and keeps only per-minute counts per path; no message, IP,
// user agent or identifier is written or printed.
//   node poll-cadence.mjs <deploymentId> <label>
import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {BASE} from './db.mjs';
const [id,label]=process.argv.slice(2);if(!/^[0-9a-f-]{36}$/.test(id||'')||!/^[a-z0-9-]+$/.test(label||''))throw Error('usage: <deploymentId> <label>');
const paths=['/calls/active','/calls/history','/calls/incoming'];
const raw=execFileSync('node',['/home/iamnaym0ri/rora-ps-release22/wt/infra/release/rel.mjs','logs',id,...paths],{env:{...process.env,RAIL_TOKEN:'cli'},encoding:'utf8',maxBuffer:64*1024*1024});
const j=JSON.parse(raw.trim().split('\n').at(-1));if(j.step==='FAIL')throw Error(j.error);
const perMinute={};const totals={};
for(const p of paths){const hits=(j.hits?.[p]||[]).map(h=>h.at);totals[p]=hits.length;perMinute[p]={};for(const t of hits){const m=String(t).slice(0,16)+'Z';perMinute[p][m]=(perMinute[p][m]||0)+1;}}
const minutes=Math.max(1,(Date.parse(j.last)-Date.parse(j.first))/60000||1);
const out={at:new Date().toISOString(),label,deploymentId:id,window:{first:j.first,last:j.last,lines:j.lines,minutes:Math.round(minutes*10)/10},totals,ratePerMinute:Object.fromEntries(paths.map(p=>[p,Math.round(totals[p]/minutes*100)/100])),perMinute,baselineS10:{'/calls/active':'about 4/min (iPhone 2.2.5)','/calls/history':'about 5/min (iPhone 2.2.5)'},note:'All clients combined; per-client separation would need identifiers, which are not read.'};
fs.mkdirSync(BASE+'/smoke',{recursive:true});fs.writeFileSync(BASE+'/smoke/poll-cadence-'+label+'.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({label,window:out.window,totals,ratePerMinute:out.ratePerMinute}));
