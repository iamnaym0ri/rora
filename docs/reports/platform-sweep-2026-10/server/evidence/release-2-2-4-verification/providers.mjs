// Provider metadata only: GraphQL queries and Vercel GET. Never queries variables or mutates providers.
import fs from 'node:fs';
const base=new URL('.',import.meta.url),R='77f4db665eb4de6f95fadad6780ce5315615ce01';
const out={at:new Date().toISOString()};
try{
 const u=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json')).user;
 const gql=async(query,variables={})=>{const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:'Bearer '+(u.accessToken||u.token),'content-type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(30000)});const b=await r.json();if(!r.ok||b.errors)throw Error(b.errors?.[0]?.message||'HTTP '+r.status);return b.data;};
 const safe=d=>d&&({id:d.id,status:d.status,sha:d.meta?.commitHash??null,createdAt:d.createdAt,canRollback:d.canRollback});
 const p=await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status createdAt meta} activeDeployments{id status createdAt meta}}}}}}}}}',{p:'694d97d3-76cc-4fac-a1e0-1c376221b722'});
 const services=p.project.environments.edges.find(x=>x.node.id==='85b92c97-449a-42ec-9919-0be2d81e43b8').node.serviceInstances.edges;
 out.railway={services:services.filter(x=>['6c69ae7e-7a42-40a1-9cf7-45936d7e298c','93baea88-56c5-4451-b0dd-e87c3256c05a'].includes(x.node.serviceId)).map(x=>({id:x.node.serviceId,name:x.node.serviceName,latest:safe(x.node.latestDeployment),active:x.node.activeDeployments.map(safe)})),deployments:[]};
 for(const id of ['8876b7ef-3b43-4f0b-811d-3d58c1846bdd','b8551e41-676a-4938-beae-54f6155b63fd','51080854-0fe6-44ec-a706-c3ebb9664274','3cd52db2-d3d7-4741-ad88-9c9680db3c9c','e5fde932-bf87-413e-b88e-4d4589892014','f2b5aab7-3161-429f-ba55-8fb2b23b29e3'])out.railway.deployments.push(safe((await gql('query($id:String!){deployment(id:$id){id status canRollback createdAt meta}}',{id})).deployment));
 out.railway.pass=out.railway.services.find(x=>x.id==='6c69ae7e-7a42-40a1-9cf7-45936d7e298c').active.length===1&&out.railway.services.find(x=>x.id==='6c69ae7e-7a42-40a1-9cf7-45936d7e298c').active[0].id==='8876b7ef-3b43-4f0b-811d-3d58c1846bdd'&&out.railway.deployments[0].sha===R&&out.railway.deployments[1].status==='SKIPPED'&&out.railway.services.find(x=>x.id==='93baea88-56c5-4451-b0dd-e87c3256c05a').active[0].id==='8cba9d56-433e-4431-b69b-ceab29cd781c';
}catch(e){out.railway={pass:false,error:e.message};}
try{
 const {token}=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
 const team='team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
 const get=async p=>{const r=await fetch('https://api.vercel.com'+p,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('Vercel HTTP '+r.status);return r.json();};
 const safe=d=>({id:d.id,state:d.readyState,sha:d.gitSource?.sha||d.meta?.githubCommitSha});
 out.web={hosts:{},deployments:[]};
 for(const h of ['rorasocial.com','app.rorasocial.com','www.rorasocial.com']){const a=await get('/v4/aliases/'+h+'?teamId='+team);out.web.hosts[h]=a.deploymentId;}
 for(const id of ['dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j','dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z'])out.web.deployments.push(safe(await get('/v13/deployments/'+id+'?teamId='+team)));
 out.web.pass=Object.values(out.web.hosts).every(x=>x==='dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j')&&out.web.deployments[0].sha===R&&out.web.deployments[0].state==='READY';
}catch(e){out.web={pass:false,error:e.message};}
out.pass=out.railway.pass&&out.web.pass;fs.writeFileSync(new URL('providers.json',base),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));if(!out.pass)process.exitCode=1;
