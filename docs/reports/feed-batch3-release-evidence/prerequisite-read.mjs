import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const P='694d97d3-76cc-4fac-a1e0-1c376221b722', E='85b92c97-449a-42ec-9919-0be2d81e43b8', API='6c69ae7e-7a42-40a1-9cf7-45936d7e298c';
const prior='dc6463c5-fd23-422d-9fe5-2532c212f4b4', expected='d075861bf4a0d3281db2665fad7e68f73e6e1e84';
async function gql(query,variables={}){
 if(!query.startsWith('query'))throw Error('Read-only prerequisite rejected non-query');
 const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:`Bearer ${env.BUILD_RAILWAY_TOKEN}`,'content-type':'application/json'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(20000)});
 const d=await r.json();if(!r.ok||d.errors)throw Error(`Provider read failed: ${r.status}; ${d.errors?.[0]?.message||'no detail'}`);return d.data;
}
const safe=d=>({id:d.id,status:d.status,source:d.meta?.commitHash??null,canRollback:d.canRollback,canRedeploy:d.canRedeploy});
const out={at:new Date().toISOString(),readOnly:true,source:'79b56524cfd64e52d574a683a9f42fef4a7175e9',target:{project:P,environment:E,service:API},productionAuthorization:false};
try{
 const d=(await gql('query($id:String!){deployment(id:$id){id status canRollback canRedeploy meta}}',{id:prior})).deployment;
 out.prior=safe(d);out.prior.imageDigestPresent=typeof d.meta?.imageDigest==='string';out.prior.dockerfile=d.meta?.serviceManifest?.build?.dockerfilePath;
 out.prior.manifestSha256=crypto.createHash('sha256').update(JSON.stringify(d.meta?.serviceManifest??null)).digest('hex');
 const project=(await gql('query($p:String!){project(id:$p){environments{edges{node{id serviceInstances{edges{node{serviceId serviceName latestDeployment{id status meta} activeDeployments{id status meta}}}}}}}}}',{p:P})).project;
 const instances=project.environments.edges.find(x=>x.node.id===E).node.serviceInstances.edges;
 out.services=instances.map(x=>({id:x.node.serviceId,name:x.node.serviceName,latest:x.node.latestDeployment?safe(x.node.latestDeployment):null,active:x.node.activeDeployments.map(safe)}));
 out.activeExpected=out.services.find(x=>x.id===API)?.active.some(x=>x.id===prior&&x.source===expected&&x.status==='SUCCESS')===true;
 const guards=await gql('query($p:String!,$e:String!,$s:String!){deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$s){edges{node{id}}}}',{p:P,e:E,s:API});out.automaticTriggers=guards.deploymentTriggers.edges.length;
 const h=await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(20000)});const body=await h.json();out.health={httpStatus:h.status,status:body.status,deployedSha:body.deployedSha};
 out.pass=out.prior.status==='SUCCESS'&&out.prior.source===expected&&out.prior.canRollback&&out.prior.imageDigestPresent&&out.activeExpected&&out.automaticTriggers===0&&h.status===200&&body.status==='ok'&&body.deployedSha===expected;
 out.scope='Provider source/rollback availability and health only; not affected authenticated-path proof. Recheck at authorized execution boundary.';
}catch(e){out.pass=false;out.error={message:e.message};}
out.finishedAt=new Date().toISOString();fs.writeFileSync('/tmp/rora-feed3-release/prerequisite-read.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,prior:out.prior,activeExpected:out.activeExpected,automaticTriggers:out.automaticTriggers,health:out.health,error:out.error},null,2));if(!out.pass)process.exitCode=1;
