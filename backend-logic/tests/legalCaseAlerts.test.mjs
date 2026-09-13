import {test,expect,vi} from 'vitest';vi.mock('../roraArch/services/emailSender.js',()=>({sendTransactionalEmail:vi.fn()}));
import {emitLegalCaseAlert} from '../shared/legalCaseAlerts.js';import {assessCaseAlerts} from '../shared/legalCaseWatch.js';
test('configured existing sender only sends minimal alerts; refusal/failure stays retryable across restart',async()=>{
 const item={reference:'RORA-synthetic',category:'intimate_image',status:'review',deadline:null,contactRef:'PRIVATE_SENTINEL',body:'PRIVATE_SENTINEL'},send=vi.fn().mockResolvedValue({sent:true});const now=new Date();
 const pending=await assessCaseAlerts([item],{},{now,emit:fields=>emitLegalCaseAlert(fields,{enabled:false,to:'fixture@example.test',send})});expect(pending.summary.failed).toBe(1);expect(send).not.toHaveBeenCalled();
 const done=await assessCaseAlerts([item],pending.state,{now:new Date(+now+300001),emit:fields=>emitLegalCaseAlert(fields,{enabled:true,to:'fixture@example.test',send})});expect(done.summary.emitted).toBe(1);expect(JSON.stringify(send.mock.calls)).not.toContain('PRIVATE_SENTINEL');expect(send.mock.calls[0][0].purpose).toBe('legal_case_deadline');
 send.mockResolvedValue({sent:false});await expect(emitLegalCaseAlert({caseReference:'fixture',severity:'overdue'},{enabled:true,to:'fixture@example.test',send})).rejects.toMatchObject({code:'legal_alert_unconfirmed'});
});
