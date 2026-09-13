import {sendTransactionalEmail} from '../roraArch/services/emailSender.js';
export async function emitLegalCaseAlert(fields,{enabled=process.env.RORA_LEGAL_ALERT_SEND==='true',to=process.env.RORA_LEGAL_ALERT_TO,send=sendTransactionalEmail}={}){
 if(!enabled||!to)throw Object.assign(Error('Legal alert delivery awaits operator configuration'),{code:'legal_alert_not_enabled'});
 const result=await send({to,subject:'Rora: restricted case review required',text:`Case ${fields.caseReference}\nStatus: ${fields.severity}\nDeadline: ${fields.deadline||'Assess promptly'}\nOpen the restricted case register. Do not forward claimant details or imagery.`,purpose:'legal_case_deadline'});
 if(result?.sent!==true)throw Object.assign(Error('Legal alert delivery not confirmed'),{code:'legal_alert_unconfirmed'});
 return {sent:true};
}
