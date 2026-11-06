// Owner-authorized READ ONLY diagnosis. Do not output identities, content, tokens or raw logs.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {BASE,ro} from './db.mjs';
const wt='/home/iamnaym0ri/rora-ps-release22/wt';
const ledgerPaths=execFileSync('rg',['--files','docs/reports','-g','*social*ledger*.md'],{cwd:wt,encoding:'utf8'}).split('\n').filter(p=>/(?:^|\/)(?:social-ledger|.*social.*ledger)\.md$/.test(p)&&!p.startsWith('docs/parking'));
const ledgers=ledgerPaths.map(path=>({path,text:fs.readFileSync(wt+'/'+path,'utf8')}));
const namedFixtures=JSON.parse(fs.readFileSync(wt+'/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-4-application/p0/identities.json')).accounts.map(x=>String(x.id));
const queries={
 due:`SELECT r.cleanup_user_id AS internal_identity, r.status,
 floor(extract(epoch FROM (clock_timestamp()-r.purge_after)))::bigint AS overdue_seconds,
 CASE WHEN r.claim_token IS NULL THEN 'unclaimed' WHEN r.lease_until>clock_timestamp() THEN 'leased' ELSE 'lease_expired' END AS claim_state,
 greatest(0,ceil(extract(epoch FROM (r.lease_until-clock_timestamp()))))::bigint AS lease_remaining_seconds,
 r.attempts,r.last_error_code,
 coalesce((SELECT jsonb_agg(jsonb_build_object('step',s.step,'status',s.status,'error_code',s.error_code,'attempts',s.attempts,'updated_at',s.updated_at) ORDER BY s.updated_at DESC,s.step) FROM public.account_cleanup_steps s WHERE s.request_id=r.id),'[]'::jsonb) AS steps,
 EXISTS(SELECT 1 FROM public.account_copy_reviews c WHERE c.request_id=r.id) AS copy_review_exists,
 (SELECT c.inventory_complete FROM public.account_copy_reviews c WHERE c.request_id=r.id) AS inventory_complete,
 (SELECT c.copy_actions_complete FROM public.account_copy_reviews c WHERE c.request_id=r.id) AS copy_actions_complete,
 (SELECT c.next_review_at>clock_timestamp() FROM public.account_copy_reviews c WHERE c.request_id=r.id) AS copy_review_current,
 (SELECT c.outcome FROM public.account_copy_reviews c WHERE c.request_id=r.id) AS copy_review_outcome
 FROM public.account_deletion_requests r WHERE r.purge_after<=clock_timestamp() AND r.purged_at IS NULL ORDER BY r.purge_after,r.id`,
 worker:`SELECT name,CASE WHEN token IS NOT NULL AND lease_until>clock_timestamp() THEN 'running' WHEN error_code IS NOT NULL THEN 'failed' WHEN last_succeeded_at IS NOT NULL THEN 'ok' ELSE 'never_succeeded' END AS status,error_code,first_failed_at,last_succeeded_at,last_started_at,runs FROM public.essential_worker_state WHERE name='essential.account_deletion'`,
 functions:`SELECT proname,md5(pg_get_functiondef(p.oid)) AS md5,
 CASE WHEN proname='claim_account_purge_v2' THEN position('30 minutes' IN prosrc)>0 ELSE NULL END AS thirty_minute_lease,
 CASE WHEN proname='record_account_cleanup_step_v2' THEN position('30 minutes' IN prosrc)>0 ELSE NULL END AS failure_renews_thirty_minute_lease,
 CASE WHEN proname='essential_worker_v1' THEN position('ELSE NULL END' IN prosrc)>0 ELSE NULL END AS success_clears_failure_fields
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND proname IN ('claim_account_purge_v2','record_account_cleanup_step_v2','essential_worker_v1') ORDER BY proname`
};
const result=await ro('operator',async q=>{
 const due=await q(queries.due);
 const sanitized=due.map((r,i)=>{
  const id=String(r.internal_identity);
  const hits=[];
  for(const l of ledgers){
   const lines=l.text.split('\n');
   for(let j=0;j<lines.length;j++){
    const line=lines[j];
    const idMatch=new RegExp('(?<![0-9])'+id+'(?![0-9])').test(line);
    const accountContext=/(?:\baccounts?\b|\busers?\b|\bactors?\b|userId|user_id|actorId|actor_id)/i.test(line);
    if(idMatch&&accountContext)hits.push({path:l.path,line:j+1,explicitAccountContext:true});
   }
  }
  const {internal_identity,...safe}=r;
  const numericLedgerOccurrences=ledgers.reduce((n,l)=>n+(l.text.match(new RegExp('(?<![0-9])'+id+'(?![0-9])','g'))||[]).length,0);
  return {request_label:String.fromCharCode(65+i),...safe,ledgered_sweep_test_account:hits.length||namedFixtures.includes(id)?'yes':'no',ledger_evidence:hits,numericLedgerOccurrences};
 });
 return {due:sanitized,worker:await q(queries.worker),functions:await q(queries.functions)};
});
const out={at:new Date().toISOString(),queries,...result,ledgerFilesChecked:ledgers.length};
fs.writeFileSync(BASE+'/diagnosis/deletion-state.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify(out));
