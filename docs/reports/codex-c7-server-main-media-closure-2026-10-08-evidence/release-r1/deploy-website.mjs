// One explicitly authorized production deployment from exact Git source; no settings/env mutation.
import fs from 'node:fs';
const R='b4642c052118e47f296f9373b494e0deb673d1ae', project='prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0', team='team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const token=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const ev=new URL('./',import.meta.url), headers={authorization:`Bearer ${token}`,'content-type':'application/json'};
const body={name:'rora',project,target:'production',gitSource:{type:'github',repoId:1120928789,ref:'main',sha:R}};
fs.writeFileSync(new URL('website-request.json',ev),JSON.stringify({at_utc:new Date().toISOString(),body},null,2)+'\n');
const response=await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}`,{method:'POST',headers,body:JSON.stringify(body)});
const created=await response.json();
if(!response.ok){const failure={http:response.status,code:created.error?.code,message:created.error?.message};fs.writeFileSync(new URL('website-failure.json',ev),JSON.stringify(failure,null,2)+'\n');throw new Error(JSON.stringify(failure))}
if(!created.id)throw new Error('No deployment ID returned');
console.log(JSON.stringify({at_utc:new Date().toISOString(),created:created.id,state:created.readyState,expectedSha:R}));
let current=created,last='';const t0=Date.now();
while(Date.now()-t0<15*60*1000){
 const r=await fetch(`https://api.vercel.com/v13/deployments/${created.id}?teamId=${team}`,{headers});if(!r.ok)throw new Error(`Deployment read ${r.status}`);current=await r.json();
 const selected={at_utc:new Date().toISOString(),deploymentId:current.id,state:current.readyState,url:current.url,aliases:current.alias,gitSource:current.gitSource,sha:current.gitSource?.sha||current.meta?.githubCommitSha,target:current.target};
 fs.writeFileSync(new URL('website-deployment.json',ev),JSON.stringify(selected,null,2)+'\n');
 if(selected.sha&&selected.sha!==R)throw new Error('Wrong deployment source');
 if(current.readyState!==last){console.log(JSON.stringify(selected));last=current.readyState;}
 if(['READY','ERROR','CANCELED'].includes(current.readyState)){if(current.readyState!=='READY')throw new Error('Website deployment failed '+current.readyState);process.exit(0)}
 await new Promise(resolve=>setTimeout(resolve,10000));
}
throw new Error('Website deployment still incomplete after bounded wait');
