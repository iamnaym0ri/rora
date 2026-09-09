// Read-only provider/configuration and original harmless-fixture observations.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const root=new URL('../../../../',import.meta.url),out=new URL('../',import.meta.url);
const result={observedAt:new Date().toISOString(),readOnly:true,infrastructureMutations:0,errors:[]};
const raw=JSON.parse(execFileSync('railway',['environment','config','--environment','production','--json'],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}));
const values=Object.fromEntries(Object.entries(raw.services['6c69ae7e-7a42-40a1-9cf7-45936d7e298c'].variables).map(([k,v])=>[k,typeof v==='string'?v:v?.value]));
const presence=['OPENAI_API_KEY','ANTHROPIC_API_KEY','RESEND_API_KEY','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','DISCORD_CLIENT_ID','DISCORD_CLIENT_SECRET','SPOTIFY_CLIENT_ID','SPOTIFY_CLIENT_SECRET','GIPHY_API_KEY','LIVEKIT_API_KEY','LIVEKIT_API_SECRET','GOOGLE_CLOUD_PROJECT','GOOGLE_APPLICATION_CREDENTIALS'];
result.backendConfiguration={credentialsPresent:Object.fromEntries(presence.map(k=>[k,Boolean(values[k])])),origins:{},flags:{}};
for(const k of ['SUPABASE_URL','RORA_PUBLIC_MEDIA_ORIGIN','LIVEKIT_URL','REDIS_URL','EMBED_WORKER_URL','EMBEDDER_URL']){
 try{if(values[k])result.backendConfiguration.origins[k]=new URL(values[k]).origin;}catch{result.backendConfiguration.origins[k]='configured_non_url';}
}
for(const k of ['EMAIL_SENDER_MODE','EMAIL_FROM_ADDRESS','RORA_ACCOUNT_LIFECYCLE_SCHEDULER'])result.backendConfiguration.flags[k]=values[k]??null;
result.serviceCredentialPresence=Object.entries(raw.services).map(([id,s])=>({id,present:presence.filter(k=>{const v=s.variables?.[k];return Boolean(typeof v==='string'?v:v?.value);})}));
const zone=JSON.parse(fs.readFileSync(new URL('infra/cloudflare/rollback-snapshot.json',root))).zone_id;
const token=env.CLOUDFLARE_TOKEN||env.CLOUDFLARE_API_TOKEN||env.CF_API_TOKEN;
result.cloudflare={zoneId:zone,checks:[]};
for(const suffix of ['', '/rulesets/phases/http_request_cache_settings/entrypoint','/settings/browser_cache_ttl','/settings/always_online','/settings/development_mode']){
 try{const response=await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}${suffix}`,{headers:{authorization:`Bearer ${token}`},signal:AbortSignal.timeout(15000)});const body=await response.json();
 const row={resource:suffix||'zone',status:response.status,success:body.success===true,errorCodes:(body.errors||[]).map(x=>x.code)};
 if(body.success){if(!suffix){if(body.result.id!==zone||body.result.name!=='rorasocial.com')throw new Error('unexpected_zone');row.name=body.result.name;row.zoneStatus=body.result.status;}
 else if(suffix.startsWith('/settings/'))row.value=body.result.value;
 else row.rules=(body.result.rules||[]).map(r=>({id:r.id,expression:r.expression,enabled:r.enabled,action:r.action,parameters:r.action_parameters}));}
 result.cloudflare.checks.push(row);
 }catch(e){result.cloudflare.checks.push({resource:suffix,state:'read_failed',code:e.code||e.name});}
}
for(const name of ['RORA_MEDIA_REFERENCE_SECRET','SESSION_SECRET','RORA_PUBLIC_MEDIA_ORIGIN'])if(values[name])process.env[name]=values[name];
const {mediaUrlForObject}=await import('../../../../backend-logic/mediaArch/mediaReference.js');
const previous=JSON.parse(fs.readFileSync(new URL('storage-gateway-followup.json',out)));
if(!/^legal-proof-[a-f0-9-]{36}$/.test(previous.fixture))throw new Error('synthetic_fixture_required');
const key=previous.fixture+'.png',edge=mediaUrlForObject({bucket:'rora-media',objectKey:key});
if(new URL(edge).origin!=='https://api.rorasocial.com')throw new Error('unexpected_media_origin');
const probes=[['origin',`${env.SUPABASE_URL.replace(/\/$/,'')}/storage/v1/object/public/rora-media/${key}`],['private_known_copy',`${env.SUPABASE_URL.replace(/\/$/,'')}/storage/v1/object/public/${previous.fixture}/${key}`],['edge_original',edge],['edge_versioned',edge+'?v=synthetic'],['edge_download',edge+'?dl=1'],['edge_query_order',edge+'?dl=1&v=synthetic']];
result.originalFixture={priorEvidence:'storage-gateway-followup.json',requestIdentity:'Deterministic references reconstructed from current deployed configuration; historical exact URL/signing material was not preserved in the previous receipt.',checks:[]};
for(const [label,url] of probes){try{const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)});const bytes=Buffer.from(await response.arrayBuffer());result.originalFixture.checks.push({label,status:response.status,prohibitedFixtureBytes:createHash('sha256').update(bytes).digest('hex')===previous.bytesSha256,cacheStatus:response.headers.get('cf-cache-status'),cacheControl:response.headers.get('cache-control')});}catch(e){result.originalFixture.checks.push({label,state:'read_failed',code:e.code||e.name});}}
result.originalFixture.repairProven=false;
result.originalFixture.scope='Current denial/continued exposure only; expiry of an old fixture does not prove prompt revocation or future repair. No new fixture, purge or real object mutation.';
const inventory=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/final-followup/media-inventory.json'));
const retired='https://tsghhaohnxlbdsrawsbc.supabase.co';
const old=inventory.records.flatMap(r=>r.urls).find(u=>typeof u==='string'&&u.startsWith(retired+'/storage/v1/object/public/'));
if(old){try{const r=await fetch(old,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(15000)});result.retiredOrigin={method:'HEAD',status:r.status,bodyRead:false,origin:retired};}catch(e){result.retiredOrigin={state:'read_failed',code:e.code||e.name};}}
const receipt=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/final-followup/mail-receipt.json'));
try{const response=await fetch('https://api.resend.com/emails/'+encodeURIComponent(receipt.provider.id),{headers:{authorization:`Bearer ${values.RESEND_API_KEY}`},signal:AbortSignal.timeout(15000)});const data=await response.json();result.mail={providerEventStatus:response.status,lastEvent:response.ok?data.last_event??null:null,delivery:'owner_confirmed_received',mailboxReadAccess:'not_available_in_authorized_tools',reply:'not_observed',newMailSent:0};}catch(e){result.mail={delivery:'owner_confirmed_received',providerEventState:'read_failed',reply:'not_observed',newMailSent:0};}
result.completedAt=new Date().toISOString();
fs.writeFileSync(new URL('closure-provider-observation.json',out),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({cloudflare:result.cloudflare.checks.map(x=>({resource:x.resource,status:x.status})),fixture:result.originalFixture.checks,retired:result.retiredOrigin,mail:result.mail})+'\n');
