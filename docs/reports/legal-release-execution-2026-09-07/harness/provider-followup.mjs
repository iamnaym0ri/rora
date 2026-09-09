import fs from 'node:fs';import {createRequire} from 'node:module';import {execFileSync} from 'node:child_process';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const token=env.CLOUDFLARE_TOKEN||env.CLOUDFLARE_API_TOKEN||env.CF_API_TOKEN;
const result={observedAt:new Date().toISOString(),checks:{},errors:[]};
async function cf(path,method='GET',body){const r=await fetch('https://api.cloudflare.com/client/v4'+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});const data=await r.json();if(!r.ok||!data.success)throw Object.assign(new Error('cloudflare_call_failed'),{code:data.errors?.[0]?.code,status:r.status});return data.result;}
try{
 const zone={id:JSON.parse(fs.readFileSync(new URL('../../../../infra/cloudflare/rollback-snapshot.json',import.meta.url))).zone_id};result.zoneId=zone.id;
 try{const rules=await cf(`/zones/${zone.id}/rulesets/phases/http_request_cache_settings/entrypoint`);result.checks.cacheRules={id:rules.id,version:rules.version,lastUpdated:rules.last_updated,rules:rules.rules.map(r=>({id:r.id,description:r.description,expression:r.expression,enabled:r.enabled,action:r.action,parameters:r.action_parameters}))};}catch(e){result.errors.push({check:'cacheRules',code:e.code,status:e.status});}
 try{const dns=await cf(`/zones/${zone.id}/dns_records?per_page=100`);result.checks.publicDns=dns.filter(d=>['MX','CNAME','TXT'].includes(d.type)).map(d=>({type:d.type,name:d.name,content:d.content,proxied:d.proxied,priority:d.priority}));}catch(e){result.errors.push({check:'publicDns',code:e.code,status:e.status});}
 const previous=JSON.parse(fs.readFileSync(new URL('../storage-gateway-proof.json',import.meta.url)));
 if(!/^legal-proof-[a-f0-9-]{36}$/.test(previous.fixture))throw new Error('controlled_fixture_required');
 const config=JSON.parse(execFileSync('railway',['environment','config','--environment','production','--json'],{encoding:'utf8'}));const vars=config.services['6c69ae7e-7a42-40a1-9cf7-45936d7e298c'].variables;
 for(const name of ['RORA_MEDIA_REFERENCE_SECRET','SESSION_SECRET','RORA_PUBLIC_MEDIA_ORIGIN']){const v=vars[name];if(v)process.env[name]=typeof v==='string'?v:v.value;}
 const {mediaUrlForObject}=await import('../../../../backend-logic/mediaArch/mediaReference.js');const url=mediaUrlForObject({bucket:'rora-media',objectKey:previous.fixture+'.png'});const parsed=new URL(url);
 try{if(!result.checks.cacheRules)throw Object.assign(new Error('zone_rules_access_required'),{code:'zone_rules_access_required'});const purge=await cf(`/zones/${zone.id}/purge_cache`,'POST',{prefixes:[parsed.host+parsed.pathname]});result.checks.fixturePrefixPurge={purgeId:purge.id,fixture:previous.fixture,state:'accepted_not_yet_proved'};
 result.checks.afterPurge=[];
 for(let i=0;i<5;i++){const r=await fetch(url+(i%2?'?v=synthetic':'') ,{signal:AbortSignal.timeout(15000)});const data=Buffer.from(await r.arrayBuffer());result.checks.afterPurge.push({status:r.status,cacheStatus:r.headers.get('cf-cache-status'),ray:r.headers.get('cf-ray'),age:r.headers.get('age'),bytes:data.length});}}catch(e){result.errors.push({check:'fixturePrefixPurge',code:e.code,status:e.status});}
 // Record the actual configured sending service without sending any message.
 const resendValue=vars.RESEND_API_KEY;const resend=typeof resendValue==='string'?resendValue:resendValue?.value;
 if(resend){const r=await fetch('https://api.resend.com/domains',{headers:{authorization:'Bearer '+resend},signal:AbortSignal.timeout(15000)});const d=await r.json();result.checks.resend={status:r.status,domains:(d.data||[]).map(x=>({name:x.name,status:x.status,region:x.region}))};}
}catch(e){result.errors.push({code:e.code||e.message,status:e.status});}
fs.writeFileSync(new URL('../provider-followup.json',import.meta.url),JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify(result,null,2)+'\n');
