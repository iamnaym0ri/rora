// MAIN-B5 C5-6.1: the report-reason migration, exercised ONLY on the disposable
// PostgreSQL helper. The table is the live content_reports shape (catalog read
// 2026-10-17): columns, every CHECK, the resolved_by FK, RLS and the B4 unique
// reporter/subject index.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { ALL_REASON_CODES } from '../moderationArch/shared/contracts.js';

const migration = readFileSync(new URL('../scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql', import.meta.url), 'utf8');
const rollback = readFileSync(new URL('../scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.rollback.sql', import.meta.url), 'utf8');
const db = await startDisposablePostgres('b5-report-reasons', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const insert = (reporter, reason, details = null) => db.query(
  `INSERT INTO content_reports(reporter_user_id, subject_type, subject_id, origin_architecture, reason_code, details)
   VALUES ($1, 'post', $2, 'verse', $3, $4) RETURNING id`, [reporter, String(1000 + reporter), reason, details]);
const rejects = async (promise, code) => assert.equal((await promise.then(() => null, (error) => error))?.code, code);
const reasonCheck = async () => (await db.query(`SELECT convalidated, pg_get_constraintdef(oid) def FROM pg_constraint
  WHERE conrelid = 'public.content_reports'::regclass AND conname = 'content_reports_reason_code_check'`)).rows[0];

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE privileged_accounts(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    CREATE TABLE content_reports(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_user_id bigint, reporter_subaccount_id bigint,
      subject_type text NOT NULL, subject_id text NOT NULL, origin_architecture text NOT NULL, verse_type text,
      reason_code text NOT NULL, details text, status text NOT NULL DEFAULT 'open',
      resolved_by uuid REFERENCES privileged_accounts(id), created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz,
      CONSTRAINT content_reports_origin_architecture_check CHECK (origin_architecture = ANY (ARRAY['main','verse'])),
      CONSTRAINT content_reports_reason_code_check CHECK (reason_code = ANY (ARRAY['illegal_content','csam','credible_threat','doxxing',
        'targeted_harassment','spam','coordinated_abuse','self_harm','misinformation','adult_policy_violation','impersonation','copyright','other'])),
      CONSTRAINT content_reports_status_check CHECK (status = ANY (ARRAY['open','under_review','resolved_action','resolved_no_action','escalated'])),
      CONSTRAINT content_reports_subject_type_check CHECK (subject_type = ANY (ARRAY['post','comment','seed_asset','main_dm_message',
        'verse_dm_message','verse_chat_message','user_profile','verse_profile'])));
    CREATE UNIQUE INDEX content_reports_reporter_subject_uidx ON content_reports(reporter_user_id, subject_type, subject_id) WHERE reporter_user_id IS NOT NULL;
    ALTER TABLE content_reports ENABLE ROW LEVEL SECURITY;
    GRANT ALL ON content_reports TO anon, authenticated, service_role;`);
  await insert(1, 'spam'); await insert(2, 'other', 'fixture words');

  await check('before: the live CHECK refuses both new codes', async () => {
    await rejects(insert(3, 'hate_speech'), '23514');
    await rejects(insert(3, 'violent_content'), '23514');
  });

  const before = (await db.query(`SELECT id, reason_code, details FROM content_reports ORDER BY reporter_user_id`)).rows;
  const aclBefore = (await db.query(`SELECT relacl::text acl, relrowsecurity rls FROM pg_class WHERE oid = 'public.content_reports'::regclass`)).rows[0];
  // R5 (iMac review): the catalog change commits on its own; validation runs
  // in a second transaction whose lock does not block writers.
  const second = migration.lastIndexOf('BEGIN;');
  await db.query(migration.slice(0, second));
  await check('after transaction 1: the widened CHECK is enforced for new rows, still NOT VALID', async () => {
    const row = await reasonCheck();
    assert.equal(row.convalidated, false);
    await insert(7, 'hate_speech');
    await db.query(`DELETE FROM content_reports WHERE reporter_user_id = 7`); // disposable fixture only
  });
  await check('transaction 2 validates under SHARE UPDATE EXCLUSIVE: a concurrent insert is not blocked', async () => {
    const a = new pg.Client({ connectionString: db.connectionString });
    const b = new pg.Client({ connectionString: db.connectionString });
    await a.connect(); await b.connect();
    try {
      await a.query('BEGIN');
      await a.query('ALTER TABLE public.content_reports VALIDATE CONSTRAINT content_reports_reason_code_check');
      const modes = (await b.query(`SELECT mode FROM pg_locks WHERE relation = 'public.content_reports'::regclass AND pid <> pg_backend_pid()`)).rows.map((r) => r.mode);
      assert.ok(modes.includes('ShareUpdateExclusiveLock'), modes.join(','));
      assert.ok(!modes.includes('AccessExclusiveLock'), modes.join(','));
      await b.query(`SET statement_timeout = '2s'`);
      await b.query(`INSERT INTO content_reports(reporter_user_id, subject_type, subject_id, origin_architecture, reason_code) VALUES (8, 'post', '1008', 'verse', 'spam')`);
      await a.query('COMMIT');
    } finally { await a.end(); await b.end(); }
    await db.query(`DELETE FROM content_reports WHERE reporter_user_id = 8`); // disposable fixture only
  });

  await check('after: CHECK is validated and equals ALL_REASON_CODES exactly', async () => {
    const row = await reasonCheck();
    assert.equal(row.convalidated, true);
    const codes = [...row.def.matchAll(/'([a-z_]+)'::text/g)].map((match) => match[1]).sort();
    // PLATFORM-SWEEP 18 (CS-3, owner 31 Oct) adds child_grooming on top of this migration; tests/reportReasonsContract
    // pins 18's list to the whole vocabulary, so this one is the vocabulary without that later addition.
    assert.deepEqual(codes, [...ALL_REASON_CODES].filter((code) => code !== 'child_grooming').sort());
  });
  await check('after: hate_speech and violent_content are accepted; an unknown code is still refused', async () => {
    await insert(3, 'hate_speech'); await insert(4, 'violent_content');
    await rejects(insert(5, 'invented_reason'), '23514');
  });
  await check('after: no existing row was rewritten; RLS, grants and the unique index are unchanged', async () => {
    const rows = (await db.query(`SELECT id, reason_code, details FROM content_reports WHERE reporter_user_id IN (1,2) ORDER BY reporter_user_id`)).rows;
    assert.deepEqual(rows, before);
    assert.deepEqual((await db.query(`SELECT relacl::text acl, relrowsecurity rls FROM pg_class WHERE oid = 'public.content_reports'::regclass`)).rows[0], aclBefore);
    await rejects(insert(1, 'spam'), '23505');
  });
  await check('migration is re-runnable (same end state)', async () => {
    await db.query(migration);
    assert.equal((await reasonCheck()).convalidated, true);
  });
  await check('rollback refuses, and changes nothing, while a new-code report exists', async () => {
    await rejects(db.query(rollback), 'P0001');
    assert.match((await reasonCheck()).def, /hate_speech/);
    assert.equal((await db.query(`SELECT count(*)::int n FROM content_reports`)).rows[0].n, 4);
  });
  await check('rollback restores the pre-B5 CHECK when no row uses a new code', async () => {
    await db.query(`DELETE FROM content_reports WHERE reason_code IN ('hate_speech','violent_content')`); // disposable fixture only
    await db.query(rollback);
    const row = await reasonCheck();
    assert.doesNotMatch(row.def, /hate_speech|violent_content/);
    await rejects(insert(6, 'hate_speech'), '23514');
  });
  process.stdout.write(`${checks} checks passed on disposable PostgreSQL\n`);
} finally {
  db.stop();
}
