// Observation only: no retries, scheduler calls, deletion RPCs, or writes to production.
import fs from 'node:fs';import {BASE,ro} from './db.mjs';
const deadline=Date.parse('2026-11-06T08:13:00Z');
while(Date.now()<deadline){
 const o={at:new Date().toISOString(),...await ro('operator',async q=>({requests:await q("SELECT status,last_error_code,count(*)::int count,min(lease_until) earliest_lease,max(lease_until) latest_lease FROM public.account_deletion_requests GROUP BY status,last_error_code ORDER BY status,last_error_code"),verifications:await q("SELECT state,count(*)::int count,count(*) FILTER(WHERE completed_at IS NOT NULL)::int completed,count(*) FILTER(WHERE alerted_at IS NOT NULL)::int alerted FROM public.account_deletion_verifications GROUP BY state"),checkpoint:await q("SELECT count(*)::int account_checkpoints,count(*) FILTER(WHERE i.processed_generation>=m.purge_generation)::int accepted FROM public.media_removal_steps m JOIN public.account_deletion_requests r ON m.kind='account' AND m.entity_id=r.id::text CROSS JOIN public.media_cache_invalidation i WHERE i.scope='media'"),worker:await q("SELECT name,error_code,last_started_at,last_succeeded_at,next_due_at FROM public.essential_worker_state WHERE name='essential.account_deletion'")}))};
 fs.appendFileSync(BASE+'/deploy/deletion-settlement-observation.jsonl',JSON.stringify(o)+'\n');console.log(JSON.stringify(o));
 if(o.requests.some(x=>x.last_error_code&&!['copy_review_required','media_purge_pending'].includes(x.last_error_code))){console.log(JSON.stringify({step:'STOP_NEW_ERROR'}));process.exitCode=1;break;}
 if(o.requests.some(x=>x.status==='purged'&&x.count===2)&&o.verifications.reduce((s,x)=>s+x.alerted,0)===2&&o.worker[0]?.error_code===null){console.log(JSON.stringify({step:'SETTLED'}));break;}
 await new Promise(r=>setTimeout(r,55000));
}
