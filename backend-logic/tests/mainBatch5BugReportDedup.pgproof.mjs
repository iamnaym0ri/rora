// MAIN-B5 C5-1.5 (review finding R1): the bug-report failure dedup index,
// exercised ONLY on the disposable PostgreSQL helper over the live
// bug_reports shape (catalog read 2026-10-18).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const migration = read('../scripts/sql/MAIN_B5_2026-10-18_bug_report_failure_dedup.sql');
const rollback = read('../scripts/sql/MAIN_B5_2026-10-18_bug_report_failure_dedup.rollback.sql');
const db = await startDisposablePostgres('b5-bug-dedup', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const rejects = async (promise, code) => assert.equal((await promise.then(() => null, (error) => error))?.code, code);
const failure = (op) => JSON.stringify({ failure: { operationType: 'comment_edit', operationId: op, surface: 'joined_feed.comments' } });
const insertSql = `INSERT INTO bug_reports(reporter_user_id, title, description, category, attachments) VALUES ($1, 't', 'd', 'feature_broken', $2::jsonb) RETURNING id`;

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE bug_reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_user_id bigint, reporter_account_id uuid,
      title text, description text, category text, severity_level text, status text DEFAULT 'open', attachments jsonb,
      created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), first_viewed_at timestamptz, assigned_to uuid);
    CREATE INDEX idx_bug_reports_reporter ON bug_reports(reporter_user_id) WHERE reporter_user_id IS NOT NULL;
    ALTER TABLE bug_reports ENABLE ROW LEVEL SECURITY;
    GRANT ALL ON bug_reports TO service_role;
    INSERT INTO bug_reports(reporter_user_id, title, description, category, attachments) VALUES
      (30, 'a', 'b', 'feature_broken', NULL), (30, 'a', 'b', 'feature_broken', '{"impact":"blocked"}'), (NULL, 'a', 'b', 'visual_glitch', NULL);`);

  await check('preflight refuses, changing nothing, when duplicate failure groups exist', async () => {
    await db.query(insertSql, [41, failure('op-dupe')]); await db.query(insertSql, [41, failure('op-dupe')]);
    await rejects(db.query(migration), 'P0001');
    assert.equal((await one(`SELECT to_regclass('public.bug_reports_failure_operation_uidx') idx`)).idx, null);
    await db.query(`DELETE FROM bug_reports WHERE reporter_user_id = 41`); // disposable fixture only
  });
  await db.query(migration);
  await check('index exists and is valid; existing reports untouched', async () => {
    const row = await one(`SELECT indisvalid, indisunique FROM pg_index WHERE indexrelid = 'public.bug_reports_failure_operation_uidx'::regclass`);
    assert.deepEqual([row.indisvalid, row.indisunique], [true, true]);
    assert.equal((await one(`SELECT count(*)::int n FROM bug_reports`)).n, 3);
  });
  await check('one report per account per failed operation; other accounts, operations and ordinary reports unaffected', async () => {
    await db.query(insertSql, [30, failure('op-1')]);
    await rejects(db.query(insertSql, [30, failure('op-1')]), '23505');
    await db.query(insertSql, [41, failure('op-1')]);
    await db.query(insertSql, [30, failure('op-2')]);
    await db.query(insertSql, [30, null]); await db.query(insertSql, [30, null]);
    await db.query(insertSql, [null, failure('op-1')]); await db.query(insertSql, [null, failure('op-1')]);
  });
  await check('two concurrent submissions of one failure: exactly one row, the other 23505', async () => {
    const clients = await Promise.all([0, 1].map(async () => { const c = new pg.Client({ connectionString: db.connectionString }); await c.connect(); return c; }));
    try {
      const outcomes = await Promise.allSettled(clients.map((c) => c.query(insertSql, [30, failure('op-race')])));
      assert.deepEqual(outcomes.map((o) => o.status).sort(), ['fulfilled', 'rejected']);
      assert.equal(outcomes.find((o) => o.status === 'rejected').reason.code, '23505');
      assert.equal((await one(`SELECT count(*)::int n FROM bug_reports WHERE attachments->'failure'->>'operationId' = 'op-race'`)).n, 1);
    } finally { await Promise.all(clients.map((c) => c.end())); }
  });
  await check('migration re-runs; rollback drops only the index', async () => {
    await db.query(migration);
    const before = (await one(`SELECT count(*)::int n FROM bug_reports`)).n;
    await db.query(rollback);
    assert.equal((await one(`SELECT to_regclass('public.bug_reports_failure_operation_uidx') idx`)).idx, null);
    assert.equal((await one(`SELECT count(*)::int n FROM bug_reports`)).n, before);
  });
  process.stdout.write(`${checks} checks passed on disposable PostgreSQL\n`);
} finally {
  db.stop();
}
