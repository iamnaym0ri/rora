// Evidence-only C7-A R2 collector: accounts30/54, thread210, no application writers.
// Fresh cancellation tombstones have no thread column; correlate their prefix with the owner case before attributing them to thread210.
// Launch once with private backend env and a new private output directory.
// --check performs one complete snapshot and exits; normal mode stops after 30m.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { databaseTimestampParser } from '../../../../backend-logic/scripts/mainAcceptanceCorrelationReadonly.mjs';
const require = createRequire(new URL('../../../../backend-logic/package.json', import.meta.url));
const { Client } = require('pg');
const directory = process.argv[2];
if (!directory || !directory.startsWith('/tmp/rora-c7-a-')) throw new Error('private_output_directory_required');
mkdirSync(directory, { mode: 0o700 });
const file = name => resolve(directory, name);
const save = (name, data) => writeFileSync(file(name), `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
const R = '1605270d40847ee95a9d9c869b7c0fa3496cd683';
const C = 'caf423b2f4fd4d6ab202467500c793b26f311a9c';
const productionR = 'b4642c052118e47f296f9373b494e0deb673d1ae';
const started = new Date();
const deadline = new Date(started.getTime() + 30 * 60 * 1000);
const startedMonotonic = performance.now();
let stop = null, polls = 0, stage = 'connecting', previous = '', fastUntil = 0, lastCount = 0, lastSuccess = null;
process.on('SIGTERM', () => { stop = 'operator_signal'; });
process.on('SIGINT', () => { stop = 'operator_signal'; });
const client = new Client({ connectionString: process.env.DATABASE_URL,
  application_name: 'rora_c7_a_r2_readonly', connectionTimeoutMillis: 10000,
  query_timeout: 15000, types: { getTypeParser: databaseTimestampParser } });
client.on('error', () => { stop = 'database_connection_error'; });
let connected = false;
const status = extra => save('status.json', { schema: 'rora-c7-a-watch/1', status: stop ? 'STOPPED' : 'SERVER_WATCH_READY',
  R, C, productionR, candidate_revision: 2, accounts: [30,54], thread: 210, ios_idle_account: 28,
  started_at_utc: started.toISOString(), deadline_utc: deadline.toISOString(),
  last_successful_poll_utc: lastSuccess, polls, pid: process.pid,
  stop_reason: stop, stop_file: file('STOP'), ...extra });
// A hard monotonic deadline also bounds a stalled query. Process exit closes the
// connection, rolling back any read-only transaction; no restart is installed.
const hardDeadline = setTimeout(() => {
  stop = 'deadline';
  status({ ended_at_utc: new Date().toISOString(), message_count: lastCount });
  process.exit(0);
}, Math.max(1, 1800000 - (performance.now() - startedMonotonic)));
async function query(sql, args = []) { return (await client.query(sql, args)).rows; }
async function transaction(fn) {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL timezone='UTC'; SET LOCAL statement_timeout='12s'; SET LOCAL lock_timeout='2s'");
  try { return await fn(); } finally { await client.query('ROLLBACK'); }
}
async function snapshot() {
  return transaction(async () => {
    const clock = (await query("SELECT clock_timestamp() AS at_utc,current_setting('transaction_read_only') AS read_only"))[0];
    const messages = await query(`SELECT m.id,m.thread_id,m.sender_id,m.created_at,m.visible_at,
      left(m.client_operation_id::text,8) AS operation_prefix,
      (SELECT count(*) FROM main_messages d WHERE d.sender_id=m.sender_id AND d.client_operation_id=m.client_operation_id) AS same_operation_rows
      FROM main_messages m WHERE m.thread_id=210 AND m.sender_id IN (30,54) AND m.created_at >= $1 AND m.created_at < $2 ORDER BY m.id LIMIT 21`, [started, deadline]);
    if (messages.length > 20) throw Object.assign(new Error('bounded_row_limit'), { code: 'ROW_LIMIT' });
    const ids = messages.map(m => String(m.id));
    const unread = await query('SELECT u AS user_id,c.* FROM unnest(ARRAY[30,54]) u CROSS JOIN LATERAL main_thread_unread_counts_v1(u) c WHERE thread_id=210');
    const total = await query('SELECT u AS user_id,main_unread_message_count_v1(u) AS unread_count FROM unnest(ARRAY[30,54]) u');
    const conversation = await query(`SELECT u AS user_id,c->>'thread_id' AS thread_id,c->'event_count' AS event_count,
      c->'unread_count' AS unread_count,c->'acknowledged' AS acknowledged,c->'count_label' AS count_label
      FROM unnest(ARRAY[30,54]) u CROSS JOIN LATERAL jsonb_array_elements(inbox_conversation_snapshot_v2(u)->'conversations') c WHERE c->>'thread_id'='210'`);
    const signals = await query("SELECT id,user_id,source,thread_id FROM message_unread_signals WHERE user_id IN (30,54) AND thread_id='210' ORDER BY id");
    const receipts = await query(`SELECT user_id,kind,left(operation_id::text,8) AS operation_prefix,result_id,created_at
      FROM client_operation_receipts WHERE user_id IN (30,54) AND kind='main_message' AND result_id::text=ANY($1::text[]) ORDER BY created_at`, [ids]);
    const tombstones = await query(`SELECT user_id,kind,left(operation_id::text,8) AS operation_prefix,cancelled_at
      FROM client_operation_tombstones WHERE user_id IN (30,54) AND kind='main_message'
      AND cancelled_at >= $1 AND cancelled_at < $2 ORDER BY cancelled_at LIMIT 21`, [started,deadline]);
    if (tombstones.length > 20) throw Object.assign(new Error('bounded_tombstone_limit'), {code:'ROW_LIMIT'});
    const admissions = await query(`SELECT id AS admission_id,subject_type,subject_id,owner_user_id,revision,state,hold_reason,
      admitted_at,decided_at,released_at,assessment->'timings' AS timings
      FROM media_admissions WHERE subject_type='main_dm_message' AND subject_id=ANY($1::text[]) ORDER BY subject_id,id`, [ids]);
    const jobs = await query(`SELECT id,subject_id,admission_id,status,attempts,claimed_at,available_at,created_at,updated_at,
      result->'timings' AS timings,result->>'outcome' AS outcome FROM moderation_media_jobs
      WHERE subject_type='main_dm_message' AND subject_id=ANY($1::text[]) ORDER BY subject_id,id`, [ids]);
    const outbox = await query(`SELECT id,admission_id,subject_id,delivery,created_at,available_at,attempts,done_at,
      (SELECT jsonb_agg(k ORDER BY k) FROM jsonb_object_keys(effects) k) AS effect_names,last_error IS NOT NULL AS has_error
      FROM media_safety_release_outbox WHERE subject_type='main_dm_message' AND subject_id=ANY($1::text[]) ORDER BY subject_id,id`, [ids]);
    const inbox = await query(`SELECT id,user_id,actor_id,event_type,status,target_type,target_id,created_at,read_at,resolved_at
      FROM inbox_events WHERE user_id IN (30,54) AND actor_id IN (30,54) AND EXISTS
      (SELECT 1 FROM unnest($1::text[]) mid WHERE idempotency_key LIKE 'dm:'||mid||':%') ORDER BY id`, [ids]);
    const push = await query(`SELECT d.id,d.event_id,d.user_id,i.id AS installation_row_id,d.attachment_revision,d.state,d.category,d.attempts,
      d.outcome_uncertain,d.last_error_code,d.accepted_at,d.terminal_at,d.terminal_reason,d.created_at,d.updated_at,
      d.provider_message_id IS NOT NULL AS has_provider_receipt,i.platform,i.provider,i.environment,i.protocol
      FROM push_deliveries d LEFT JOIN push_installations i ON i.installation_id=d.installation_id
      WHERE d.user_id IN (30,54) AND d.event_id::text=ANY($1::text[]) ORDER BY d.id`, [inbox.map(i => String(i.id))]);
    const notification_jobs = await query(`SELECT message_id,user_id,created_at,expires_at,state,attempts,next_attempt_at,last_error_code
      FROM main_message_notification_jobs WHERE user_id IN (30,54) AND message_id::text=ANY($1::text[]) ORDER BY message_id`, [ids]);
    return { observed_at_utc: clock.at_utc, read_only: clock.read_only, messages, receipts, tombstones, admissions, jobs,
      outbox, inbox, push, notification_jobs, unread, total, conversation, signals };
  });
}
try {
  stage = 'health';
  const response = await fetch('https://api.rorasocial.com/health', { signal: AbortSignal.timeout(15000) });
  const health = await response.json();
  if (response.status !== 200 || health.status !== 'ok' || health.deployedSha !== productionR) throw new Error('health_source_mismatch');
  stage = 'database_preflight';
  await client.connect(); connected = true;
  const preflight = await transaction(async () => ({
    other_collectors: await query("SELECT count(*) AS count FROM pg_stat_activity WHERE application_name LIKE 'rora_c7_a_%' AND pid<>pg_backend_pid()"),
    accounts: await query('SELECT id,username,is_minor,age_band FROM rora WHERE id IN (28,30,54) ORDER BY id'),
    participants: await query('SELECT thread_id,user_id,role,closed_at FROM main_message_participants WHERE thread_id=210 ORDER BY user_id'),
    bindings: await query(`SELECT id,platform,user_id,provider,environment,protocol,attachment_revision,attached_at,
      detached_at,binding_confirmed_at,disabled_at,expires_at,last_seen_at FROM push_installations WHERE user_id IN (28,30,54) ORDER BY id`),
    baseline: await query('SELECT max(id) AS latest_thread_message_id FROM main_messages WHERE thread_id=210'),
  }));
  if (Number(preflight.other_collectors[0].count)!==0 || preflight.accounts.find(a=>Number(a.id)===54)?.username !== 'rora' || preflight.accounts.find(a=>Number(a.id)===30)?.username !== 'mr.jj'
    || preflight.participants.map(p=>String(p.user_id)).join(',') !== '30,54'
    || preflight.participants.some(p=>p.closed_at)
    || !preflight.bindings.some(b=>String(b.user_id)==='30' && b.platform==='android' && !b.detached_at && !b.disabled_at && Date.parse(b.expires_at)>Date.now())) throw new Error('account_thread_binding_mismatch');
  save('preflight.json', { at_utc: new Date().toISOString(), R, C, productionR, candidate_revision:2, health: { status: health.status, checks: health.checks, deployedSha: health.deployedSha }, ...preflight });
  stage = 'snapshot';
  do {
    if (existsSync(file('STOP'))) { stop = 'operator_stop_file'; break; }
    if (Date.now() >= deadline.getTime() || performance.now() - startedMonotonic >= 1800000) { stop = 'deadline'; break; }
    const result = await snapshot(); polls++; lastSuccess = result.observed_at_utc;
    const { observed_at_utc, ...content } = result;
    const signature = JSON.stringify(content);
    if (signature !== previous) {
      appendFileSync(file('snapshots.jsonl'), `${JSON.stringify(result)}\n`, { mode: 0o600 }); previous = signature;
    }
    if (polls === 1) save('baseline.json', result);
    if (result.messages.length > lastCount) fastUntil = performance.now() + 90000;
    lastCount = result.messages.length;
    status({ observed_at_utc, message_ids: result.messages.map(m=>m.id), baseline_written: true });
    if (process.argv.includes('--check')) { stop = 'preflight_check_only'; break; }
    const interval = performance.now() < fastUntil ? 1000 : 5000;
    for (let elapsed = 0; elapsed < interval && !stop && !existsSync(file('STOP')); elapsed += 250)
      await new Promise(resolve => setTimeout(resolve, 250));
  } while (!stop);
} catch (error) {
  stop = 'collector_error';
  save('error.json', { at_utc: new Date().toISOString(), stage, code: /^[A-Z0-9_]{3,30}$/.test(error.code ?? '') ? error.code : 'CHECK_FAILED', raw_error_omitted: true });
  process.exitCode = 1;
} finally {
  if (connected) await client.end().catch(() => {});
  status({ ended_at_utc: new Date().toISOString(), message_count: lastCount });
  clearTimeout(hardDeadline);
}
