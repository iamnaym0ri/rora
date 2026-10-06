#!/usr/bin/env node
// Operator-only evidence collector. Never imports application startup or writers.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

const HELP = `Read-only Main acceptance correlation (no phone or account actions).
node --env-file=/private/backend.env scripts/mainAcceptanceCorrelationReadonly.mjs \
  --run W-A-part-1 --start 2026-10-05T20:00:00Z --end 2026-10-05T20:10:00Z \
  --accounts 28,30 --out /private/W-A-part-1.json
Required: DATABASE_URL; explicit run, UTC bounds (at most 2 hours), account allowlist.
Optional: --api-origin https://api.example.com --expected-sha <40 hex>
  --api-deployment <UUID> --dispatcher-deployment <UUID> (RAILWAY_API_TOKEN or BUILD_RAILWAY_TOKEN)
  --post-ids <controlled numeric fixture IDs> --report-ids <controlled profile report UUIDs>
  --nse-file <private recorder JSON>
  --limit <1..2000, default 500>. Existing output files are never overwritten.
No credentials, cookies, raw logs, names, bodies, media URLs or portal paths emitted.
`;

const id = (value) => /^\d{1,18}$/.test(String(value ?? '')) ? String(value) : null;
const uuid = (value) => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(String(value ?? '')) ? String(value).toLowerCase() : null;
const integer = (value) => Number.isSafeInteger(Number(value)) && Number(value) >= 0 && value != null ? Number(value) : null;
const sha = (value) => /^[a-f0-9]{40}$/i.test(String(value ?? '')) ? String(value).toLowerCase() : null;
const fingerprint = (value) => value ? createHash('sha256').update(String(value)).digest('hex').slice(0, 20) : null;
// These schema columns were verified to store UTC. Avoid node-postgres's local
// timezone interpretation of timestamp-without-zone and Date's millisecond loss.
export function databaseTimestampParser(oid, format) {
  if (format !== 'binary' && (oid === 1114 || oid === 1184)) {
    return (value) => {
      const timestamp = value.replace(' ', 'T');
      return oid === 1114 ? `${timestamp}Z` : timestamp.replace(/([+-]\d{2})$/, '$1:00');
    };
  }
  return pg.types.getTypeParser(oid, format);
}
function instant(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value) && Number.isFinite(Date.parse(value)) ? value : null;
}
export function parseOptions(argv) {
  const allowed = new Set(['run', 'start', 'end', 'accounts', 'out', 'api-origin', 'expected-sha', 'api-deployment', 'dispatcher-deployment', 'post-ids', 'report-ids', 'nse-file', 'limit']);
  const raw = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    if (!argv[i]?.startsWith('--') || !allowed.has(key) || raw[key] !== undefined || !argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error('invalid_arguments');
    raw[key] = argv[i + 1];
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(raw.run || '') || !instant(raw.start) || !instant(raw.end) || !raw.out) throw new Error('required_run_bounds_output');
  const duration = Date.parse(raw.end) - Date.parse(raw.start);
  if (duration <= 0 || duration > 7200000) throw new Error('window_must_be_positive_and_at_most_two_hours');
  const parseIds = (value) => {
    const ids = (value || '').split(',');
    if (ids.length > 20 || ids.some((v) => !id(v) || BigInt(v) < 1n)) throw new Error('invalid_account_or_fixture_allowlist');
    return [...new Set(ids)];
  };
  const options = { run: raw.run, start: raw.start, end: raw.end, accounts: parseIds(raw.accounts), out: raw.out,
    postIds: raw['post-ids'] ? parseIds(raw['post-ids']) : [], limit: Number(raw.limit || 500), nseFile: raw['nse-file'] };
  const reports = raw['report-ids'] ? raw['report-ids'].split(',') : [];
  if (reports.length > 20 || reports.some((v) => !uuid(v))) throw new Error('invalid_report_allowlist');
  options.reportIds = [...new Set(reports.map(uuid))];
  if (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > 2000) throw new Error('invalid_limit');
  if (raw['expected-sha'] && !sha(raw['expected-sha'])) throw new Error('invalid_expected_sha');
  options.expectedSha = sha(raw['expected-sha']);
  if (raw['api-origin']) {
    const url = new URL(raw['api-origin']);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('api_origin_requires_https_origin_only');
    options.apiOrigin = url.origin;
  }
  options.deployments = [];
  for (const service of ['api', 'dispatcher']) {
    const deploymentId = raw[`${service}-deployment`];
    if (!deploymentId) continue;
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(deploymentId)) throw new Error('invalid_deployment_id');
    options.deployments.push({ service, deploymentId });
  }
  return options;
}

