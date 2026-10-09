import fs from 'node:fs';
const token=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token,team='team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const get=async p=>{const r=await fetch('https://api.vercel.com'+p,{headers:{authorization:`Bearer ${token}`}});if(!r.ok)throw new Error(`Vercel read ${r.status}`);return r.json()};
const all=await get('/v9/projects?limit=100&teamId='+team);const summaries=all.projects.filter(p=>(['rora','rora-landing','rora-waitlist'].includes(p.name)||p.rootDirectory==='rora-landing')).map(p=>({name:p.name,id:p.id,rootDirectory:p.rootDirectory,production:p.targets?.production?{id:p.targets.production.id,createdAt:p.targets.production.createdAt,readyState:p.targets.production.readyState,sha:p.targets.production.meta?.githubCommitSha}:null}));
const p=await get('/v9/projects/prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0?teamId='+team);const b=JSON.parse(fs.readFileSync('/tmp/rora-c7-vercel-before.json'));
for(const k of ['rootDirectory','framework','buildCommand','installCommand','nodeVersion'])if((p[k]??null)!==(b.project[k]??null))throw new Error('Vercel project configuration changed: '+k);
if(p.targets?.production?.id!=='dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6')throw new Error('Unexpected production target');
const out={at_utc:new Date().toISOString(),projectConfigurationUnchanged:true,projects:summaries};
fs.writeFileSync('docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/release-r1/vercel-after.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));
