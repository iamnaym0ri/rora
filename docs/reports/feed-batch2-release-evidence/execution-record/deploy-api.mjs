import fs from 'node:fs';
import {gql,runtime,services,deployment,safeDeployment,apiGuard,health,fingerprint,save,must,dir,S,OLD,PRIOR,API,E} from './runtime.mjs';
const before=JSON.parse(fs.readFileSync(dir+'/production-prerequisites.json'));
const out={startedAt:new Date().toISOString(),source:S,onlyService:API,environment:E,priorDeployment:PRIOR,sqlRpcChanges:false,environmentChanges:false,events:[]};
try{
 must(before.status==='PASS'&&before.clientReview==='6e30f60269090f61f57121a1219c7496056905de','Prerequisites not cleared');
 must(fingerprint(await runtime())===before.configuration.fingerprint,'Configuration changed since prerequisite');await apiGuard();
 const sv=await services();must(sv.find(s=>s.id===API)?.active.some(d=>d.id===PRIOR&&d.sha===OLD),'Prior deployment changed before trigger');
 const p=await deployment(PRIOR);must(p.canRollback,'Prior rollback no longer available');
 out.status='TRIGGERING';save('api-deployment.json',out);
 const result=await gql('mutation($s:String!,$e:String!,$c:String!){serviceInstanceDeployV2(serviceId:$s,environmentId:$e,commitSha:$c)}',{s:API,e:E,c:S});
 out.deploymentId=result.serviceInstanceDeployV2;must(typeof out.deploymentId==='string','Deployment response missing ID');out.status='DEPLOYING';save('api-deployment.json',out);console.log(JSON.stringify({deploymentId:out.deploymentId,source:S}));
 const deadline=Date.now()+20*60*1000;let last;
 while(Date.now()<deadline){
  const d=await deployment(out.deploymentId),safe=safeDeployment(d);if(d.status!==last){last=d.status;out.events.push({...safe,at:new Date().toISOString()});save('api-deployment.json',out);console.log(JSON.stringify(safe));}
  if(['FAILED','CRASHED','REMOVED','SKIPPED'].includes(d.status))throw Error('Deployment ended '+d.status);
  if(d.status==='SUCCESS'){must(d.meta?.commitHash===S,'Deployment source mismatch');out.actual=safe;out.manifestUnchanged=fingerprint(d.meta?.serviceManifest)===before.priorManifestFingerprint;must(out.manifestUnchanged,'Service deployment manifest changed');break;}
  await new Promise(r=>setTimeout(r,10000));
 }
 must(out.actual,'Deployment completion timeout');
 for(let i=0;i<12;i++){out.health=await health();if(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===S)break;await new Promise(r=>setTimeout(r,5000));}
 must(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===S,'Runtime source/health verification failed');
 out.configurationUnchanged=fingerprint(await runtime())===before.configuration.fingerprint;must(out.configurationUnchanged,'Production configuration drift');
 const after=await services();out.unrelatedServicesUnchanged=before.services.filter(s=>s.id!==API).every(s=>JSON.stringify(after.find(x=>x.id===s.id))===JSON.stringify(s));must(out.unrelatedServicesUnchanged,'Unrelated deployment state changed');out.guard=await apiGuard();out.status='PASS';
}catch(e){out.status='FAIL';out.error={message:e.message};process.exitCode=1;}
out.finishedAt=new Date().toISOString();save('api-deployment.json',out);console.log(JSON.stringify({status:out.status,deploymentId:out.deploymentId,health:out.health,error:out.error}));