const SAFE_ROUTES = new Map([
  ['/rora/main/login', '/rora/main/login'], ['/rora/main/logout', '/rora/main/logout'],
  ['/rora/main/messages/send', '/rora/main/messages/send'], ['/rora/main/messages/look-into/send', '/rora/main/messages/look-into/send'],
  ['/rora/main/push/installations', '/rora/main/push/installations'], ['/rora/main/push/installations/detach', '/rora/main/push/installations/detach'],
  ['/rora/main/push/display', '/rora/main/push/display'], ['/rora/main/push/display/avatar', '/rora/main/push/display/avatar'],
  ['/rora/main/push/display/binding', '/rora/main/push/display/binding'],
  ['/rora/main/inbox/v2', '/rora/main/inbox/v2'], ['/rora/main/inbox/v2/unread-count', '/rora/main/inbox/v2/unread-count'],
  ['/rora/main/inbox/v2/ack', '/rora/main/inbox/v2/ack'], ['/rora/main/inbox/v2/read', '/rora/main/inbox/v2/read'],
  ['/rora/main/inbox/v2/dismiss', '/rora/main/inbox/v2/dismiss'], ['/rora/main/inbox/v2/read-all', '/rora/main/inbox/v2/read-all'],
]);
export function sanitizeHttp(row, options) {
  if (!instant(row.timestamp) || Date.parse(row.timestamp) < Date.parse(options.start) || Date.parse(row.timestamp) >= Date.parse(options.end)) return null;
  let url;
  try { url = new URL(row.path, 'https://omitted.invalid'); } catch { return null; }
  const route = SAFE_ROUTES.get(url.pathname)
    || (/^\/rora\/main\/account\/sessions\/[^/]+$/.test(url.pathname) ? '/rora/main/account/sessions/:sessionId' : null);
  if (!route || !['GET', 'POST', 'PATCH', 'DELETE', 'PUT', 'HEAD'].includes(row.method)) return null;
  return { at: row.timestamp, method: row.method, route, status: integer(row.httpStatus), durationMs: integer(row.totalDuration) };
}
export function sanitizeNse(record, options) {
  const at = instant(record.rx);
  if (!at || Date.parse(at) < Date.parse(options.start) || Date.parse(at) >= Date.parse(options.end)) return null;
  const level = (v) => ['active', 'passive', 'time-sensitive', 'critical'].includes(v) ? v : null;
  const sound = (v) => typeof v === 'boolean' ? v : ['yes', 'true', '1'].includes(v) ? true : ['no', 'false', '0'].includes(v) ? false : null;
  return { receivedAt: at, completedAt: instant(record.done), requestedInterruptionLevel: level(record.apsLevel),
    requestedSound: sound(record.apsSound), requestedBadge: integer(record.apsBadge),
    requestedCategory: /^(?:rora\.conversation\.)?n(?:[0-9]|9plus)$/.test(record.apsCategory || '') ? record.apsCategory : null,
    finalSound: sound(record.finalSound), finalInterruptionLevel: integer(record.finalLevel), finalBadge: integer(record.finalBadge),
    detailsAndPicture: record.outcome === 'dm details, picture' ? true : null };
}

