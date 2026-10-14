import fs from 'node:fs';
import {gql,runtime,services,deployment,safeDeployment,apiGuard,health,fingerprint,save,must,dir,OLD,PRIOR,API} from './runtime.mjs';
const before=JSON.parse(fs.readFileSync(dir+'/production-prerequisites.json')),out={startedAt:new Date().toISOString(),scope:'Restore verified prior API only; retain RPC/all data',target:PRIOR,source:OLD};
try{
 must(before.status==='PASS','Missing verified prior prerequisite');
 must(fingerprint(await runtime())===before.configuration.fingerprint,'Configuration changed externally; provider rollback would require disposition');
 const prior=await deployment(PRIOR);must(prior.meta?.commitHash===OLD,'Prior source mismatch');
 const current=await services();if(current.find(s=>s.id===API)?.active.some(d=>d.id===PRIOR&&d.status==='SUCCESS')){out.existingPriorStillActive=true;}
 else {must(prior.canRollback,'Verified prior image unavailable');out.status='ROLLING_BACK';save('api-rollback.json',out);const result=await gql('mutation($id:String!){deploymentRollback(id:$id){id}}',{id:PRIOR});out.restoredDeploymentId=result.deploymentRollback.id;save('api-rollback.json',out);
 const deadline=Date.now()+15*60*1000;while(Date.now()<deadline){const d=await deployment(out.restoredDeploymentId);out.actual=safeDeployment(d);if(d.status==='SUCCESS'){must(d.meta?.commitHash===OLD,'Rollback source mismatch');break;}if(['FAILED','CRASHED','REMOVED','SKIPPED'].includes(d.status))throw Error('Rollback ended '+d.status);await new Promise(r=>setTimeout(r,10000));}must(out.actual?.status==='SUCCESS','Rollback completion timeout');}
 for(let i=0;i<12;i++){out.health=await health();if(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===OLD)break;await new Promise(r=>setTimeout(r,5000));}
 must(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===OLD,'Restored API health/source failed');
 out.configurationUnchanged=fingerprint(await runtime())===before.configuration.fingerprint;must(out.configurationUnchanged,'Rollback configuration drift');out.guard=await apiGuard();out.status='PASS';
}catch(e){out.status='FAIL';out.error={message:e.message};process.exitCode=1;}
out.finishedAt=new Date().toISOString();save('api-rollback.json',out);console.log(JSON.stringify(out));
