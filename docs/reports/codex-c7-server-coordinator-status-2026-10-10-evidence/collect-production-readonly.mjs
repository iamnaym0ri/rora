import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const root=process.cwd(), ev=root+'/docs/reports/codex-c7-server-coordinator-status-2026-10-10-evidence/';
const p='694d97d3-76cc-4fac-a1e0-1c376221b722',e='85b92c97-449a-42ec-9919-0be2d81e43b8';
const status=JSON.parse(fs.readFileSync('/tmp/rora-coordinator-20261010-railway.json'));
const ss=status.environments.edges.find(x=>x.node.id===e).node.serviceInstances.edges.map(x=>x.node);
const services=ss.map(s=>({name:s.serviceName,serviceId:s.serviceId,deploymentId:s.latestDeployment?.id,status:s.latestDeployment?.status,commit:s.latestDeployment?.meta?.commitHash??null,activeDeploymentIds:s.activeDeployments.map(d=>d.id)}));
const controls=await Promise.all(ss.map(async s=>{
 const response=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',signal:AbortSignal.timeout(30000),headers:{authorization:`Bearer ${process.env.BUILD_RAILWAY_TOKEN}`,'content-type':'application/json','user-agent':'Rora-C7-readonly/1'},body:JSON.stringify({query:'query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}} serviceInstance(environmentId:$e,serviceId:$s){sleepApplication cronSchedule}}',variables:{p,e,s:s.serviceId}})});
 const x=await response.json();if(!response.ok||x.errors)throw new Error(`Railway read-only controls failed (${response.status}) for ${s.serviceName}`);
 return {name:s.serviceName,serviceId:s.serviceId,triggerCount:x.data.deploymentTriggers.edges.length,...x.data.serviceInstance};
}));
const get=u=>execFileSync('curl',['--fail','--silent','--show-error','--max-time','30',u],{encoding:'utf8'});
const health=JSON.parse(get('https://api.rorasocial.com/health'));
const websites=['https://rorasocial.com','https://app.rorasocial.com'].map(url=>({url,entry:[...get(url).matchAll(/src="(\/assets\/index-[^"]+\.js)"/g)].map(m=>m[1])}));
const guards={};for(const ref of ['origin/main','origin/android/phase8b-device-testing','origin/ios/phase-8b-device-testing']){guards[ref]={};for(const dir of ['rora-frontend','rora-landing','rora-waitlist'])guards[ref][dir]=JSON.parse(execFileSync('git',['show',`${ref}:${dir}/vercel.json`],{encoding:'utf8'})).git.deploymentEnabled;}
guards.workingCandidate=Object.fromEntries(['rora-frontend','rora-landing','rora-waitlist'].map(d=>[d,JSON.parse(fs.readFileSync(`${d}/vercel.json`)).git.deploymentEnabled]));
const checkedAtUtc=new Date().toISOString();const out={checkedAtUtc,readOnly:true,services,controls,health,websites,guards};
fs.writeFileSync(ev+'production-readback.json',JSON.stringify(out,null,2)+'\n');
if(controls.some(c=>c.triggerCount!==0)||Object.values(guards).some(g=>Object.values(g).some(v=>v!==false)))throw new Error('Automatic deploy guard is not disabled');
if(health.status!=='ok'||health.deployedSha!=='b4642c052118e47f296f9373b494e0deb673d1ae')throw new Error('Unexpected API source/health');
for(const id of ['6c69ae7e-7a42-40a1-9cf7-45936d7e298c','d1aadb19-79ef-4302-a31b-efa420cf9b0d'])if(services.find(s=>s.serviceId===id)?.commit!==health.deployedSha)throw new Error('Unexpected source');
process.stdout.write(JSON.stringify({checkedAtUtc,railwayZeroTriggerServices:controls.length,apiSha:health.deployedSha,websites})+'\n');

if(services.find(s=>s.serviceId==='93baea88-56c5-4451-b0dd-e87c3256c05a').commit!=='ae7211531cbbd0205b60b13a9c6245eec07c8f5f')throw new Error('Worker source changed');
const before=JSON.parse(fs.readFileSync(root+'/docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/release-r1/production-after.json'));for(const prev of before.services){if(['6c69ae7e-7a42-40a1-9cf7-45936d7e298c','d1aadb19-79ef-4302-a31b-efa420cf9b0d'].includes(prev.serviceId))continue;const current=services.find(s=>s.serviceId===prev.serviceId);if(current.deploymentId!==prev.deploymentId)throw new Error('Unrelated service deployment changed: '+prev.name)}
console.log('All unrelated service deployment pointers unchanged.');

// Read existing Vercel project/deployment records only; no release or configuration mutation.
const token=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const team='team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const vget=async path=>{const r=await fetch('https://api.vercel.com'+path,{headers:{authorization:`Bearer ${token}`},signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`Vercel read ${r.status}`);return r.json();};
const vp=await vget('/v9/projects?limit=100&teamId='+team);
const projects=vp.projects.filter(p=>['rora','rora-landing','rora-waitlist'].includes(p.name)||p.rootDirectory==='rora-landing').map(p=>({name:p.name,id:p.id,rootDirectory:p.rootDirectory,production:p.targets?.production?{id:p.targets.production.id,createdAt:p.targets.production.createdAt,readyState:p.targets.production.readyState,sha:p.targets.production.meta?.githubCommitSha}:null}));
const oldV=JSON.parse(fs.readFileSync(root+'/docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/release-r1/vercel-after.json'));
for(const old of oldV.projects){const now=projects.find(p=>p.id===old.id);if(now?.production?.id!==old.production?.id||now?.production?.sha!==old.production?.sha)throw new Error('Vercel deployment changed: '+old.name);}
const rollback=await vget('/v13/deployments/dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6?teamId='+team);
if(rollback.readyState!=='READY'||rollback.meta?.githubCommitSha!=='b4642c052118e47f296f9373b494e0deb673d1ae')throw new Error('Current R1 website rollback target unavailable');
const {createHash}=await import('node:crypto');
const assets=await Promise.all(websites.map(async site=>{const entry=site.entry[0];if(site.entry.length!==1)throw new Error('Ambiguous website entry');const r=await fetch(site.url+entry,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error('Asset unavailable');const digest=createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex');if(entry!=='/assets/index-CmlulDSJ.js'||digest!=='91b383dcdd750f85f53c9b236859befdf9b9913b4e532272c380ebf3a5a21aa4')throw new Error('Website asset changed');return {url:site.url,entry,sha256:digest};}));
const vercel={checked_at_utc:new Date().toISOString(),read_only:true,projects,assets,website_rollback:{deployment:rollback.id,status:rollback.readyState,sha:rollback.meta.githubCommitSha},production_unchanged:true};
fs.writeFileSync(ev+'vercel-readback.json',JSON.stringify(vercel,null,2)+'\n');
process.stdout.write(JSON.stringify({vercel_unchanged:true,rollback_ready:true,assets})+'\n');
