import fs from 'node:fs';
const root=process.cwd(),ev=root+'/docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/candidate-r2/';
const {websites}=JSON.parse(fs.readFileSync(ev+'production-readback.json'));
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
