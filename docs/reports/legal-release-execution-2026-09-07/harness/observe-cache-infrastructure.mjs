// Bounded read-only infrastructure inventory; never prints variable values.
import fs from 'node:fs';import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const raw=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909/runtime-config.json'));
const main='6c69ae7e-7a42-40a1-9cf7-45936d7e298c',zone='d1343ab529fc97ee0f1281eca178a637';
const values=s=>Object.fromEntries(Object.entries(s.variables||{}).map(([k,v])=>[k,typeof v==='string'?v:v?.value]));
const report={at:new Date().toISOString(),readOnly:true,services:[],cloudflare:[],vercel:{authenticated:Boolean(process.env.VERCEL_TOKEN)}};
for(const [id,s] of Object.entries(raw.services)){
 const v=values(s);report.services.push({id,root:s.source?.rootDirectory||null,branch:s.source?.branch||null,watchPatterns:s.build?.watchPatterns||[],rootSharedWatched:(s.build?.watchPatterns||[]).includes('/shared/**'),purgeTokenPresent:Boolean(v.CLOUDFLARE_PURGE_TOKEN),correctZone:v.CLOUDFLARE_ZONE_ID===zone,lifecycleSchedulerEnabled:v.RORA_ACCOUNT_LIFECYCLE_SCHEDULER==='true',mediaSchedulerEnabled:v.RORA_MEDIA_CLEANUP_SCHEDULER==='true',publicMediaOriginConfigured:Boolean(v.RORA_PUBLIC_MEDIA_ORIGIN||v.PUBLIC_API_URL||v.BASE_URL),signingSecretConfigured:Boolean(v.RORA_MEDIA_REFERENCE_SECRET),networking:s.networking});
}
for(const [kind,token] of [['inspection',env.CLOUDFLARE_TOKEN],['runtime-purge',values(raw.services[main]).CLOUDFLARE_PURGE_TOKEN]]){
 for(const resource of ['','/rulesets/phases/http_request_cache_settings/entrypoint','/rulesets/phases/http_request_transform/entrypoint','/rulesets/phases/http_response_headers_transform/entrypoint','/workers/routes']){
  const r=await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}${resource}`,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});const b=await r.json();
  report.cloudflare.push({credential:kind,resource:resource||'zone',status:r.status,success:b.success===true,errorCodes:(b.errors||[]).map(x=>x.code),...(b.success?{effective:b.result}: {})});
 }
}
report.vercel.aliases=[];
for(const host of ['rorasocial.com','www.rorasocial.com']){const r=await fetch(`https://${host}/`,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(10000)});report.vercel.aliases.push({host,status:r.status,server:r.headers.get('server'),vercelIdPresent:Boolean(r.headers.get('x-vercel-id')),redirect:r.headers.get('location')});}
report.vercel.limit='Public headers do not authenticate Vercel project ownership, aliases or source roots; no Vercel token/project-link file available.';
fs.writeFileSync(new URL('../public-cache-infrastructure-current.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify({cloudflare:report.cloudflare.map(({effective,...r})=>r),vercel:report.vercel,main:report.services.find(s=>s.id===main)})+'\n');
