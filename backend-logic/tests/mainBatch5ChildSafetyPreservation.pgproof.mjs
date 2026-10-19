// MAIN-B5 C5-6.7 (B5-06.7, owner decision 2026-10-18, CSAM option A part 3):
// migration D6 on the disposable PostgreSQL helper, beside the LIVE byte-removal
// gate, storage fence and child-safety case functions
// (tests/fixtures/mainBatch5LiveMediaRemovalGate.sql, read 2026-10-18).
// Fixture rows only: no real report, content or media is used.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const migration = read('../scripts/sql/MAIN_B5_2026-10-18_child_safety_preservation.sql');
const rollback = read('../scripts/sql/MAIN_B5_2026-10-18_child_safety_preservation.rollback.sql');
const live = read('./fixtures/mainBatch5LiveMediaRemovalGate.sql');
const db = await startDisposablePostgres('b5-child-safety-preservation', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const refusal = async (promise) => promise.then(() => null, (error) => error);
const ADMIN = '00000000-0000-4000-8000-0000000000a1', MOD = '00000000-0000-4000-8000-0000000000b2';
const REPORT = '00000000-0000-4000-8000-000000000c01', SPAM = '00000000-0000-4000-8000-000000000c02';
const removal = (bucket, key) => db.query(`SELECT begin_media_storage_removal_v1($1, $2) r`, [bucket, key]);
const gateDef = async () => (await one(`SELECT pg_get_functiondef('public.begin_media_storage_removal_v1(text,text,text,text,uuid)'::regprocedure) d, proacl::text acl, prosecdef FROM pg_proc WHERE proname = 'begin_media_storage_removal_v1'`));

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE TABLE privileged_accounts(id uuid PRIMARY KEY, status text, tier text);
    CREATE TABLE child_safety_cases(case_reference text PRIMARY KEY CHECK (case_reference ~ '^RORA-[0-9a-f-]{36}$'), subject_type text, subject_id text,
      state text NOT NULL DEFAULT 'open', opened_at timestamptz DEFAULT now(), opened_by uuid REFERENCES privileged_accounts(id), assigned_to uuid, assessment_ref text,
      external_report_status text NOT NULL DEFAULT 'not_reported', external_report_reference text, external_reported_at timestamptz, acknowledgment_reference text,
      acknowledged_at timestamptz, reported_by uuid, resolved_at timestamptz, resolution text, updated_at timestamptz DEFAULT now(), origin text, resolved_by uuid, acknowledged_by uuid);
    CREATE TABLE content_reports(id uuid PRIMARY KEY, subject_type text, subject_id text, reason_code text, status text, created_at timestamptz DEFAULT now());
    CREATE TABLE rora(id integer PRIMARY KEY, username text, name text, email text, password text, email_enc text, email_verified boolean, created_via text,
      created_at timestamptz, last_login_at timestamptz, birth_date date, age_band text, is_minor boolean);
    CREATE TABLE rora_posts(id bigint PRIMARY KEY, user_id integer, text_content text, media jsonb, metadata jsonb, created_at timestamptz DEFAULT now());
    CREATE TABLE rora_comments(id bigint PRIMARY KEY, post_id bigint, user_id integer, text text, created_at timestamptz DEFAULT now());
    CREATE TABLE owned_media_objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket text, object_key text, owner_user_id bigint, audience text DEFAULT 'owner',
      created_at timestamptz DEFAULT now(), deleted_at timestamptz, provenance text DEFAULT 'upload', legacy_urls text[] DEFAULT '{}');
    CREATE TABLE media_storage_references(bucket text, object_key text, source_table text, source_id text, owner_user_id bigint, scope_id text, active boolean);
    CREATE TABLE media_storage_fences(bucket text, object_key text, epoch bigint NOT NULL DEFAULT 0, state text NOT NULL DEFAULT 'live', started_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (bucket, object_key));
    CREATE TABLE safety_media_holds(case_reference text, bucket text, object_key text, assessment_ref text, report_reference text, reported_at timestamptz, expires_at timestamptz, review_at timestamptz);
    CREATE TABLE copyright_media_holds(case_reference text, bucket text, object_key text, assessment_ref text, review_at timestamptz, expires_at timestamptz);
    CREATE TABLE account_deletion_requests(id bigint, cleanup_user_id bigint, claim_token uuid, status text, purge_after timestamptz);
    CREATE TABLE main_message_participants(thread_id bigint, closed_at timestamptz);
    CREATE TABLE media_removal_steps(kind text, entity_id text, completed_at timestamptz);
    GRANT SELECT ON child_safety_cases TO service_role;`);
  await db.query(live);
  await db.query(`INSERT INTO privileged_accounts VALUES ('${ADMIN}','active','admin'), ('${MOD}','active','mod');
    INSERT INTO rora VALUES (70, 'fixture_uploader', 'Fixture', 'u@example.invalid', 'secret-hash', 'enc:fixture', true, 'email', now() - interval '9 days', now(), '2000-01-01', 'adult', false);
    INSERT INTO rora_posts VALUES (501, 70, 'fixture caption', '[{"url":"/media/owned/x"}]', '{"k":"v"}');
    INSERT INTO owned_media_objects(bucket, object_key, owner_user_id) VALUES ('rora-media', 'posts/70/a.jpg', 70), ('rora-media', 'posts/70/b.mp4', 70), ('rora-media', 'posts/71/other.jpg', 71);
    INSERT INTO media_storage_references VALUES ('rora-media','posts/70/a.jpg','rora_posts','501',70,NULL,true), ('rora-media','posts/70/b.mp4','rora_posts','501',70,NULL,true),
      ('rora-media','posts/71/other.jpg','rora_posts','777',71,NULL,false);
    INSERT INTO content_reports VALUES ('${REPORT}', 'post', '501', 'csam', 'resolved_action'), ('${SPAM}', 'post', '501', 'spam', 'open');`);
  const before = await gateDef();
  await db.query(migration);
  const caseRef = (await one(`SELECT open_child_safety_case_v1('${ADMIN}', 'post', '501', 'content-report:${REPORT}') r`)).r;

  await check('the removal gate gains exactly the preserved-media check, twice; owner, ACL and SECURITY DEFINER kept', async () => {
    const after = await gateDef();
    const holdCheck = `IF EXISTS(SELECT 1 FROM safety_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'media_safety_evidence_hold'; END IF;`;
    const preservedCheck = `IF EXISTS(SELECT 1 FROM child_safety_preserved_media WHERE bucket=p_bucket AND object_key=p_key AND preserve_until>clock_timestamp()) THEN RAISE EXCEPTION 'media_safety_evidence_hold'; END IF;`;
    assert.equal(after.d, before.d.split(holdCheck).join(`${holdCheck}\n ${preservedCheck}`));
    assert.equal(after.d.split(preservedCheck).length - 1, 2);
    assert.equal(after.acl, before.acl); assert.equal(after.prosecdef, true);
  });
  await check('preserving a CSAM report snapshots the post, the account (no password or birth date) and the upload metadata, for a year', async () => {
    const until = (await one(`SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '${REPORT}') u`, [caseRef])).u;
    const row = await one(`SELECT * FROM child_safety_preservations WHERE case_reference = $1`, [caseRef]);
    assert.equal(row.subject_type, 'post'); assert.equal(row.subject_id, '501'); assert.equal(row.content_report_id, REPORT);
    assert.ok(new Date(until) - new Date(row.preserved_at) >= 365 * 86400000);
    assert.equal(row.snapshot.subject.text_content, 'fixture caption');
    assert.equal(row.snapshot.account.username, 'fixture_uploader'); assert.equal(row.snapshot.account.email_enc, 'enc:fixture');
    assert.equal(row.snapshot.account.password, undefined); assert.equal(row.snapshot.account.birth_date, undefined);
    assert.deepEqual(row.snapshot.media.map((m) => m.object_key), ['posts/70/a.jpg', 'posts/70/b.mp4']);
    assert.ok(row.snapshot.media.every((m) => m.media_id && m.owner_user_id === 70 && m.fence_state === 'live'));
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_preserved_media WHERE case_reference = $1`, [caseRef])).n, 2);
  });
  await check('written once: a repeat returns the original date and never overwrites the snapshot', async () => {
    const first = await one(`SELECT preserve_until, snapshot FROM child_safety_preservations WHERE case_reference = $1`, [caseRef]);
    await db.query(`UPDATE rora_posts SET text_content = 'edited later' WHERE id = 501`);
    const again = (await one(`SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '${REPORT}') u`, [caseRef])).u;
    assert.equal(+again, +first.preserve_until);
    assert.deepEqual((await one(`SELECT snapshot FROM child_safety_preservations WHERE case_reference = $1`, [caseRef])).snapshot, first.snapshot);
  });
  await check('no purge: every byte deletion through the gate (account purge path included) refuses a preserved object', async () => {
    for (const key of ['posts/70/a.jpg', 'posts/70/b.mp4']) {
      const error = await refusal(removal('rora-media', key));
      assert.match(String(error?.message), /media_safety_evidence_hold/);
    }
    assert.equal((await one(`SELECT count(*)::int n FROM owned_media_objects WHERE deleted_at IS NOT NULL`)).n, 0);
    // An unrelated, unreferenced object is still removable.
    assert.equal((await one(`SELECT begin_media_storage_removal_v1('rora-media', 'posts/71/other.jpg') r`)).r, 'removing');
  });
  await check('the post row itself can be deleted later, and the evidence survives in the snapshot', async () => {
    await db.query(`DELETE FROM rora_posts WHERE id = 501`);
    assert.equal((await one(`SELECT snapshot->'subject'->>'text_content' t FROM child_safety_preservations WHERE case_reference = $1`, [caseRef])).t, 'fixture caption');
  });
  await check('refusals: a mod, a non-CSAM report, a mismatched subject or a closed case', async () => {
    assert.match(String((await refusal(db.query(`SELECT preserve_child_safety_report_subject_v1($1, '${MOD}', '${REPORT}')`, [caseRef])))?.message), /safety_operator_required/);
    assert.match(String((await refusal(db.query(`SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '${SPAM}')`, [caseRef])))?.message), /preservation_report_mismatch/);
    await db.query(`INSERT INTO rora_posts VALUES (502, 70, 'another', NULL, NULL)`);
    const other = (await one(`SELECT open_child_safety_case_v1('${ADMIN}', 'post', '502', 'fixture') r`)).r;
    assert.match(String((await refusal(db.query(`SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '${REPORT}')`, [other])))?.message), /preservation_report_mismatch/);
    await db.query(`UPDATE child_safety_cases SET state = 'resolved', resolved_at = now() WHERE case_reference = $1`, [other]);
    assert.match(String((await refusal(db.query(`SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '${REPORT}')`, [other])))?.message), /case_not_found/);
  });
  await check('restricted: service_role can run the writer and the status function, but cannot read either table; anon and authenticated get nothing', async () => {
    const client = new pg.Client({ connectionString: db.connectionString }); await client.connect();
    try {
      await client.query('SET ROLE service_role');
      assert.ok((await client.query(`SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '${REPORT}') u`, [caseRef])).rows[0].u);
      const status = (await client.query(`SELECT * FROM child_safety_preservation_status_v1($1)`, [[caseRef]])).rows[0];
      assert.equal(status.case_reference, caseRef); assert.equal(status.media_count, 2); assert.equal(Object.keys(status).length, 3);
      await assert.rejects(client.query('SELECT * FROM child_safety_preservations'), (e) => e.code === '42501');
      await assert.rejects(client.query('SELECT * FROM child_safety_preserved_media'), (e) => e.code === '42501');
      for (const role of ['anon', 'authenticated']) {
        await client.query('RESET ROLE'); await client.query(`SET ROLE ${role}`);
        await assert.rejects(client.query(`SELECT * FROM child_safety_preservation_status_v1($1)`, [[caseRef]]), (e) => e.code === '42501');
        await assert.rejects(client.query(`SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '${REPORT}')`, [caseRef]), (e) => e.code === '42501');
      }
    } finally { await client.end(); }
    const rls = (await db.query(`SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('child_safety_preservations','child_safety_preserved_media') ORDER BY 1`)).rows;
    assert.deepEqual(rls.map((r) => r.relrowsecurity), [true, true]);
  });
  await check('the NCMEC reference and date stay on the case (existing writer); preservation does not touch them', async () => {
    assert.equal((await one(`SELECT external_report_status s FROM child_safety_cases WHERE case_reference = $1`, [caseRef])).s, 'not_reported');
    await db.query(`SELECT record_child_safety_report_v1($1, '${ADMIN}', 'CT-123456789', now() - interval '1 hour')`, [caseRef]);
    const row = await one(`SELECT external_report_status s, external_report_reference r, reported_by b FROM child_safety_cases WHERE case_reference = $1`, [caseRef]);
    assert.deepEqual(row, { s: 'reported', r: 'CT-123456789', b: ADMIN });
  });
  // R7 (iMac review of c27eca4c): a removal that already began is never
  // reported as preserved. User 72's account purge is claimed, so the gate
  // authorizes deleting its objects (p_kind 'account').
  const TOKEN = '00000000-0000-4000-8000-0000000000d1';
  await db.query(`INSERT INTO rora VALUES (72, 'fixture_purged', 'Purged', NULL, 'x', NULL, true, 'email', now(), now(), NULL, 'adult', false);
    INSERT INTO account_deletion_requests VALUES (1, 72, '${TOKEN}', 'purging', now() - interval '1 day');
    INSERT INTO rora_posts VALUES (601, 72, 'race one', NULL, NULL), (602, 72, 'race two', NULL, NULL), (603, 72, 'race three', NULL, NULL);
    INSERT INTO owned_media_objects(bucket, object_key, owner_user_id) VALUES ('rora-media','posts/72/601a.jpg',72), ('rora-media','posts/72/601b.jpg',72),
      ('rora-media','posts/72/602.jpg',72), ('rora-media','posts/72/603.jpg',72);
    INSERT INTO media_storage_references VALUES ('rora-media','posts/72/601a.jpg','rora_posts','601',72,NULL,true), ('rora-media','posts/72/601b.jpg','rora_posts','601',72,NULL,true),
      ('rora-media','posts/72/602.jpg','rora_posts','602',72,NULL,true), ('rora-media','posts/72/603.jpg','rora_posts','603',72,NULL,true);
    INSERT INTO content_reports VALUES ('00000000-0000-4000-8000-000000000601','post','601','csam','resolved_action'),
      ('00000000-0000-4000-8000-000000000602','post','602','csam','resolved_action'), ('00000000-0000-4000-8000-000000000603','post','603','csam','resolved_action');`);
  const raceCase = async (post) => (await one(`SELECT open_child_safety_case_v1('${ADMIN}', 'post', $1, 'fixture') r`, [String(post)])).r;
  const preserveSql = (post) => `SELECT preserve_child_safety_report_subject_v1($1, '${ADMIN}', '00000000-0000-4000-8000-000000000${post}') u`;
  const purgeSql = `SELECT begin_media_storage_removal_v1('rora-media', $1, 'account', '1', '${TOKEN}') r`;
  const kept = async (ref) => (await one(`SELECT (SELECT count(*)::int FROM child_safety_preservations WHERE case_reference = $1)
    + (SELECT count(*)::int FROM child_safety_preserved_media WHERE case_reference = $1) n`, [ref])).n;
  const fenceOf = async (key) => (await one(`SELECT f.state, m.deleted_at IS NOT NULL deleted FROM media_storage_fences f
    JOIN owned_media_objects m USING (bucket, object_key) WHERE f.object_key = $1`, [key]));
  const settled = (promise) => Promise.race([promise.then(() => 'settled', () => 'settled'), new Promise((r) => setTimeout(() => r('pending'), 400))]);

  await check('R7 removal first: the preservation refuses, and the object it had already held is rolled back too (two objects)', async () => {
    const ref = await raceCase(601);
    assert.equal((await one(purgeSql, ['posts/72/601b.jpg'])).r, 'removing');
    const error = await refusal(db.query(preserveSql(601), [ref]));
    assert.equal(error?.message, 'preservation_object_removal_started');
    assert.equal(await kept(ref), 0, 'no snapshot and no hold, not even for 601a, which was live');
    assert.deepEqual(await fenceOf('posts/72/601b.jpg'), { state: 'removing', deleted: true }, 'the in-flight removal is left as it was');
  });
  await check('R7 removal first, concurrently: the preservation waits on the fence, then refuses once the removal commits', async () => {
    const ref = await raceCase(602);
    const remover = new pg.Client({ connectionString: db.connectionString }); const preserver = new pg.Client({ connectionString: db.connectionString });
    await remover.connect(); await preserver.connect();
    try {
      await remover.query('BEGIN');
      assert.equal((await remover.query(purgeSql, ['posts/72/602.jpg'])).rows[0].r, 'removing');
      const waiting = preserver.query(preserveSql(602), [ref]);
      assert.equal(await settled(waiting), 'pending', 'blocked on the fence row');
      await remover.query('COMMIT');
      const error = await refusal(waiting);
      assert.equal(error?.message, 'preservation_object_removal_started');
      assert.equal(await kept(ref), 0);
    } finally { await remover.end(); await preserver.end(); }
  });
  await check('R7 preservation first, concurrently: the removal waits on the fence, then is refused by the hold; nothing deleted', async () => {
    const ref = await raceCase(603);
    const remover = new pg.Client({ connectionString: db.connectionString }); const preserver = new pg.Client({ connectionString: db.connectionString });
    await remover.connect(); await preserver.connect();
    try {
      await preserver.query('BEGIN');
      assert.ok((await preserver.query(preserveSql(603), [ref])).rows[0].u);
      const waiting = remover.query(purgeSql, ['posts/72/603.jpg']);
      assert.equal(await settled(waiting), 'pending', 'blocked on the fence row');
      await preserver.query('COMMIT');
      const error = await refusal(waiting);
      assert.match(String(error?.message), /media_safety_evidence_hold/);
      assert.deepEqual(await fenceOf('posts/72/603.jpg'), { state: 'live', deleted: false });
      assert.equal(await kept(ref), 2);
    } finally { await remover.end(); await preserver.end(); }
  });
  await check('re-running is a no-op; the rollback refuses while evidence exists, and restores the live gate exactly once empty', async () => {
    const patched = (await gateDef()).d;
    await db.query(migration);
    assert.equal((await gateDef()).d, patched);
    assert.match(String((await refusal(db.query(rollback)))?.message), /preservations exist/);
    assert.equal((await one(`SELECT count(*)::int n FROM child_safety_preservations`)).n, 2, "post 501 and the R7 preservation-first case");
    await db.query(`DELETE FROM child_safety_preserved_media; DELETE FROM child_safety_preservations;`);
    await db.query(rollback);
    assert.equal((await gateDef()).d, before.d);
    assert.equal((await one(`SELECT to_regclass('public.child_safety_preservations') r`)).r, null);
  });
  await check('drift: if the gate no longer has the two hold checks, D6 refuses and changes nothing', async () => {
    await db.query(`DO $d$BEGIN EXECUTE replace(pg_get_functiondef('public.begin_media_storage_removal_v1(text,text,text,text,uuid)'::regprocedure), 'expires_at>clock_timestamp()) THEN RAISE EXCEPTION ''media_safety_evidence_hold''', 'expires_at>now()) THEN RAISE EXCEPTION ''media_safety_evidence_hold'''); END$d$`);
    const drifted = (await gateDef()).d;
    assert.match(String((await refusal(db.query(migration)))?.message), /drifted/);
    assert.equal((await gateDef()).d, drifted);
    assert.equal((await one(`SELECT to_regclass('public.child_safety_preservations') r`)).r, null);
  });
  process.stdout.write(`${checks} checks passed on disposable PostgreSQL; production writes=0\n`);
} finally {
  db.stop();
}
