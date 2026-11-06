// Migration 41 against exact pre-release function bodies from the read-only
// catalog capture. Synthetic rows only; all mutations stay in disposable PG17.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const migration = read('../scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql');
const rollback = read('../scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.rollback.sql');
const box = await startDisposablePostgres('automatic-deletion', { image: 'postgres:17' });
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
try {
  await db.connect();
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const check = async (name, fn) => { await fn(); checks++; process.stdout.write(`PASS ${name}\n`); };
  const refused = async (sql, args, pattern) => {
    await db.query('SAVEPOINT refusal');
    let error; try { await db.query(sql, args); } catch (e) { error = e; }
    await db.query('ROLLBACK TO SAVEPOINT refusal');
    assert.match(String(error?.message || ''), pattern);
  };
  await db.query(read('./fixtures/accountDeletionReviewLive-2026-10-29.sql'));
  // Minimal unrelated table shapes needed by the unchanged purge body. The
  // changed gates, staff disposition, inventory and completion are real SQL.
  await db.query(`
    ALTER ROLE service_role BYPASSRLS;
    CREATE TABLE account_cleanup_steps(request_id bigint,step text,status text,PRIMARY KEY(request_id,step));
    CREATE TABLE account_erasure_ledger(user_id bigint PRIMARY KEY,request_id bigint);
    CREATE TABLE child_safety_known_content_evidence(uploader_user_id bigint,vendor_test boolean,preserve_until timestamptz);
    CREATE TABLE child_safety_known_content_pending(LIKE child_safety_known_content_evidence);
    CREATE TABLE owned_media_objects(id uuid,owner_user_id bigint,object_key text,legacy_urls text[]);
    CREATE TABLE rora_posts(id bigint,user_id bigint,verse_subaccount_id bigint);
    CREATE TABLE verses(owner_user_id bigint,is_predefined boolean,builder_config jsonb,compiled_payload jsonb);
    CREATE TABLE rora_comments(id bigint,user_id bigint,verse_subaccount_id bigint,parent_comment_id bigint,post_id bigint);
    CREATE TABLE dm_members(subaccount_id bigint,thread_id bigint);
    CREATE TABLE dm_threads(created_by_subaccount_id bigint,last_sender_subaccount_id bigint,last_message_text text);
    CREATE TABLE dm_messages(id bigint,sender_subaccount_id bigint,thread_id bigint,reply_to_message_id bigint);
    CREATE TABLE verse_chat_messages(LIKE dm_messages);
    CREATE TABLE verse_board_items(post_id bigint,added_by_subaccount_id bigint);
    CREATE TABLE moderation_media_jobs(user_id bigint,subaccount_id bigint);
    CREATE TABLE verse_resource_links(created_by_subaccount_id bigint);
    CREATE TABLE verse_embedding_jobs(post_id bigint);
    CREATE TABLE verse_feed_post_features(post_id bigint);
    CREATE TABLE verse_search_history(sub_acc_id bigint);
    CREATE TABLE verse_activity_events(recipient_sub_acc_id bigint,actor_sub_acc_id bigint);
    CREATE TABLE call_sessions(creator_user_id bigint,creator_subaccount_id bigint);
    CREATE TABLE account_lifecycle_notices(recipient_id bigint);
    CREATE TABLE session(sess jsonb);
    CREATE TABLE verse_audit_events(metadata jsonb);
    CREATE FUNCTION remove_owned_media_references(jsonb,text[]) RETURNS jsonb LANGUAGE sql AS 'SELECT $1';
    CREATE FUNCTION account_is_hidden(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT false';
    CREATE FUNCTION finalize_deleted_owner_verses(bigint) RETURNS void LANGUAGE sql AS 'SELECT';
  `);
  for (const name of ['verse_seed_asset_events','verse_hearth_drops','verse_open_hours_streaks','verse_presence_traces','verse_prompt_response_reactions','verse_prompt_responses','verse_tracker_snapshots','verse_feed_events','verse_feed_user_profiles']) {
    await db.query(`CREATE TABLE ${name}(subaccount_id bigint)`);
  }
  await db.query(read('./fixtures/automaticDeletionLive-2026-11-06.sql'));
  await db.query(migration);
  await db.query('BEGIN');
  const actor = {};
  for (const tier of ['root','admin','mod']) {
    actor[tier] = randomUUID();
    await db.query(`INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier,status) VALUES($1,$2,'fixture','fixture',$2,'active')`, [actor[tier], tier]);
  }
  const token = randomUUID(), uid = 920101;
  await db.query(`INSERT INTO rora(id,username,name,email) VALUES($1,'zqxautomatic','Zqx Automatic','zqx@example.invalid')`, [uid]);
  const req = (await one(`INSERT INTO account_deletion_requests(user_id,cleanup_user_id,status,purge_after,claim_token) VALUES($1,$1,'purging',now()-interval '1 day',$2) RETURNING id`, [uid, token])).id;
  await db.query(`INSERT INTO account_cleanup_steps SELECT $1,unnest(ARRAY['media','derived_data','retained_copies','database','sessions']),'succeeded'`, [req]);
  await db.query(`INSERT INTO admin_retention_rules(purpose,enabled,retention_days,review_days,approval_reference,approved_by) VALUES('security_accountability',true,30,14,'fixture','fixture'),('rights_compliance',true,90,30,'fixture','fixture')`);
  await db.query(`INSERT INTO platform_audience_daily(day,activity_recorded,active_users) VALUES(current_date,true,5)`);
  const note = async body => (await one(`INSERT INTO user_case_notes(user_id,author_account_id,author_username,author_tier,body) VALUES($1,$2,'admin','admin',$3) RETURNING id`, [uid, actor.admin, body])).id;
  const erased = await note('ordinary identifying note');
  const held = await note('held evidence');
  const retained = await note('bounded rights compliance');
  const expired = await note('expired rights record');
  const changed = await note('changed rights record');
  for (const id of [held, retained, expired, changed]) {
    await db.query(`INSERT INTO admin_record_controls(record_kind,record_key,state,purpose,assessment_reference,content_hash,review_due_at,expires_at,retention_origin_at,hold_reference,hold_until,hold_review_at)
      VALUES('note',$1,$2,$3,'fixture',admin_record_hash_v1('note',$1),now()+interval '1 day',now()+interval '2 days',now()-interval '1 day',
      CASE WHEN $2='held' THEN 'fixture-hold' END,CASE WHEN $2='held' THEN now()+interval '1 year' END,CASE WHEN $2='held' THEN now()+interval '7 days' END)`, [String(id), id === held ? 'held' : 'reviewed', id === held ? 'legal_claim' : 'rights_compliance']);
  }
  await db.query(`UPDATE admin_record_controls SET review_due_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE record_key=$1`, [String(expired)]);
  await db.query(`UPDATE user_case_notes SET body='edited after classification' WHERE id=$1`, [changed]);
  const unrelatedAudit = (await one(`INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,payload)
    VALUES($1,'admin','count_summary','platform',jsonb_build_object('count',$2::bigint)) RETURNING id`, [actor.admin, uid])).id;
  const nestedSubjectAudit = (await one(`INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,payload)
    VALUES($1,'admin','subject_update','platform',jsonb_build_object('nested',jsonb_build_object('user_id',$2::bigint))) RETURNING id`, [actor.admin, uid])).id;
  const unrelatedNote = await note('prefixzqxautomaticsuffix is an unrelated label');
  const namedNote = await note('This references @zqxautomatic explicitly');
  await db.query('UPDATE user_case_notes SET user_id=NULL WHERE id=ANY($1::bigint[])', [[unrelatedNote,namedNote]]);
  const securityAudit = (await one(`INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
    VALUES($1,'admin','security_check','user',$2,'{}') RETURNING id`, [actor.admin, String(uid)])).id;
  await db.query(`INSERT INTO admin_record_controls(record_kind,record_key,state,purpose,assessment_reference,content_hash,review_due_at,expires_at,retention_origin_at)
    VALUES('audit',$1,'reviewed','security_accountability','fixture',admin_record_hash_v1('audit',$1),now()+interval '1 day',now()+interval '2 days',now()-interval '28 days')`, [securityAudit]);
  const securityExpiry = (await one(`SELECT expires_at FROM admin_record_controls WHERE record_kind='audit' AND record_key=$1`, [securityAudit])).expires_at;
  const purge = `SELECT purge_account_database_v2($1,$2,'[{"table":"user_case_notes","column":"user_id","disposition":"anonymise"}]',NULL)`;
  await check('child-safety evidence and pending preservation still defer without any review row', async () => {
    for (const table of ['child_safety_known_content_evidence','child_safety_known_content_pending']) {
      await db.query(`INSERT INTO ${table} VALUES($1,false,now()+interval '1 year')`, [uid]);
      await refused(purge, [req, token], /child_safety_legal_hold/);
      assert.equal((await one('SELECT count(*)::int n FROM rora WHERE id=$1', [uid])).n, 1);
      await db.query(`DELETE FROM ${table}`);
    }
  });
  await check('claim fence remains enforced', () => refused(purge, [req, randomUUID()], /purge_claim_lost/));
  await check('automatic database purge succeeds with no copy review or staff sign-off', async () => {
    await db.query('SET LOCAL ROLE service_role');
    await db.query(purge, [req, token]);
    await db.query('RESET ROLE');
    assert.equal((await one('SELECT count(*)::int n FROM rora WHERE id=$1', [uid])).n, 0);
    assert.equal((await one('SELECT count(*)::int n FROM account_copy_reviews')).n, 0);
    assert.equal((await one('SELECT count(*)::int n FROM user_case_notes WHERE id=ANY($1::bigint[])', [[erased, expired, changed]])).n, 0);
    assert.equal((await one('SELECT count(*)::int n FROM user_case_notes WHERE id=ANY($1::bigint[]) AND user_id IS NULL', [[held, retained]])).n, 2);
    assert.equal((await one('SELECT count(*)::int n FROM platform_audience_daily')).n, 1);
    assert.equal((await one('SELECT count(*)::int n FROM user_case_notes WHERE id=$1', [unrelatedNote])).n, 1);
    assert.equal((await one('SELECT count(*)::int n FROM user_case_notes WHERE id=$1', [namedNote])).n, 0);
    assert.equal((await one('SELECT count(*)::int n FROM privilege_audit_log WHERE id=$1', [unrelatedAudit])).n, 1);
    assert.equal((await one('SELECT count(*)::int n FROM privilege_audit_log WHERE id=$1', [nestedSubjectAudit])).n, 0);
    assert.equal((await one(`SELECT count(*)::int n FROM admin_record_controls WHERE state<>'removed' AND content_hash=admin_record_hash_v1(record_kind,record_key)`)).n, 3);
    assert.deepEqual((await one(`SELECT expires_at FROM admin_record_controls WHERE record_kind='audit' AND record_key=$1`, [securityAudit])).expires_at, securityExpiry);
  });
  await check('verification is not visible until finish; completion atomically creates inventory and alert intent', async () => {
    assert.equal((await one('SELECT count(*)::int n FROM account_deletion_verifications WHERE completed_at IS NOT NULL')).n, 0);
    await db.query('SET LOCAL ROLE service_role');
    await db.query('SELECT finish_account_purge_v2($1,$2)', [req, token]);
    const row = await one('SELECT * FROM account_deletion_verifications WHERE request_id=$1', [req]); // D-066 runtime role
    await db.query('RESET ROLE');
    assert.equal(row.state, 'pending'); assert.equal(row.alerted_at, null); assert.ok(row.completed_at);
    assert.deepEqual(row.inventory.staff_records, { erased: 5, legal_hold: 1, security_30_days: 1, rights_90_days: 1 });
    assert.equal(row.inventory.backups, 'unknown'); assert.equal(row.inventory.cleanup_steps.sessions, 'succeeded');
    const text = JSON.stringify(row.inventory);
    assert.ok(!text.includes('zqx')); assert.ok(!text.includes(String(uid)));
    assert.equal((await one('SELECT status FROM account_deletion_requests WHERE id=$1', [req])).status, 'purged');
  });
  await check('admin/root can verify; mod, inactive actor and stale revision are refused', async () => {
    await db.query('SET LOCAL ROLE service_role');
    await refused('SELECT record_deletion_verification_v1($1,$2,1,\'verified\')', [actor.mod, req], /not_authorized/);
    const first = (await one(`SELECT record_deletion_verification_v1($1,$2,1,'verified') v`, [actor.admin, req])).v;
    assert.equal(first.verified_by, actor.admin); assert.ok(first.verified_at);
    await refused(`SELECT record_deletion_verification_v1($1,$2,1,'verified')`, [actor.root, req], /changed/);
    const reopened = (await one(`SELECT record_deletion_verification_v1($1,$2,2,'copies_found','backups',2) v`, [actor.root, req])).v;
    assert.equal(reopened.state, 'copies_found'); assert.equal(reopened.alerted_at, null);
    assert.equal(reopened.verified_by, actor.admin); assert.deepEqual(reopened.copy_findings, { backups: 2 });
    await refused(`SELECT record_deletion_verification_v1($1,$2,3,'copies_found','free text not permitted',2)`, [actor.root, req], /invalid/);
    await db.query(`SELECT record_deletion_verification_v1($1,$2,3,'verified')`, [actor.root, req]);
    await db.query('RESET ROLE');
    await db.query(`UPDATE privileged_accounts SET status='suspended' WHERE id=$1`, [actor.admin]);
    await refused(`SELECT record_deletion_verification_v1($1,$2,4,'verified')`, [actor.admin, req], /not_authorized/);
    assert.equal((await one('SELECT status FROM account_deletion_requests WHERE id=$1', [req])).status, 'purged');
  });
  await check('RLS/ACL: no public client reads, writes or function execution; internal disposition not callable by API', async () => {
    assert.equal((await one(`SELECT relrowsecurity enabled FROM pg_class WHERE oid='account_deletion_verifications'::regclass`)).enabled, true);
    for (const role of ['anon', 'authenticated']) {
      await db.query(`SET LOCAL ROLE ${role}`);
      await refused('SELECT * FROM account_deletion_verifications', [], /permission denied/);
      await refused(`SELECT record_deletion_verification_v1($1,$2,4,'verified')`, [actor.root, req], /permission denied/);
      await db.query('RESET ROLE');
    }
    await db.query('SET LOCAL ROLE service_role');
    await refused('SELECT dispose_account_admin_records_v1($1,NULL)', [uid], /permission denied/);
    await db.query('RESET ROLE');
  });
  await check('a later copy can reopen expired evidence; verification alone cannot renew the retention clock', async () => {
    await refused(`SELECT record_deletion_verification_v1($1,$2,4,'verified')`, [actor.root, req], /invalid/);
    await db.query('DELETE FROM account_deletion_verifications WHERE request_id=$1', [req]);
    await db.query('SET LOCAL ROLE service_role');
    const late = (await one(`SELECT record_deletion_verification_v1($1,$2,0,'copies_found','historical_copies',1) v`, [actor.root, req])).v;
    await db.query('RESET ROLE');
    assert.equal(late.state, 'copies_found'); assert.equal(late.verified_at, null);
    assert.equal((await one('SELECT status FROM account_deletion_requests WHERE id=$1', [req])).status, 'purged');
  });
  await db.query('COMMIT');
  await check('rollback restores exact prior functions and keeps verification evidence', async () => {
    const count = (await one('SELECT count(*)::int n FROM account_deletion_verifications')).n;
    await db.query(rollback);
    assert.equal((await one('SELECT count(*)::int n FROM account_deletion_verifications')).n, count);
    for (const [sig, hash] of [['purge_account_database_v2(bigint,uuid,jsonb,text)','23e9e5ff551b241c79fca871ba4a4d31'],['finish_account_purge_v2(bigint,uuid)','3d6a6253f67e3e88d34ce72c25a8d81c']]) {
      assert.equal((await one('SELECT md5(pg_get_functiondef($1::regprocedure)) hash', [sig])).hash, hash);
    }
  });
  process.stdout.write(`PASS ${checks} checks; disposable database only\n`);
} finally { await db.end(); box.stop(); }
