// Execute once, after the focused client review is recorded. Website only.
import fs from 'node:fs';
const evidence = new URL('./', import.meta.url);
const source = 'deddcfb937bbd2327cf7d319259a76a187b6f057';
const project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const rollback = 'dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6';
const review = JSON.parse(fs.readFileSync(new URL('client-review.json',evidence)));
if (review.status !== 'PASS' || review.source !== source) throw new Error('Matching focused client review is required');
if (fs.existsSync(new URL('website-request.json',evidence))) throw new Error('Deployment attempt already recorded; inspect actual state before any further action');
const {token} = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = {authorization:`Bearer ${token}`,'content-type':'application/json'};
const read = async path => {
  const r=await fetch(`https://api.vercel.com${path}`,{headers,signal:AbortSignal.timeout(30000)});
  if(!r.ok) throw new Error(`Vercel read HTTP ${r.status}`);
  return r.json();
};
const p=await read(`/v9/projects/${project}?teamId=${team}`);
if(p.targets?.production?.id!==rollback || p.accountId!==team || p.rootDirectory!=='rora-frontend') throw new Error('Production currency/project changed');
const body={name:'rora',project,target:'production',gitSource:{type:'github',repoId:1120928789,ref:'server/c7-website-r7-aesthetic',sha:source}};
fs.writeFileSync(new URL('website-request.json',evidence),JSON.stringify({at_utc:new Date().toISOString(),body,rollback},null,2)+'\n');
const response=await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}`,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
const created=await response.json();
if(!response.ok || !created.id) {
  const failure={http:response.status,code:created.error?.code,message:created.error?.message};
  fs.writeFileSync(new URL('website-failure.json',evidence),JSON.stringify(failure,null,2)+'\n');
  throw new Error(`Website deployment creation failed: HTTP ${response.status}`);
}
let last='';
const started=Date.now();
while(Date.now()-started<15*60*1000) {
  const d=await read(`/v13/deployments/${created.id}?teamId=${team}`);
  const selected={at_utc:new Date().toISOString(),id:d.id,projectId:d.projectId,state:d.readyState,url:d.url,aliases:d.alias,source:d.gitSource?.sha||d.meta?.githubCommitSha,target:d.target};
  fs.writeFileSync(new URL('website-deployment.json',evidence),JSON.stringify(selected,null,2)+'\n');
  if(selected.source && selected.source!==source) throw new Error('Provider source mismatch');
  if(d.readyState!==last){process.stdout.write(JSON.stringify(selected)+'\n');last=d.readyState;}
  if(['READY','ERROR','CANCELED'].includes(d.readyState)) {
    if(d.readyState!=='READY') throw new Error(`Website deployment ${d.readyState}`);
    process.exit(0);
  }
  await new Promise(resolve=>setTimeout(resolve,10000));
}
throw new Error('Website deployment incomplete at bounded deadline; inspect this deployment without speculative redeployment');
