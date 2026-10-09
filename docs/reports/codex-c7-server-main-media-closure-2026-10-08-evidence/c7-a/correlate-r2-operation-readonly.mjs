// One-shot metadata correlation for the owner-named R2 operation; no writers or replay.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { databaseTimestampParser } from '../../../../backend-logic/scripts/mainAcceptanceCorrelationReadonly.mjs';
const require = createRequire(new URL('../../../../backend-logic/package.json', import.meta.url));
const { Client } = require('pg');
let [operation, userArg, messageArg, output] = process.argv.slice(2);
const prefixInput = /^[0-9a-f]{8}$/.test(operation ?? '');
const user = Number(userArg);
if (!(prefixInput || /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(operation ?? '')) || ![30,54].includes(user)
  || !/^\d+$/.test(messageArg ?? '') || !output?.startsWith('/tmp/rora-c7-a-')) throw new Error('scope_invalid');
const client = new Client({ connectionString: process.env.DATABASE_URL,
  application_name: 'rora_c7_r2_operation_one_shot_readonly', connectionTimeoutMillis: 10000,
  query_timeout: 15000, types: { getTypeParser: databaseTimestampParser } });
let stage = 'connect';
try {
  await client.connect();
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL timezone='UTC'; SET LOCAL statement_timeout='12s'; SET LOCAL lock_timeout='2s'");
  const q = async (name, sql, args=[]) => { stage=name; return (await client.query(sql,args)).rows; };
  const clock = (await q('clock', "SELECT clock_timestamp() AS checked_at_utc,current_setting('transaction_read_only') AS read_only"))[0];
  if (prefixInput) {
    const resolved = await q('resolve_prefix', `SELECT id,thread_id,client_operation_id FROM main_messages
      WHERE sender_id=$1 AND left(client_operation_id::text,8)=$2 ORDER BY id LIMIT 21`, [user,operation]);
    if (resolved.length!==1 || String(resolved[0].id)!==messageArg || String(resolved[0].thread_id)!=='210') throw new Error('ambiguous_operation_prefix');
    operation=resolved[0].client_operation_id;
  }
  const counts = (await q('counts', `SELECT
    (SELECT count(*) FROM main_messages WHERE sender_id=$1 AND client_operation_id=$2::uuid) AS message_count,
    (SELECT count(*) FROM client_operation_receipts WHERE user_id=$1 AND kind='main_message' AND operation_id=$2::uuid) AS receipt_count,
    (SELECT count(*) FROM client_operation_tombstones WHERE user_id=$1 AND kind='main_message' AND operation_id=$2::uuid) AS tombstone_count`, [user,operation]))[0];
  const messages = await q('messages', `SELECT id,thread_id,sender_id,created_at,visible_at,left(client_operation_id::text,8) AS operation_prefix
    FROM main_messages WHERE sender_id=$1 AND client_operation_id=$2::uuid ORDER BY id LIMIT 21`, [user,operation]);
  if (messages.length!==1 || String(messages[0].id)!==messageArg || String(messages[0].thread_id)!=='210') throw new Error('exact_message_scope_mismatch');
  const receipts = await q('receipts', `SELECT r.user_id,r.kind,left(r.operation_id::text,8) AS operation_prefix,r.result_id,r.created_at,
    m.client_request_hash=r.request_hash AS message_receipt_fingerprint_matches
    FROM client_operation_receipts r LEFT JOIN main_messages m ON m.id::text=r.result_id::text
    WHERE r.user_id=$1 AND r.kind='main_message' AND r.operation_id=$2::uuid`, [user,operation]);
  const admissions = await q('admissions', `SELECT id AS admission_id,subject_id,state,hold_reason,admitted_at,decided_at,released_at
    FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=$1 ORDER BY id`, [messageArg]);
  const outbox = await q('outbox', `SELECT id,subject_id,delivery,attempts,created_at,done_at,
    (SELECT jsonb_agg(k ORDER BY k) FROM jsonb_object_keys(effects) k) AS effect_names,last_error IS NOT NULL AS has_error
    FROM media_safety_release_outbox WHERE subject_type='main_dm_message' AND subject_id=$1 ORDER BY id`, [messageArg]);
  const inbox = await q('inbox', `SELECT id,user_id,actor_id,event_type,status,target_id,created_at,read_at,resolved_at
    FROM inbox_events WHERE user_id IN (30,54) AND actor_id IN (30,54) AND idempotency_key LIKE 'dm:'||$1||':%' ORDER BY id`, [messageArg]);
  const push = await q('push', `SELECT id,event_id,user_id,state,attempts,accepted_at,terminal_at,terminal_reason,last_error_code,
    outcome_uncertain,provider_message_id IS NOT NULL AS has_provider_receipt FROM push_deliveries
    WHERE event_id::text=ANY($1::text[]) ORDER BY id`, [inbox.map(i=>String(i.id))]);
  const participants = await q('participants', 'SELECT user_id,closed_at FROM main_message_participants WHERE thread_id=210 ORDER BY user_id');
  const bindingCounts = await q('binding_counts', `SELECT u AS user_id,
    (SELECT count(*) FROM push_installations i WHERE i.user_id=u AND i.platform IN ('android','ios')
    AND i.detached_at IS NULL AND i.disabled_at IS NULL AND i.expires_at>clock_timestamp()) AS attached_native_installations
    FROM unnest(ARRAY[30,54]) u`);
  await client.query('ROLLBACK');
  const result = { schema:'rora-c7-r2-operation-correlation/1', ...clock,
    user_id:user, thread:210, operation_prefix:operation.slice(0,8), full_operation_id_matched:true,
    input_identity:prefixInput ? 'Unique owner prefix plus message/account/thread; full operation ID resolved privately before exact counts' : 'Owner full operation ID',
    expected_message_id:messageArg, counts,messages,receipts,admissions,outbox,inbox,push,participants,
    native_binding_counts:bindingCounts,production_mutations:false,
    evidence_limit:'Retained database acceptance/cardinality, not HTTP attempt count or native presentation. Client checkpoint/recovery evidence belongs to Android.' };
  writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify({checked_at_utc:clock.checked_at_utc,operation_prefix:result.operation_prefix,counts,messages,receipts,admissions,outbox,inbox,push,native_binding_counts:bindingCounts})+'\n');
} catch(error) {
  await client.query('ROLLBACK').catch(()=>{});
  process.stdout.write(JSON.stringify({failed_stage:stage,code:/^[A-Z0-9]{5}$/.test(error.code??'')?error.code:'CHECK_FAILED',raw_error_omitted:true})+'\n');
  process.exitCode=1;
} finally { await client.end().catch(()=>{}); }
