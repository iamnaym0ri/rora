// P0 GET/query-only provider metadata; credential values never leave memory.
import fs from 'node:fs';
const root='/home/iamnaym0ri/rora-ps-release22/wt/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-application';
const user=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json')).user;
async function gql(query,variables){const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:'Bearer '+(user.accessToken||user.token),'content-type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(30000)});const b=await r.json();if(!r.ok||b.errors)throw Error('Railway metadata failed: '+(b.errors?.[0]?.message||r.status));return b.data;}
const P='694d97d3-76cc-4fac-a1e0-1c376221b722',E='85b92c97-449a-42ec-9919-0be2d81e43b8';
const result={at:new Date().toISOString(),triggers:{},jobs:[]};
for(const [label,s] of Object.entries({api:'6c69ae7e-7a42-40a1-9cf7-45936d7e298c',worker:'93baea88-56c5-4451-b0dd-e87c3256c05a'})){
 result.triggers[label]=(await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id branch repository}}}}',{p:P,e:E,s})).deploymentTriggers.edges.map(x=>x.node);
}
if(result.triggers.api.length!==1||result.triggers.api[0].branch!=='prod-pin'||result.triggers.api[0].repository!=='iamnaym0ri/rora'||result.triggers.worker.length!==0)throw Error('trigger mismatch');
const token=fs.readFileSync('/home/iamnaym0ri/.config/rora-release/github-token','utf8').trim();
for(const id of [42148754694,42148754801,42148754775]){
 const r=await fetch(`https://api.github.com/repos/iamnaym0ri/rora/actions/runs/${id}/jobs?filter=latest&per_page=100`,{headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error('GitHub jobs '+r.status);const b=await r.json();result.jobs.push({run:id,jobs:b.jobs.map(j=>({id:j.id,name:j.name,status:j.status,conclusion:j.conclusion}))});
}
fs.writeFileSync(root+'/p0/providers.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