export async function collectDatabase(options, client) {
  const sections = {};
  const query = async (name, sql, args) => {
    await client.query('SAVEPOINT evidence_section');
    try {
      const result = await client.query(sql, args);
      const truncated = result.rows.length > options.limit;
      sections[name] = { status: 'observed', truncated, rows: result.rows.slice(0, options.limit) };
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT evidence_section');
      sections[name] = { status: 'unavailable', databaseCode: /^[0-9A-Z]{5}$/.test(error.code || '') ? error.code : 'unknown' };
    }
    await client.query('RELEASE SAVEPOINT evidence_section');
  };
  const args = [options.accounts, options.start, options.end, options.limit + 1];
  // Repeatable-read snapshot; session and inbox state are collection-time, never reconstructed history.
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await client.query("SET LOCAL statement_timeout='12s'");
    await client.query("SET LOCAL lock_timeout='2s'");
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    const at = (await client.query("SELECT transaction_timestamp() AS at, current_setting('transaction_read_only') AS read_only")).rows[0];
    await query('messages', `SELECT m.id,m.thread_id,m.sender_id,m.created_at,m.edited_at,
      md5(m.client_operation_id::text) AS operation_fingerprint,
      CASE WHEN jsonb_typeof(m.attachments)='array' THEN jsonb_array_length(m.attachments) ELSE 0 END AS attachment_count,
      (SELECT count(*) FROM inbox_events e WHERE e.target_id=m.id::text AND e.actor_id=m.sender_id
        AND e.event_type='direct_message_received' AND e.user_id=ANY($1::bigint[])) AS allowed_recipient_event_count
      FROM main_messages m WHERE m.sender_id=ANY($1::bigint[]) AND m.created_at >= $2::timestamptz AND m.created_at < $3::timestamptz
      AND NOT EXISTS(SELECT 1 FROM main_message_participants p WHERE p.thread_id=m.thread_id AND NOT(p.user_id=ANY($1::bigint[])))
      ORDER BY m.created_at,m.id LIMIT $4`, args);
    await query('operations', `SELECT user_id,kind,md5(operation_id::text) AS operation_fingerprint,result_id,created_at
      FROM client_operation_receipts WHERE user_id=ANY($1::bigint[]) AND created_at >= $2::timestamptz AND created_at < $3::timestamptz
      ORDER BY created_at,result_id LIMIT $4`, args);
    await query('events', `SELECT e.id,e.user_id,CASE WHEN e.actor_id=ANY($1::bigint[]) THEN e.actor_id ELSE NULL END actor_id,
      e.event_type,e.status,e.created_at,e.read_at,e.resolved_at,
      CASE WHEN e.event_type='direct_message_received' AND e.target_id ~ '^[0-9]{1,18}$' THEN e.target_id END message_id,
      (SELECT count(*) FROM push_deliveries d WHERE d.event_id=e.id AND d.user_id=ANY($1::bigint[])) AS delivery_count
      FROM inbox_events e WHERE e.user_id=ANY($1::bigint[]) AND e.created_at >= $2::timestamptz AND e.created_at < $3::timestamptz
      ORDER BY e.created_at,e.id LIMIT $4`, args);
    await query('deliveries', `SELECT d.id,d.event_id,d.user_id,i.id AS installation_row_id,d.attachment_revision,d.state,d.category,d.attempts,
      d.outcome_uncertain,d.last_error_code,d.accepted_at,d.terminal_at,d.terminal_reason,d.created_at,d.updated_at
      FROM push_deliveries d LEFT JOIN push_installations i ON i.installation_id=d.installation_id
      WHERE d.user_id=ANY($1::bigint[]) AND (d.created_at >= $2::timestamptz AND d.created_at < $3::timestamptz
        OR d.updated_at >= $2::timestamptz AND d.updated_at < $3::timestamptz
        OR EXISTS(SELECT 1 FROM inbox_events e WHERE e.id=d.event_id AND e.created_at >= $2::timestamptz AND e.created_at < $3::timestamptz))
      ORDER BY d.created_at,d.id LIMIT $4`, args);
    await query('bindingsNow', `SELECT i.id,i.platform,i.user_id,i.protocol,i.attachment_revision,i.attached_at,i.detached_at,i.detached_reason,
      i.binding_confirmed_at,i.disabled_at,i.expires_at,i.last_seen_at,
      EXISTS(SELECT 1 FROM session s WHERE s.sid=i.session_ref AND s.expire>now() AT TIME ZONE 'UTC'
        AND s.sess->'user'->>'id'=i.user_id::text) AS attached_session_live_and_same_account
      FROM push_installations i WHERE i.user_id=ANY($1::bigint[]) ORDER BY i.id LIMIT $2`, [options.accounts, options.limit + 1]);
    await query('inboxCountsNow', `WITH snapshots AS (SELECT account_id,inbox_conversation_snapshot_v2(account_id) s
      FROM unnest($1::bigint[]) account_id)
      SELECT account_id,main_unread_message_count_v1(account_id) AS canonical_unread_message_count,
      jsonb_array_length(s->'conversations') AS conversation_rows,
      jsonb_array_length(s->'events') AS other_event_rows,
      (SELECT count(*) FROM jsonb_array_elements(s->'conversations') c WHERE (c->>'unread_count')::bigint>0) AS unread_conversation_rows,
      (SELECT coalesce(sum((c->>'unread_count')::bigint),0) FROM jsonb_array_elements(s->'conversations') c) AS conversation_unread_message_sum
      FROM snapshots ORDER BY account_id LIMIT $2`, [options.accounts, options.limit + 1]);
    await query('windowConversationsNow', `WITH snapshots AS (SELECT account_id,inbox_conversation_snapshot_v2(account_id) s FROM unnest($1::bigint[]) account_id)
      SELECT account_id,c->>'thread_id' AS thread_id,(c->>'event_count')::bigint AS event_count,
      (c->>'unread_count')::bigint AS unread_count,(c->>'acknowledged')::boolean AS acknowledged,
      CASE WHEN (c->>'unread_count')::bigint>9 THEN '9+' ELSE c->>'unread_count' END AS count_label
      FROM snapshots CROSS JOIN LATERAL jsonb_array_elements(s->'conversations') c
      WHERE EXISTS(SELECT 1 FROM inbox_events e WHERE e.user_id=account_id AND e.event_type='direct_message_received'
        AND e.created_at >= $2::timestamptz AND e.created_at < $3::timestamptz AND e.nav_target->>'threadId'=c->>'thread_id')
      ORDER BY account_id,thread_id LIMIT $4`, args);
    await query('posts', `SELECT p.id,p.user_id,p.scope,p.visibility,p.created_at,p.updated_at,md5(p.client_operation_id::text) operation_fingerprint,
      CASE WHEN jsonb_typeof(p.media)='array' THEN jsonb_array_length(p.media) ELSE 0 END media_count,
      s.visibility_state,s.decision_state,s.updated_at AS review_updated_at
      FROM rora_posts p LEFT JOIN moderation_subject_state s ON s.subject_type='post' AND s.subject_id=p.id::text
      WHERE p.user_id=ANY($1::bigint[]) AND (p.id=ANY($5::bigint[]) OR p.created_at >= $2::timestamptz AND p.created_at < $3::timestamptz)
      ORDER BY p.created_at,p.id LIMIT $4`, [...args, options.postIds]);
    await query('mediaStages', `SELECT s.id,s.owner_user_id,s.intended_use,s.intended_audience,s.size_bytes,s.mime_type,s.status,s.created_at,s.published_at,
      o.deleted_at AS registered_deleted_at,c.attempts AS cleanup_attempts,c.completed_at AS cleanup_completed_at,c.disposition AS cleanup_disposition
      FROM media_upload_stages s LEFT JOIN owned_media_objects o ON o.id=s.object_id LEFT JOIN media_object_cleanup c ON c.object_id=s.object_id
      WHERE s.owner_user_id=ANY($1::bigint[]) AND s.created_at >= $2::timestamptz AND s.created_at < $3::timestamptz
      ORDER BY s.created_at,s.id LIMIT $4`, args);
    if (options.postIds.length) {
      // Explicit controlled fixture IDs allow audit correlation even after deletion. Never emit audit payload or actor identity.
      await query('moderationEvents', `SELECT id,subject_type,subject_id,event_type,actor_type,created_at,verdict_sequence,was_overturned
        FROM moderation_events WHERE subject_type='post' AND subject_id=ANY($1::text[])
        AND created_at >= $2::timestamptz AND created_at < $3::timestamptz ORDER BY created_at,id LIMIT $4`, [options.postIds, ...args.slice(1)]);
      await query('operatorAudit', `SELECT actor_tier,action_type,target_type,target_id,count(*) AS records,min(created_at) AS first_at,max(created_at) AS last_at
        FROM privilege_audit_log WHERE target_id=ANY($1::text[]) AND created_at >= $2::timestamptz AND created_at < $3::timestamptz
        GROUP BY actor_tier,action_type,target_type,target_id ORDER BY first_at LIMIT $4`, [options.postIds.map((v) => `post:${v}`), ...args.slice(1)]);
    }
    if (options.reportIds?.length) {
      // W-M profile reports are explicitly named fixtures, with BOTH normal
      // reporter and reported account controlled. Never emit their note/body,
      // raw privileged actor/session identifiers or unrelated audit payload.
      const reportArgs = [options.accounts, options.start, options.end, options.limit + 1, options.reportIds];
      await query('profileReportsNow', `SELECT r.id,r.reporter_user_id,r.subject_type,r.subject_id,r.status,r.created_at,r.resolved_at,
        md5(r.resolved_by::text) AS resolved_by_fingerprint
        FROM content_reports r WHERE r.id=ANY($5::uuid[]) AND r.subject_type='user_profile'
        AND r.reporter_user_id=ANY($1::bigint[]) AND r.subject_id=ANY($1::text[])
        AND (r.created_at >= $2::timestamptz AND r.created_at < $3::timestamptz
          OR r.resolved_at >= $2::timestamptz AND r.resolved_at < $3::timestamptz)
        ORDER BY r.created_at,r.id LIMIT $4`, reportArgs);
      await query('profileReportAudit', `SELECT a.id,a.actor_kind,a.actor_tier,a.action_type,a.target_type,a.target_id,a.created_at,
        md5(a.actor_account_id::text) AS actor_fingerprint,md5(a.session_id::text) AS session_fingerprint
        FROM privilege_audit_log a JOIN content_reports r ON r.id::text=a.target_id
        WHERE r.id=ANY($5::uuid[]) AND r.subject_type='user_profile'
        AND r.reporter_user_id=ANY($1::bigint[]) AND r.subject_id=ANY($1::text[])
        AND a.action_type='report_resolved' AND a.created_at >= $2::timestamptz AND a.created_at < $3::timestamptz
        ORDER BY a.created_at,a.id LIMIT $4`, reportArgs);
    }
    return { snapshotAt: at.at, readOnly: at.read_only === 'on', timestampZone: 'UTC', ...sections };
  } finally { await client.query('ROLLBACK'); }
}

