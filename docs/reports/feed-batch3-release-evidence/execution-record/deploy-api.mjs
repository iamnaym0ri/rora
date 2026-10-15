import fs from 'node:fs';
import {authority,gql,runtime,deployment,safeDeployment,services,apiGuard,health,fingerprint,save,must,dir,S,OLD,PRIOR,API,E} from './runtime.mjs';
const before=JSON.parse(fs.readFileSync(dir+'/production-prerequisites.json')),sql=JSON.parse(fs.readFileSync(dir+'/sql-application.json'));
const out={startedAt:new Date().toISOString(),source:S,onlyService:API,environment:E,priorDeployment:PRIOR,events:[]};
try{
 authority();must(before.status==='PASS'&&sql.status==='PASS'&&sql.sqlCommitted,'Prerequisite/SQL not verified');must(!fs.existsSync(dir+'/api-deployment.json'),'Prior API attempt exists; reconcile rather than trigger twice');
 must(fingerprint(await runtime())===before.configuration.fingerprint,'API configuration drift');await apiGuard();const old=await deployment(PRIOR);must(old.canRollback&&old.meta?.commitHash===OLD,'Verified rollback no longer available');const instances=await services();must(instances.find(s=>s.id===API)?.active.some(d=>d.id===PRIOR&&d.sha===OLD&&d.status==='SUCCESS'),'Prior active API changed');
 out.status='TRIGGERING';save('api-deployment.json',out);
 const triggered=await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}',{s:API,e:E,c:S});out.deploymentId=triggered.serviceInstanceDeployV2;must(typeof out.deploymentId==='string','Deployment acknowledgment missing identity');out.status='DEPLOYING';save('api-deployment.json',out);console.log(JSON.stringify({deploymentId:out.deploymentId,source:S}));
 let previous;const deadline=Date.now()+20*60*1000;
 while(Date.now()<deadline){const d=await deployment(out.deploymentId);if(d.status!==previous){previous=d.status;const event={...safeDeployment(d),at:new Date().toISOString()};out.events.push(event);save('api-deployment.json',out);console.log(JSON.stringify(event))}
  if(['FAILED','CRASHED','REMOVED','SKIPPED'].includes(d.status))throw Error('API deployment ended '+d.status);
  if(d.status==='SUCCESS'){must(d.meta?.commitHash===S,'Deployed source mismatch');out.actual=safeDeployment(d);out.manifestUnchanged=fingerprint(d.meta?.serviceManifest)===before.priorManifestFingerprint;must(out.manifestUnchanged,'API deployment manifest differs');break}
  await new Promise(r=>setTimeout(r,10000));
 }
 must(out.actual,'API deployment completion deadline exceeded');
 for(let i=0;i<12;i++){try{out.health=await health()}catch{out.health={error:'Transient source/health read failed'}}if(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===S)break;await new Promise(r=>setTimeout(r,5000))}
 must(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===S,'Actual runtime source/health did not verify');out.configurationUnchanged=fingerprint(await runtime())===before.configuration.fingerprint;must(out.configurationUnchanged,'Production configuration changed');
 const after=await services();out.services=after;out.unrelatedServicesUnchanged=before.services.filter(s=>s.id!==API).every(s=>JSON.stringify(after.find(x=>x.id===s.id))===JSON.stringify(s));must(out.unrelatedServicesUnchanged,'Unrelated deployment state changed');out.guard=await apiGuard();out.status='PASS';
}catch(e){out.status='FAIL';out.error={message:e.message};out.requiresPriorApiRestoration=Boolean(out.deploymentId);process.exitCode=1}
out.finishedAt=new Date().toISOString();save('api-deployment.json',out);console.log(JSON.stringify({status:out.status,deploymentId:out.deploymentId,health:out.health,manifestUnchanged:out.manifestUnchanged,configurationUnchanged:out.configurationUnchanged,unrelatedServicesUnchanged:out.unrelatedServicesUnchanged,error:out.error}));
