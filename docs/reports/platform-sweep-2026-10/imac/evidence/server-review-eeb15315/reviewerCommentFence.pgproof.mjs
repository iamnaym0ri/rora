// Independent PS-SAFE-API-011 delta proof: migration 11 on the actual
// MAIN_B5 comment mutation functions and actual profile-create receipt trigger.
// Minimal synthetic tables, disposable PG, service_role for held decisions.
// No HTTP, production, phone or social action; canary text only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { createPgRestSubset } from './helpers/pgRestSubset.mjs';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'review-fixture';
const held = await import('../moderationArch/textSafety/heldTextService.js');
pg.types.setTypeParser(1184, v => v);
const sql = n => readFileSync(new URL('../scripts/sql/' + n, import.meta.url), 'utf8');
const box = await startDisposablePostgres('reviewer-comment-fence');
const admin = new pg.Client({ connectionString: box.connectionString });
const runtime = new pg.Client({ connectionString: box.connectionString });
const actor = { id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' };
const hash = 'vfy.v1.held-operation.k1.' + 'h'.repeat(43);
const digest = 'vfy.v1.held-text.k1.' + 'd'.repeat(43);
try {
  await admin.connect(); await runtime.connect();
  await admin.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO service_role;
    CREATE TABLE rora(id bigint PRIMARY KEY); INSERT INTO rora VALUES(960001);
    CREATE TABLE client_operation_receipts(user_id bigint,kind text,operation_id uuid,request_hash text,result_id bigint,
      PRIMARY KEY(user_id,kind,operation_id));
    CREATE TABLE main_messages(id bigserial PRIMARY KEY,sender_id bigint,client_operation_id uuid,client_request_hash text);
    CREATE TABLE verse_dm_operation_receipts(user_id bigint,operation_id uuid);
    CREATE TABLE channel_hub_send_receipts(actor_user_id bigint,verse_id bigint,action_id uuid);
    CREATE TABLE rora_comments(id bigint PRIMARY KEY,post_id bigint,user_id bigint,text text,edited_at timestamptz,parent_comment_id bigint);
    CREATE TABLE profile_verse_comments(id bigserial PRIMARY KEY,verse_id bigint,user_id bigint,body text,edited_at timestamptz,
      client_operation_id uuid,client_request_hash text);
    INSERT INTO rora_comments VALUES(10,20,960001,'[sweep-test] before',NULL,NULL);
    INSERT INTO profile_verse_comments(id,verse_id,user_id,body) VALUES(10,20,960001,'[sweep-test] before');`);
  await admin.query(sql('MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql'));
  const original = sql('MAIN_B5_2026-10-18_comment_operation_receipts.sql');
  for (const name of ['mutate_owned_rora_comment_v2','mutate_owned_profile_verse_comment_v2']) {
    const start = original.indexOf('CREATE OR REPLACE FUNCTION public.' + name + '(');
    const end = original.indexOf('$function$;', start) + '$function$;'.length;
    assert.ok(start >= 0 && end > start);
    await admin.query(original.slice(start,end));
  }
  await admin.query(`CREATE TRIGGER record_client_operation AFTER INSERT ON profile_verse_comments
    FOR EACH ROW EXECUTE FUNCTION public.record_client_operation_v1('profile_verse_comment','user_id');`);
  await admin.query(sql('PLATFORM_SWEEP_2026-10-30_11_held_texts.sql'));
  await runtime.query('SET ROLE service_role');
  const db = createPgRestSubset(runtime);
  const notices = [];
  const notify = async row => { notices.push(row.state); return 'sent'; };
  const hold = async (kind,op) => (await admin.query(`INSERT INTO held_texts
    (user_id,surface,route_method,route_path,kind,operation_scope,operation_key,request_hash,text_digest,request,term_ids,list_versions)
    VALUES(960001,'main_comment','PATCH','/fixture','edit',$1,$2,$3,$4,'{"text":"[sweep-test] zqxv-canary-hold"}','{}','{}') RETURNING id`,
    ['client_operation:'+kind,op,hash,digest])).rows[0].id;
  for (const [i,kind,fn,table,col] of [
    [1,'main_comment_edit','mutate_owned_rora_comment_v2','rora_comments','text'],
    [2,'profile_verse_comment_edit','mutate_owned_profile_verse_comment_v2','profile_verse_comments','body']]) {
    const op = `${i}1111111-2222-4333-8444-555555555555`;
    const id = await hold(kind,op);
    await held.refuseHeldText({heldId:id,actor},{db,notify});
    await assert.rejects(admin.query(`SELECT * FROM ${fn}(10,20,960001,'edit','[sweep-test] zqxv-canary-hold',$1,$2)`,[op,hash]), e=>e.code==='RMS11');
    assert.equal((await admin.query(`SELECT ${col} v FROM ${table} WHERE id=10`)).rows[0].v,'[sweep-test] before');
    assert.equal((await admin.query('SELECT count(*)::int n FROM client_operation_receipts WHERE operation_id=$1',[op])).rows[0].n,0);
    const committedOp = `${i}2111111-2222-4333-8444-555555555555`;
    const committedId = await hold(kind,committedOp);
    await admin.query(`SELECT * FROM ${fn}(10,20,960001,'edit','[sweep-test] committed',$1,$2)`,[committedOp,hash]);
    const n = notices.length;
    await assert.rejects(held.refuseHeldText({heldId:committedId,actor},{db,notify}),e=>e.code==='held_text_operation_committed');
    assert.equal(notices.length,n);
    assert.equal((await held.getOwnHeldText({userId:960001,heldId:committedId},{db})).committed,true);
    process.stdout.write(`PASS ${kind}: actual v2 function rolls back body+receipt on RMS11; prior commit reads committed without refusal notice\n`);
  }
  const op='31111111-2222-4333-8444-555555555555';
  const id=await hold('profile_verse_comment',op);
  await held.refuseHeldText({heldId:id,actor},{db,notify});
  await assert.rejects(admin.query(`INSERT INTO profile_verse_comments(verse_id,user_id,body,client_operation_id,client_request_hash)
    VALUES(20,960001,'[sweep-test] zqxv-canary-hold',$1,$2)`,[op,hash]),e=>e.code==='RMS11');
  assert.equal((await admin.query('SELECT count(*)::int n FROM profile_verse_comments WHERE client_operation_id=$1',[op])).rows[0].n,0);
  process.stdout.write('PASS profile_verse_comment: actual receipt trigger rolls back create on RMS11\n3 passed, 0 failed\n');
} finally { await runtime.end(); await admin.end(); box.stop(); }
