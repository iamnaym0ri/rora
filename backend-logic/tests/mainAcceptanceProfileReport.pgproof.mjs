import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { collectDatabase, parseOptions } from '../scripts/mainAcceptanceCorrelationReadonly.mjs';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const md5 = (v) => createHash('md5').update(v).digest('hex');
const options = parseOptions(['--run', 'W-M-synthetic-proof', '--start', '2026-10-05T20:00:00Z', '--end', '2026-10-05T20:10:00Z',
  '--accounts', '28,30', '--report-ids', [1, 2, 3, 4, 5].map(uuid).join(','), '--out', '/tmp/not-written.json']);
const db = await startDisposablePostgres('main-report-correlation');
const client = new pg.Client({ connectionString: db.connectionString });
try {
  await client.connect();
  await client.query(`CREATE TABLE content_reports(id uuid PRIMARY KEY,reporter_user_id bigint,subject_type text,subject_id text,status text,
    created_at timestamptz,resolved_at timestamptz,resolved_by uuid,details text);
    CREATE TABLE privilege_audit_log(id uuid PRIMARY KEY,actor_kind text,actor_tier text,action_type text,target_type text,target_id text,
    created_at timestamptz,actor_account_id uuid,session_id uuid,payload jsonb);`);
  // Only 1 is the named controlled profile report. 2/3 cross the account
  // boundary, 4 is a different subject type, 5 is outside the named window,
  // and 6 is controlled but not in the explicit fixture allowlist.
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const at = n === 5 ? '2026-10-05T19:00:00Z' : '2026-10-05T20:01:00Z';
    await client.query('INSERT INTO content_reports VALUES($1,$2,$3,$4,$5,$6,$6,$7,$8)',
      [uuid(n), n === 3 ? 99 : 28, n === 4 ? 'post' : 'user_profile', n === 2 ? '99' : '30', 'resolved_no_action', at, uuid(90), 'PRIVATE NOTE']);
    await client.query('INSERT INTO privilege_audit_log VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [uuid(10 + n), 'privileged_account', 'root', 'report_resolved', 'content', uuid(n), at, uuid(90), uuid(91), { secret: 'PRIVATE PAYLOAD' }]);
  }
  // The exclusive upper bound must not include a second resolution attempt.
  await client.query('INSERT INTO privilege_audit_log VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [uuid(30), 'privileged_account', 'root', 'report_resolved', 'content', uuid(1), options.end, uuid(90), uuid(91), {}]);
  const result = await collectDatabase(options, client);
  assert.equal(result.readOnly, true);
  assert.equal(result.profileReportsNow.status, 'observed');
  assert.equal(result.profileReportAudit.status, 'observed');
  assert.deepEqual(result.profileReportsNow.rows.map((r) => r.id), [uuid(1)]);
  assert.deepEqual(result.profileReportAudit.rows.map((r) => r.target_id), [uuid(1)]);
  assert.equal(result.profileReportsNow.rows[0].resolved_by_fingerprint, md5(uuid(90)));
  assert.equal(result.profileReportAudit.rows[0].actor_fingerprint, md5(uuid(90)));
  assert.equal(result.profileReportAudit.rows[0].session_fingerprint, md5(uuid(91)));
  const text = JSON.stringify(result);
  for (const secret of ['PRIVATE', uuid(90), uuid(91)]) assert.equal(text.includes(secret), false);
  assert.equal((await client.query('SELECT count(*)::int AS count FROM content_reports')).rows[0].count, 6);
  process.stdout.write('PASS controlled profile report scope, window bounds, audit fingerprints, privacy and read-only behavior\n');
} finally {
  await client.end();
  db.stop();
}
