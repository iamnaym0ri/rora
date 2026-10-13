import fs from 'node:fs';
import {gql,runtime,services,apiGuard,health,fingerprint,save,must,dir,S,API,E} from './runtime.mjs';
const before=JSON.parse(fs.readFileSync(dir+'/production-prerequisites.json'));
const rpc=JSON.parse(fs.readFileSync(dir+'/rpc-application.json'));
const out={source:S,serviceId:API,environmentId:E,authorization:'aa51c95e08d0eb3082c2433fa096d15ddc6857fd',startedAt:new Date().toISOString(),deploymentAttempted:false,events:[],rollbackTarget:before.rollback};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
 must(before.status==='PASS'&&rpc.status==='PASS','RPC/prerequisites not passed');must(!fs.existsSync(dir+'/api-deployment.json'),'Deployment attempt already recorded; reconcile before retry');
 const vars=await runtime();must(fingerprint(vars)===before.configuration.fingerprint,'API configuration drift before deployment');out.guard=await apiGuard();
 const active=(await services()).find(s=>s.id===API);must(active.active.some(d=>d.id===before.rollback.deployment&&d.sha===before.rollback.source),'Rollback deployment changed before API rollout');
 out.deploymentAttempted=true;save('api-deployment.json',out);
 out.deploymentId=(await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}',{s:API,e:E,c:S})).serviceInstanceDeployV2;save('api-deployment.json',out);console.log(JSON.stringify({deploymentId:out.deploymentId,source:S}));
 const started=Date.now();let last;
 while(Date.now()-started<20*60*1000){
  const d=(await gql('query($id:String!){deployment(id:$id){id status meta}}',{id:out.deploymentId})).deployment;
  const sha=d.meta?.commitHash??null;if(sha)must(sha===S,'Provider deployment source mismatch');
  if(d.status!==last){last=d.status;out.events.push({at:new Date().toISOString(),status:d.status,sha});save('api-deployment.json',out);console.log(JSON.stringify(out.events.at(-1)));}
  if(['SUCCESS','FAILED','CRASHED','REMOVED','SKIPPED'].includes(d.status)){out.providerStatus=d.status;break;}
  await sleep(5000);
 }
 must(out.providerStatus==='SUCCESS','API deployment did not succeed');
 for(let i=0;i<12;i++){out.health=await health();if(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===S)break;await sleep(5000)}
 must(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===S,'Deployed API health/source not confirmed');
 out.configurationFingerprint=fingerprint(await runtime());must(out.configurationFingerprint===before.configuration.fingerprint,'API variable configuration changed');out.status='PASS';out.finishedAt=new Date().toISOString();save('api-deployment.json',out);console.log(JSON.stringify({status:out.status,deploymentId:out.deploymentId,source:out.health.deployedSha}));
}catch(e){out.status='FAIL_NEEDS_RECONCILIATION';out.error={message:e.message,code:e.code??null};save('api-deployment.json',out);console.error(JSON.stringify({status:out.status,deploymentId:out.deploymentId,error:out.error}));process.exitCode=1;}