async function railway(options) {
  if (!options.deployments.length) return { status: 'not_requested' };
  const railwayToken = process.env.RAILWAY_API_TOKEN || process.env.BUILD_RAILWAY_TOKEN;
  if (!railwayToken) return { status: 'unavailable', reason: 'railway_token_missing' };
  const gql = async (query, variables) => {
    const response = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', redirect: 'error',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${railwayToken}` },
      body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(20000) });
    const data = await response.json();
    if (!response.ok || data.errors) throw new Error('railway_read_failed');
    return data.data;
  };
  const rows = [];
  for (const { service, deploymentId } of options.deployments) {
    const result = { service, deploymentId };
    try {
      if (service === 'api') {
        const data = await gql('query($deploymentId:String!,$start:String!,$end:String!,$limit:Int!){httpLogs(deploymentId:$deploymentId,anchorDate:$start,beforeDate:$start,afterDate:$end,beforeLimit:$limit,afterLimit:$limit,limit:$limit){timestamp method path httpStatus totalDuration}}',
          { deploymentId, start: options.start, end: options.end, limit: options.limit });
        result.http = { truncated: data.httpLogs.length >= options.limit, returned: data.httpLogs.length,
          rows: data.httpLogs.map((r) => sanitizeHttp(r, options)).filter(Boolean),
          scope: 'Unattributed endpoint observations within the window; edge logs have no account/operation identity. Never pair by time as an exact join.' };
      }
      const data = await gql('query($deploymentId:String!,$startDate:DateTime,$endDate:DateTime,$limit:Int!){deploymentLogs(deploymentId:$deploymentId,startDate:$startDate,endDate:$endDate,limit:$limit){timestamp attributes{key value}}}',
        { deploymentId, startDate: options.start, endDate: options.end, limit: options.limit });
      const summaries = [];
      for (const record of data.deploymentLogs) {
        if (!instant(record.timestamp) || Date.parse(record.timestamp) < Date.parse(options.start) || Date.parse(record.timestamp) >= Date.parse(options.end)) continue;
        const fields = Object.fromEntries((record.attributes || []).map((a) => [a.key, a.value]));
        let context = fields.context;
        try { context = JSON.parse(context); } catch { /* raw scalar context */ }
        if (context !== 'push.dispatcher') continue;
        const safe = { at: record.timestamp, context };
        for (const key of ['claimed', 'accepted', 'retried', 'failed', 'suppressed', 'uncertain', 'expired', 'reclaimed']) {
          if (integer(fields[key]) != null) safe[key] = integer(fields[key]);
        }
        summaries.push(safe);
      }
      result.runtime = { truncated: data.deploymentLogs.length >= options.limit, returned: data.deploymentLogs.length,
        rows: summaries, scope: 'Deployment-wide aggregate counts, not account or event attribution.' };
      result.status = 'observed';
    } catch { result.status = 'unavailable'; result.reason = 'railway_read_failed'; }
    rows.push(result);
  }
  return { status: 'collected', deployments: rows };
}

