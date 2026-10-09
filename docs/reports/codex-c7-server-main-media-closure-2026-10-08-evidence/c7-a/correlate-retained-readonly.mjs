// One-shot retained-record correlation. No watch, writes, sends or application startup.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { databaseTimestampParser } from '../../../../backend-logic/scripts/mainAcceptanceCorrelationReadonly.mjs';
const require = createRequire(new URL('../../../../backend-logic/package.json', import.meta.url));
const { Client } = require('pg');
const client = new Client({ connectionString: process.env.DATABASE_URL,
  application_name: 'rora_c7_a_retained_correlation_readonly', connectionTimeoutMillis: 10000,
  query_timeout: 15000, types: { getTypeParser: databaseTimestampParser } });
const start = '2026-10-09T02:15:42.289Z';
let stage = 'connect';
await client.connect();
try {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL timezone='UTC'; SET LOCAL statement_timeout='12s'; SET LOCAL lock_timeout='2s'");
  const query = async (name, sql, args = []) => {
    stage = name;
    const rows = (await client.query(sql, args)).rows;
    if (rows.length > 200) throw Object.assign(new Error('bounded_rows'), { code: 'ROW_LIMIT' });
    return rows;
  };
  const clock = (await query('clock', "SELECT clock_timestamp() AS checked_through_utc,transaction_timestamp() AS transaction_at_utc,current_setting('transaction_read_only') AS read_only"))[0];
  const bounds = [start, clock.checked_through_utc];
  const messages = await query('messages', `SELECT m.id,m.thread_id,m.sender_id,m.created_at,m.visible_at,
    left(m.client_operation_id::text,8) AS operation_prefix,
    CASE WHEN jsonb_typeof(m.attachments)='array' THEN jsonb_array_length(m.attachments) ELSE 0 END AS attachment_count,
    (SELECT count(*) FROM main_messages d WHERE d.sender_id=m.sender_id AND d.client_operation_id=m.client_operation_id) AS same_operation_rows
    FROM main_messages m WHERE m.sender_id=54 AND m.thread_id=210 AND m.created_at >= $1 AND m.created_at <= $2 ORDER BY m.id LIMIT 201`, bounds);
  // Include orphan receipts/admissions: absence of a message row alone cannot rule out acceptance.
  const receipts = await query('sender_receipts', `SELECT r.user_id,r.kind,left(r.operation_id::text,8) AS operation_prefix,r.result_id,r.created_at,
    m.thread_id AS retained_message_thread_id,m.sender_id AS retained_message_sender_id,m.id IS NOT NULL AS message_retained
    FROM client_operation_receipts r LEFT JOIN main_messages m ON m.id::text=r.result_id::text
    WHERE r.user_id=54 AND r.kind='main_message' AND r.created_at >= $1 AND r.created_at <= $2 ORDER BY r.created_at LIMIT 201`, bounds);
  const admissions = await query('sender_admissions', `SELECT a.id AS admission_id,a.subject_id,a.owner_user_id,a.revision,a.state,a.hold_reason,
    a.admitted_at,a.decided_at,a.released_at,a.assessment->'timings' AS timings,m.thread_id AS retained_message_thread_id,m.id IS NOT NULL AS message_retained
    FROM media_admissions a LEFT JOIN main_messages m ON m.id::text=a.subject_id
    WHERE a.owner_user_id=54 AND a.subject_type='main_dm_message' AND a.admitted_at >= $1 AND a.admitted_at <= $2 ORDER BY a.admitted_at LIMIT 201`, bounds);
  const tombstones = await query('sender_tombstones', `SELECT t.user_id,t.kind,left(t.operation_id::text,8) AS operation_prefix,t.cancelled_at,
    (SELECT count(*) FROM main_messages m WHERE m.sender_id=t.user_id AND m.client_operation_id=t.operation_id) AS message_count,
    (SELECT count(*) FROM client_operation_receipts r WHERE r.user_id=t.user_id AND r.kind=t.kind AND r.operation_id=t.operation_id) AS receipt_count
    FROM client_operation_tombstones t WHERE t.user_id=54 AND t.kind='main_message' AND t.cancelled_at >= $1 AND t.cancelled_at <= $2 ORDER BY t.cancelled_at LIMIT 201`, bounds);
  const ids = [...new Set([...messages.map(m=>String(m.id)), ...receipts.filter(r=>!r.message_retained || String(r.retained_message_thread_id)==='210').map(r=>String(r.result_id)),
    ...admissions.filter(a=>!a.message_retained || String(a.retained_message_thread_id)==='210').map(a=>String(a.subject_id))])];
  const inbox = await query('inbox', `SELECT e.id,e.user_id,e.actor_id,e.event_type,e.status,e.target_type,e.target_id,e.created_at,e.read_at,e.resolved_at,
    m.thread_id AS retained_message_thread_id,m.id IS NOT NULL AS message_retained
    FROM inbox_events e LEFT JOIN main_messages m ON m.id::text=e.target_id AND e.target_type='main_message'
    WHERE e.user_id=30 AND e.actor_id=54 AND e.event_type='direct_message_received' AND
    ((e.created_at >= $1 AND e.created_at <= $2) OR EXISTS(SELECT 1 FROM unnest($3::text[]) mid WHERE e.idempotency_key LIKE 'dm:'||mid||':%')) ORDER BY e.id LIMIT 201`, [...bounds, ids]);
  const jobs = await query('jobs', `SELECT id,subject_id,admission_id,status,attempts,claimed_at,available_at,created_at,updated_at,
    result->'timings' AS timings,result->>'outcome' AS outcome FROM moderation_media_jobs
    WHERE subject_type='main_dm_message' AND subject_id=ANY($1::text[]) ORDER BY id LIMIT 201`, [ids]);
  const outbox = await query('outbox', `SELECT id,admission_id,subject_id,delivery,created_at,available_at,attempts,done_at,
    (SELECT jsonb_agg(k ORDER BY k) FROM jsonb_object_keys(effects) k) AS effect_names,last_error IS NOT NULL AS has_error
    FROM media_safety_release_outbox WHERE subject_type='main_dm_message' AND subject_id=ANY($1::text[]) ORDER BY id LIMIT 201`, [ids]);
  const push = await query('push', `SELECT d.id,d.event_id,d.user_id,i.id AS installation_row_id,d.attachment_revision,d.state,d.category,d.attempts,
    d.outcome_uncertain,d.last_error_code,d.accepted_at,d.terminal_at,d.terminal_reason,d.created_at,d.updated_at,
    d.provider_message_id IS NOT NULL AS has_provider_receipt,i.platform,i.provider,i.environment,i.protocol
    FROM push_deliveries d LEFT JOIN push_installations i ON i.installation_id=d.installation_id
    WHERE d.user_id=30 AND d.event_id::text=ANY($1::text[]) ORDER BY d.id LIMIT 201`, [inbox.map(i=>String(i.id))]);
  const notificationJobs = await query('notification_jobs', `SELECT message_id,user_id,created_at,expires_at,state,attempts,next_attempt_at,last_error_code
    FROM main_message_notification_jobs WHERE user_id=30 AND message_id::text=ANY($1::text[]) ORDER BY message_id LIMIT 201`, [ids]);
  const unread = await query('unread', 'SELECT * FROM main_thread_unread_counts_v1(30) WHERE thread_id=210');
  const latestThread = await query('latest_thread', `SELECT id,thread_id,sender_id,created_at,visible_at,left(client_operation_id::text,8) AS operation_prefix
    FROM main_messages WHERE thread_id=210 ORDER BY id DESC LIMIT 1`);
  const oldConnections = await query('old_collector_connections', "SELECT count(*) AS connection_count FROM pg_stat_activity WHERE application_name='rora_c7_a_android_a7_readonly'");
  const result = { schema: 'rora-c7-a-retained-correlation/1', start_utc: start, ...clock,
    scope: { sender: 54, recipient: 30, thread: 210, sender_wide_receipts_admissions_tombstones_for_orphan_detection: true },
    android_capture: { start_utc: '2026-10-09T02:26:34.020Z', end_utc: '2026-10-09T02:36:34.164Z' },
    messages, sender_receipts: receipts, sender_admissions: admissions, sender_tombstones: tombstones,
    inbox, jobs, outbox, push, notification_jobs: notificationJobs, unread, latest_thread: latestThread, old_collector_connections: oldConnections,
    all_queries_completed: true, truncated: false, production_mutations: false };
  await client.query('ROLLBACK');
  writeFileSync(new URL('./retained-correlation.json', import.meta.url), JSON.stringify(result, null, 2)+'\n', { flag: 'wx', mode: 0o600 });
  process.stdout.write(JSON.stringify(result)+'\n');
} catch (error) {
  await client.query('ROLLBACK').catch(()=>{});
  process.stdout.write(JSON.stringify({ status: 'INSUFFICIENT_EVIDENCE', failed_stage: stage, code: /^[A-Z0-9_]{3,30}$/.test(error.code ?? '') ? error.code : 'CHECK_FAILED' })+'\n');
  process.exitCode = 1;
} finally { await client.end(); }
