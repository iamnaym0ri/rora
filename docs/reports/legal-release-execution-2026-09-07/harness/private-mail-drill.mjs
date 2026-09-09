// One owner-authorized synthetic delivery drill. Recipient and full receipts
// remain outside the checkout. A recorded send is never repeated on rerun.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const directory='/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/final-followup';
const config=JSON.parse(fs.readFileSync(directory+'/mail-drill.json'));
if ((fs.statSync(directory).mode&0o077)||(fs.statSync(directory+'/mail-drill.json').mode&0o077)) throw new Error('private_permissions_required');
const variables=JSON.parse(execFileSync('railway',['variable','list','--service','rora','--environment','production','--json'],{encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}));
const key=variables.RESEND_API_KEY;
const from=variables.EMAIL_FROM_ADDRESS;
if(!key||!from||!from.endsWith('@rorasocial.com')||config.replyTo!=='rora-contact@rorasocial.com')throw new Error('expected_sending_configuration_required');
const file=directory+'/mail-receipt.json';
let receipt=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
if(!receipt){
 const body={from,to:[config.recipient],reply_to:config.replyTo,subject:`Rora harmless delivery test ${config.caseId}`,
 text:`This is the owner-authorized Rora delivery and reply drill ${config.caseId}. This is synthetic test text, not a real complaint or legal notice. No account action is requested. Please use Reply with "Received ${config.caseId}" and say whether this arrived in Inbox or Spam. Reply-To is ${config.replyTo}. No passwords, codes, personal records or attachments are needed.`};
 // Persist intent first. An uncertain network outcome needs reconciliation,
 // never a blind resend after the provider's idempotency window expires.
 receipt={caseId:config.caseId,attemptedAt:new Date().toISOString(),state:'send_outcome_unknown',body};
 fs.writeFileSync(file,JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
 try {
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:`Bearer ${key}`,'content-type':'application/json','Idempotency-Key':config.caseId},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  receipt.sendStatus=r.status;receipt.provider=await r.json();receipt.state=r.ok&&receipt.provider.id?'provider_accepted':'provider_rejected';
 }catch{receipt.state='send_outcome_unknown';}
 fs.writeFileSync(file,JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
}
if(receipt.provider?.id){
 try{const r=await fetch('https://api.resend.com/emails/'+encodeURIComponent(receipt.provider.id),{headers:{authorization:`Bearer ${key}`},signal:AbortSignal.timeout(15000)});const data=await r.json();receipt.retrieval={observedAt:new Date().toISOString(),status:r.status,data};}catch{receipt.retrieval={state:'unavailable'};}
 fs.writeFileSync(file,JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
}
const publicResult={observedAt:new Date().toISOString(),caseId:config.caseId,sender:from,replyTo:config.replyTo,state:receipt.state,sendStatus:receipt.sendStatus,
 providerDeliveryEvent:receipt.retrieval?.status===200?receipt.retrieval.data.last_event??'not_reported':'not_accessible',retrievalStatus:receipt.retrieval?.status,
 inboxPlacement:'owner_observation_pending',replyReceived:'owner_observation_pending',realIntakeAndAlert:'pending_reply_observation',returnResponse:'not_sent',
 recipient:'private_owner_authorized_destination',privateReceiptSha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')};
fs.writeFileSync(new URL('../mail-drill-followup.json',import.meta.url),JSON.stringify(publicResult,null,2)+'\n');
process.stdout.write(JSON.stringify(publicResult)+'\n');