async function health(options) {
  if (!options.apiOrigin) return { status: 'not_requested' };
  try {
    const response = await fetch(`${options.apiOrigin}/health`, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    const body = await response.json();
    const checks = {};
    for (const key of ['supabase', 'sessionStore', 'redis']) {
      if (['healthy', 'unhealthy'].includes(body.checks?.[key])) checks[key] = body.checks[key];
    }
    const deployedSha = sha(body.deployedSha);
    return { status: 'observed', at: new Date().toISOString(), httpStatus: response.status,
      health: ['ok', 'degraded'].includes(body.status) ? body.status : 'unknown', checks, deployedSha,
      expectedSha: options.expectedSha, matchesExpected: options.expectedSha ? deployedSha === options.expectedSha : null,
      scope: 'Current API health/version only. Does not pin the historical window or independently verify dispatcher/embedding/provider.' };
  } catch { return { status: 'unavailable', reason: 'health_read_failed' }; }
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.length === 1 && argv[0] === '--help') { process.stdout.write(HELP); return; }
  const options = parseOptions(argv);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL_missing');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: 'main_acceptance_correlation_readonly', connectionTimeoutMillis: 10000,
    types: { getTypeParser: databaseTimestampParser } });
  let database;
  try { await client.connect(); database = await collectDatabase(options, client); }
  finally { await client.end(); }
  // External observations intentionally occur after the database transaction has closed.
  const result = { schemaVersion: 1, run: options.run, collectedAt: new Date().toISOString(), mode: 'read_only',
    window: { startInclusive: options.start, endExclusive: options.end }, accountAllowlist: options.accounts, controlledPostAllowlist: options.postIds,
    controlledProfileReportAllowlist: options.reportIds,
    database, health: await health(options), railway: await railway(options),
    nse: { status: 'not_supplied' },
    evidenceLimits: [
      'Database rows are retained metadata, not request logs; operations absent after retention/deletion cannot be reconstructed. Message operation fingerprints join message rows to receipts; no message bodies or request hashes are emitted.',
      'All bindings and inbox counters are current collection-time state. Account-detached installations have user_id NULL and cannot be attributed from this allowlist; retain before/after receipts to support W-S.',
      'Queries scope account IDs; they do not prove authentication, API authorization, identity/avatar presentation, filters, snapshot-token actions or a phone journey. Other group members are excluded from message inventory; account counts may include their unread messages.',
      'Delivery attempts/state are retained latest state. No historical APS payload is stored in push_deliveries. Provider acceptance is not NSE execution, delivery, sound, wake or lock-screen presentation.',
      'Optional NSE input is supplied recorder evidence, not independently collected phone proof; timestamp pairing is inference without a recorded shared event ID. Diagnostic evidence does not accept a clean install.',
      'Explicit post IDs must be controlled fixtures. Audit projection omits actor identity; actor tier alone does not prove use of the supplied root. Deleted rows/media stages may be absent. Registry cleanup completion does not independently prove byte absence in storage.',
      'Explicit profile report UUIDs emit only controlled reporter/subject metadata and window-bounded resolution audit. Privileged actor/session MD5 fingerprints are correlation labels, not authentication proof; privately compare them with the verified supplied root actor/session. A missing audit is not a pass, and report status alone does not prove persistence of the best-effort audit.',
      'Every truncated/unavailable section is incomplete evidence. Split the named window or investigate the safe database code; do not interpret empty, truncated or unavailable output as a pass.',
    ] };
  if (options.nseFile) {
    const input = JSON.parse(await readFile(options.nseFile, 'utf8'));
    const entries = Array.isArray(input.entries) ? input.entries : [];
    const rows = entries.map((r) => sanitizeNse(r, options)).filter(Boolean);
    result.nse = { status: 'supplied_recorder', sourceDigest: fingerprint(await readFile(options.nseFile)),
      truncated: rows.length > options.limit, rows: rows.slice(0, options.limit), accountAttribution: 'Owner-supplied recorder; not independently verified.' };
  }
  await writeFile(options.out, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  const incomplete = Object.values(database).some((v) => v && typeof v === 'object' && (v.status === 'unavailable' || v.truncated))
    || result.health.status === 'unavailable' || result.health.matchesExpected === false
    || (result.health.status === 'observed' && (result.health.httpStatus !== 200 || result.health.health !== 'ok'))
    || result.railway.status === 'unavailable' || result.railway.deployments?.some((v) => v.status === 'unavailable' || v.http?.truncated || v.runtime?.truncated)
    || result.nse.truncated === true;
  process.stdout.write(`${JSON.stringify({ run: options.run, readOnly: database.readOnly, incomplete: !!incomplete, outputWritten: true })}\n`);
  if (incomplete) process.exitCode = 2;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => { process.stderr.write('Correlation failed; no raw error or credential is printed. Verify arguments, local credentials and output destination.\n'); process.exitCode = 1; });
}
