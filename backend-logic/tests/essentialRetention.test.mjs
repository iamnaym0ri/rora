import {test,expect} from 'vitest';
import {assessCaseAlerts} from '../shared/legalCaseWatch.js';
import {minimizeAuditPayload} from '../shared/minimizeAuditPayload.js';
import {intakeCase,closeCase} from '../shared/legalCaseWorkflow.js';
test('minimal audit collection removes raw content and secrets before storage',()=>{
 const value=minimizeAuditPayload({action:'restrict',nested:{email:'private@example.test',body:'PRIVATE TEXT',token:'secret'},userId:42,url:'https://private.example/test',count:2});
 expect(JSON.stringify(value)).not.toMatch(/PRIVATE TEXT|private@example|https:|secret/);expect(value.userId).toBe(42);expect(value.action).toBe('restrict');
});
test('deadline failure retries; ordinary support has no universal 48-hour deadline',async()=>{
 const now=new Date('2026-09-08T00:00:00Z'),base={reference:'RORA-synthetic',category:'intimate_image',status:'review',deadline:null};
 const failed=await assessCaseAlerts([base],{}, {now,emit:async()=>{throw new Error('synthetic sink failure');}});expect(failed.summary.failed).toBe(1);
 let sends=0;const before=await assessCaseAlerts([base],failed.state,{now:new Date(+now+60000),emit:async()=>sends++});expect(sends).toBe(0);
 const retry=await assessCaseAlerts([base],before.state,{now:new Date(+now+300000),emit:async()=>sends++});expect(sends).toBe(1);expect(retry.summary.failed).toBe(0);
 const support=await assessCaseAlerts([{...base,category:'support'}],{}, {now,emit:async()=>sends++});expect(support.summary.active).toBe(0);
});
test('closed privacy record has closure-based 90-day expiry and review within 30 days',()=>{
 const now=new Date('2026-09-08T00:00:00Z'),c=intakeCase({category:'privacy',receivedAt:now.toISOString(),messageRef:'synthetic:message',contactRef:'synthetic:contact'},now);
 const closed=closeCase(c,{outcomeRef:'synthetic:outcome',responseRef:'synthetic:response',minimizationRef:'synthetic:minimized',preservationRef:'synthetic:preservation-reviewed'},now);
 expect(Date.parse(closed.expiresAt)-+now).toBe(90*86400000);expect(Date.parse(closed.reviewAt)-+now).toBe(30*86400000);
 expect(()=>closeCase(c,{outcomeRef:'synthetic:outcome',responseRef:'synthetic:response',minimizationRef:'synthetic:minimized',preservationRef:'synthetic:preservation-reviewed',reviewAt:'2027-01-01T00:00:00Z'},now)).toThrow(/within 30 days/);
});
