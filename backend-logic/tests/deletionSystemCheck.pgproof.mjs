// REFINEMENT #2752: migration 73 (automatic deletion verification) on a disposable PG17. Synthetic rows only.
// Proves: the evidence function's counts (a copy still in storage, references, staff retention, a legal hold, a
// child-safety record) with no subject id out; the system record path's guards (open item only, revision, the
// 30-day window, all five categories passed, findings shape) and its system audit entry; grants; the verify SQL;
// the rollback keeps the evidence.
//   node tests/deletionSystemCheck.pgproof.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const migration = read('../scripts/sql/PLATFORM_SWEEP_2026-11-24_73_automatic_deletion_verification.sql');
const rollback = read('../scripts/sql/PLATFORM_SWEEP_2026-11-24_73_automatic_deletion_verification.rollback.sql');
const verify = read('../scripts/sql/PLATFORM_SWEEP_2026-11-24_73_automatic_deletion_verification.verify.sql');
const box = await startDisposablePostgres('deletion-system-check', { image: 'postgres:17' });
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
const UID = 9001;
const cats = ['managed_media', 'staff_records', 'backups', 'provider_derivatives', 'historical_copies'];
const check = (status = 'pass') => ({ version: 'system-check-v1', checked_at: '2026-12-20T12:00:00Z', categories: Object.fromEntries(cats.map((c) => [c, { status }])) });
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

  await proof('migration 73 applies over the live person path; the verify SQL is all true', async () => {
    await db.query(migration);
    const row = await one(verify);
    assert.deepEqual(Object.entries(row).filter(([, v]) => v !== true), []);
  });
  const evidence = async (request, m = manifest) => (await one('SELECT deletion_system_evidence_v1($1,$2::jsonb) e', [request, m])).e;

  await proof('a clean erasure: no copy in storage, CDN purged, nothing points to the account, no id out', async () => {
    const e = await evidence(1);
    assert.deepEqual(e.media, { step: 'completed', cdn_purged: true, objects: 2, still_stored: 0 });
    assert.deepEqual(e.references, { checked: 4, remaining: 0, incomparable: 1, unknown: 0 });
    assert.deepEqual(e.staff, { legal_hold: 0, security_30_days: 0, rights_90_days: 0, not_allowed: 0 });
    assert.deepEqual(e.historical, { legal_hold: 0, child_safety: false });
    assert.equal(e.subject, true);
    assert.doesNotMatch(JSON.stringify(e), new RegExp(String(UID)));
    // The second request's CDN purge generation (9) has not been processed (7).
    assert.equal((await evidence(2)).media.cdn_purged, false);
  });

  await proof('a copy still present: a ledger object still in Storage metadata is counted', async () => {
    await db.query("INSERT INTO storage.objects VALUES('media','a/2.jpg')");
    assert.equal((await evidence(1)).media.still_stored, 1);
    await db.query("DELETE FROM storage.objects");
  });

  await proof('references and staff records: remaining rows, retention inside policy, rows outside it, a legal hold', async () => {
    await db.query(`INSERT INTO rora_posts VALUES(${UID}); INSERT INTO notifications VALUES(${UID});
      INSERT INTO session VALUES('{"user":{"id":${UID}}}'); INSERT INTO verse_audit_events VALUES('{"target_user_id":"${UID}"}')`);
    assert.equal((await evidence(1)).references.remaining, 4);
    await db.query(`DELETE FROM rora_posts WHERE user_id=${UID}; DELETE FROM notifications WHERE user_id=${UID}; DELETE FROM session; DELETE FROM verse_audit_events`);
    const audit = await one(`INSERT INTO privilege_audit_log(actor_kind,action_type,target_type,target_id) VALUES('system','x','user','${UID}') RETURNING id`);
    assert.equal((await evidence(1)).staff.not_allowed, 1); // an audit row about the account without a retained control
    await db.query(`INSERT INTO admin_record_controls VALUES('audit',$1,ARRAY[${UID}],'reviewed','security_accountability',now()+interval '5 days'),
      ('note','n1',ARRAY[${UID}],'reviewed','rights_compliance',now()+interval '50 days'),
      ('note','n2',ARRAY[${UID}],'reviewed','rights_compliance',now()-interval '1 day')`, [String(audit.id)]);
    assert.deepEqual((await evidence(1)).staff, { legal_hold: 0, security_30_days: 1, rights_90_days: 1, not_allowed: 1 });
    await db.query(`UPDATE admin_record_controls SET state='held' WHERE record_key='n2'`);
    const held = await evidence(1);
    assert.deepEqual(held.staff, { legal_hold: 1, security_30_days: 1, rights_90_days: 1, not_allowed: 0 });
    assert.deepEqual(held.historical, { legal_hold: 1, child_safety: false });
    await db.query('DELETE FROM admin_record_controls; DELETE FROM privilege_audit_log');
  });

  await proof('a child-safety record is present/absent only; vendor tests do not count', async () => {
    await db.query(`INSERT INTO child_safety_known_content_evidence VALUES(${UID},true)`);
    assert.equal((await evidence(1)).historical.child_safety, false);
    await db.query(`INSERT INTO child_safety_cases VALUES('user','${UID}')`);
    assert.equal((await evidence(1)).historical.child_safety, true);
    await db.query('DELETE FROM child_safety_cases; DELETE FROM child_safety_known_content_evidence');
  });

  await proof('a manifest entry the schema lacks is unknown (an unreadable check); an empty manifest is refused', async () => {
    const m = JSON.stringify([...JSON.parse(manifest), { table: 'no_such_table', column: 'user_id' }]);
    assert.equal((await evidence(1, m)).references.unknown, 1);
    await refused('SELECT deletion_system_evidence_v1(1,$1::jsonb)', ['[]'], /deletion_manifest_required/);
    await refused('SELECT deletion_system_evidence_v1(99,$1::jsonb)', [manifest], /deletion_verification_not_found/);
    await db.query('DELETE FROM account_erasure_ledger WHERE request_id=2');
    assert.deepEqual(Object.keys(await evidence(2)).sort(), ['media', 'subject']);
    await db.query(`INSERT INTO account_erasure_ledger VALUES(${UID + 1},2)`);
  });

  const record = (request, revision, outcome, c, due = null, findings = null) =>
    one('SELECT record_system_deletion_verification_v1($1,$2,$3,$4::jsonb,$5::timestamptz,$6::jsonb) r',
      [request, revision, outcome, JSON.stringify(c), due, findings == null ? null : JSON.stringify(findings)]);
  const row = (id) => one('SELECT * FROM account_deletion_verifications WHERE request_id=$1', [id]);
  const audits = async () => (await one("SELECT count(*)::int n FROM privilege_audit_log WHERE action_type='account_deletion_verification'")).n;

  await proof('waiting: outcome and due recorded, revision and alert kept, no audit; the window refuses an early verify', async () => {
    const waiting = check(); waiting.categories.provider_derivatives = { status: 'waiting', until: 'x' };
    await record(2, 1, 'waiting', waiting, new Date(Date.now() + 20 * 86400000).toISOString());
    const r = await row(2);
    assert.equal(r.system_outcome, 'waiting'); assert.equal(Number(r.revision), 1); assert.notEqual(r.alerted_at, null); assert.equal(r.state, 'pending');
    assert.equal(await audits(), 0);
    await refused('SELECT record_system_deletion_verification_v1(2,1,$1,$2::jsonb)', ['verified', JSON.stringify(check())], /deletion_verification_window_open/);
    await refused('SELECT record_system_deletion_verification_v1(2,1,$1,$2::jsonb,$3)', ['waiting', JSON.stringify(check()), new Date(Date.now() - 1000).toISOString()], /deletion_verification_invalid/);
  });

  await proof('exception: announced once (alerted_at cleared on the first exception only), rechecked later', async () => {
    const due = new Date(Date.now() + 86400000).toISOString();
    const bad = check(); bad.categories.backups = { status: 'exception', reason: 'backup_listing_unreadable' };
    await record(2, 1, 'exception', bad, due);
    assert.equal((await row(2)).alerted_at, null);
    await db.query("UPDATE account_deletion_verifications SET alerted_at=now() WHERE request_id=2");
    await record(2, 1, 'exception', bad, due);
    assert.notEqual((await row(2)).alerted_at, null);
    assert.equal(await audits(), 0);
  });

  await proof('verify refuses a category that did not pass, a wrong revision, and bad shapes', async () => {
    const one4 = check(); one4.categories.backups = { status: 'exception' };
    await refused('SELECT record_system_deletion_verification_v1(1,1,$1,$2::jsonb)', ['verified', JSON.stringify(one4)], /deletion_verification_invalid/);
    await refused('SELECT record_system_deletion_verification_v1(1,7,$1,$2::jsonb)', ['verified', JSON.stringify(check())], /deletion_verification_changed/);
    const four = check(); delete four.categories.backups;
    await refused('SELECT record_system_deletion_verification_v1(1,1,$1,$2::jsonb)', ['verified', JSON.stringify(four)], /deletion_verification_invalid/);
    await refused('SELECT record_system_deletion_verification_v1(1,1,$1,$2::jsonb)', ['approved', JSON.stringify(check())], /deletion_verification_invalid/);
    for (const f of [{}, { managed_media: 0 }, { managed_media: 'x' }, { elsewhere: 1 }, { managed_media: 1000001 }, { managed_media: 1.5 }]) {
      await refused('SELECT record_system_deletion_verification_v1(1,1,$1,$2::jsonb,NULL,$3::jsonb)', ['copies_found', JSON.stringify(check()), JSON.stringify(f)], /deletion_verification_invalid/);
    }
  });

  await proof('verified by the system after the window: no person, a system audit entry with the checks, no ids', async () => {
    const r = (await record(1, 1, 'verified', check())).r;
    assert.equal(r.state, 'verified'); assert.equal(r.verified_by, null); assert.equal(r.system_outcome, 'verified'); assert.equal(Number(r.revision), 2);
    const a = await one("SELECT * FROM privilege_audit_log WHERE action_type='account_deletion_verification'");
    assert.equal(a.actor_kind, 'system'); assert.equal(a.actor_account_id, null); assert.equal(a.target_id, 'deletion-verification:1');
    assert.equal(a.payload.verifier, 'system_check'); assert.deepEqual(Object.keys(a.payload.checks).sort(), [...cats].sort());
    assert.doesNotMatch(JSON.stringify(a.payload), new RegExp(String(UID)));
    // Already decided: the system never acts again.
    await refused('SELECT record_system_deletion_verification_v1(1,2,$1,$2::jsonb)', ['verified', JSON.stringify(check())], /deletion_verification_changed/);
  });

  await proof('copies_found: findings merged, revision bumped, alert cleared, audited; a person can still decide after', async () => {
    const found = check(); found.categories.managed_media = { status: 'copies_found', still_stored: 2 };
    const r = (await record(2, 1, 'copies_found', found, null, { managed_media: 2 })).r;
    assert.equal(r.state, 'copies_found'); assert.deepEqual(r.copy_findings, { managed_media: 2 }); assert.equal(r.alerted_at, null);
    assert.equal(r.system_check_due_at, null); assert.equal(await audits(), 2);
    await refused('SELECT record_system_deletion_verification_v1(2,2,$1,$2::jsonb,$3)', ['waiting', JSON.stringify(check()), new Date(Date.now() + 1e6).toISOString()], /deletion_verification_changed/);
    await db.query("INSERT INTO privileged_accounts VALUES('00000000-0000-0000-0000-000000000001','active','root',null)");
    const person = await one("SELECT record_deletion_verification_v1('00000000-0000-0000-0000-000000000001',2,2,'verified') r");
    assert.equal(person.r.state, 'verified'); assert.equal(person.r.verified_by, '00000000-0000-0000-0000-000000000001');
  });

  await proof('grants: the backend role executes both functions and reads the listing; anon and authenticated cannot', async () => {
    await db.query('SET ROLE service_role');
    assert.equal((await db.query('SELECT * FROM recovery_point_listing')).rowCount, 0);
    assert.equal((await evidence(1)).subject, true);
    await refused("INSERT INTO recovery_point_listing VALUES(1,now(),0,null,null,'not_configured',null,null,false)", [], /permission denied/);
    await db.query('RESET ROLE');
    for (const role of ['anon', 'authenticated']) {
      await db.query(`SET ROLE ${role}`);
      await refused('SELECT deletion_system_evidence_v1(1,$1::jsonb)', [manifest], /permission denied/);
      await refused("SELECT record_system_deletion_verification_v1(1,1,'verified','{}'::jsonb)", [], /permission denied/);
      await refused('SELECT * FROM recovery_point_listing', [], /permission denied/);
      await db.query('RESET ROLE');
    }
    await refused("INSERT INTO recovery_point_listing VALUES(1,now(),0,null,null,'listed',null,'2026-01-01',false)", [], /check constraint/);
  });

  await proof('rollback removes the system paths and the listing; the evidence columns and verified rows stay', async () => {
    await db.query(rollback);
    assert.equal((await one("SELECT to_regprocedure('public.deletion_system_evidence_v1(bigint,jsonb)') f")).f, null);
    assert.equal((await one("SELECT to_regclass('public.recovery_point_listing') t")).t, null);
    const r = await row(1);
    assert.equal(r.state, 'verified'); assert.equal(r.system_outcome, 'verified');
    assert.equal(await audits(), 3); // two system entries and the person's
  });
  process.stdout.write(`deletionSystemCheck.pgproof: ${checks}/${checks} PASS\n`);
} finally {
  await db.end().catch(() => {});
  await box.stop();
}
