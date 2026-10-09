// Owner-authorized one-shot retained evidence. No replay, polling or application startup.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { databaseTimestampParser } from '../../../../backend-logic/scripts/mainAcceptanceCorrelationReadonly.mjs';
const require = createRequire(new URL('../../../../backend-logic/package.json', import.meta.url));
const { Client } = require('pg');
const client = new Client({ connectionString: process.env.DATABASE_URL, application_name: 'rora_c7_repair_receipts_readonly',
  connectionTimeoutMillis: 10000, query_timeout: 15000, types: { getTypeParser: databaseTimestampParser } });
const prefixes = ['5af85c66','43d93161','7a348977','d01b9ddb','457914af','0947aa67','20dcb1ce'];
let stage = 'connect';
await client.connect();
try {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL timezone='UTC'; SET LOCAL statement_timeout='12s'; SET LOCAL lock_timeout='2s'");
  const q = async (name, sql, args=[]) => { stage=name; const r=(await client.query(sql,args)).rows; if(r.length>100) throw new Error('row_limit'); return r; };
  const clock = (await q('clock', "SELECT clock_timestamp() AS checked_at_utc,current_setting('transaction_read_only') AS read_only"))[0];
  const counts = await q('prefix_counts', `SELECT p AS operation_prefix,
    (SELECT count(*) FROM main_messages m WHERE m.sender_id=30 AND left(m.client_operation_id::text,8)=p) AS message_count,
    (SELECT count(*) FROM client_operation_receipts r WHERE r.user_id=30 AND r.kind='main_message' AND left(r.operation_id::text,8)=p) AS receipt_count,
    (SELECT count(*) FROM client_operation_tombstones t WHERE t.user_id=30 AND t.kind='main_message' AND left(t.operation_id::text,8)=p) AS tombstone_count
    FROM unnest($1::text[]) p`, [prefixes]);
  const messages = await q('messages', `SELECT m.id,m.thread_id,m.sender_id,m.created_at,m.visible_at,m.edited_at,
    left(m.client_operation_id::text,8) AS operation_prefix,
    (SELECT count(*) FROM main_messages d WHERE d.sender_id=m.sender_id AND d.client_operation_id=m.client_operation_id) AS same_operation_rows
    FROM main_messages m WHERE (m.sender_id=30 AND left(m.client_operation_id::text,8)=ANY($1::text[])) OR (m.id=312 AND m.sender_id=54 AND m.thread_id=210) ORDER BY id LIMIT 101`, [prefixes]);
  const ids = messages.map(m=>String(m.id));
  const receipts = await q('receipts', `SELECT r.user_id,r.kind,left(r.operation_id::text,8) AS operation_prefix,r.result_id,r.created_at,
    m.thread_id,m.client_request_hash=r.request_hash AS message_receipt_fingerprint_matches
    FROM client_operation_receipts r LEFT JOIN main_messages m ON m.id::text=r.result_id::text
    WHERE r.kind='main_message' AND ((r.user_id=30 AND left(r.operation_id::text,8)=ANY($1::text[])) OR (r.user_id=54 AND r.result_id=312)) ORDER BY r.created_at LIMIT 101`, [prefixes]);
  const tombstones = await q('tombstones', `SELECT user_id,kind,left(operation_id::text,8) AS operation_prefix,cancelled_at
    FROM client_operation_tombstones WHERE user_id=30 AND kind='main_message' AND left(operation_id::text,8)=ANY($1::text[]) ORDER BY cancelled_at LIMIT 101`, [prefixes]);
  const admissions = await q('admissions', `SELECT id AS admission_id,subject_id,owner_user_id,state,hold_reason,admitted_at,decided_at,released_at,
    assessment->'timings' AS timings FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=ANY($1::text[]) ORDER BY subject_id LIMIT 101`, [ids]);
  const outbox = await q('outbox', `SELECT id,subject_id,delivery,created_at,attempts,done_at,
    (SELECT jsonb_agg(k ORDER BY k) FROM jsonb_object_keys(effects) k) AS effect_names,last_error IS NOT NULL AS has_error
    FROM media_safety_release_outbox WHERE subject_type='main_dm_message' AND subject_id=ANY($1::text[]) ORDER BY id LIMIT 101`, [ids]);
  const inbox = await q('inbox', `SELECT id,user_id,actor_id,event_type,status,target_id,created_at,read_at,resolved_at
    FROM inbox_events WHERE EXISTS(SELECT 1 FROM unnest($1::text[]) mid WHERE idempotency_key LIKE 'dm:'||mid||':%') ORDER BY id LIMIT 101`, [ids]);
  const push = await q('push', `SELECT d.id,d.event_id,d.user_id,i.id AS installation_row_id,d.state,d.attempts,d.created_at,d.accepted_at,
    d.terminal_at,d.terminal_reason,d.last_error_code,d.outcome_uncertain,d.provider_message_id IS NOT NULL AS has_provider_receipt,i.platform,i.provider
    FROM push_deliveries d LEFT JOIN push_installations i ON i.installation_id=d.installation_id
    WHERE d.event_id::text=ANY($1::text[]) ORDER BY d.id LIMIT 101`, [inbox.map(i=>String(i.id))]);
  const identityIndexes = await q('identity_indexes', `SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public'
    AND tablename IN ('main_messages','client_operation_receipts','client_operation_tombstones') AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%operation_id%' ORDER BY tablename,indexname`);
  const triggers = await q('operation_triggers', `SELECT t.tgname,t.tgenabled,p.proname AS function_name,pg_get_triggerdef(t.oid) AS definition
    FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid WHERE t.tgrelid='public.main_messages'::regclass AND NOT t.tgisinternal
    AND p.proname IN ('client_operation_guard_v1','record_client_operation_v1') ORDER BY t.tgname`);
  const semantics = await q('operation_function_guards', `SELECT p.proname,position('pg_advisory_xact_lock' in pg_get_functiondef(p.oid))>0 AS has_serialization_lock,
    position('client_operation_tombstones' in pg_get_functiondef(p.oid))>0 AS checks_tombstones,
    position('client_operation_receipts' in pg_get_functiondef(p.oid))>0 AS references_receipts
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('cancel_client_operation_v1','client_operation_guard_v1','record_client_operation_v1') ORDER BY p.proname`);
  const oldCollectors = await q('collector_connections', "SELECT count(*) AS connection_count FROM pg_stat_activity WHERE application_name='rora_c7_a_android_a7_readonly'");
  const result={schema:'rora-c7-repair-operation-evidence/1',...clock,scope:{account:30,operation_prefixes:prefixes,photo312_carried:true},counts,messages,receipts,tombstones,admissions,outbox,inbox,push,
    identity_indexes:identityIndexes,operation_triggers:triggers,operation_function_guards:semantics,old_collector_connections:oldCollectors,
    all_queries_completed:true,truncated:false,production_mutations:false,limit:'Retained metadata only; absence does not establish a client storage failure mechanism or rule out rejected/rolled-back requests.'};
  await client.query('ROLLBACK');
  writeFileSync(new URL('./operations-correlation.json',import.meta.url),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify({checked_at_utc:clock.checked_at_utc,counts,messages,receipts,admissions:admissions.map(a=>({id:a.subject_id,state:a.state,admitted_at:a.admitted_at,released_at:a.released_at})),old_collector_connections:oldCollectors})+'\n');
} catch(error) {
  await client.query('ROLLBACK').catch(()=>{});process.stdout.write(JSON.stringify({failed_stage:stage,code:/^[A-Z0-9]{5}$/.test(error.code??'')?error.code:'CHECK_FAILED'})+'\n');process.exitCode=1;
} finally {await client.end();}
