// Read-only: no token provisioning, purges, deployment or other CF mutations.
import fs from 'node:fs';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const report={observedAt:new Date().toISOString(),readOnly:true,services:[],cloudflare:[],localPurgeTokenPresent:Boolean(env.CLOUDFLARE_PURGE_TOKEN)};
try {
 const raw=JSON.parse(execFileSync('railway',['environment','config','--environment','production','--json'],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}));
 for(const [id,s] of Object.entries(raw.services)) {
  const values=Object.fromEntries(Object.entries(s.variables||{}).map(([k,v])=>[k,typeof v==='string'?v:v?.value]));
  report.services.push({id,purgeTokenPresent:Boolean(values.CLOUDFLARE_PURGE_TOKEN),correctZone:values.CLOUDFLARE_ZONE_ID==='d1343ab529fc97ee0f1281eca178a637',schedulerEnabled:values.RORA_ACCOUNT_LIFECYCLE_SCHEDULER==='true',scopeConfigured:Boolean(values.RORA_PUBLIC_MEDIA_ORIGIN||values.PUBLIC_API_URL||values.BASE_URL)});
 }
}catch(e){report.runtimeReadError=e.code||e.name;}
const token=env.CLOUDFLARE_TOKEN||env.CLOUDFLARE_API_TOKEN||env.CF_API_TOKEN;
for(const suffix of ['', '/rulesets/phases/http_request_cache_settings/entrypoint','/rulesets/phases/http_request_transform/entrypoint','/workers/routes']){
 try{const res=await fetch('https://api.cloudflare.com/client/v4/zones/d1343ab529fc97ee0f1281eca178a637'+suffix,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});const body=await res.json();report.cloudflare.push({resource:suffix||'zone',status:res.status,success:body.success===true,errorCodes:(body.errors||[]).map(e=>e.code)});}catch(e){report.cloudflare.push({resource:suffix,code:e.name});}
}
report.infrastructureChanges=0;report.livePurgeProven=false;
fs.writeFileSync(new URL('../combined-media-runtime-access.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify(report)+'\n');
