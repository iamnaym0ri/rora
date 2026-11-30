import {sendTransactionalEmail} from '../roraArch/services/emailSender.js';

// Use the existing transactional sender and operator inbox. This contains no
// account identifiers, object URLs, case details or provider error payloads.
export function createMediaOperatorAlert({env=process.env,send=sendTransactionalEmail,now=Date.now}={}) {
  let pendingSince=null,nextAttempt=0;
  return async ({failed=false,pending=false,stale=false}={})=>{
    const at=now();
    if(!failed&&!pending&&!stale){pendingSince=null;return;}
    pendingSince??=at;
    // Normal two-pass purge drainage is not an incident: the scheduler passes
    // neither flag for it (#2893). Persistent pending work gets attention after
    // two minutes; thrown sweep failures and a drain still open after 45
    // minutes (`stale`) immediately. All of them share the throttle below.
    if(!failed&&!stale&&at-pendingSince<120000)return;
    if(at<nextAttempt)return;
    nextAttempt=at+60000;
    const to=String(env.RORA_MEDIA_ALERT_EMAIL||'').trim();
    if(!to)throw new Error('Media operator attention route not configured');
    const result=await send({to,purpose:'media_cleanup_attention',
      subject:'Rora media removal needs attention',
      text:'The Rora media cleanup worker reports a failure, work still pending after two minutes, or a cache purge still unfinished after 45 minutes. Review the main Railway service logs (media.cleanup.scheduler), the cleanup queue and purge configuration. A saved request is not proof of completed removal. Do not copy user data into an email reply.',
    });
    if(result?.sent!==true)throw new Error('Media operator attention delivery not accepted');
    // Per-process throttle; restart may repeat an alert. It never marks a
    // removal complete. Transport acceptance is not proof a person received it.
    nextAttempt=at+900000;
  };
}
