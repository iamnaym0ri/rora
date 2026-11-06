// Read-only, count-only diagnosis. Never calls a purge or any mutation RPC.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {BASE,ro} from './db.mjs';
const root='/home/iamnaym0ri/rora-ps-release22/wt';
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const old=fs.readFileSync(root+'/backend-logic/tests/fixtures/automaticDeletionLive-2026-11-06.sql','utf8');
const current=fs.readFileSync(root+'/backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql','utf8');
const block=s=>s.slice(s.indexOf(' SELECT coalesce(array_agg(ref)'),s.indexOf(' -- Orphaned replies'));
const helperSource=fs.readFileSync(root+'/backend-logic/scripts/sql/2026-09-06_legal_purge_authority.sql','utf8');
const expectedHelper=helperSource.match(/CREATE OR REPLACE FUNCTION public\.remove_owned_media_references[\s\S]*?AS \$\$([\s\S]*?)\$\$;/)[1].trim();
const lifecycleSource=fs.readFileSync(root+'/backend-logic/scripts/sql/2026-09-06_legal_account_lifecycle.sql','utf8');
const expectedFinalizer=lifecycleSource.match(/CREATE OR REPLACE FUNCTION public\.finalize_deleted_owner_verses[\s\S]*?AS \$\$([\s\S]*?)\$\$;/)[1].trim();
const ledgers=execFileSync('rg',['--files','docs/reports','-g','*social*ledger*.md'],{cwd:root,encoding:'utf8'}).trim().split('\n').filter(p=>p&&!p.startsWith('docs/parking')).map(p=>fs.readFileSync(root+'/'+p,'utf8'));
try {
 const out={at:new Date().toISOString(),sourceComparison:{inheritedMediaCleanupUnchanged:block(old)===block(current),oldBlockSha256:sha(block(old)),newBlockSha256:sha(block(current))},...await ro('operator',async q=>{
  const helpers=await q("SELECT proname,provolatile,prosrc FROM pg_proc WHERE oid='public.remove_owned_media_references(jsonb,text[])'::regprocedure");
  if(helpers.length!==1||helpers[0].provolatile!=='i'||helpers[0].prosrc.trim()!==expectedHelper)throw Error('helper_source_mismatch');
  const finalizers=await q("SELECT proname,prosrc FROM pg_proc WHERE oid='public.finalize_deleted_owner_verses(bigint)'::regprocedure");
  const internalDue=await q("SELECT cleanup_user_id FROM account_deletion_requests WHERE purge_after<clock_timestamp() AND status<>'purged'");
  const ledgered=internalDue.map(r=>({ledgeredSweepTestAccount:ledgers.some(s=>s.split('\n').some(line=>new RegExp('(?<![0-9])'+String(r.cleanup_user_id)+'(?![0-9])').test(line)&&/(?:\baccounts?\b|\busers?\b|\bactors?\b|userId|user_id|actorId|actor_id)/i.test(line)))?'yes':'no'}));
  const prefix=`WITH due AS (SELECT id,cleanup_user_id uid FROM account_deletion_requests WHERE purge_after<clock_timestamp() AND status<>'purged'),
   refs AS (SELECT d.id,d.uid,coalesce(array_agg(DISTINCT x.ref) FILTER(WHERE x.ref IS NOT NULL),'{}'::text[]) owned_refs FROM due d LEFT JOIN LATERAL (
    SELECT id::text ref FROM owned_media_objects WHERE owner_user_id=d.uid
    UNION SELECT object_key FROM owned_media_objects WHERE owner_user_id=d.uid
    UNION SELECT unnest(legacy_urls) FROM owned_media_objects WHERE owner_user_id=d.uid
    UNION SELECT storage_object_key FROM channel_hub_attachment_stages WHERE actor_user_id=d.uid
    UNION SELECT storage_object_key FROM verse_resources WHERE created_by_user_id=d.uid OR created_by_subaccount_id IN (SELECT id FROM verse_sub_accounts WHERE user_id=d.uid)
    UNION SELECT id::text FROM verse_resources WHERE created_by_user_id=d.uid OR created_by_subaccount_id IN (SELECT id FROM verse_sub_accounts WHERE user_id=d.uid)
   ) x ON true GROUP BY d.id,d.uid),
   candidates AS (SELECT v.*,c.config,c.config_authority,r.owned_refs FROM refs r JOIN verses v ON v.owner_user_id IS DISTINCT FROM r.uid AND NOT v.is_predefined LEFT JOIN verse_configs c ON c.verse_id=v.verse_id)
  `;
  return {
   pureHelper:{name:helpers[0].proname,immutable:true,sourceMatchesReviewedDefinition:true},
   finalizer:{name:finalizers[0]?.proname,sourceMatchesSeptemberDefinition:finalizers[0]?.prosrc.trim()===expectedFinalizer,sha256:sha(finalizers[0]?.prosrc||'')},
   dueTestAccountClassification:ledgered,
   guard:await q("SELECT t.tgname name,t.tgenabled enabled,p.proname function_name,position('VL018' in p.prosrc)>0 uses_vl018 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid WHERE t.tgrelid='public.verses'::regclass AND t.tgname='verses_builder_config_freeze'"),
   requests:await q("SELECT status,count(*)::int count,count(*) FILTER(WHERE purge_after<clock_timestamp() AND status<>'purged')::int due FROM account_deletion_requests GROUP BY status ORDER BY status"),
   dueStates:await q("SELECT CASE WHEN claim_token IS NULL THEN 'unclaimed' WHEN lease_until>clock_timestamp() THEN 'leased' ELSE 'lease_expired' END claim_state,floor(extract(epoch FROM clock_timestamp()-purge_after))::bigint overdue_seconds,last_error_code FROM account_deletion_requests WHERE purge_after<clock_timestamp() AND status<>'purged' ORDER BY purge_after"),
   steps:await q("SELECT s.step,s.status,s.error_code,sum(s.attempts)::int attempts,count(*)::int count FROM account_cleanup_steps s JOIN account_deletion_requests r ON r.id=s.request_id WHERE r.purge_after<clock_timestamp() AND r.status<>'purged' GROUP BY s.step,s.status,s.error_code ORDER BY s.step"),
   worker:await q("SELECT name,CASE WHEN error_code IS NOT NULL THEN 'failed' WHEN last_succeeded_at IS NOT NULL THEN 'ok' ELSE 'never_succeeded' END status,error_code,first_failed_at,last_succeeded_at FROM essential_worker_state WHERE name='essential.account_deletion'"),
   otherEssential:await q("SELECT name,CASE WHEN error_code IS NOT NULL THEN 'failed' WHEN last_succeeded_at IS NOT NULL THEN 'ok' ELSE 'never_succeeded' END status FROM essential_worker_state WHERE name LIKE 'essential.%' AND name<>'essential.account_deletion' ORDER BY name"),
   verifications:await q("SELECT state,count(*)::int count,count(*) FILTER(WHERE completed_at IS NOT NULL)::int completed,count(*) FILTER(WHERE alerted_at IS NOT NULL)::int alerted FROM account_deletion_verifications GROUP BY state"),
   referenceCounts:await q(prefix+"SELECT count(*)::int due_requests,coalesce(sum(cardinality(owned_refs)),0)::int distinct_references FROM refs"),
   affectedCounts:await q(prefix+`SELECT coalesce(config_authority,'no_config_row') authority,count(*)::int candidates,
    count(*) FILTER(WHERE builder_config IS DISTINCT FROM remove_owned_media_references(builder_config,owned_refs))::int frozen_builder_would_change,
    count(*) FILTER(WHERE compiled_payload IS DISTINCT FROM remove_owned_media_references(compiled_payload,owned_refs))::int compiled_payload_would_change,
    count(*) FILTER(WHERE config IS DISTINCT FROM remove_owned_media_references(config,owned_refs))::int canonical_document_would_change
    FROM candidates GROUP BY config_authority ORDER BY authority`),
   ownerFinalizerCounts:await q(`SELECT coalesce(c.config_authority,'no_config_row') authority,v.status,count(*)::int candidates,
    count(*) FILTER(WHERE v.builder_config IS DISTINCT FROM '{}'::jsonb)::int frozen_builder_would_change,
    count(*) FILTER(WHERE v.compiled_payload IS DISTINCT FROM '{}'::jsonb)::int compiled_payload_would_change,
    count(*) FILTER(WHERE c.config IS NOT NULL)::int canonical_documents,
    (SELECT count(*)::int FROM verse_config_revisions h WHERE h.verse_id IN (SELECT v2.verse_id FROM verses v2 JOIN account_deletion_requests r2 ON r2.cleanup_user_id=v2.owner_user_id WHERE r2.purge_after<clock_timestamp() AND r2.status<>'purged' AND NOT v2.is_predefined)) revision_rows
    FROM account_deletion_requests r JOIN verses v ON v.owner_user_id=r.cleanup_user_id AND NOT v.is_predefined LEFT JOIN verse_configs c ON c.verse_id=v.verse_id
    WHERE r.purge_after<clock_timestamp() AND r.status<>'purged' GROUP BY c.config_authority,v.status ORDER BY authority,v.status`),
   configDependencies:await q("SELECT conrelid::regclass::text table_name,confrelid::regclass::text references_table,confdeltype deletion_action FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.verse_configs'::regclass,'public.verse_config_revisions'::regclass) ORDER BY table_name,references_table"),
   configGuards:await q("SELECT c.relname table_name,t.tgname trigger_name,t.tgenabled enabled,p.proname function_name FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_proc p ON p.oid=t.tgfoid WHERE NOT t.tgisinternal AND c.oid IN ('public.verse_configs'::regclass,'public.verse_config_revisions'::regclass) ORDER BY c.relname,t.tgname"),
  };
 })};
 fs.writeFileSync(BASE+'/diagnosis/canonical-purge-counts.json',JSON.stringify(out,null,2)+'\n');
 console.log(JSON.stringify(out,null,2));
} catch(e) {console.error(JSON.stringify({step:'read_only_canonical_purge_diagnosis',code:/^[A-Z0-9_]{1,40}$/i.test(e.code||'')?e.code:'read_failed'}));process.exitCode=1;}
