// REFINEMENT 2.2.19z.5 (#2780): migration 74 (the system re-check after a recorded remediation) on a disposable PG17,
// over migration 73 and the live person path. Synthetic rows only. Proves: a remediation is recorded only on the
// system's own copies_found finding with nobody deciding since (revision, latest decision), with a shape-checked,
// id-free record and a system audit entry, and makes the item due; the re-check runs only after that remediation and
// when due, reopens the item as waiting (or exception, alerted once), verifies only after the 30-day window with all
// five categories passed, or keeps copies_found (alerted again, not due); a person's decision in between wins; grants;
// the verify SQL; the rollback keeps what was recorded.
//   node tests/deletionRecheck.pgproof.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const m73 = read('../scripts/sql/PLATFORM_SWEEP_2026-11-24_73_automatic_deletion_verification.sql');
const migration = read('../scripts/sql/PLATFORM_SWEEP_2026-11-24_74_deletion_recheck_after_remediation.sql');
const rollback = read('../scripts/sql/PLATFORM_SWEEP_2026-11-24_74_deletion_recheck_after_remediation.rollback.sql');
const verify = read('../scripts/sql/PLATFORM_SWEEP_2026-11-24_74_deletion_recheck_after_remediation.verify.sql');
const box = await startDisposablePostgres('deletion-recheck', { image: 'postgres:17' });
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
const UID = 9001;
const cats = ['managed_media', 'staff_records', 'backups', 'provider_derivatives', 'historical_copies'];
const check = (status = 'pass') => ({ version: 'system-check-v1', checked_at: '2026-12-20T12:00:00Z', categories: Object.fromEntries(cats.map((c) => [c, { status }])) });
const ROOT = '00000000-0000-0000-0000-000000000001';
try {
  await db.connect();
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const proof = async (name, fn) => { await fn(); checks++; process.stdout.write(`PASS ${name}\n`); };
  const refused = async (sql, args, pattern) => {
    await db.query('BEGIN');
    let error; try { await db.query(sql, args); } catch (e) { error = e; }
    await db.query('ROLLBACK');
    assert.match(String(error?.message || ''), pattern);
  };
  await db.query(`
    DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE TABLE privileged_accounts(id uuid PRIMARY KEY,status text,tier text,linked_user_id bigint);
    CREATE TABLE account_deletion_requests(id bigint PRIMARY KEY,status text,purged_at timestamptz);
    CREATE TABLE account_deletion_verifications (
     request_id bigint PRIMARY KEY REFERENCES account_deletion_requests(id), completed_at timestamptz,
     inventory jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(inventory)='object'),
     state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','copies_found','verified')),
     copy_findings jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(copy_findings)='object'),
     revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), verified_by uuid REFERENCES privileged_accounts(id) ON DELETE SET NULL,
     verified_at timestamptz, alerted_at timestamptz, CHECK(state<>'verified' OR verified_at IS NOT NULL));
    GRANT SELECT,UPDATE,DELETE ON account_deletion_verifications TO service_role;
    CREATE TABLE privilege_audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_account_id uuid REFERENCES privileged_accounts(id),
     actor_tier text,action_type text NOT NULL,target_type text,target_id text,payload jsonb DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),
     actor_kind text NOT NULL DEFAULT 'privileged_account' CHECK(actor_kind IN ('privileged_account','unauthenticated','system')),
     CHECK((actor_kind='privileged_account' AND actor_account_id IS NOT NULL AND actor_tier IN ('mod','admin','root'))
      OR (actor_kind IN ('unauthenticated','system') AND actor_account_id IS NULL AND actor_tier IS NULL)));
    CREATE TABLE admin_record_controls(record_kind text,record_key text,subject_ids bigint[] DEFAULT '{}',state text,purpose text,expires_at timestamptz);
    CREATE TABLE user_case_notes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id bigint);
    CREATE TABLE account_erasure_ledger(user_id bigint PRIMARY KEY,request_id bigint);
    CREATE TABLE media_erasure_ledger(bucket text,object_key text,request_id bigint);
    CREATE TABLE media_removal_steps(kind text,entity_id text,completed_at timestamptz,purge_generation bigint);
    CREATE TABLE media_cache_invalidation(scope text,processed_generation bigint);
    CREATE SCHEMA storage; CREATE TABLE storage.objects(bucket_id text,name text);
    CREATE TABLE child_safety_known_content_evidence(uploader_user_id bigint,vendor_test boolean);
    CREATE TABLE child_safety_known_content_pending(uploader_user_id bigint,vendor_test boolean);
    CREATE TABLE child_safety_preserved_messages(sender_user_id bigint);
    CREATE TABLE child_safety_cases(subject_type text,subject_id text);
    CREATE TABLE child_safety_preservations(subject_type text,subject_id text);
    CREATE TABLE session(sess json);
    CREATE TABLE verse_audit_events(metadata jsonb);
    CREATE TABLE rora_posts(user_id bigint); CREATE TABLE notifications(user_id integer); CREATE TABLE inbox_events(user_id uuid);
  `);
  await db.query(read('./fixtures/recordDeletionVerificationLive-2026-11-24.sql'));
  const manifest = JSON.stringify([{ table: 'rora_posts', column: 'user_id' }, { table: 'notifications', column: 'user_id' },
    { table: 'inbox_events', column: 'user_id' }, { table: 'account_erasure_ledger', column: 'user_id' }]);
  // Request 1: completed 31 days ago; 2: completed 10 days ago.
  await db.query(`INSERT INTO account_deletion_requests VALUES(1,'purged',now()-interval '31 days'),(2,'purged',now()-interval '10 days');
    INSERT INTO account_deletion_verifications(request_id,completed_at,alerted_at) VALUES(1,now()-interval '31 days',now()-interval '30 days'),(2,now()-interval '10 days',now()-interval '9 days');
    INSERT INTO account_erasure_ledger VALUES(${UID},1),(${UID + 1},2);
    INSERT INTO media_erasure_ledger VALUES('media','a/1.jpg',1),('media','a/2.jpg',1);
    INSERT INTO media_removal_steps VALUES('account','1',now(),5),('account','2',now(),9);
    INSERT INTO media_cache_invalidation VALUES('media',7);
    INSERT INTO rora_posts VALUES(1),(2); INSERT INTO notifications VALUES(3);`);

  // Above: 1 completed 31 days ago, 2 completed 10 days ago (both alerted). Here: 3 and 4, completed 10 days ago.
  await db.query(`INSERT INTO account_deletion_requests VALUES(3,'purged',now()-interval '10 days'),(4,'purged',now()-interval '10 days');
    INSERT INTO account_deletion_verifications(request_id,completed_at,alerted_at) VALUES(3,now()-interval '10 days',now()),(4,now()-interval '10 days',now());
    INSERT INTO privileged_accounts VALUES('${ROOT}','active','root',null);`);
  await db.query(m73);

  const sys = (request, revision, outcome, c, due = null, findings = null) =>
    one('SELECT record_system_deletion_verification_v1($1,$2,$3,$4::jsonb,$5::timestamptz,$6::jsonb) r',
      [request, revision, outcome, JSON.stringify(c), due, findings == null ? null : JSON.stringify(findings)]);
  const remediate = (request, revision, r) => one('SELECT record_deletion_remediation_v1($1,$2,$3::jsonb) r', [request, revision, JSON.stringify(r)]);
  const recheck = (request, revision, outcome, c, due = null, findings = null) =>
    one('SELECT record_system_deletion_recheck_v1($1,$2,$3,$4::jsonb,$5::timestamptz,$6::jsonb) r',
      [request, revision, outcome, JSON.stringify(c), due, findings == null ? null : JSON.stringify(findings)]);
  const row = (id) => one('SELECT * FROM account_deletion_verifications WHERE request_id=$1', [id]);
  const lastAudit = (id) => one(`SELECT actor_kind, payload FROM privilege_audit_log WHERE target_id='deletion-verification:'||$1::text ORDER BY created_at DESC LIMIT 1`, [id]);
  const fix = { category: 'staff_records', rows: 3, disposition: 'anonymise', approved_by: 'owner', reference: '#2780 o3-outreach-drafts' };
  const found = () => { const c = check(); c.categories.staff_records = { status: 'copies_found', references_remaining: 3 }; return c; };
  const waiting = () => { const c = check(); c.categories.provider_derivatives = { status: 'waiting', until: 'x' }; return c; };
  const later = () => new Date(Date.now() + 20 * 86400000).toISOString();

  await proof('migration 74 applies over 73 and the live person path; the verify SQL is all true', async () => {
    await db.query(migration);
    const v = await one(verify);
    assert.deepEqual(Object.entries(v).filter(([, x]) => x !== true), []);
  });

  // The system finds copies on 1, 2 and 3; a person finds copies on 4.
  for (const id of [1, 2, 3]) await sys(id, 1, 'copies_found', found(), null, { staff_records: 3 });
  await one(`SELECT record_deletion_verification_v1('${ROOT}',4,1,'copies_found','staff_records',2) r`);
  // The alert job acknowledged each finding (alerted once).
  await db.query('UPDATE account_deletion_verifications SET alerted_at=now()');

  await proof('the re-check refuses an item with no recorded remediation (not due, wrong latest decision)', async () => {
    await refused('SELECT record_system_deletion_recheck_v1(2,2,$1,$2::jsonb,$3::timestamptz)', ['waiting', JSON.stringify(waiting()), later()], /deletion_verification_changed/);
  });

  await proof('a remediation is refused on a person\'s finding, a wrong revision, a category not found, and bad shapes', async () => {
    await refused('SELECT record_deletion_remediation_v1(4,2,$1::jsonb)', [JSON.stringify(fix)], /deletion_verification_changed/);
    await refused('SELECT record_deletion_remediation_v1(2,1,$1::jsonb)', [JSON.stringify(fix)], /deletion_verification_changed/);
    await refused('SELECT record_deletion_remediation_v1(2,2,$1::jsonb)', [JSON.stringify({ ...fix, category: 'managed_media' })], /deletion_remediation_invalid/);
    for (const bad of [{ ...fix, rows: 0 }, { ...fix, rows: '3' }, { ...fix, approved_by: 'agent' }, { ...fix, user_id: UID },
      { ...fix, reference: 'x'.repeat(81) }, { ...fix, category: 'elsewhere' }, { ...fix, disposition: 'DROP TABLE' }]) {
      await refused('SELECT record_deletion_remediation_v1(2,2,$1::jsonb)', [JSON.stringify(bad)], /deletion_remediation_invalid/);
    }
    await refused('SELECT record_deletion_remediation_v1(99,1,$1::jsonb)', [JSON.stringify(fix)], /deletion_verification_not_found/);
  });

  await proof('a recorded remediation: a system audit entry with the fix and the fixed findings, the item due now, nothing else changed', async () => {
    const r = (await remediate(2, 2, fix)).r;
    assert.equal(r.state, 'copies_found'); assert.equal(Number(r.revision), 2); assert.notEqual(r.system_check_due_at, null);
    assert.deepEqual(r.copy_findings, { staff_records: 3 }); assert.notEqual(r.alerted_at, null);
    const a = await lastAudit(2);
    assert.equal(a.actor_kind, 'system'); assert.equal(a.payload.action, 'remediated');
    assert.deepEqual(a.payload.remediation, fix); assert.deepEqual(a.payload.findings, { staff_records: 3 });
    assert.doesNotMatch(JSON.stringify(a.payload), new RegExp(String(UID)));
    // Recorded once: a second remediation is refused (the latest decision is now the remediation).
    await refused('SELECT record_deletion_remediation_v1(2,2,$1::jsonb)', [JSON.stringify(fix)], /deletion_verification_changed/);
  });

  await proof('the re-check after the fix: open again and waiting, revision bumped, findings moved into the check, alert kept, audited', async () => {
    await refused('SELECT record_system_deletion_recheck_v1(2,2,$1,$2::jsonb,$3::timestamptz)', ['waiting', JSON.stringify(found()), later()], /deletion_verification_invalid/);
    await refused('SELECT record_system_deletion_recheck_v1(2,2,$1,$2::jsonb)', ['verified', JSON.stringify(check())], /deletion_verification_window_open/);
    await refused('SELECT record_system_deletion_recheck_v1(2,2,$1,$2::jsonb,$3::timestamptz)', ['waiting', JSON.stringify(waiting()), new Date(Date.now() - 1000).toISOString()], /deletion_verification_invalid/);
    const r = (await recheck(2, 2, 'waiting', waiting(), later())).r;
    assert.equal(r.state, 'pending'); assert.equal(r.system_outcome, 'waiting'); assert.equal(Number(r.revision), 3);
    assert.deepEqual(r.copy_findings, {}); assert.deepEqual(r.system_check.remediated, { staff_records: 3 }); assert.notEqual(r.alerted_at, null);
    const a = await lastAudit(2);
    assert.equal(a.actor_kind, 'system'); assert.equal(a.payload.action, 'rechecked'); assert.equal(a.payload.outcome, 'waiting');
    assert.deepEqual(a.payload.remediated, { staff_records: 3 });
    // From here it is an ordinary open item: the normal path records it, the re-check path refuses it.
    await refused('SELECT record_system_deletion_recheck_v1(2,3,$1,$2::jsonb,$3::timestamptz)', ['waiting', JSON.stringify(waiting()), later()], /deletion_verification_changed/);
    await sys(2, 3, 'waiting', waiting(), later());
    assert.equal((await row(2)).state, 'pending');
  });

  await proof('a person who decides after the system\'s finding or after the fix wins: the system never touches the item', async () => {
    await remediate(3, 2, fix);
    await one(`SELECT record_deletion_verification_v1('${ROOT}',3,2,'copies_found','staff_records',1) r`);
    await refused('SELECT record_system_deletion_recheck_v1(3,3,$1,$2::jsonb,$3::timestamptz)', ['waiting', JSON.stringify(waiting()), later()], /deletion_verification_changed/);
    await refused('SELECT record_deletion_remediation_v1(3,3,$1::jsonb)', [JSON.stringify(fix)], /deletion_verification_changed/);
    assert.equal((await row(3)).state, 'copies_found');
  });

  await proof('still found after the fix: stays copies_found with the new counts, alerted again, not due; a new fix can be recorded', async () => {
    await remediate(1, 2, fix);
    const r = (await recheck(1, 2, 'copies_found', found(), null, { staff_records: 1 })).r;
    assert.equal(r.state, 'copies_found'); assert.deepEqual(r.copy_findings, { staff_records: 1 }); assert.equal(r.alerted_at, null);
    assert.equal(r.system_check_due_at, null); assert.equal(Number(r.revision), 3);
    assert.equal((await lastAudit(1)).payload.action, 'copies_found');
    await refused('SELECT record_system_deletion_recheck_v1(1,3,$1,$2::jsonb)', ['verified', JSON.stringify(check())], /deletion_verification_changed/);
    await remediate(1, 3, { ...fix, rows: 1 });
  });

  await proof('verified by the re-check only after the 30-day window with all five categories passed; no person, audited', async () => {
    const part = check(); part.categories.backups = { status: 'exception' };
    await refused('SELECT record_system_deletion_recheck_v1(1,3,$1,$2::jsonb)', ['verified', JSON.stringify(part)], /deletion_verification_invalid/);
    const r = (await recheck(1, 3, 'verified', check())).r;
    assert.equal(r.state, 'verified'); assert.equal(r.verified_by, null); assert.notEqual(r.verified_at, null); assert.deepEqual(r.copy_findings, {});
    assert.equal((await lastAudit(1)).payload.outcome, 'verified');
  });

  await proof('grants: the backend role records remediations and re-checks; anon and authenticated cannot; the helper is internal', async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      await db.query(`SET ROLE ${role}`);
      await refused('SELECT deletion_verification_last_decision_v1(1)', [], /permission denied/);
      if (role !== 'service_role') {
        await refused('SELECT record_deletion_remediation_v1(1,1,$1::jsonb)', [JSON.stringify(fix)], /permission denied/);
        await refused("SELECT record_system_deletion_recheck_v1(1,1,'waiting','{}'::jsonb)", [], /permission denied/);
      } else {
        await refused('SELECT record_deletion_remediation_v1(4,2,$1::jsonb)', [JSON.stringify(fix)], /deletion_verification_changed/);
      }
      await db.query('RESET ROLE');
    }
  });

  await proof('rollback drops the three functions; what was recorded stays', async () => {
    const audits = (await one("SELECT count(*)::int n FROM privilege_audit_log")).n;
    await db.query(rollback);
    for (const f of ['record_deletion_remediation_v1(bigint,bigint,jsonb)', 'record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)', 'deletion_verification_last_decision_v1(bigint)']) {
      assert.equal((await one(`SELECT to_regprocedure('public.${f}') f`)).f, null);
    }
    assert.equal((await row(1)).state, 'verified'); assert.equal((await row(2)).state, 'pending');
    assert.equal((await one("SELECT count(*)::int n FROM privilege_audit_log")).n, audits);
  });
  process.stdout.write(`deletionRecheck.pgproof: ${checks}/${checks} PASS\n`);
} finally {
  await db.end().catch(() => {});
  await box.stop();
}
