import { dueCases } from './legalCaseWorkflow.js';
// Only opaque references and deadlines reach the alert sink.
export async function assessCaseAlerts(items, previous={}, {now=new Date(),emit}={}) {
 const latest=new Map(items.map(item=>[item.reference,item]));
 const active=dueCases(items,now).filter(x=>x.needsDeadlineReview||x.overdue||x.reviewDue||(latest.get(x.reference)?.status!=='closed'&&x.deadline&&Date.parse(x.deadline)<=now.getTime()+12*3600000));
 const next={};let emitted=0,failed=0;
 for(const item of active){
  const severity=item.overdue?'overdue':item.reviewDue?'review_due':item.needsDeadlineReview?'assessment_needed':'deadline_approaching';
  const key=item.reference+':'+severity,prior=previous[key];
  if(prior?.nextAttemptAt&&Date.parse(prior.nextAttemptAt)>now.getTime()){next[key]=prior;continue;}
  const attempts=(prior?.attempts||0)+1;
  try{await emit({caseReference:item.reference,severity,deadline:item.deadline});next[key]={attempts,lastEmittedAt:now.toISOString(),nextAttemptAt:new Date(now.getTime()+3600000).toISOString()};emitted++;}
  catch{next[key]={attempts,lastFailureAt:now.toISOString(),nextAttemptAt:new Date(now.getTime()+Math.min(3600000,300000*2**Math.min(attempts-1,4))).toISOString()};failed++;}
 }
 return {state:next,summary:{active:active.length,emitted,failed}};
}
